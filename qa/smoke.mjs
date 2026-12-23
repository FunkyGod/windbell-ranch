#!/usr/bin/env node
/**
 * 《风铃马场 Windbell Ranch》M0 冒烟检查脚本
 * ------------------------------------------------------------
 * 零依赖，纯 Node ESM，可直接运行：
 *   node qa/smoke.mjs
 *
 * 可选：node qa/smoke.mjs <项目根目录>   （默认是 qa/ 的上一级目录）
 *
 * 检查项：
 *   1. 关键文件是否存在且非空：index.html、src/main.ts、src/sim/index.ts、package.json
 *   2. 源码中引用的 /assets/art/... 路径是否都能在 public/assets/art 下找到对应文件
 *      （无扩展名的引用会依次尝试 .svg/.png/.webp/.jpg/.jpeg/.gif/.avif；
 *       模板字符串等动态引用只校验静态目录前缀是否存在）
 *   3. dist/index.html 若存在则检查非空与体积（以及它引用的本地脚本/样式是否存在）
 *
 * 退出码：0 = 全部通过（允许有 SKIP / WARN）；1 = 存在 FAIL；2 = 脚本自身异常。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(SCRIPT_DIR, '..');

const KEY_FILES = [
  'index.html',
  'src/main.ts',
  'src/sim/index.ts',
  'package.json',
];

const ASSET_PREFIX = '/assets/art/';
const ALLOWED_ASSET_EXTS = ['.svg', '.png', '.webp', '.jpg', '.jpeg', '.gif', '.avif'];
const SOURCE_EXTS = new Set([
  '.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs',
  '.css', '.scss', '.less', '.html', '.htm', '.json', '.vue', '.svelte', '.txt',
]);
const DIST_SCRIPT_EXTS = new Set(['.js', '.mjs', '.css', '.json', '.svg', '.png', '.webp', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2']);
const DIST_MAX_WARN_BYTES = 5 * 1024 * 1024; // 仅提示，不判 FAIL
const DIST_MIN_BYTES = 64;                   // 小于该值视为空 / 无效产物

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const c = {
  reset: useColor ? '\x1b[0m' : '',
  green: useColor ? '\x1b[32m' : '',
  red: useColor ? '\x1b[31m' : '',
  yellow: useColor ? '\x1b[33m' : '',
  cyan: useColor ? '\x1b[36m' : '',
  dim: useColor ? '\x1b[2m' : '',
};

/** @type {{status:'PASS'|'FAIL'|'SKIP'|'WARN', name:string, detail:string}[]} */
const results = [];
function record(status, name, detail = '') {
  results.push({ status, name, detail });
}

function rel(p) {
  const r = path.relative(ROOT, p);
  return r === '' ? '.' : r.split(path.sep).join('/');
}

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}
function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}
function safeStat(p) {
  try { return fs.statSync(p); } catch { return null; }
}

/* ------------------------------------------------------------------ */
/* 1. 关键文件                                                         */
/* ------------------------------------------------------------------ */
function checkKeyFiles() {
  for (const relPath of KEY_FILES) {
    const abs = path.join(ROOT, relPath);
    const st = safeStat(abs);
    if (!st) {
      record('FAIL', `关键文件 ${relPath}`, '不存在');
    } else if (!st.isFile()) {
      record('FAIL', `关键文件 ${relPath}`, '存在但不是普通文件');
    } else if (st.size === 0) {
      record('FAIL', `关键文件 ${relPath}`, '文件为空 (0 字节)');
    } else {
      record('PASS', `关键文件 ${relPath}`, `${formatBytes(st.size)}`);
    }
  }

  // package.json 附加校验：可解析且含基础脚本（不阻断存在性结果）
  const pkgPath = path.join(ROOT, 'package.json');
  if (isFile(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const scripts = pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : {};
      const needed = ['dev', 'build', 'test'];
      const missing = needed.filter((s) => !scripts[s]);
      if (missing.length) {
        record('WARN', 'package.json 脚本', `缺少 npm scripts: ${missing.join(', ')}`);
      } else {
        record('PASS', 'package.json 脚本', `dev/build/test 均已定义`);
      }
    } catch (err) {
      record('FAIL', 'package.json 可解析', `JSON 解析失败: ${err.message}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* 2. 素材引用检查                                                      */
/* ------------------------------------------------------------------ */

/** 递归收集待扫描的源码文件 */
function collectSourceFiles() {
  const files = [];
  const srcDir = path.join(ROOT, 'src');
  const indexHtml = path.join(ROOT, 'index.html');

  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!SOURCE_EXTS.has(ext)) continue;
        const st = safeStat(full);
        if (!st || st.size > 2 * 1024 * 1024) continue; // 跳过超大文件
        files.push(full);
      }
    }
  };

  if (isDir(srcDir)) walk(srcDir);
  if (isFile(indexHtml)) files.push(indexHtml);
  return files;
}

/** 从一行文本中提取 /assets/art/... 引用（含模板字符串片段） */
function extractAssetRefs(text) {
  const refs = [];
  // 仅允许 URL 路径常见 ASCII 字符，避免把中文说明/注释一并吞进路径
  // （不包含引号、反引号、尖括号、括号、逗号、分号、空白）
  const re = /\/assets\/art\/[A-Za-z0-9_\-./${}@~*]+/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let raw = m[0];
    // 去掉查询串 / 锚点 / 尾随标点
    raw = raw.replace(/[?].*$/, '');
    raw = raw.replace(/#.*$/, '');
    raw = raw.replace(/[.!?:]+$/, '');
    if (!raw || raw === ASSET_PREFIX) continue;
    // 记录匹配位置之后的文本，用于识别 `'/assets/art/ui/x-' + id` 这类拼接
    const tail = text.slice(m.index + m[0].length).trimStart();
    refs.push({ raw, tail });
  }
  return refs;
}

function hasKnownExt(p) {
  const base = path.posix.basename(p);
  const ext = path.posix.extname(base).toLowerCase();
  return Boolean(ext) && ALLOWED_ASSET_EXTS.includes(ext);
}

/**
 * 解析单个引用。
 * 返回 { kind: 'found'|'dynamic'|'missing', detail }
 */
function resolveAssetRef(ref, tail = '') {
  const publicRoot = path.join(ROOT, 'public');
  const artRoot = path.join(publicRoot, 'assets', 'art');
  const relToPublic = ref.replace(/^\/+/, '');
  const absRef = path.resolve(publicRoot, relToPublic);

  // 防止路径穿越出 public/
  if (absRef !== publicRoot && !absRef.startsWith(publicRoot + path.sep)) {
    return { kind: 'missing', detail: '路径越出 public/ 目录' };
  }

  // 通配符引用（如注释里的 /assets/art/horse/*.svg）：校验所在目录存在且至少有 1 个匹配文件
  if (ref.includes('*')) {
    const wildcardIdx = ref.indexOf('*');
    const slashBefore = ref.lastIndexOf('/', wildcardIdx);
    const dirPart = ref.slice(0, slashBefore + 1);
    const filePattern = ref.slice(slashBefore + 1);
    const dirAbs = path.resolve(publicRoot, dirPart.replace(/^\/+/, ''));
    if (dirAbs !== publicRoot && !dirAbs.startsWith(publicRoot + path.sep)) {
      return { kind: 'missing', detail: '通配符引用的目录越出 public/' };
    }
    if (!isDir(dirAbs)) {
      return { kind: 'missing', detail: `通配符引用所需目录不存在: ${rel(dirAbs)}/` };
    }
    const globRe = new RegExp('^' + filePattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
    let names = [];
    try { names = fs.readdirSync(dirAbs); } catch { names = []; }
    const matched = names.filter((n) => globRe.test(n));
    if (matched.length) {
      return { kind: 'dynamic', detail: `通配符引用，目录存在且匹配 ${matched.length} 个文件: ${rel(dirAbs)}/${filePattern}` };
    }
    return { kind: 'missing', detail: `通配符引用在 ${rel(dirAbs)}/ 下没有匹配文件: ${filePattern}` };
  }

  // 动态引用：模板字符串 ${...}、目录引用，或字符串拼接（如 '/assets/art/ui/panel-' + id）
  const isConcatPrefix = /^\+/.test(tail);
  const isDynamic = ref.includes('${') || ref.includes('$') || ref.endsWith('/') || isConcatPrefix;

  if (isDynamic) {
    // 取 $ 之前的静态部分，找它所在的目录
    const dollarIdx = ref.search(/\$/);
    let staticPart = ref.endsWith('/') ? ref : dollarIdx >= 0 ? ref.slice(0, dollarIdx) : ref;
    if (!staticPart.endsWith('/')) staticPart = staticPart.slice(0, staticPart.lastIndexOf('/') + 1);
    const dirAbs = path.resolve(publicRoot, staticPart.replace(/^\/+/, ''));
    if (dirAbs !== publicRoot && !dirAbs.startsWith(publicRoot + path.sep)) {
      return { kind: 'missing', detail: '动态引用的目录越出 public/' };
    }
    if (isDir(dirAbs)) {
      return { kind: 'dynamic', detail: `动态引用，目录存在: ${rel(dirAbs)}/` };
    }
    return { kind: 'missing', detail: `动态引用所需目录不存在: ${rel(dirAbs)}/` };
  }

  // 静态引用：先精确匹配（支持引用自带后缀，或引用本身是目录）
  const st = safeStat(absRef);
  if (st && st.isFile()) return { kind: 'found', detail: rel(absRef) };
  if (st && st.isDirectory()) {
    if (isDir(artRoot) || absRef.startsWith(artRoot + path.sep) || absRef === artRoot) {
      return { kind: 'dynamic', detail: `目录引用（运行时拼接文件名）: ${rel(absRef)}/` };
    }
  }

  // 没有后缀（或不是允许的后缀）时，依次尝试允许的后缀
  if (!hasKnownExt(ref)) {
    for (const ext of ALLOWED_ASSET_EXTS) {
      const candidate = absRef + ext;
      if (isFile(candidate)) return { kind: 'found', detail: `${rel(candidate)}（自动补全 ${ext}）` };
    }
  }

  // 目录存在、且引用以常见前缀分隔符结尾（如 'horse-' + id），视为运行时拼接的动态引用
  if (/[-_.]$/.test(ref) && isDir(path.dirname(absRef))) {
    return { kind: 'dynamic', detail: `前缀拼接引用，目录存在: ${rel(path.dirname(absRef))}/` };
  }

  return { kind: 'missing', detail: `在 public/ 下找不到 ${relToPublic} 或其可用后缀文件` };
}

function checkAssets() {
  const sourceFiles = collectSourceFiles();
  const byRef = new Map(); // ref -> Set<location>
  let scannedLines = 0;

  for (const file of sourceFiles) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      scannedLines++;
      const refs = extractAssetRefs(lines[i]);
      for (const { raw, tail } of refs) {
        if (!byRef.has(raw)) byRef.set(raw, { locs: new Set(), tails: new Set() });
        byRef.get(raw).locs.add(`${rel(file)}:${i + 1}`);
        byRef.get(raw).tails.add(tail);
      }
    }
  }

  if (byRef.size === 0) {
    record(
      'SKIP',
      '素材引用检查',
      `在 src/ 与 index.html 中尚未发现 ${ASSET_PREFIX} 引用（共扫描 ${sourceFiles.length} 个文件）。实现落地后此检查自动生效。`
    );
    return;
  }

  if (!isDir(path.join(ROOT, 'public', 'assets', 'art'))) {
    record('FAIL', '素材目录 public/assets/art', '目录不存在，但源码已引用 /assets/art/...');
  }

  const missing = [];
  const resolved = [];
  const dynamic = [];

  for (const [ref, info] of [...byRef.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const locs = [...info.locs];
    // 同一引用出现在多处时，只要有一处是拼接前缀就按动态引用处理
    const tails = [...info.tails];
    let r = resolveAssetRef(ref, tails[0]);
    if (r.kind === 'missing' && tails.length > 1) {
      for (const tail of tails.slice(1)) {
        const alt = resolveAssetRef(ref, tail);
        if (alt.kind !== 'missing') { r = alt; break; }
      }
    }
    if (r.kind === 'missing') {
      missing.push({ ref, locs, detail: r.detail });
    } else if (r.kind === 'dynamic') {
      dynamic.push({ ref, locs, detail: r.detail });
    } else {
      resolved.push({ ref, detail: r.detail });
    }
  }

  if (missing.length) {
    record('FAIL', `素材引用检查：${missing.length} 个引用找不到对应文件`, `共 ${byRef.size} 个引用（扫描 ${sourceFiles.length} 个文件）`);
    for (const item of missing) {
      const locText = item.locs.slice(0, 4).join(', ') + (item.locs.length > 4 ? ` 等 ${item.locs.length} 处` : '');
      record('FAIL', `  缺失素材 ${item.ref}`, `${item.detail}；引用位置: ${locText}`);
    }
  } else {
    record('PASS', `素材引用检查：${resolved.length + dynamic.length} 个引用均可解析`, `静态 ${resolved.length} 个，动态/目录 ${dynamic.length} 个（扫描 ${sourceFiles.length} 个文件、${scannedLines} 行）`);
  }

  for (const item of dynamic) {
    const locText = item.locs.slice(0, 3).join(', ') + (item.locs.length > 3 ? ` 等 ${item.locs.length} 处` : '');
    record('PASS', `  动态素材引用 ${item.ref}`, `${item.detail}；引用位置: ${locText}`);
  }
}

/* ------------------------------------------------------------------ */
/* 3. 构建产物检查                                                      */
/* ------------------------------------------------------------------ */
function checkDist() {
  const distIndex = path.join(ROOT, 'dist', 'index.html');
  if (!isFile(distIndex)) {
    record('SKIP', '构建产物 dist/index.html', '尚未构建（dist/index.html 不存在），运行 npm run build 后复查');
    return;
  }

  const st = safeStat(distIndex);
  const size = st ? st.size : 0;
  if (size < DIST_MIN_BYTES) {
    record('FAIL', '构建产物 dist/index.html', `体积异常（${size} 字节，< ${DIST_MIN_BYTES} 字节视为空产物）`);
    return;
  }

  let html = '';
  try {
    html = fs.readFileSync(distIndex, 'utf8');
  } catch (err) {
    record('FAIL', '构建产物 dist/index.html', `无法读取: ${err.message}`);
    return;
  }
  if (html.trim().length === 0) {
    record('FAIL', '构建产物 dist/index.html', '文件内容只有空白');
    return;
  }

  record('PASS', '构建产物 dist/index.html', `非空，体积 ${formatBytes(size)}`);
  if (size > DIST_MAX_WARN_BYTES) {
    record('WARN', '构建产物 dist/index.html 体积', `${formatBytes(size)} 超过提示阈值 ${formatBytes(DIST_MAX_WARN_BYTES)}，请确认是否内联了过多内容`);
  }

  // 检查它引用的本地脚本/样式是否存在（避免构建出 404 的空壳页面）
  const distDir = path.join(ROOT, 'dist');
  const refRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  const refs = new Set();
  let m;
  while ((m = refRe.exec(html)) !== null) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('//')) continue;
    if (raw.includes('${')) continue;
    refs.add(raw);
  }

  if (refs.size === 0) {
    record('SKIP', 'dist/index.html 本地资源引用', '未发现外链脚本/样式（可能全部内联）');
    return;
  }

  const missing = [];
  const checked = [];
  for (const raw of refs) {
    const clean = raw.split('?')[0].split('#')[0];
    if (!clean) continue;
    const ext = path.extname(clean).toLowerCase();
    if (ext && !DIST_SCRIPT_EXTS.has(ext)) continue; // 忽略页面链接等
    const abs = path.resolve(distDir, clean.replace(/^\.?\//, ''));
    if (abs !== distDir && !abs.startsWith(distDir + path.sep)) continue;
    if (isFile(abs)) checked.push(rel(abs));
    else missing.push(raw);
  }

  if (missing.length) {
    record('FAIL', 'dist/index.html 本地资源引用', `缺失 ${missing.length} 个: ${missing.join(', ')}`);
  } else if (checked.length) {
    record('PASS', 'dist/index.html 本地资源引用', `${checked.length} 个本地资源均存在`);
  }
}

/* ------------------------------------------------------------------ */
/* 汇总与输出                                                           */
/* ------------------------------------------------------------------ */
function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function printReport() {
  const counts = { PASS: 0, FAIL: 0, SKIP: 0, WARN: 0 };
  for (const r of results) counts[r.status]++;

  console.log('');
  console.log(`${c.cyan}风铃马场 Windbell Ranch · M0 冒烟检查${c.reset}`);
  console.log(`${c.dim}项目根目录: ${ROOT}${c.reset}`);
  console.log('─'.repeat(60));

  const tag = {
    PASS: `${c.green}[PASS]${c.reset}`,
    FAIL: `${c.red}[FAIL]${c.reset}`,
    SKIP: `${c.yellow}[SKIP]${c.reset}`,
    WARN: `${c.yellow}[WARN]${c.reset}`,
  };

  for (const r of results) {
    const line = `${tag[r.status]} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`;
    if (r.status === 'FAIL') console.log(`${c.red}${line}${c.reset}`);
    else console.log(line);
  }

  console.log('─'.repeat(60));
  console.log(
    `汇总: ${c.green}PASS ${counts.PASS}${c.reset} · ` +
    `${counts.FAIL ? c.red : ''}FAIL ${counts.FAIL}${c.reset} · ` +
    `${counts.SKIP ? c.yellow : ''}SKIP ${counts.SKIP}${c.reset} · ` +
    `${counts.WARN ? c.yellow : ''}WARN ${counts.WARN}${c.reset}`
  );
  if (counts.FAIL > 0) {
    console.log(`${c.red}结果: FAIL${c.reset} —— 存在 ${counts.FAIL} 项未通过，请查看上方 [FAIL] 条目。`);
  } else {
    console.log(`${c.green}结果: PASS${c.reset} —— 冒烟检查通过${counts.SKIP ? '（含跳过项，见上方 [SKIP] 说明）' : ''}。`);
  }
  console.log('');
  return counts;
}

function main() {
  if (!isDir(ROOT)) {
    console.error(`项目根目录不存在: ${ROOT}`);
    process.exit(2);
  }
  if (!isDir(path.join(ROOT, 'qa'))) {
    // 允许对任意目录运行（便于自测），这里不视为错误
  }
  console.log(`${c.dim}正在检查 ${ROOT} ...${c.reset}`);
  checkKeyFiles();
  checkAssets();
  checkDist();
  const counts = printReport();
  process.exitCode = counts.FAIL > 0 ? 1 : 0;
}

try {
  main();
} catch (err) {
  console.error(`冒烟脚本自身异常: ${err && err.stack ? err.stack : err}`);
  process.exitCode = 2;
}
