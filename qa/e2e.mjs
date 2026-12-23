#!/usr/bin/env node
/**
 * 《风铃马场 Windbell Ranch》E2E 验收脚本（零依赖）
 * ------------------------------------------------------------
 * 运行：node qa/e2e.mjs
 * 依赖：系统 Chrome（可用 CHROME_PATH 覆盖）+ 本机 Vite 预览服务 + Node 22 内置 WebSocket/fetch。
 *
 * 流程：构建产物 -> vite preview -> 无头 Chrome -> CDP 驱动真实 UI 点击/拖动 -> 断言 + 截图。
 * 截图输出：qa/e2e-shots/
 * 运行结果：qa/e2e-last-run.json
 * 退出码：0 全部 PASS；1 存在 FAIL；2 环境/启动失败。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const SHOTS_DIR = path.join(SCRIPT_DIR, 'e2e-shots');
const RESULT_JSON = path.join(SCRIPT_DIR, 'e2e-last-run.json');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function log(msg) { console.log(msg); }

/* ============================================================
 * 测试结果收集
 * ============================================================ */
const results = [];
let currentSection = '';
function section(name) { currentSection = name; log(`\n━━━ ${name} ━━━`); }
function record(status, id, name, detail = '') {
  results.push({ section: currentSection, id, name, status, detail, at: nowIso() });
  const tag = status === 'PASS' ? '[PASS]' : status === 'FAIL' ? '[FAIL]' : '[SKIP]';
  log(`${tag} ${id ? id + ' ' : ''}${name}${detail ? ' — ' + detail : ''}`);
}
async function check(id, name, fn, screenshot) {
  try {
    const detail = (await fn()) || '';
    record('PASS', id, name, typeof detail === 'string' ? detail : JSON.stringify(detail));
    if (screenshot) await shot(screenshot);
    return true;
  } catch (err) {
    record('FAIL', id, name, err && err.message ? err.message : String(err));
    if (screenshot) { try { await shot(screenshot); } catch { /* ignore */ } }
    return false;
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function assertEq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg || 'assertEq failed'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function approx(actual, expected, tol, msg) {
  if (!(Math.abs(actual - expected) <= tol)) throw new Error(`${msg || 'approx failed'}: expected ${expected}±${tol}, got ${actual}`);
}

/* ============================================================
 * 截图
 * ============================================================ */
let cdp = null;
async function shot(name) {
  if (!cdnReady()) return;
  const res = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const file = path.join(SHOTS_DIR, name.endsWith('.png') ? name : `${name}.png`);
  fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
  return file;
}
function cdnReady() { return Boolean(cdp && cdp.connected); }

/* ============================================================
 * CDP 客户端
 * ============================================================ */
class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.connected = false;
  }
  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const t = setTimeout(() => reject(new Error('WebSocket connect timeout')), 15000);
      ws.addEventListener('open', () => { clearTimeout(t); this.connected = true; resolve(); }, { once: true });
      ws.addEventListener('error', (e) => { clearTimeout(t); reject(new Error('WebSocket error: ' + (e.message || 'connect failed'))); }, { once: true });
      ws.addEventListener('message', (ev) => this._onMessage(ev));
      ws.addEventListener('close', () => { this.connected = false; });
    });
  }
  _onMessage(ev) {
    let msg;
    try {
      const raw = typeof ev.data === 'string' ? ev.data : Buffer.isBuffer(ev.data) ? ev.data.toString('utf8') : String(ev.data);
      msg = JSON.parse(raw);
    } catch { return; }
    if (msg.id) {
      const p = this.pending.get(msg.id);
      if (p) {
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
        else p.resolve(msg.result);
      }
      return;
    }
    if (msg.method) {
      const hs = this.handlers.get(msg.method);
      if (hs) for (const h of hs) { try { h(msg.params); } catch { /* ignore handler error */ } }
    }
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params = {}) {
    if (!this.ws) return Promise.reject(new Error('WS not open'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 20000);
    });
  }
  close() { try { this.ws && this.ws.close(); } catch { /* ignore */ } }
}

/* ============================================================
 * 页面辅助
 * ============================================================ */
let BASE_URL = '';
let previewProc = null;
let chromeProc = null;
let chromeTmpDir = '';

const consoleErrors = [];
const consoleWarnings = [];
const exceptions = [];
const httpErrors = [];
const networkFailures = [];
const requests = [];
const responseStatus = new Map(); // url -> status

function attachObservers() {
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') {
      consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    } else if (p.type === 'warning') {
      consoleWarnings.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    }
  });
  cdp.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails;
    exceptions.push(d?.exception?.description || d?.text || 'unknown exception');
  });
  cdp.on('Log.entryAdded', (p) => {
    const e = p.entry;
    if (!e) return;
    if (e.level === 'error') consoleErrors.push(`[log] ${e.text}${e.url ? ' ' + e.url : ''}`);
    else if (e.level === 'warning') consoleWarnings.push(`[log] ${e.text}`);
  });
  cdp.on('Network.requestWillBeSent', (p) => {
    if (p.request?.url) requests.push(p.request.url);
  });
  cdp.on('Network.responseReceived', (p) => {
    const { url, status } = p.response || {};
    if (!url) return;
    responseStatus.set(url, status);
    if (typeof status === 'number' && status >= 400) httpErrors.push(`${status} ${url}`);
  });
  cdp.on('Network.loadingFailed', (p) => {
    if (p.canceled) return;
    if (p.errorText === 'net::ERR_ABORTED') return;
    networkFailures.push(`${p.errorText || 'failed'} type=${p.type || '?'} reqId=${p.requestId}`);
  });
}

async function evalJs(expression, opts = {}) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: opts.awaitPromise !== false,
    returnByValue: true,
    userGesture: true,
    ...(opts.timeout ? {} : {}),
  });
  if (res.exceptionDetails) {
    const d = res.exceptionDetails;
    throw new Error(`eval exception: ${d.exception?.description || d.text || 'unknown'}`);
  }
  return res.result ? res.result.value : undefined;
}

async function waitFor(desc, fn, timeout = 8000, interval = 100) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await sleep(interval);
  }
  throw new Error(`等待超时 (${timeout}ms): ${desc}${lastErr ? ' / ' + lastErr.message : ''}`);
}

async function waitBooted(timeout = 15000) {
  await waitFor('HUD 加载完成', async () => {
    return await evalJs(`(() => {
      const app = window.__windbell;
      const hud = document.getElementById('hud');
      const loading = document.getElementById('loading-screen');
      if (!app || !hud) return false;
      if (hud.classList.contains('is-loading')) return false;
      if (loading && getComputedStyle(loading).display !== 'none' && !loading.classList.contains('done')) return false;
      return true;
    })()`);
  }, timeout, 120);
  await sleep(850); // 等引导/提示条定时器
}

async function navigate(url) {
  const loaded = new Promise((resolve) => {
    const handler = () => resolve();
    cdp.on('Page.loadEventFired', handler);
  });
  await cdp.send('Page.navigate', { url });
  await Promise.race([loaded, sleep(15000)]);
  await waitBooted();
}

async function reloadPage() {
  const loaded = new Promise((resolve) => {
    const handler = () => resolve();
    cdp.on('Page.loadEventFired', handler);
  });
  await cdp.send('Page.reload', { ignoreCache: true });
  await Promise.race([loaded, sleep(15000)]);
  await waitBooted();
}

async function getState() {
  return await evalJs('JSON.parse(JSON.stringify(window.__windbell.ctrl.state))');
}
async function getMeta() {
  return await evalJs('JSON.parse(JSON.stringify(window.__windbell.ctrl.meta))');
}
async function getSelId() {
  return await evalJs('window.__windbell.ctrl.selectedId()');
}
async function getSaveJson() {
  const raw = await evalJs(`localStorage.getItem('windbell_ranch_save')`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return { __parseError: true, raw }; }
}
async function getHorse(id) {
  const st = await getState();
  return st.horses.find((h) => h.id === id) || null;
}
async function getSelectedHorse() {
  const st = await getState();
  const id = await getSelId();
  return st.horses.find((h) => h.id === id) || st.horses[0];
}
async function refreshUi() {
  await evalJs(`(() => {
    const app = window.__windbell;
    if (typeof app.refresh === 'function') { app.refresh(); return 'refresh'; }
    app.openPanel('goals'); app.closePanel(); return 'panel-refresh';
  })()`);
  await sleep(120);
}
async function persistState() {
  await evalJs('window.__windbell.ctrl.persist()');
}
async function injectModify(fnBody) {
  await evalJs(`(() => { const app = window.__windbell; const state = app.ctrl.state; const meta = app.ctrl.meta; ${fnBody}; app.ctrl.persist(); return true; })()`);
  await refreshUi();
}

async function rectOf(sel) {
  return await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    if (el.closest('.modal-body')) el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const topEl = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      x: r.x, y: r.y, w: r.width, h: r.height,
      cx: r.x + r.width / 2, cy: r.y + r.height / 2,
      right: r.right, bottom: r.bottom,
      visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 1 && r.height > 1,
      disabled: Boolean(el.disabled),
      topTag: topEl ? (topEl.id ? '#' + topEl.id : topEl.tagName.toLowerCase() + (topEl.className && typeof topEl.className === 'string' ? '.' + topEl.className.split(/\\s+/).slice(0, 2).join('.') : '')) : null,
      topIsSelfOrChild: Boolean(topEl && (topEl === el || el.contains(topEl) || topEl.contains(el))),
      inViewport: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
      text: (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 120),
    };
  })()`);
}

async function mouseClick(x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await sleep(30);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(45);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(170);
}

async function clickSel(sel, opts = {}) {
  const r = await rectOf(sel);
  if (!r) throw new Error(`找不到元素: ${sel}`);
  if (!r.visible) throw new Error(`元素不可见: ${sel}`);
  if (r.disabled && !opts.force) throw new Error(`元素被禁用: ${sel}`);
  if (!r.inViewport) throw new Error(`元素不在视口内: ${sel} (${r.x},${r.y},${r.w}x${r.h})`);
  if (!r.topIsSelfOrChild && !opts.allowCovered) {
    throw new Error(`点击目标被遮挡: ${sel} 中心命中 ${r.topTag}`);
  }
  await mouseClick(r.cx, r.cy);
  if (opts.wait) await sleep(opts.wait);
  return r;
}

async function pressEscape() {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
}

async function modalState() {
  return await evalJs(`(() => {
    const root = document.getElementById('modal-root');
    if (!root) return { exists: false };
    const hidden = root.classList.contains('hidden');
    const title = root.querySelector('.modal-head h2')?.textContent?.trim() || '';
    const body = root.querySelector('.modal-body')?.innerText?.trim() || '';
    const foot = root.querySelector('.modal-foot')?.innerText?.trim() || '';
    const buttons = Array.from(root.querySelectorAll('button')).map((b) => ({ text: (b.innerText || '').trim(), disabled: !!b.disabled, sel: b.dataset.close !== undefined ? 'data-close' : b.dataset.confirm !== undefined ? 'data-confirm' : b.dataset.guideSkip !== undefined ? 'data-guide-skip' : b.dataset.buy ? 'data-buy=' + b.dataset.buy : b.dataset.upgrade ? 'data-upgrade=' + b.dataset.upgrade : b.dataset.hire ? 'data-hire=' + b.dataset.hire : b.dataset.train ? 'data-train=' + b.dataset.train : b.dataset.enter ? 'data-enter=' + b.dataset.enter : b.dataset.breedConfirm !== undefined ? 'data-breed-confirm' : '', hidden: getComputedStyle(b).display === 'none' }));
    return { exists: true, hidden, title, body, foot, buttons };
  })()`);
}

async function closeModalByButton() {
  // 优先点击弹窗底部/右上角 data-close 可见按钮
  const r = await evalJs(`(() => {
    const root = document.getElementById('modal-root');
    if (!root || root.classList.contains('hidden')) return 'none';
    const btns = Array.from(root.querySelectorAll('[data-close]')).filter((b) => b.offsetParent !== null && !b.disabled);
    const bt = btns[btns.length - 1];
    if (!bt) return 'none';
    const r = bt.getBoundingClientRect();
    return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  })()`);
  if (r === 'none') throw new Error('找不到可关闭弹窗的按钮');
  await mouseClick(r.cx, r.cy);
  await waitFor('弹窗关闭', async () => await evalJs(`document.getElementById('modal-root').classList.contains('hidden')`), 3000);
}

async function ensureMainScreen() {
  for (let i = 0; i < 5; i++) {
    const st = await evalJs(`(() => ({ modalHidden: document.getElementById('modal-root').classList.contains('hidden'), grooming: document.body.classList.contains('grooming'), modalTitle: document.querySelector('#modal-root .modal-head h2')?.textContent?.trim() || '' }))()`);
    if (st.modalHidden && !st.grooming) return;
    if (st.grooming) {
      await pressEscape();
      await sleep(220);
      continue;
    }
    const r = await evalJs(`(() => {
      const root = document.getElementById('modal-root');
      if (!root || root.classList.contains('hidden')) return null;
      const btns = Array.from(root.querySelectorAll('[data-close], .modal-close')).filter((b) => b.offsetParent !== null && !b.disabled);
      if (!btns.length) return null;
      const b = btns[btns.length - 1];
      const rc = b.getBoundingClientRect();
      return { cx: rc.x + rc.width / 2, cy: rc.y + rc.height / 2 };
    })()`);
    if (r && r.cx) await mouseClick(r.cx, r.cy);
    else await pressEscape();
    await sleep(260);
  }
  const ok = await evalJs(`document.getElementById('modal-root').classList.contains('hidden') && !document.body.classList.contains('grooming')`);
  if (!ok) throw new Error('无法回到主界面（弹窗或刷毛模式未关闭）');
}

async function openMenu(action) {
  await ensureMainScreen();
  await clickSel(`.menu-btn[data-action="${action}"]`);
  await sleep(200);
}

async function selectHorseByName(name) {
  const st = await getState();
  const target = st.horses.find((h) => h.name === name);
  if (!target) throw new Error(`找不到马匹: ${name}`);
  await ensureMainScreen();
  if ((await getSelId()) === target.id) return target.id;
  await clickSel('#horse-title-btn');
  await waitFor('马匹名册弹窗', async () => { const m = await modalState(); return !m.hidden && (m.title.includes('名册') || m.body.includes('马场共有')); }, 3000);
  await clickSel(`[data-pick="${target.id}"]`);
  await waitFor(`选中 ${name}`, async () => (await getSelId()) === target.id, 3000);
  await waitFor('名册关闭', async () => (await modalState()).hidden, 2500);
  return target.id;
}

function round1(v) { return Math.round(v * 10) / 10; }
function simRestDay(h0) {
  const clamp100 = (v) => Math.max(0, Math.min(100, v));
  const s = { ...h0.stats };
  const hourStep = () => {
    const moodLoss = 0.28 * 0.9 + (s.cleanliness < 25 ? 0.15 : 0);
    let healthDelta = 0;
    if (s.health < 100 && s.cleanliness >= 30 && s.hoof >= 25 && s.mood >= 30) healthDelta += 0.1;
    if (s.cleanliness < 20) healthDelta -= 0.15;
    if (s.hoof < 20) healthDelta -= 0.15;
    if (s.mood < 15) healthDelta -= 0.1;
    s.cleanliness = round1(clamp100(s.cleanliness - 0.45));
    s.hoof = round1(clamp100(s.hoof - 0.3));
    s.mood = round1(clamp100(s.mood - moodLoss));
    s.health = round1(clamp100(s.health + healthDelta));
  };
  // 从 hour=8 休息到次日 06:00：先 16 次小时衰减 -> 跨日结算（马工 +14/+12/+5/+2，兽医 +1）-> 再 6 次小时衰减
  for (let i = 0; i < 16; i++) hourStep();
  s.cleanliness = round1(clamp100(s.cleanliness + 14));
  s.hoof = round1(clamp100(s.hoof + 12));
  s.mood = round1(clamp100(s.mood + 5));
  s.health = round1(clamp100(s.health + 2 + 1));
  for (let i = 0; i < 6; i++) hourStep();
  return s;
}

async function selectValue(sel, value) {
  await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) throw new Error('select not found: ' + ${JSON.stringify(sel)});
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(220);
}

async function setViewport(width, height) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(350);
}

/* ============================================================
 * 服务与浏览器生命周期
 * ============================================================ */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

async function startPreview(port) {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) throw new Error('找不到 vite: ' + viteBin);
  previewProc = spawn(process.execPath, [viteBin, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let out = '';
  previewProc.stdout.on('data', (d) => { out += d.toString(); });
  previewProc.stderr.on('data', (d) => { out += d.toString(); });
  const start = Date.now();
  while (Date.now() - start < 20000) {
    if (previewProc.exitCode !== null) throw new Error('vite preview 提前退出: ' + out.slice(-1000));
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return;
    } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error('vite preview 启动超时: ' + out.slice(-1000));
}

async function launchChrome() {
  if (!fs.existsSync(CHROME)) throw new Error('找不到 Chrome: ' + CHROME);
  chromeTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'windbell-e2e-'));
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${chromeTmpDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-translate',
    '--mute-audio',
    '--window-size=1440,900',
    '--remote-allow-origins=*',
    'about:blank',
  ];
  chromeProc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let errBuf = '';
  const debugWs = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Chrome 启动超时（无 DevTools 地址）: ' + errBuf.slice(-500))), 20000);
    const onData = (d) => {
      errBuf += d.toString();
      const m = errBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    };
    chromeProc.stderr.on('data', onData);
    chromeProc.stdout.on('data', onData);
    chromeProc.on('exit', (code) => { clearTimeout(t); reject(new Error(`Chrome 提前退出 code=${code}: ${errBuf.slice(-500)}`)); });
  });
  const port = new URL(debugWs).port;
  const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = await listRes.json();
  const page = targets.find((t) => t.type === 'page') || targets[0];
  if (!page || !page.webSocketDebuggerUrl) throw new Error('找不到 Chrome 页面 target');
  cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.connect();
  cdp.connected = true;
  cdp.on('Page.loadEventFired', () => {});
  attachObservers();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
}

function cleanupProcesses() {
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  if (chromeProc && chromeProc.pid) {
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(chromeProc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        chromeProc.kill('SIGKILL');
      }
    } catch { /* ignore */ }
  }
  if (previewProc && previewProc.pid) {
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(previewProc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        previewProc.kill('SIGKILL');
      }
    } catch { /* ignore */ }
  }
  try { if (chromeTmpDir && fs.existsSync(chromeTmpDir)) fs.rmSync(chromeTmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

/* ============================================================
 * 小工具
 * ============================================================ */
function rectIntersects(a, b) {
  if (!a || !b) return false;
  return a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
}

async function sceneHorseInfo() {
  return await evalJs(`(() => {
    const app = window.__windbell;
    const hv = app && app.scene && app.scene.horse;
    const img = hv && hv.image;
    return {
      exists: !!hv,
      name: hv ? hv.name : null,
      coatKey: hv ? hv.coatKey : null,
      isFoal: hv ? !!hv.isFoal : null,
      hasImage: !!img,
      isImg: typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement,
      src: img && img.src ? img.src : null,
      complete: img ? !!img.complete : false,
      naturalWidth: img ? img.naturalWidth : 0,
      imageCount: app && app.scene ? (app.scene.horse ? 1 : 0) : 0,
    };
  })()`);
}

async function waitSceneSvg(expectedFragment, timeout = 5000) {
  return await waitFor(`场景加载 SVG ${expectedFragment}`, async () => {
    const info = await sceneHorseInfo();
    return info.hasImage && info.src && info.src.includes(expectedFragment) && info.naturalWidth > 0 ? info : false;
  }, timeout, 120);
}

/* ============================================================
 * 主流程
 * ============================================================ */
async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const startedAt = nowIso();
  const port = await getFreePort();
  BASE_URL = `http://127.0.0.1:${port}/`;
  log(`环境: Node ${process.version} · Chrome: ${CHROME} · Preview: ${BASE_URL}`);
  log(`开始时间: ${startedAt}`);

  await startPreview(port);
  await launchChrome();

  // 清理 localStorage，重新加载
  await navigate(BASE_URL);
  await evalJs('localStorage.clear()');
  await reloadPage();
  await sleep(900);

  /* --------------------------------------------------------
   * 0. 首屏 / 引导 / 布局
   * -------------------------------------------------------- */
  section('一、首屏加载与新手引导');
  await check('BOOT-01', '首屏加载：无 console error / 无 404 / 无外链请求', async () => {
    assertEq(exceptions.length, 0, '未捕获异常数');
    assertEq(consoleErrors.length, 0, 'console error 数: ' + consoleErrors.join(' | '));
    assertEq(httpErrors.length, 0, 'HTTP >=400: ' + httpErrors.join(' | '));
    const ext = [...new Set(requests)].filter((u) => /^https?:\/\//.test(u) && !u.startsWith(BASE_URL) && !u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost'));
    assertEq(ext.length, 0, '外部请求: ' + ext.join(', '));
    return `请求 ${requests.length} 个，全部本地；console error 0；异常 0`;
  }, '01-home-start.png');

  await check('BOOT-02', '主界面初始状态：晚霞 / 1200 金币 / 第 1 天 08:00 / 7 项属性 / 10 个菜单', async () => {
    const dom = await evalJs(`(() => ({
      money: document.getElementById('money-num')?.textContent?.trim(),
      day: document.getElementById('day-num')?.textContent?.trim(),
      hour: document.getElementById('hour-num')?.textContent?.trim(),
      horseName: document.getElementById('horse-name')?.textContent?.trim(),
      statsName: document.getElementById('stats-name')?.textContent?.trim(),
      statRows: Array.from(document.querySelectorAll('#stats-list .stat-row')).map((r) => ({ key: r.dataset.stat, val: r.querySelector('.stat-val')?.textContent?.trim(), w: r.querySelector('.stat-fill')?.style.width })),
      menuBtns: Array.from(document.querySelectorAll('#action-menu .menu-btn')).map((b) => b.dataset.action),
      canvasVisible: (() => { const c = document.getElementById('scene'); const r = c.getBoundingClientRect(); return r.width > 100 && r.height > 100; })(),
    }))()`);
    const st = await getState();
    assertEq(dom.money, '1200', '金币');
    assertEq(dom.day, '1', '天数');
    assertEq(dom.hour, '08:00', '时间');
    assertEq(dom.horseName, '晚霞', '马名');
    assertEq(dom.statsName, '晚霞', '状态面板马名');
    assertEq(dom.statRows.length, 7, '属性条数量');
    assertEq(dom.statRows.map((r) => r.key).join(','), 'health,cleanliness,hoof,mood,muscle,courage,stamina', '7 项属性顺序');
    assertEq(dom.menuBtns.length, 10, '菜单按钮数量');
    assertEq(dom.menuBtns.join(','), 'feed,groom,hoof,medical,train,compete,breed,shop,staff,library', '菜单项');
    assert(dom.canvasVisible, 'Canvas 不可见');
    assertEq(st.horses.length, 1, '初始马匹数量');
    assertEq(st.horses[0].name, '晚霞', '初始马名');
    assertEq(st.horses[0].sex, 'mare', '初始马性别');
    assertEq(st.horses[0].ageDays, 900, '晚霞 ageDays');
    assertEq(st.horses[0].careToday.feed, 0, '初始喂食计数');
    assert(Array.isArray(st.horses[0].traits) && st.horses[0].traits.includes('gentle'), '晚霞缺少 gentle 性格');
    return `DOM: 1200 金币 / 第1天 08:00 / 晚霞 / ${dom.statRows.length} 属性 / ${dom.menuBtns.length} 菜单`;
  });

  await check('GUIDE-01', '新手引导可见，可跳过并记录 guideSeen', async () => {
    const modal = await modalState();
    assert(modal.exists && !modal.hidden, '引导弹窗未显示');
    assert(modal.title.includes('欢迎来到风铃马场'), `引导标题不符: ${modal.title}`);
    assert(modal.body.includes('照料') && modal.body.includes('训练') && modal.body.includes('比赛') && modal.body.includes('繁育'), '引导未覆盖核心循环');
    const skip = await rectOf('[data-guide-skip]');
    assert(skip && skip.visible, '跳过引导按钮不可见');
    return `标题「${modal.title}」，含 5 步引导与目标清单`;
  }, '02-guide.png');

  await check('GUIDE-02', '点击“跳过引导”后弹窗关闭，guideSeen 落盘', async () => {
    await clickSel('[data-guide-skip]');
    await waitFor('引导关闭', async () => (await modalState()).hidden, 3000);
    const meta = await getMeta();
    assertEq(meta.guideSeen, true, 'guideSeen');
    const save = await getSaveJson();
    assert(save && save.ui && save.ui.guideSeen === true, '存档 ui.guideSeen 未持久化');
    return '弹窗关闭，ui.guideSeen=true 已保存';
  }, '03-home-after-guide.png');

  await check('LAYOUT-01', '已知嫌疑点：左下角“已自动保存”与“重新开始”按钮不重叠（1440×900）', async () => {
    const lay = await evalJs(`(() => {
      const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom, display: cs.display, visibility: cs.visibility, text: (el.innerText || el.textContent || '').trim(), fontSize: cs.fontSize }; };
      const saveLabel = r('#save-label'); const saveBtn = r('#btn-save'); const restart = r('#btn-restart');
      const isOverlap = (a, b) => !!(a && b && a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5);
      const center = restart ? document.elementFromPoint(restart.x + restart.w / 2, restart.y + restart.h / 2) : null;
      return { saveLabel, saveBtn, restart, overlapLabelRestart: isOverlap(saveLabel, restart), overlapSaveRestart: isOverlap(saveBtn, restart), restartTopTag: center ? (center.id || center.tagName) : null, vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight };
    })()`);
    assert(lay.saveLabel && lay.restart, '缺少存档状态或重新开始元素');
    assert(!lay.overlapLabelRestart, `“已自动保存”文字与“重新开始”按钮重叠: label=${JSON.stringify(lay.saveLabel)} restart=${JSON.stringify(lay.restart)}`);
    assert(!lay.overlapSaveRestart, `保存按钮与“重新开始”按钮重叠`);
    assert(lay.restartTopTag === 'btn-restart' || lay.restartTopTag === 'SPAN', `重新开始按钮中心被遮挡: ${lay.restartTopTag}`);
    assert(lay.scrollW <= lay.vw + 1, `出现横向滚动: ${lay.scrollW} > ${lay.vw}`);
    return `save-label x=${lay.saveLabel.x.toFixed(1)}..${lay.saveLabel.right.toFixed(1)}, y=${lay.saveLabel.y.toFixed(1)}..${lay.saveLabel.bottom.toFixed(1)}；btn-restart x=${lay.restart.x.toFixed(1)}..${lay.restart.right.toFixed(1)}；无重叠、无横向滚动`;
  });

  await check('LAYOUT-02', '1280×800 与 1920×1080 下布局不重叠、按钮在视口内', async () => {
    const out = [];
    for (const [w, h, name] of [[1280, 800, '04-home-1280.png'], [1920, 1080, '05-home-1920.png']]) {
      await setViewport(w, h);
      const lay = await evalJs(`(() => {
        const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
        const isOverlap = (a, b) => !!(a && b && a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5);
        const sl = r('#save-label'), sb = r('#btn-save'), rs = r('#btn-restart'), m = r('#action-menu'), bb = r('#bottom-bar');
        return { sl, sb, rs, m, bb, ov: isOverlap(sb, rs), ovLR: isOverlap(sl, rs), inVp: sb && rs && sb.x >= 0 && rs.right <= innerWidth + 0.5 && rs.bottom <= innerHeight + 0.5, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
      })()`);
      assert(!lay.ov && !lay.ovLR, `${w}×${h}: 存档/重新开始按钮重叠`);
      assert(lay.inVp, `${w}×${h}: 系统按钮超出视口`);
      assert(lay.scrollW <= lay.vw + 1, `${w}×${h}: 横向滚动 ${lay.scrollW}`);
      await shot(name);
      out.push(`${w}×${h}: OK`);
    }
    await setViewport(1440, 900);
    return out.join('；');
  });

  /* --------------------------------------------------------
   * 二、照料
   * -------------------------------------------------------- */
  section('二、照料：喂食 / 清蹄 / 移动端拖动刷毛 / 医疗');

  await check('CARE-01', '喂食两次：扣 10 金币，第 1 次全额、第 2 次减半，第 3 次按钮禁用', async () => {
    const before = await getState();
    const h0 = before.horses[0];
    assertEq(before.money, 1200, '初始金钱');
    await clickSel('.menu-btn[data-action="feed"]');
    await waitFor('喂食后 money=1195', async () => (await getState()).money === 1195, 3000);
    const h1 = await getSelectedHorse();
    assertEq(h1.careToday.feed, 1, '喂食计数');
    approx(h1.stats.mood, Math.min(100, h0.stats.mood + 10), 0.11, '第 1 次喂食 mood');
    approx(h1.stats.health, Math.min(100, h0.stats.health + 4), 0.11, '第 1 次喂食 health');

    await clickSel('.menu-btn[data-action="feed"]');
    await waitFor('第二次喂食后 money=1190', async () => (await getState()).money === 1190, 3000);
    const h2 = await getSelectedHorse();
    assertEq(h2.careToday.feed, 2, '喂食计数=2');
    approx(h2.stats.mood, Math.min(100, h1.stats.mood + 5), 0.11, '第 2 次喂食 mood(+5)');
    approx(h2.stats.health, Math.min(100, h1.stats.health + 2), 0.11, '第 2 次喂食 health(+2)');
    const feedUi = await evalJs(`(() => { const b = document.querySelector('.menu-btn[data-action="feed"]'); return { disabled: b.disabled, title: b.title }; })()`);
    assert(feedUi.disabled, '喂食 2 次后按钮未禁用');
    assert(feedUi.title.includes('吃饱'), '喂食禁用原因未提示: ' + feedUi.title);
    return `1200→1190；mood ${h0.stats.mood}→${h1.stats.mood}→${h2.stats.mood}，health ${h0.stats.health}→${h1.stats.health}→${h2.stats.health}`;
  });

  await check('CARE-02', '清蹄：免费、蹄部 +38、心情 +3（首次数值）', async () => {
    const before = await getSelectedHorse();
    const moneyBefore = (await getState()).money;
    await clickSel('.menu-btn[data-action="hoof"]');
    await waitFor('清蹄计数=1', async () => (await getSelectedHorse()).careToday.hoof === 1, 3000);
    const after = await getSelectedHorse();
    const moneyAfter = (await getState()).money;
    assertEq(moneyAfter, moneyBefore, '清蹄不应扣费');
    approx(after.stats.hoof, Math.min(100, before.stats.hoof + 38), 0.11, '清蹄 hoof +38');
    approx(after.stats.mood, Math.min(100, before.stats.mood + 3), 0.11, '清蹄 mood +3');
    return `hoof ${before.stats.hoof}→${after.stats.hoof}，mood ${before.stats.mood}→${after.stats.mood}，金币不变 ${moneyAfter}`;
  });

  await check('TIME-01', '“下一时段”推进 1 小时：08:00→09:00，日期不变，属性按小时衰减', async () => {
    const before = await getState();
    const h0 = before.horses[0];
    await clickSel('#btn-next-hour');
    await waitFor('hour=9', async () => (await getState()).hour === 9, 3000);
    const after = await getState();
    const h1 = after.horses[0];
    assertEq(after.day, 1, 'day 应保持 1');
    const hourText = await evalJs(`document.getElementById('hour-num').textContent.trim()`);
    assertEq(hourText, '09:00', 'HUD 时间');
    approx(h1.stats.cleanliness, Math.max(0, h0.stats.cleanliness - 0.45), 0.11, '洁净每小时 -0.45');
    approx(h1.stats.hoof, Math.max(0, h0.stats.hoof - 0.3), 0.11, '蹄部每小时 -0.3');
    approx(h1.stats.mood, Math.max(0, h0.stats.mood - 0.28 * 0.9), 0.12, '心情每小时 -0.28×0.9(gentle)');
    assertEq(after.money, before.money, '推进 1 小时不应改变金钱');
    return `08:00→09:00；clean ${h0.stats.cleanliness}→${h1.stats.cleanliness}, hoof ${h0.stats.hoof}→${h1.stats.hoof}, mood ${h0.stats.mood}→${h1.stats.mood}`;
  });

  await check('TIME-02', '“休息到清晨”跨日结算：日期+1、维护费 18、日结算弹窗、状态与计数重置', async () => {
    const before = await getState();
    const h0 = before.horses[0];
    assertEq(before.money, 1190, '休息前金币');
    await clickSel('#btn-rest');
    await waitFor('跨日弹窗出现', async () => {
      const m = await modalState();
      return m.exists && !m.hidden && (m.title.includes('第 2 天') || m.body.includes('日结算'));
    }, 4000);
    const after = await getState();
    const h1 = after.horses[0];
    assertEq(after.day, 2, 'day');
    assertEq(after.hour, 6, 'hour（清晨 6 点）');
    assertEq(after.money, 1190 - 18, '跨日应扣维护费 18（1 马：12+6）');
    assertEq(h1.ageDays, h0.ageDays + 1, 'ageDays +1');
    assertEq(h1.careToday.feed, 0, '跨日喂食次数重置');
    assertEq(h1.trainedToday, 0, '跨日训练次数重置');
    const modal = await modalState();
    assert(modal.body.includes('每日维护明细') && modal.body.includes('马厩基础维护') && modal.body.includes('马匹草料消耗'), '日结算弹窗缺少维护明细');
    assert(modal.body.includes('合计应缴维护'), '日结算弹窗缺少合计');
    assert(modal.foot.includes('开始新的一天'), '日结算弹窗缺少确认按钮');
    assert(modal.body.includes('第 2 天'), '日结算标题未显示第 2 天');
    return `第1天09:00→第2天06:00；金币 1190→${after.money}（-18）；弹窗「${modal.title}」`;
  }, '06-day-summary.png');

  await check('TIME-03', '关闭日结算弹窗后回到主场景，HUD 同步', async () => {
    await closeModalByButton();
    assert((await modalState()).hidden, '日结算弹窗未关闭');
    const ui = await evalJs(`({ money: document.getElementById('money-num').textContent.trim(), day: document.getElementById('day-num').textContent.trim(), hour: document.getElementById('hour-num').textContent.trim() })`);
    assertEq(ui.money, '1172', 'HUD 金币');
    assertEq(ui.day, '2', 'HUD 天数');
    assertEq(ui.hour, '06:00', 'HUD 时间');
    return `HUD: ${ui.day} 天 ${ui.hour} · ${ui.money} 金币`;
  });

  await check('CARE-03', '互动刷毛：真实按住鼠标拖动马身 ≥1 秒，清洁度上升且 quality 生效', async () => {
    const beforeHorse = await getSelectedHorse();
    const beforeClean = beforeHorse.stats.cleanliness;
    const beforeMood = beforeHorse.stats.mood;
    await clickSel('.menu-btn[data-action="groom"]');
    await waitFor('进入刷毛模式', async () => await evalJs(`!document.getElementById('groom-bar').classList.contains('hidden') && document.body.classList.contains('grooming')`), 3000);
    const geo = await evalJs(`(() => {
      const app = window.__windbell; const l = app.scene.layout(); const c = document.getElementById('scene'); const r = c.getBoundingClientRect();
      return { left: r.left, top: r.top, horseX: l.horseX, horseY: l.horseY, scale: l.scale, w: r.width, h: r.height };
    })()`);
    const sx = geo.left + geo.horseX;
    const sy = geo.top + geo.horseY;
    const s = geo.scale;
    // 在马身上半部沿 x 方向来回拖动，覆盖 2~3 个网格，速度约 600px/s，持续 > 1.6 秒
    const y = sy - 175 * s;
    const x0 = sx - 105 * s;
    const x1 = sx + 65 * s;
    const pts = [];
    const sweep = () => {
      for (let i = 0; i <= 14; i++) pts.push({ x: x0 + ((x1 - x0) * i) / 14, y });
      for (let i = 14; i >= 0; i--) pts.push({ x: x0 + ((x1 - x0) * i) / 14, y });
    };
    sweep(); sweep();
    const t0 = Date.now();
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y, button: 'none', buttons: 0 });
    await sleep(40);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(40);
    let lastScore = '';
    for (const p of pts) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 });
      await sleep(42);
      const txt = await evalJs(`document.getElementById('groom-score').textContent`);
      if (txt) lastScore = txt;
      const active = await evalJs(`!document.getElementById('groom-bar').classList.contains('hidden')`);
      if (!active) break; // 提前结算保护
    }
    const elapsed = Date.now() - t0;
    assert(elapsed >= 1000, `拖动时长不足 1 秒: ${elapsed}ms`);
    assert(lastScore.includes('可以松手') || lastScore.includes('手感'), `拖动过程中进度条未更新: ${lastScore}`);
    assert(/覆盖\s*\d+\s*\/\s*6/.test(lastScore), `刷毛进度应为 6 区域制（覆盖 x/6），实际: ${lastScore}`);
    await shot('07-groom-dragging.png');
    const scoreBeforeRelease = await evalJs(`document.getElementById('groom-score').textContent`);
    const tipBeforeRelease = await evalJs(`document.getElementById('groom-tip').textContent`);
    const predictedMatch = tipBeforeRelease.match(/预计质量\s*×\s*([0-9.]+)/);
    assert(predictedMatch, `松手前未按 [SYS] §2.4 显示预计质量: ${tipBeforeRelease}`);
    const predictedQ = Number(predictedMatch[1]);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pts[pts.length - 1].x, y, button: 'left', buttons: 0, clickCount: 1 });
    await waitFor('刷毛结算落盘（clone 变化/退出刷毛模式）', async () => {
      const active = await evalJs(`!document.getElementById('groom-bar').classList.contains('hidden')`);
      const h = await getSelectedHorse();
      return !active && (h.stats.cleanliness !== beforeClean || h.careToday.groom > beforeHorse.careToday.groom);
    }, 4000);
    await sleep(250);
    const afterHorse = await getSelectedHorse();
    const toastText = await evalJs(`Array.from(document.querySelectorAll('#toast-stack .toast')).map(e => e.innerText).join(' | ')`);
    const m = toastText.match(/质量\s*×\s*([0-9.]+)/);
    assert(m, `刷毛结算未显示 quality（toast: ${toastText}）`);
    const q = Number(m[1]);
    assert(q >= 0.25 && q <= 1.0, `quality 超出 [SYS] §2.4 范围 0.25..1.0: ${q}`);
    approx(q, predictedQ, 0.02, `结算 quality 应与松手前预计质量一致（预计 ${predictedQ}）`);
    assert(afterHorse.careToday.groom > beforeHorse.careToday.groom, '刷毛次数未增加');
    const delta = afterHorse.stats.cleanliness - beforeClean;
    const expectedDelta = 32 * q; // 首次 1/1
    assert(delta > 0, `清洁度未上升: ${beforeClean}→${afterHorse.stats.cleanliness}`);
    approx(delta, Math.min(100 - beforeClean, expectedDelta), 0.35, `清洁度增量应与 quality 对应(32×${q})`);
    approx(afterHorse.stats.mood, Math.min(100, beforeMood + 6 * q), 0.35, '刷毛心情增量');
    return `拖动 ${elapsed}ms，进度「${scoreBeforeRelease}」，预计质量 ×${predictedQ.toFixed(2)} / 结算质量 ×${q.toFixed(2)}；清洁 ${beforeClean}→${afterHorse.stats.cleanliness}（Δ${delta.toFixed(1)}，预期 ${(32 * q).toFixed(1)}）`;
  }, '08-groom-settled.png');

  await check('CARE-04', '医疗前置：无伤病时按钮禁用并提示原因', async () => {
    const med = await evalJs(`(() => { const b = document.querySelector('.menu-btn[data-action="medical"]'); return { disabled: b.disabled, title: b.title }; })()`);
    assert(med.disabled, '无伤病时医疗按钮未禁用');
    assert(med.title.includes('健康') || med.title.includes('不需要'), '医疗禁用原因缺失: ' + med.title);
    return `disabled=true，title=「${med.title}」`;
  });

  await check('CARE-05', '医疗：注入鞍伤+擦伤后按优先级先治鞍伤（-30）、再治擦伤（-20），状态变化符合 [SYS]', async () => {
    await injectModify(`meta.selectedHorseId = state.horses[0].id; state.horses[0].conditions = ['scrape', 'saddle_sore'];`);
    const medUi = await evalJs(`(() => { const b = document.querySelector('.menu-btn[data-action="medical"]'); return { disabled: b.disabled, title: b.title }; })()`);
    assert(!medUi.disabled, '有伤病时医疗按钮仍禁用');
    const s0 = await getState();
    const h0 = s0.horses[0];
    await clickSel('.menu-btn[data-action="medical"]');
    await waitFor('第一次医疗生效', async () => (await getSelectedHorse()).careToday.medical === 1, 3000);
    const s1 = await getState();
    const h1 = s1.horses[0];
    assertEq(s1.money, s0.money - 30, '鞍伤治疗费 30');
    assert(!h1.conditions.includes('saddle_sore') && h1.conditions.includes('scrape'), `应优先移除鞍伤，剩余: ${h1.conditions.join(',')}`);
    approx(h1.stats.health, Math.min(100, h0.stats.health + 6), 0.11, '医疗 health +6');
    approx(h1.stats.mood, Math.min(100, h0.stats.mood + 4), 0.11, '医疗 mood +4');

    await clickSel('.menu-btn[data-action="medical"]');
    await waitFor('第二次医疗生效', async () => (await getSelectedHorse()).careToday.medical === 2, 3000);
    const s2 = await getState();
    const h2 = s2.horses[0];
    assertEq(s2.money, s1.money - 20, '擦伤治疗费 20');
    assertEq(h2.conditions.length, 0, '擦伤应被移除');
    approx(h2.stats.health, Math.min(100, h1.stats.health + 6), 0.11, '第二次医疗 health +6');
    const medAfter = await evalJs(`document.querySelector('.menu-btn[data-action="medical"]').disabled`);
    assert(medAfter === true, '伤愈后医疗按钮应禁用');
    return `金币 ${s0.money}→${s1.money}→${s2.money}（-30,-20）；伤病 ['scrape','saddle_sore']→['scrape']→[]`;
  });

  /* --------------------------------------------------------
   * 三、训练
   * -------------------------------------------------------- */
  section('三、训练：三项属性 / 扣费 / 每日 2 次限制');

  await check('TRAIN-01', '无教练每日 2 次训练：力量/勇气成功扣费加属性，第 3 次按钮禁用并提示', async () => {
    await clickSel('.menu-btn[data-action="train"]');
    await waitFor('训练面板打开', async () => (await modalState()).title.includes('训练'), 3000);
    let m0 = await modalState();
    assert(m0.body.includes('力量训练') && m0.body.includes('勇气训练') && m0.body.includes('耐力训练'), '训练面板缺少三项活动');
    assert(m0.foot.includes('2 / 2'), `无教练剩余次数应显示 2 / 2，实际: ${m0.foot}`);
    const s0 = await getState();
    const h0 = s0.horses[0];
    await clickSel('[data-train="strength"]');
    await waitFor('力量训练后 trainedToday=1', async () => (await getSelectedHorse()).trainedToday === 1, 3000);
    const s1 = await getState();
    const h1 = s1.horses[0];
    assertEq(s1.money, s0.money - 8, '力量训练扣 8');
    const dMuscle = h1.stats.muscle - h0.stats.muscle;
    assert(dMuscle > 0 && dMuscle <= 5, `力量增量异常: ${dMuscle}`);
    assert(h1.stats.muscle <= h1.potential.muscle, '力量超过潜力');
    approx(h1.stats.mood, Math.max(0, h0.stats.mood - 7), 0.11, '力量训练 mood -7');
    approx(h1.stats.cleanliness, Math.max(0, h0.stats.cleanliness - 4), 0.11, '力量训练 clean -4');
    approx(h1.stats.hoof, Math.max(0, h0.stats.hoof - 2), 0.11, '力量训练 hoof -2');
    await sleep(200);

    // 勇气训练可能触发擦伤：仅当未受伤时继续；如受伤则记录并先医疗再继续测试次数
    const beforeCourage = await getSelectedHorse();
    if (beforeCourage.conditions.length > 0) {
      await closeModalByButton();
      await clickSel('.menu-btn[data-action="medical"]');
      await sleep(300);
      await clickSel('.menu-btn[data-action="train"]');
      await waitFor('训练面板重开', async () => (await modalState()).title.includes('训练'), 3000);
    }
    const s1b = await getState();
    const h1b = s1b.horses[0];
    const btnState = await evalJs(`(() => { const b = document.querySelector('[data-train="courage"]'); return { exists: !!b, disabled: b ? b.disabled : null }; })()`);
    if (btnState.exists && !btnState.disabled) {
      await clickSel('[data-train="courage"]');
      await waitFor('勇气训练后 trainedToday=2 或受伤', async () => { const h = await getSelectedHorse(); return h.trainedToday === 2; }, 3000);
    }
    const s2 = await getState();
    const h2 = s2.horses[0];
    assertEq(h2.trainedToday, 2, '训练次数应达 2');
    assert(h2.stats.courage > h1b.stats.courage, '勇气未提升');
    const m2 = await modalState();
    assert(m2.foot.includes('0 / 2'), `剩余次数应为 0 / 2，实际 ${m2.foot}`);
    const disabled = await evalJs(`Array.from(document.querySelectorAll('[data-train]')).map(b => b.disabled)`);
    assert(disabled.every(Boolean), `次数用尽后训练按钮未全部禁用: ${disabled}`);
    assert(m2.body.includes('用完') || m2.body.includes('次数'), '未提示训练次数用尽');
    await closeModalByButton();
    return `金币 ${s0.money}→${s2.money}（-8-9）；力量 +${dMuscle.toFixed(1)}，勇气 +${(h2.stats.courage - h1b.stats.courage).toFixed(1)}；剩余 0 / 2`;
  });

  /* --------------------------------------------------------
   * 四、比赛
   * -------------------------------------------------------- */
  section('四、比赛：报名结算 / 奖金 / 每马每日 1 场');

  let day2CompetitionResult = null;
  await check('COMP-01', '晚霞报名 sj_beginner：二次确认、结果面板、报名费与奖金结算、每马每日 1 场限制', async () => {
    const s0 = await getState();
    const h0 = s0.horses[0];
    assertEq(h0.lastCompetedDay === s0.day, false, '赛前不应标记今日已参赛');
    await clickSel('.menu-btn[data-action="compete"]');
    await waitFor('比赛面板打开', async () => (await modalState()).title.includes('比赛'), 3000);
    const enters = await evalJs(`Array.from(document.querySelectorAll('[data-enter]')).map(b => ({ id: b.dataset.enter, disabled: b.disabled, text: b.innerText.trim() }))`);
    assertEq(enters.length, 6, '应列出 6 个赛事');
    assertEq(enters.map((e) => e.id).join(','), 'sj_beginner,sj_intermediate,sj_advanced,xc_beginner,xc_intermediate,xc_advanced', '赛事顺序/ID');
    const sj = enters.find((e) => e.id === 'sj_beginner');
    assert(sj && !sj.disabled, '晚霞应可报名 sj_beginner');
    const m0 = await modalState();
    assert(m0.body.includes('场地障碍赛·新秀杯') && m0.body.includes('越野赛·林间小径'), '缺少赛事名称');
    assert(m0.body.includes('报名费 20') && m0.body.includes('110'), '缺少报名费/奖金信息');
    await clickSel('[data-enter="sj_beginner"]');
    await waitFor('确认弹窗', async () => (await modalState()).title.includes('报名'), 3000);
    const confirm = await modalState();
    assert(confirm.body.includes('20'), '报名确认未显示报名费 20');
    await clickSel('[data-confirm]');
    await waitFor('比赛结果面板', async () => (await modalState()).title.includes('比赛结果'), 4000);
    await sleep(250);
    const m1 = await modalState();
    assert(m1.body.includes('成绩') && m1.body.includes('名次') && m1.body.includes('奖金') && m1.body.includes('报名费'), '结果面板缺少成绩/名次/奖金/报名费');
    assert(m1.foot.includes('收下奖金'), '结果面板缺少收下奖金按钮');
    const s1 = await getState();
    const h1 = s1.horses[0];
    const placement = await evalJs(`(() => { const b = document.querySelector('#modal-root .result-lines'); return b ? b.innerText : ''; })()`);
    const prizeMatch = placement.match(/奖金\s*\+?(\d+)/);
    const prize = prizeMatch ? Number(prizeMatch[1]) : NaN;
    assert(Number.isFinite(prize), '未能读取结果面板奖金: ' + placement);
    const expectedPrizes = [110, 60, 30, 0, 0, 0];
    assert(expectedPrizes.includes(prize), `奖金不在规则表内: ${prize}`);
    assertEq(s1.money, s0.money - 20 + prize, `金钱结算应为 ${s0.money}-20+${prize}`);
    assertEq(h1.lastCompetedDay, s1.day, 'lastCompetedDay 应记为今天');
    assertEq(s1.totals.competitions, 1, 'totals.competitions');
    assert(s1.competitionLog.length === 1 && s1.competitionLog[0].eventId === 'sj_beginner', 'competitionLog 未记录');
    assertEq(h1.stats.cleanliness, Math.max(0, Math.round((h0.stats.cleanliness - 8) * 10) / 10), '赛后清洁 -8');
    await shot('09-competition-result.png');
    await closeModalByButton();
    day2CompetitionResult = { prize, money: s1.money };

    // 同日再次打开比赛：晚霞应已不可报名
    await clickSel('.menu-btn[data-action="compete"]');
    await waitFor('比赛面板重开', async () => (await modalState()).title.includes('比赛'), 3000);
    const m2 = await modalState();
    const enters2 = await evalJs(`Array.from(document.querySelectorAll('[data-enter]')).map(b => ({ id: b.dataset.enter, disabled: b.disabled }))`);
    assert(enters2.every((e) => e.disabled), '同日第二次比赛所有报名按钮应为禁用');
    assert(m2.foot.includes('已参赛'), '比赛面板未显示今日已参赛');
    assert(m2.body.includes('已经参加过') || m2.body.includes('休息'), '未说明重复参赛原因');
    await closeModalByButton();
    return `成绩/名次/奖金已显示；奖金 ${prize}，金币 ${s0.money}→${s1.money}（-20+${prize}）；同日再报名按钮全部禁用`;
  });

  /* --------------------------------------------------------
   * 五、马市买松风 / 马匹切换
   * -------------------------------------------------------- */
  section('五、马市与马匹切换');

  await check('BREED-00', '开局无种公马：繁育面板显示空状态并引导“去马市看看”，不出现确认繁育按钮', async () => {
    await openMenu('breed');
    await waitFor('繁育面板', async () => (await modalState()).title.includes('繁育'), 3000);
    const m = await modalState();
    assert(m.body.includes('还没有成年种公马') || m.body.includes('种公马'), '未提示缺少种公马: ' + m.body.slice(0, 180));
    assert(m.body.includes('去马市'), '未提供去马市引导');
    const hasConfirm = await evalJs(`!!document.querySelector('[data-breed-confirm]')`);
    assert(!hasConfirm, '无种公马时不应出现确认繁育按钮');
    await shot('09b-breed-empty.png');
    await closeModalByButton();
    return `空状态文案与“去马市看看”按钮正常，无确认按钮`;
  });

  await check('ECON-02', '马市购买松风（600）：扣款正确、加入马队、自动选中、场景加载 bay SVG', async () => {
    const s0 = await getState();
    assertEq(s0.horses.length, 1, '买马前应 1 匹');
    await openMenu('shop');
    await waitFor('商店面板', async () => (await modalState()).title.includes('商店'), 3000);
    await clickSel('[data-shop-tab="market"]');
    await waitFor('马市标签', async () => (await modalState()).body.includes('松风'), 3000);
    const m0 = await modalState();
    assert(m0.body.includes('松风') && m0.body.includes('600'), '马市未显示松风/600');
    assert(m0.body.includes('月光') && m0.body.includes('520'), '马市未显示月光/520');
    assert(m0.body.includes('小石头') && m0.body.includes('220'), '马市未显示小石头/220');
    await shot('10-shop-market.png');
    await clickSel('[data-buy="offer_songfeng"]');
    await waitFor('买入松风后 2 匹马', async () => (await getState()).horses.length === 2, 3000);
    const s1 = await getState();
    assertEq(s1.money, s0.money - 600, '买松风应扣 600');
    const song = s1.horses.find((h) => h.name === '松风');
    assert(song && song.sex === 'stallion', '松风未作为种公马加入');
    assertEq(await getSelId(), song.id, '买马后应自动选中新马');
    assert(s1.market.purchased.includes('offer_songfeng'), 'market.purchased 未记录');
    const info = await waitSceneSvg('horse_bay.svg');
    assertEq(info.coatKey, 'bay', '场景毛色 key');
    const hud = await evalJs(`({ name: document.getElementById('horse-name').textContent.trim(), meta: document.getElementById('horse-meta').textContent.trim() })`);
    assertEq(hud.name, '松风', 'HUD 马名');
    assert(hud.meta.includes('骝色'), 'HUD 未显示骝色: ' + hud.meta);
    const dup = await evalJs(`(() => { const b = document.querySelector('[data-buy="offer_songfeng"]'); return b ? { exists: true, disabled: b.disabled } : { exists: false }; })()`);
    assert(!dup.exists || dup.disabled, '已购松风按钮应禁用/移除');
    await closeModalByButton();
    return `金币 ${s0.money}→${s1.money}（-600）；松风 ${song.id} 入队并选中；场景图 ${info.src.split('/').pop()} (${info.naturalWidth}px)`;
  });

  await check('SWITCH-01', '马匹切换：‹ › 按钮与马匹名册切换正常，HUD/场景/选中状态同步', async () => {
    const selBefore = await getSelId();
    const st = await getState();
    assertEq(st.horses.length, 2, '应有 2 匹马');
    const other = st.horses.find((h) => h.id !== selBefore);
    await clickSel('#horse-next');
    await waitFor('切换选中马', async () => (await getSelId()) !== selBefore, 2500);
    const selAfter = await getSelId();
    assertEq(selAfter, other.id, 'horse-next 应切到另一匹');
    const hud = await evalJs(`document.getElementById('horse-name').textContent.trim()`);
    assertEq(hud, other.name, 'HUD 未同步新马名');
    const img = await sceneHorseInfo();
    assert(img.hasImage && img.naturalWidth > 0, '切换后场景马匹图片未加载');
    // 名册弹窗切换
    await clickSel('#horse-title-btn');
    await waitFor('名册弹窗', async () => (await modalState()).title.includes('名册') || (await modalState()).body.includes('马场共有'), 3000);
    await clickSel(`[data-pick="${selBefore}"]`);
    await waitFor('名册切回原马', async () => (await getSelId()) === selBefore, 3000);
    assert((await modalState()).hidden, '名册点击后应收起');
    return `‹ › 切换 ${st.horses.find((h) => h.id === selBefore).name} → ${other.name}；名册可切回；场景图同步`;
  });

  /* --------------------------------------------------------
   * 六、比赛：松风 + 繁育
   * -------------------------------------------------------- */
  section('六、比赛（松风）与繁育（买种公马→预览→确认→冷却/满栏）');

  await check('COMP-02', '松风报名 sj_beginner 并结算，奖金按名次入账（固定 seed 下为统治级成绩）', async () => {
    const songId = await selectHorseByName('松风');
    const st = await getState();
    const song = st.horses.find((h) => h.id === songId);
    const s0 = await getState();
    await openMenu('compete');
    await waitFor('比赛面板', async () => (await modalState()).title.includes('比赛'), 3000);
    const sjDisabled = await evalJs(`document.querySelector('[data-enter="sj_beginner"]').disabled`);
    assert(!sjDisabled, '松风应可报名 sj_beginner');
    await clickSel('[data-enter="sj_beginner"]');
    await waitFor('确认报名', async () => (await modalState()).title.includes('报名'), 3000);
    await clickSel('[data-confirm]');
    await waitFor('比赛结果', async () => (await modalState()).title.includes('比赛结果'), 4000);
    await sleep(200);
    const panelText = await evalJs(`document.querySelector('#modal-root .result-lines')?.innerText || ''`);
    const prize = Number((panelText.match(/奖金\s*\+?(\d+)/) || [])[1]);
    assert([110, 60, 30, 0].includes(prize), '奖金异常: ' + prize);
    const s1 = await getState();
    assertEq(s1.money, s0.money - 20 + prize, '金币结算');
    const h1 = s1.horses.find((h) => h.id === song.id);
    assertEq(h1.lastCompetedDay, s1.day, '松风 lastCompetedDay');
    await closeModalByButton();
    return `松风 sj_beginner：奖金 ${prize}，金币 ${s0.money}→${s1.money}`;
  });

  await check('BREED-01', '繁育：初始无种公马空状态 → 买松风后预览显示晚霞×松风、费用 90、不扣费', async () => {
    // 先切回晚霞（Panel 默认 dam=第一匹母马，但确保预览为晚霞×松风）
    const st = await getState();
    const dam = st.horses.find((h) => h.name === '晚霞');
    const sire = st.horses.find((h) => h.name === '松风');
    await selectHorseByName('晚霞');
    const s0 = await getState();
    await openMenu('breed');
    await waitFor('繁育实验室', async () => (await modalState()).title.includes('繁育'), 3000);
    const m0 = await modalState();
    assert(m0.body.includes('可以繁育'), '合法组合应显示可以繁育');
    assert(m0.body.includes('晚霞') && m0.body.includes('松风'), '预览未显示双亲');
    assert(m0.body.includes('配种费 90') || m0.body.includes('90 金币'), '预览未显示配种费 90');
    assert(m0.body.includes('还没有建造') || m0.body.includes('繁育实验室'), '未说明详细概率需实验室');
    const vals = await evalJs(`({ dam: document.getElementById('breed-dam')?.value, sire: document.getElementById('breed-sire')?.value })`);
    assertEq(vals.dam, dam.id, '默认母马');
    assertEq(vals.sire, sire.id, '默认种公马');
    await shot('11-breed-preview.png');
    const s1 = await getState();
    assertEq(s1.money, s0.money, '预览不应扣费');
    assertEq(s1.horses.length, s0.horses.length, '预览不应改变马匹数');
    return `预览 ${vals.dam}×${vals.sire}，可繁育，fee=90，未扣费（${s1.money}）`;
  });

  await check('BREED-02', '确认繁育：二次确认、扣 90、立即产驹、母马冷却 10 天、幼驹字段与血统正确', async () => {
    const s0 = await getState();
    const dam0 = s0.horses.find((h) => h.name === '晚霞');
    await clickSel('[data-breed-confirm]');
    await waitFor('繁育确认弹窗', async () => (await modalState()).title.includes('确认繁育'), 3000);
    const confirm = await modalState();
    assert(confirm.body.includes('90'), '确认弹窗未显示 90 金币');
    assert(confirm.body.includes('10 天'), '确认弹窗未说明休养 10 天');
    await clickSel('[data-confirm]');
    await waitFor('产驹后 horses=3', async () => (await getState()).horses.length === 3, 4000);
    await sleep(300);
    const s1 = await getState();
    const dam1 = s1.horses.find((h) => h.id === dam0.id);
    const foal = s1.horses.find((h) => h.sex === 'foal');
    assertEq(s1.money, s0.money - 90, '应扣配种费 90');
    assert(foal, '未生成幼驹');
    assertEq(dam1.breedingCooldownUntilDay, s1.day + 10, '母马冷却应为 day+10');
    assertEq(foal.ageDays, 0, '幼驹 ageDays');
    assertEq(foal.pedigree.damId, dam0.id, '幼驹 damId');
    assertEq(foal.pedigree.sireId, s0.horses.find((h) => h.name === '松风').id, '幼驹 sireId');
    assertEq(foal.bornOnDay, s1.day, '幼驹 bornOnDay');
    assertEq(s1.totals.foals, 1, 'totals.foals');
    const m1 = await modalState();
    assert(m1.body.includes('新生幼驹') && m1.body.includes(foal.name), '繁育面板未展示新生幼驹');
    assert(!m1.body.includes('取个名字'), '繁育横幅仍保留已移除的“取名”承诺: ' + (m1.body.match(/取名[^。]*/) || [''])[0]);
    assert(m1.body.includes('好好照料') || m1.body.includes('陪它一起长大'), '繁育横幅文案未更新为照顾/陪伴表述');
    await shot('12-breed-born.png');
    await closeModalByButton();
    return `幼驹「${foal.name}」诞生；金币 ${s0.money}→${s1.money}（-90）；母马休养至第 ${dam1.breedingCooldownUntilDay} 天`;
  });

  await check('BREED-03', '冷却中 + 栏位已满（3/3）：再次繁育被拒绝且不扣费，买小石头按钮禁用', async () => {
    const s0 = await getState();
    assertEq(s0.horses.length, 3, '此时应 3 匹马（满员）');
    await clickSel('.menu-btn[data-action="breed"]');
    await waitFor('繁育面板重开', async () => (await modalState()).title.includes('繁育'), 3000);
    const m0 = await modalState();
    assert(m0.body.includes('暂时不能繁育') || m0.body.includes('不能繁育'), '满员/冷却时未显示不可繁育');
    assert(m0.body.includes('马厩已满') || m0.body.includes('休养'), '未说明满员/休养原因: ' + m0.body.slice(0, 160));
    const disabled = await evalJs(`document.querySelector('[data-breed-confirm]')?.disabled`);
    assert(disabled === true, '不可繁育时确认按钮应禁用');
    const s1 = await getState();
    assertEq(s1.money, s0.money, '拒绝繁育不应扣费');
    assertEq(s1.horses.length, 3, '拒绝繁育不应增加马匹');
    await closeModalByButton();

    await clickSel('.menu-btn[data-action="shop"]');
    await waitFor('商店面板', async () => (await modalState()).title.includes('商店'), 3000);
    await clickSel('[data-shop-tab="market"]');
    await waitFor('马市', async () => (await modalState()).body.includes('小石头'), 3000);
    const buyState = await evalJs(`(() => { const b = document.querySelector('[data-buy="offer_pebble"]'); return b ? { exists: true, disabled: b.disabled, text: b.innerText.trim() } : { exists: false }; })()`);
    const m1 = await modalState();
    assert(!buyState.exists || buyState.disabled, '满员时小石头购买按钮应禁用');
    assert(m1.body.includes('马厩已满'), '马市未提示马厩已满');
    const s2 = await getState();
    assertEq(s2.money, s0.money, '满员禁用不扣费');
    return `繁育 blockers 含满员/休养、按钮禁用、金币保持 ${s2.money}；马市小石头按钮禁用`;
  });

  /* --------------------------------------------------------
   * 七、商店升级扩栏 + 图书馆
   * -------------------------------------------------------- */
  section('七、经营升级（扩建马厩 3→5）与图书馆');

  await check('ECON-03', '扩建马厩：扣 420、容量 3→5、日维护 30→33、商店马位与维护显示同步', async () => {
    const s0 = await getState();
    await openMenu('shop');
    await waitFor('商店面板', async () => (await modalState()).title.includes('商店'), 3000);
    await clickSel('[data-shop-tab="upgrades"]');
    await waitFor('升级标签', async () => (await modalState()).body.includes('扩建马厩'), 3000);
    const m0 = await modalState();
    assert(m0.body.includes('马厩容量') && m0.body.includes('3 / 3'), '商店未显示 3/3 容量');
    assert(m0.body.includes('每日维护：30') || m0.body.includes('每日维护：<b>30'), '初始每日维护应显示 30: ' + m0.body.slice(0, 200));
    const beforeMoney = s0.money;
    assert(beforeMoney >= 420, `测试前提金币不足以扩建: ${beforeMoney}`);
    await clickSel('[data-upgrade="stable_expand"]');
    await waitFor('upgrades.stable_expand=1', async () => (await getState()).upgrades.stable_expand === 1, 3000);
    const s1 = await getState();
    assertEq(s1.money, beforeMoney - 420, '扩建扣款 420');
    const cap = await evalJs('window.__windbell.ctrl.state.upgrades.stable_expand === 1 ? 5 : null');
    assertEq(cap, 5, '容量等级校验');
    const m1 = await modalState();
    assert(m1.body.includes('3 / 5'), '升级后未显示 3 / 5 容量: ' + m1.body.slice(0, 180));
    assert(m1.body.includes('每日维护：33') || m1.body.includes('每日维护：<b>33'), '升级后每日维护应为 33（15+18）');
    assert(m1.body.includes('15') && m1.body.includes('18'), '维护明细未显示 15+18');
    await shot('13-shop-upgrades.png');
    await closeModalByButton();
    return `金币 ${beforeMoney}→${s1.money}（-420）；容量 3/3→3/5；每日维护 30→33`;
  });

  await check('LIB-01', '图书馆：8 条馆藏可见、分类切换正常、可关闭', async () => {
    await openMenu('library');
    await waitFor('图书馆面板', async () => (await modalState()).title.includes('图书馆'), 3000);
    const libFoot = (await modalState()).foot;
    const info = await evalJs(`(() => ({
      entries: Array.from(document.querySelectorAll('#modal-root .lib-entry summary')).map((s) => s.textContent.trim()),
      tabs: Array.from(document.querySelectorAll('#modal-root [data-lib-cat]')).map((b) => b.textContent.trim()),
      body: document.querySelector('#modal-root .modal-body')?.innerText || '',
    }))()`);
    assertEq(info.entries.length, 8, '馆藏条目数');
    for (const kw of ['风铃马场的故事', '照料入门', '常见伤病手册', '训练与潜力', '赛场规则与奖金', '毛色遗传浅说', '白斑从何而来', '繁育与幼驹']) {
      assert(info.entries.some((t) => t.includes(kw)), `缺少图书馆条目: ${kw}`);
    }
    assertEq(info.tabs.length, 6, '分类页签数量');
    assert(libFoot.includes('已解锁 8 条馆藏'), '页脚未显示 8 条馆藏: ' + libFoot);
    await shot('14-library.png');
    await clickSel('[data-lib-cat="breeding"]');
    await waitFor('繁育分类', async () => {
      const entries = await evalJs(`document.querySelectorAll('#modal-root .lib-entry').length`);
      return entries === 3;
    }, 2500);
    const breedingTitles = await evalJs(`Array.from(document.querySelectorAll('#modal-root .lib-entry summary')).map((s) => s.textContent.trim())`);
    assert(breedingTitles.some((t) => t.includes('毛色遗传浅说')) && breedingTitles.some((t) => t.includes('繁育与幼驹')), '繁育分类条目不符');
    await closeModalByButton();
    return `8 条馆藏 / 6 分类；繁育分类 3 条；可正常关闭`;
  });

  /* --------------------------------------------------------
   * 八、刷新持久化 / 重新开始
   * -------------------------------------------------------- */
  section('八、存档：刷新保持 / 重新开始 / 损坏兜底');

  let snapshotBeforeReload = null;
  await check('SAVE-01', '刷新页面后状态保持（完整状态深相等、无引导重弹、HUD 一致）', async () => {
    const st = await getState();
    const meta = await getMeta();
    const sel = await getSelId();
    snapshotBeforeReload = { st, meta, sel };
    const save = await getSaveJson();
    assert(save && save.version === 1 && save.state, 'localStorage 存档结构不符');
    await reloadPage();
    await sleep(500);
    const st2 = await getState();
    const meta2 = await getMeta();
    const sel2 = await getSelId();
    assertEq(JSON.stringify(st2), JSON.stringify(st), '刷新后 state 不一致');
    assertEq(JSON.stringify(meta2), JSON.stringify(meta), '刷新后 meta 不一致');
    assertEq(sel2, sel, '刷新后选中马不一致');
    assertEq(meta2.guideSeen, true, '刷新后不应重弹引导');
    const modal = await modalState();
    assert(modal.hidden, '刷新后出现意外弹窗');
    const ui = await evalJs(`({ money: document.getElementById('money-num').textContent.trim(), day: document.getElementById('day-num').textContent.trim(), hour: document.getElementById('hour-num').textContent.trim(), save: document.getElementById('save-label').textContent.trim(), horses: window.__windbell.ctrl.state.horses.length })`);
    assertEq(ui.money, String(st2.money), 'HUD 金币');
    assertEq(ui.day, String(st2.day), 'HUD 天数');
    assertEq(ui.horses, 3, '刷新后马匹数');
    assert(ui.save.includes('已自动保存') || ui.save.includes('已读取'), '存档状态文本异常: ' + ui.save);
    return `day=${st2.day} hour=${st2.hour} money=${st2.money} horses=${st2.horses.length} upgrades=${JSON.stringify(st2.upgrades)} 与刷新前深相等`;
  }, '15-after-reload.png');

  await check('BOOT-06', '重新开始：取消不改变状态；确认后清档回到第 1 天 08:00 / 1200 金币 / 仅晚霞并弹出引导', async () => {
    const before = await getState();
    await clickSel('#btn-restart');
    await waitFor('重新开始确认弹窗', async () => (await modalState()).title.includes('重新开始'), 3000);
    await clickSel('[data-close]');
    await waitFor('取消后关闭弹窗', async () => (await modalState()).hidden, 2500);
    const afterCancel = await getState();
    assertEq(JSON.stringify(afterCancel), JSON.stringify(before), '取消后状态应完全不变');

    await clickSel('#btn-restart');
    await waitFor('再次确认弹窗', async () => (await modalState()).title.includes('重新开始'), 3000);
    const m = await modalState();
    assert(m.body.includes('1200') && m.body.includes('晚霞'), '确认弹窗未说明重置内容');
    await clickSel('[data-confirm]');
    await waitFor('重新开始后回到初始状态', async () => {
      const st = await getState();
      return st.day === 1 && st.hour === 8 && st.money === 1200 && st.horses.length === 1;
    }, 4000);
    await sleep(350);
    const st = await getState();
    assertEq(st.horses[0].name, '晚霞', '重开后马名');
    assertEq(st.horses[0].stats.mood, 76, '晚霞初始 mood');
    assertEq(Object.keys(st.upgrades).length, 0, '重开后 upgrades 应为空');
    assertEq(st.staff.length, 0, '重开后 staff 应为空');
    assertEq(st.totals.competitions, 0, '重开后统计应清零');
    const modal = await modalState();
    assert(modal.exists && !modal.hidden && modal.title.includes('欢迎来到风铃马场'), '重开后应弹出引导');
    const ui = await evalJs(`({ money: document.getElementById('money-num').textContent.trim(), day: document.getElementById('day-num').textContent.trim(), hour: document.getElementById('hour-num').textContent.trim(), horse: document.getElementById('horse-name').textContent.trim() })`);
    assertEq(ui.money, '1200', 'HUD 金币');
    assertEq(ui.day, '1', 'HUD 天数');
    assertEq(ui.hour, '08:00', 'HUD 时间');
    assertEq(ui.horse, '晚霞', 'HUD 马名');
    await shot('16-restarted-guide.png');
    // 走“开始经营”按钮（而非跳过）验证引导可正常完成
    await clickSel('#modal-root .modal-foot [data-close]');
    await waitFor('引导关闭', async () => (await modalState()).hidden, 3000);
    const metaAfter = await getMeta();
    assertEq(metaAfter.guideSeen, true, '点击“开始经营”后 guideSeen 应为 true');
    return `取消不变；确认后 day=1 08:00 / 1200 金币 / 晚霞 / upgrades={} / staff=[]，引导重新弹出，可点击“开始经营”完成引导`;
  });

  /* --------------------------------------------------------
   * 九、员工 / 升级 / 跨日维护 / 教练次数 / 新毛色 SVG
   * -------------------------------------------------------- */
  section('九、员工与升级、跨日维护（日薪/折扣/自动照料/兽医）、教练次数、新毛色渲染');

  await check('STAFF-01', '员工购买：雇佣马工/教练/兽医（100/180/220），各减员 3 人、日薪合计 86', async () => {
    await injectModify(`state.money = 3000;`);
    await clickSel('.menu-btn[data-action="staff"]');
    await waitFor('员工面板', async () => (await modalState()).title.includes('员工'), 3000);
    const m0 = await modalState();
    assert(m0.body.includes('马工') && m0.body.includes('阿禾') && m0.body.includes('100'), '缺少马工信息');
    assert(m0.body.includes('教练') && m0.body.includes('青岚') && m0.body.includes('180'), '缺少教练信息');
    assert(m0.body.includes('兽医') && m0.body.includes('白露') && m0.body.includes('220'), '缺少兽医信息');
    assert(m0.body.includes('不可解雇') || m0.body.includes('日薪'), '未提示日薪/不可解雇');
    const s0 = await getState();
    await clickSel('[data-hire="trainer"]');
    await waitFor('hire trainer', async () => (await getState()).staff.length === 1, 3000);
    await clickSel('[data-hire="stablehand"]');
    await waitFor('hire stablehand', async () => (await getState()).staff.length === 2, 3000);
    await clickSel('[data-hire="vet"]');
    await waitFor('hire vet', async () => (await getState()).staff.length === 3, 3000);
    const s1 = await getState();
    assertEq(s1.money, s0.money - 180 - 100 - 220, '员工雇佣费合计 500');
    assertEq(s1.staff.map((x) => x.id).sort().join(','), 'stablehand,trainer,vet', '员工列表');
    const wages = s1.staff.reduce((n, x) => n + x.wagePerDay, 0);
    assertEq(wages, 86, '日薪合计应为 86');
    const m1 = await modalState();
    assert(m1.foot.includes('3 / 3') && m1.foot.includes('86'), '员工面板页脚未更新: ' + m1.foot);
    const hireAgain = await evalJs(`document.querySelector('[data-hire="trainer"]')?.disabled`);
    assert(hireAgain === true, '已雇佣后按钮应禁用');
    await closeModalByButton();
    return `金币 ${s0.money}→${s1.money}（-500）；3 人入职；日薪合计 86`;
  });

  await check('ECON-04', '设施升级购买：训练场 380 / 饲料仓 300 / 繁育实验室 650，扣款与效果等级正确', async () => {
    await clickSel('.menu-btn[data-action="shop"]');
    await waitFor('商店', async () => (await modalState()).title.includes('商店'), 3000);
    await clickSel('[data-shop-tab="upgrades"]');
    await waitFor('升级页', async () => (await modalState()).body.includes('训练场'), 3000);
    const s0 = await getState();
    await clickSel('[data-upgrade="training_ring"]');
    await waitFor('training_ring=1', async () => (await getState()).upgrades.training_ring === 1, 3000);
    await clickSel('[data-upgrade="feed_store"]');
    await waitFor('feed_store=1', async () => (await getState()).upgrades.feed_store === 1, 3000);
    await clickSel('[data-upgrade="breeding_lab"]');
    await waitFor('breeding_lab=1', async () => (await getState()).upgrades.breeding_lab === 1, 3000);
    const s1 = await getState();
    assertEq(s1.money, s0.money - 380 - 300 - 650, '升级扣款合计 1330');
    assertEq(s1.upgrades.training_ring, 1, 'training_ring');
    assertEq(s1.upgrades.feed_store, 1, 'feed_store');
    assertEq(s1.upgrades.breeding_lab, 1, 'breeding_lab');
    const m1 = await modalState();
    assert(m1.body.includes('每日维护：100'), `当前日维护应为 100（(12+6−4)+86），实际面板: ${m1.body.slice(0, 200)}`);
    assert(m1.body.includes('饲料仓折扣') && m1.body.includes('员工日薪 86'), '维护明细未展示折扣/员工日薪');
    await shot('17-shop-upgrades-phase2.png');
    await closeModalByButton();
    return `金币 ${s0.money}→${s1.money}（-1330）；训练场 L1 / 饲料仓 L1 / 繁育实验室 L1；日维护显示 100`;
  });

  await check('TRAIN-02', '雇教练后每日训练 3 次生效（3/3），第 4 次按钮禁用且面板提示用完', async () => {
    await openMenu('train');
    await waitFor('训练面板', async () => (await modalState()).title.includes('训练'), 3000);
    let m = await modalState();
    assert(m.foot.includes('3 / 3'), `有教练时剩余次数应显示 3 / 3，实际: ${m.foot}`);
    const s0 = await getState();
    let injured = false;
    let extraSpent = 0;
    for (let i = 1; i <= 3; i++) {
      m = await modalState();
      const btn = await evalJs(`(() => { const b = document.querySelector('[data-train="strength"]'); return b ? { disabled: b.disabled, text: b.innerText.trim() } : null; })()`);
      if (!btn || btn.disabled) {
        // 可能因随机伤病被禁用：按规则先医疗再继续验证次数上限
        const h = await getSelectedHorse();
        if (h.conditions.length > 0) {
          injured = true;
          await closeModalByButton();
          const mb = (await getState()).money;
          await openMenu('medical');
          await waitFor('医疗移除伤病', async () => (await getSelectedHorse()).conditions.length === 0, 3000);
          extraSpent += mb - (await getState()).money;
          await openMenu('train');
          await waitFor('训练面板', async () => (await modalState()).title.includes('训练'), 3000);
          continue;
        }
        throw new Error(`第 ${i} 次训练前按钮被禁用: ${btn ? btn.text : 'missing'}`);
      }
      await clickSel('[data-train="strength"]');
      await waitFor(`trainedToday=${i}`, async () => (await getSelectedHorse()).trainedToday === i, 3000);
      await sleep(150);
    }
    // 若第 3 次训练随机导致伤病，按规则先医疗再继续后续结算
    let hCheck = await getSelectedHorse();
    if (hCheck.conditions.length > 0) {
      injured = true;
      await closeModalByButton();
      const mb = (await getState()).money;
      await openMenu('medical');
      await waitFor('医疗移除伤病', async () => (await getSelectedHorse()).conditions.length === 0, 3000);
      extraSpent += mb - (await getState()).money;
    } else {
      m = await modalState();
      assert(m.foot.includes('0 / 3'), `3 次后剩余应显示 0 / 3，实际: ${m.foot}`);
      const allDisabled = await evalJs(`Array.from(document.querySelectorAll('[data-train]')).every(b => b.disabled)`);
      assert(allDisabled, '3 次后训练按钮未全部禁用');
      assert(m.body.includes('用完'), '未提示今日训练次数用完');
      await closeModalByButton();
    }
    const s1 = await getState();
    const h1 = await getSelectedHorse();
    assertEq(h1.trainedToday, 3, '教练在队时每日应可训练 3 次');
    assertEq(s1.money, s0.money - 24 - extraSpent, `3 次力量训练各扣 8，医疗另计 ${extraSpent}`);
    return `教练使上限 2→3：成功训练 3 次（金币 -${24 + extraSpent}），之后按钮全部禁用${injured ? '（中途因随机伤病按规则医疗后继续）' : ''}`;
  });

  await check('TIME-04', '跨日维护结算（含员工日薪 86、饲料仓折扣 4、马工自动照料、兽医健康+1、余额非负）', async () => {
    await ensureMainScreen();
    const s0 = await getState();
    const h0 = s0.horses[0];
    assertEq(s0.hour, 8, '休前 hour');
    await clickSel('#btn-rest');
    await waitFor('跨日弹窗', async () => {
      const m = await modalState();
      return m.exists && !m.hidden && (m.title.includes('第 2 天') || m.body.includes('日结算'));
    }, 4000);
    const s1 = await getState();
    const h1 = s1.horses[0];
    assertEq(s1.day, s0.day + 1, '跨日后天数 +1');
    assertEq(s1.hour, 6, '清晨 6 点');
    // 1 马：stableBase 12 + feed 6 = 18；feed_store 折扣 round(3.6)=4；员工 86 → 100
    assertEq(s1.money, s0.money - 100, `跨日维护应为 100（(12+6−4)+86），金币 ${s0.money}→${s1.money}`);
    const m = await modalState();
    assert(m.body.includes('员工日薪') && m.body.includes('86'), '日结算未显示员工日薪 86');
    assert(m.body.includes('饲料仓折扣') && m.body.includes('4'), '日结算未显示饲料仓折扣 4');
    assert(m.body.includes('合计应缴维护：-100') || m.body.includes('-100'), '日结算未显示合计 100');
    await shot('18-day-summary-staff.png');
    // 22 小时逐时衰减（每小时 round1）+ 跨日：马工 clean+14 hoof+12 mood+5 health+2；兽医 health+1
    const exp = simRestDay(h0);
    approx(h1.stats.cleanliness, exp.cleanliness, 0.01, '马工自动照料后 cleanliness（逐时 round1）');
    approx(h1.stats.hoof, exp.hoof, 0.01, '马工自动照料后 hoof（逐时 round1）');
    approx(h1.stats.mood, exp.mood, 0.01, '马工自动照料后 mood（逐时 round1）');
    approx(h1.stats.health, exp.health, 0.01, '马工+兽医+健康恢复后 health（逐时 round1）');
    assertEq(h1.trainedToday, 0, '跨日后训练次数重置');
    await closeModalByButton();
    return `金币 ${s0.money}→${s1.money}（-100）；日结算明细含员工日薪 86/饲料仓折扣 4；clean ${h0.stats.cleanliness}→${h1.stats.cleanliness}，hoof ${h0.stats.hoof}→${h1.stats.hoof}，mood ${h0.stats.mood}→${h1.stats.mood}，health ${h0.stats.health}→${h1.stats.health}`;
  });

  await check('TRAIN-03', '勇气/耐力训练：费用 9/8、属性提升、剩余次数 3→2→1；伤病按规则先医疗', async () => {
    await openMenu('train');
    await waitFor('训练面板', async () => (await modalState()).title.includes('训练'), 3000);
    let m = await modalState();
    const beforeH = await getSelectedHorse();
    const s0 = await getState();
    let extraSpent = 0;
    // 勇气
    let btn = await evalJs(`(() => { const b = document.querySelector('[data-train="courage"]'); return b ? { disabled: b.disabled } : null; })()`);
    assert(btn && !btn.disabled, '勇气训练按钮不可用');
    await clickSel('[data-train="courage"]');
    await waitFor('勇气训练完成', async () => (await getSelectedHorse()).trainedToday === 1, 3000);
    await sleep(150);
    let afterC = await getSelectedHorse();
    const courageGain = afterC.stats.courage - beforeH.stats.courage;
    assert(courageGain > 0, `勇气未提升: ${courageGain}`);
    approx(afterC.stats.mood, Math.max(0, beforeH.stats.mood - 6), 0.11, '勇气训练 mood -6');
    if (afterC.conditions.length > 0) {
      await closeModalByButton();
      const mb = (await getState()).money;
      await openMenu('medical');
      await waitFor('医疗移除伤病', async () => (await getSelectedHorse()).conditions.length === 0, 3000);
      extraSpent += mb - (await getState()).money;
      await openMenu('train');
      await waitFor('训练面板', async () => (await modalState()).title.includes('训练'), 3000);
    }
    // 耐力
    const beforeS = await getSelectedHorse();
    btn = await evalJs(`(() => { const b = document.querySelector('[data-train="stamina"]'); return b ? { disabled: b.disabled } : null; })()`);
    assert(btn && !btn.disabled, '耐力训练按钮不可用');
    await clickSel('[data-train="stamina"]');
    await waitFor('耐力训练完成', async () => (await getSelectedHorse()).trainedToday === 2, 3000);
    await sleep(150);
    const afterS = await getSelectedHorse();
    const staminaGain = afterS.stats.stamina - beforeS.stats.stamina;
    assert(staminaGain > 0, `耐力未提升: ${staminaGain}`);
    approx(afterS.stats.cleanliness, Math.max(0, beforeS.stats.cleanliness - 4), 0.11, '耐力训练 clean -4');
    approx(afterS.stats.hoof, Math.max(0, beforeS.stats.hoof - 2), 0.11, '耐力训练 hoof -2');
    m = await modalState();
    assert(m.foot.includes('1 / 3'), `两次训练后剩余应显示 1 / 3，实际: ${m.foot}`);
    await closeModalByButton();
    if (afterS.conditions.length > 0) {
      const mb = (await getState()).money;
      await openMenu('medical');
      await waitFor('医疗移除耐力训练伤病', async () => (await getSelectedHorse()).conditions.length === 0, 3000);
      extraSpent += mb - (await getState()).money;
    }
    const s1 = await getState();
    // 9 + 8 + 可能的医疗费
    assertEq(s1.money, s0.money - 17 - extraSpent, `勇气 9 + 耐力 8 扣费（医疗另计 ${extraSpent}）`);
    return `金币 ${s0.money}→${s1.money}（-9-8${extraSpent ? '-' + extraSpent : ''}）；勇气 +${courageGain.toFixed(1)}，耐力 +${staminaGain.toFixed(1)}；剩余 1 / 3`;
  });

  await check('COAT-01', '新毛色使用真实 SVG（palomino/buckskin/smoky_black 非占位矢量）', async () => {
    // 买月光（palomino）
    await ensureMainScreen();
    const s0 = await getState();
    await openMenu('shop');
    await waitFor('商店', async () => (await modalState()).title.includes('商店'), 3000);
    await clickSel('[data-shop-tab="market"]');
    await waitFor('马市', async () => (await modalState()).body.includes('月光'), 3000);
    await clickSel('[data-buy="offer_moonlight"]');
    await waitFor('买入月光后 horses=2', async () => (await getState()).horses.length === 2, 3000);
    const s1 = await getState();
    const moon = s1.horses.find((h) => h.name === '月光');
    assert(moon, '月光未入队');
    assertEq(s1.money, s0.money - 520, '买月光扣 520');
    assertEq(await getSelId(), moon.id, '买月光后应选中月光');
    await closeModalByButton();
    const palomino = await waitSceneSvg('horse_palomino.svg');
    assert(palomino.coatKey === 'palomino', '月光场景 coatKey');
    assert(palomino.isImg && palomino.complete && palomino.naturalWidth > 0, 'palomino 图片未真实加载');
    await shot('19-palomino.png');

    // 临时把选中马毛色切到 buckskin / smoky_black 验证渲染与素材请求（不改马匹数据持久意义，验完恢复）
    const settings = [
      ['buckskin', 'horse_buckskin.svg', '20-buckskin.png'],
      ['smoky_black', 'horse_smoky_black.svg', '21-smoky-black.png'],
    ];
    const seen = [`palomino=${palomino.src.split('/').pop()} (${palomino.naturalWidth}px)`];
    for (const [coat, frag, shotName] of settings) {
      await injectModify(`state.horses.find((h) => h.id === ${JSON.stringify(moon.id)}).coat = ${JSON.stringify(coat)};`);
      await waitFor(`场景切换 ${coat}`, async () => { const h = await getSelectedHorse(); return h.coat === coat; }, 2500);
      const info = await waitSceneSvg(frag, 5000);
      assert(info.coatKey === coat, `场景 coatKey 应为 ${coat}，实际 ${info.coatKey}`);
      assert(info.hasImage && info.isImg && info.naturalWidth > 0, `${coat} 未加载真实 SVG（仍为占位）`);
      assert(info.src.includes(frag), `${coat} 应使用 ${frag}，实际 ${info.src}`);
      assert(!info.src.includes('placeholder') && !info.src.includes('blob:'), `${coat} 使用了占位图`);
      seen.push(`${coat}=${info.src.split('/').pop()} (${info.naturalWidth}px)`);
      await shot(shotName);
    }
    // 恢复月光为 palomino 并持久化
    await injectModify(`state.horses.find((h) => h.id === ${JSON.stringify(moon.id)}).coat = 'palomino';`);
    await waitSceneSvg('horse_palomino.svg', 4000);
    // 校验网络请求 200 且无 404
    const { requests: reqs, responseStatus: rs } = { requests, responseStatus };
    for (const frag of ['horse_palomino.svg', 'horse_buckskin.svg', 'horse_smoky_black.svg']) {
      const url = reqs.find((u) => u.includes(frag));
      assert(url, `未观察到 SVG 请求: ${frag}`);
      assertEq(rs.get(url), 200, `${frag} HTTP 状态`);
    }
    return `真实 SVG 加载：${seen.join('，')}；三次请求均 HTTP 200`;
  });

  await check('SWITCH-02', '不同毛色/坐骑切换正常（晚霞 chestnut ↔ 月光 palomino，HUD 与场景同步）', async () => {
    const st = await getState();
    const moon = st.horses.find((h) => h.name === '月光');
    const wan = st.horses.find((h) => h.name === '晚霞');
    assertEq(await getSelId(), moon.id, '当前应为月光');
    const moonInfo = await waitSceneSvg('horse_palomino.svg', 3000);
    await clickSel('#horse-prev');
    await waitFor('切到晚霞', async () => (await getSelId()) === wan.id, 2500);
    await waitSceneSvg('horse_chestnut.svg', 4000);
    let hud = await evalJs(`({ name: document.getElementById('horse-name').textContent.trim(), meta: document.getElementById('horse-meta').textContent.trim() })`);
    assertEq(hud.name, '晚霞', 'HUD 马名');
    assert(hud.meta.includes('栗色'), 'HUD 毛色未更新: ' + hud.meta);
    await clickSel('#horse-next');
    await waitFor('切回月光', async () => (await getSelId()) === moon.id, 2500);
    const backInfo = await waitSceneSvg('horse_palomino.svg', 3000);
    hud = await evalJs(`({ name: document.getElementById('horse-name').textContent.trim(), meta: document.getElementById('horse-meta').textContent.trim() })`);
    assertEq(hud.name, '月光', 'HUD 马名');
    assert(hud.meta.includes('淡金') || hud.meta.includes('帕洛米诺') || hud.meta.includes('palomino'), 'HUD 月光毛色: ' + hud.meta);
    const selId = await getSelId();
    assertEq(selId, moon.id, '切换后选中 id');
    const meta = await getMeta();
    assertEq(meta.selectedHorseId, moon.id, '选中状态已持久化到 meta');
    return `晚霞(chestnut ${moonInfo.naturalWidth}px) ↔ 月光(palomino ${backInfo.naturalWidth}px) 切换正常，HUD/场景/元数据同步`;
  });

  /* --------------------------------------------------------
   * 十、低余额不为负 / 零资金训练保底 / 损坏存档
   * -------------------------------------------------------- */
  section('十、余额不为负与零资金保底、损坏存档兜底');

  await check('TIME-05', '低余额跨日：维护费超过余额时只扣到 0，绝不为负，日结算显示资金不足', async () => {
    await ensureMainScreen();
    await injectModify(`state.money = 3;`);
    const s0 = await getState();
    assertEq(s0.money, 3, '注入余额 3');
    await clickSel('#btn-rest');
    await waitFor('跨日弹窗', async () => {
      const m = await modalState();
      return m.exists && !m.hidden && (m.title.includes('第 3 天') || m.body.includes('日结算'));
    }, 4000);
    const s1 = await getState();
    assertEq(s1.money, 0, '余额应被扣到 0 而非负数');
    assert(s1.money >= 0, '余额出现负数');
    const m = await modalState();
    assert(m.body.includes('资金不足') && (m.body.includes('实际扣款') || m.body.includes('已扣至 0')), '日结算未提示资金不足/实际扣款: ' + m.body.slice(0, 300));
    await shot('22-day-summary-low-money.png');
    await closeModalByButton();
    return `余额 3 → ${s1.money}（维护应缴 105 只扣 3）；弹窗提示资金不足`;
  });

  await check('REV-01', '零资金医疗：金币 0 时医疗按钮可点击，按 charged=0 治愈伤病，余额不为负', async () => {
    await ensureMainScreen();
    await injectModify(`const cur = state.horses.find((h) => h.id === app.ctrl.selectedId()) || state.horses[0]; cur.conditions = ['scrape'];`);
    const medUi = await evalJs(`(() => { const b = document.querySelector('.menu-btn[data-action="medical"]'); return { disabled: b.disabled, title: b.title }; })()`);
    assert(!medUi.disabled, '金币 0 且有伤病时医疗按钮被禁用: ' + medUi.title);
    assert(medUi.title.includes('擦伤'), '医疗按钮 title 未提示当前伤病: ' + medUi.title);
    const s0 = await getState();
    const h0 = await getSelectedHorse();
    assertEq(s0.money, 0, '前提余额 0');
    await openMenu('medical');
    await waitFor('零资金医疗生效', async () => { const h = await getSelectedHorse(); return h.conditions.length === 0 && h.careToday.medical === h0.careToday.medical + 1; }, 3000);
    await sleep(200);
    const s1 = await getState();
    const h1 = await getSelectedHorse();
    assertEq(s1.money, 0, '零资金医疗后余额应仍为 0');
    assertEq(h1.conditions.length, 0, '擦伤应已治愈');
    // [SYS] §2.3：医疗 health +6；兽医 +2；医疗箱 +4（本阶段已雇兽医、未买医疗箱 → +8）
    const healthGain = 6 + (s0.staff.some((x) => x.id === 'vet') ? 2 : 0) + ((s0.upgrades.vet_kit || 0) > 0 ? 4 : 0);
    approx(h1.stats.health, Math.min(100, h0.stats.health + healthGain), 0.11, `零资金医疗仍恢复 health +${healthGain}（含兽医/医疗箱加成）`);
    approx(h1.stats.mood, Math.min(100, h0.stats.mood + 4), 0.11, '零资金医疗仍恢复 mood +4');
    const toast = await evalJs(`document.getElementById('toast-stack')?.innerText || ''`);
    assert(/治愈|治好|清理|擦伤|好了|舒服/.test(toast), '医疗成功后未显示反馈 toast: ' + toast);
    return `金币 0：医疗按钮可点击（title「${medUi.title}」），擦伤治愈，health ${h0.stats.health}→${h1.stats.health}，mood ${h0.stats.mood}→${h1.stats.mood}，余额保持 ${s1.money}`;
  }, '27-zero-money-medical.png');

  await check('REV-02', '刷毛模式：“取消”不结算；“快捷刷毛”（不拖动）按 q=0.6 结算', async () => {
    await ensureMainScreen();
    const s0 = await getState();
    const h0 = await getSelectedHorse();
    // 1) 进入刷毛模式后点击“取消”
    await openMenu('groom');
    await waitFor('进入刷毛模式', async () => await evalJs(`!document.getElementById('groom-bar').classList.contains('hidden') && document.body.classList.contains('grooming')`), 3000);
    const barText = await evalJs(`document.getElementById('groom-bar').innerText`);
    assert(barText.includes('取消') && barText.includes('快捷刷毛'), '刷毛条缺少“取消/快捷刷毛”按钮: ' + barText.replace(/\s+/g, ' '));
    await clickSel('#groom-cancel');
    await waitFor('取消后退出刷毛模式', async () => await evalJs(`document.getElementById('groom-bar').classList.contains('hidden') && !document.body.classList.contains('grooming')`), 2500);
    await sleep(150);
    const s1 = await getState();
    const h1 = await getSelectedHorse();
    assertEq(JSON.stringify(s1.horses), JSON.stringify(s0.horses), '点击“取消”不应修改任何马匹状态');
    assertEq(s1.money, s0.money, '点击“取消”不应改变金钱');
    // 2) 再次进入并直接点击“快捷刷毛”（不拖动）
    await openMenu('groom');
    await waitFor('再次进入刷毛模式', async () => await evalJs(`!document.getElementById('groom-bar').classList.contains('hidden') && document.body.classList.contains('grooming')`), 3000);
    await clickSel('#groom-done');
    await waitFor('快捷刷毛结算落盘', async () => { const h = await getSelectedHorse(); return h.careToday.groom === h0.careToday.groom + 1; }, 3000);
    await waitFor('快捷刷毛后退出刷毛模式', async () => await evalJs(`document.getElementById('groom-bar').classList.contains('hidden') && !document.body.classList.contains('grooming')`), 2500);
    await sleep(220);
    const s2 = await getState();
    const h2 = await getSelectedHorse();
    assertEq(s2.money, 0, '快捷刷毛免费，余额应保持 0');
    assert(h1.stats.cleanliness + 19.2 <= 100.01, `前置洁净度 ${h1.stats.cleanliness} 过高，无法精确验证 q=0.6（将被截断）`);
    approx(h2.stats.cleanliness - h1.stats.cleanliness, 32 * 0.6, 0.11, '快捷刷毛清洁增量应为 32×0.6=19.2');
    approx(h2.stats.mood - h1.stats.mood, 6 * 0.6, 0.11, '快捷刷毛心情增量应为 6×0.6=3.6');
    const toast = await evalJs(`Array.from(document.querySelectorAll('#toast-stack .toast')).map((e) => e.innerText).join(' | ')`);
    assert(/快捷刷毛/.test(toast) && /质量\s*×\s*0\.60/.test(toast), '快捷刷毛 toast 未显示“快捷刷毛 · 质量 ×0.60”: ' + toast);
    assert(!/覆盖\s*\d+\s*\/\s*6/.test(toast), '快捷刷毛不应被当作拖动结算（不应出现拖动覆盖度）: ' + toast);
    return `“取消”无状态变化；快捷刷毛（不拖动）清洁 ${h1.stats.cleanliness}→${h2.stats.cleanliness}（+${(h2.stats.cleanliness - h1.stats.cleanliness).toFixed(1)} = 32×0.6），mood +${(h2.stats.mood - h1.stats.mood).toFixed(1)}，toast 显示 质量 ×0.60，余额 ${s2.money}`;
  }, '28-quick-groom-settled.png');

  await check('TRAIN-10', '零资金保底（[SYS] §6.8）：金币 0 时 UI 允许训练（扣 0），并显示保底提示', async () => {
    const s0 = await getState();
    assertEq(s0.money, 0, '前提余额 0');
    const h0 = await getSelectedHorse();
    await openMenu('train');
    await waitFor('训练面板', async () => (await modalState()).title.includes('训练'), 3000);
    const btn = await evalJs(`(() => { const b = document.querySelector('[data-train="courage"]'); const card = b ? b.closest('.opt-card') : null; return b ? { disabled: b.disabled, text: b.innerText.trim(), reason: (card?.querySelector('.disabled-reason')?.innerText || '').trim(), cardText: card ? card.innerText.replace(/\s+/g, ' ') : '' } : null; })()`);
    const m = await modalState();
    await shot('29-zero-money-train-allowed.png');
    assert(btn && !btn.disabled, `零资金时训练按钮被 UI 禁用（按钮「${btn ? btn.text : '缺失'}」，原因「${btn ? btn.reason : ''}」），但 [SYS] §6.8 允许训练并按 min(money,cost)=0 扣费`);
    assert(/零资金保底|只扣现有/.test(btn.cardText), '训练卡片未显示零资金保底/按现有余额扣款提示: ' + btn.cardText.slice(0, 200));
    const clickRes = await clickSel('[data-train="courage"]').then(() => true).catch((e) => e.message);
    if (clickRes !== true) throw new Error('零资金时勇气训练无法点击: ' + clickRes);
    await waitFor('训练成功落盘', async () => { const h = await getSelectedHorse(); return h.trainedToday >= 1 && (h.stats.courage > h0.stats.courage || h.conditions.length > 0); }, 3000);
    const s1 = await getState();
    assertEq(s1.money, 0, '零资金训练后余额应仍为 0');
    const h1 = await getSelectedHorse();
    assert(h1.stats.courage > h0.stats.courage, '零资金训练仍应提升勇气');
    const hint = (btn.cardText.match(/金币不足[^。]*。/) || [''])[0];
    await closeModalByButton();
    return `余额 0 时勇气训练按钮可点击，courage ${h0.stats.courage}→${h1.stats.courage}，余额保持 ${s1.money}；提示「${hint}」`;
  });

  await check('COMP-07', '零资金保底（[SYS] §6.8）：金币 0 时 UI 允许报名 1 级赛事（按现有 0 金币扣费），2/3 级仍禁用', async () => {
    await ensureMainScreen();
    // 若前面训练随机导致伤病，先按零资金保底医疗（同时再次验证医疗可用）
    let hpre = await getSelectedHorse();
    if (hpre.conditions.length > 0) {
      await openMenu('medical');
      await waitFor('零资金医疗后无伤病', async () => (await getSelectedHorse()).conditions.length === 0, 3000);
    }
    const s0 = await getState();
    assertEq(s0.money, 0, '前提余额 0');
    await openMenu('compete');
    await waitFor('比赛面板', async () => (await modalState()).title.includes('比赛'), 3000);
    const info = await evalJs(`(() => {
      const one = (id) => {
        const b = document.querySelector('[data-enter="' + id + '"]');
        const card = b ? b.closest('.opt-card') : null;
        return b ? { id, disabled: b.disabled, reason: (card?.querySelector('.disabled-reason')?.innerText || '').trim().replace(/\s+/g, ' '), cardText: card ? card.innerText.replace(/\s+/g, ' ') : '' } : { id, missing: true };
      };
      return ['sj_beginner', 'xc_beginner', 'sj_intermediate', 'sj_advanced', 'xc_intermediate', 'xc_advanced'].map(one);
    })()`);
    const lv1 = info.filter((b) => ['sj_beginner', 'xc_beginner'].includes(b.id));
    const lv23 = info.filter((b) => !['sj_beginner', 'xc_beginner'].includes(b.id));
    await shot('30-zero-money-compete-allowed.png');
    assert(lv1.every((b) => !b.missing && !b.disabled), `金币 0 时 1 级赛事仍被禁用：${lv1.map((b) => `${b.id}=${b.missing ? 'missing' : b.disabled ? 'disabled' : 'enabled'}${b.reason ? '（' + b.reason + '）' : ''}`).join('；')}`);
    assert(lv1.every((b) => /零资金保底|只扣现有/.test(b.cardText)), '1 级赛事卡片未显示零资金保底/按现有余额扣款提示: ' + lv1.map((b) => (b.cardText.match(/金币不足[^。]*/) || [''])[0]).join('；'));
    assert(lv23.every((b) => b.missing || b.disabled), '2/3 级赛事在金币 0 时应保持禁用: ' + lv23.map((b) => `${b.id}=${b.disabled ? 'disabled' : 'enabled'}`).join(','));
    await clickSel('[data-enter="xc_beginner"]');
    await waitFor('报名确认', async () => (await modalState()).title.includes('报名'), 3000);
    const confirm = await modalState();
    assert(/零资金保底|按现有\s*0\s*金币/.test(confirm.body), '报名确认弹窗未说明零资金保底按现有 0 金币扣款: ' + confirm.body.slice(0, 160));
    assert(/确认报名（0 金币）/.test(confirm.foot), '确认按钮未显示 0 金币: ' + confirm.foot);
    await clickSel('[data-confirm]');
    await waitFor('比赛结果', async () => (await modalState()).title.includes('比赛结果'), 4000);
    await sleep(200);
    const resPanel = await modalState();
    assert(/报名费\s*-?0/.test(resPanel.body.replace(/\s+/g, ' ')), '结果面板报名费应为 0: ' + resPanel.body.replace(/\s+/g, ' ').slice(0, 160));
    const s1 = await getState();
    assert(s1.money >= 0, '零资金报名后余额不得为负');
    const lastLog = s1.competitionLog[s1.competitionLog.length - 1];
    assert(lastLog && lastLog.eventId === 'xc_beginner', '未写入 xc_beginner 比赛记录');
    assertEq(s1.money, lastLog.prize, '起始 0 金币时赛后余额应等于奖金（entryFee=0）');
    assert([0, 30, 60, 110].includes(lastLog.prize), 'xc_beginner 奖金不在规则表内: ' + lastLog.prize);
    await closeModalByButton();
    return `金币 0：1 级赛事可报名（确认按钮“0 金币”），2/3 级仍禁用；xc_beginner 结果 名次=${lastLog.placement} 奖金=${lastLog.prize}，余额 0→${s1.money}`;
  });

  await check('SAVE-05', '损坏存档（非法 JSON）刷新不白屏：备份原始内容、回退新开局并提示，可继续游玩', async () => {
    const bad = '{bad json';
    await evalJs(`localStorage.setItem('windbell_ranch_save', ${JSON.stringify(bad)})`);
    await reloadPage();
    await sleep(1300);
    const st = await getState();
    assertEq(st.day, 1, '损坏回退后 day');
    assertEq(st.hour, 8, '损坏回退后 hour');
    assertEq(st.money, 1200, '损坏回退后 money');
    assertEq(st.horses.length, 1, '损坏回退后 horses');
    assertEq(st.horses[0].name, '晚霞', '损坏回退后马名');
    const backup = await evalJs(`localStorage.getItem('windbell_ranch_save_backup')`);
    assertEq(backup, bad, '损坏原始内容应备份到 windbell_ranch_save_backup');
    const primary = await evalJs(`localStorage.getItem('windbell_ranch_save')`);
    assert(primary && primary !== bad, '主存档应重建为有效内容');
    const parsed = JSON.parse(primary);
    assertEq(parsed.version, 1, '重建主档 version');
    const alive = await evalJs(`document.getElementById('loading-screen').style.display !== 'flex' && !!document.getElementById('money-num') && document.getElementById('money-num').textContent.trim() === '1200'`);
    assert(alive, '损坏存档后页面疑似白屏/HUD 未恢复');
    const vis = await evalJs(`(() => {
      const stack = document.getElementById('toast-stack');
      const modal = document.getElementById('modal-root');
      const toasts = Array.from(document.querySelectorAll('#toast-stack .toast'));
      const t = toasts.find((el) => /损坏|备份|版本/.test(el.innerText || ''));
      const cs = stack ? getComputedStyle(stack) : null;
      const cm = modal ? getComputedStyle(modal) : null;
      const ct = t ? getComputedStyle(t) : null;
      const r = t ? t.getBoundingClientRect() : null;
      return {
        modalOpen: !!(modal && !modal.classList.contains('hidden')),
        modalTitle: modal?.querySelector('.modal-head h2')?.textContent?.trim() || '',
        toastText: toasts.map((x) => x.innerText).join(' | '),
        zToast: cs ? cs.zIndex : null, zModal: cm ? cm.zIndex : null,
        rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } : null,
        opacity: ct ? parseFloat(ct.opacity) : null, visibility: ct ? ct.visibility : null, display: ct ? ct.display : null,
        out: t ? t.classList.contains('out') : null, vw: innerWidth, vh: innerHeight,
      };
    })()`);
    assert(vis.modalOpen && vis.modalTitle.includes('欢迎来到风铃马场'), '损坏回退后引导弹窗未打开: ' + vis.modalTitle);
    assert(/损坏/.test(vis.toastText) && /备份/.test(vis.toastText), '未显示存档损坏+备份提示 toast: ' + vis.toastText);
    assert(Number(vis.zToast) > Number(vis.zModal), `Toast 层级应高于弹窗遮罩: zToast=${vis.zToast}, zModal=${vis.zModal}`);
    assert(vis.rect && vis.rect.w > 40 && vis.rect.h > 10, 'Toast 无可见尺寸: ' + JSON.stringify(vis.rect));
    assert(vis.rect.x >= 0 && vis.rect.y >= 0 && vis.rect.right <= vis.vw && vis.rect.bottom <= vis.vh, 'Toast 超出视口: ' + JSON.stringify(vis.rect));
    assert(vis.opacity > 0.5 && vis.visibility === 'visible' && vis.display !== 'none' && vis.out === false, `Toast 不可见: opacity=${vis.opacity}, visibility=${vis.visibility}, display=${vis.display}, out=${vis.out}`);
    await shot('23-corrupt-save-recover.png');
    return `非法 JSON → 备份到 backup、回退新开局（1200/晚霞/第1天 08:00）；引导打开同时 Toast 可见（z-index ${vis.zToast} > 弹窗 ${vis.zModal}，rect ${Math.round(vis.rect.w)}×${Math.round(vis.rect.h)}）:「${vis.toastText.slice(0, 80)}」`;
  });

  await check('SAVE-06', '损坏存档（未知版本 version:99）刷新不白屏并回退新开局，原始内容备份', async () => {
    const bad = JSON.stringify({ version: 99, state: {} });
    await evalJs(`localStorage.setItem('windbell_ranch_save', ${JSON.stringify(bad)})`);
    await reloadPage();
    await sleep(1300);
    const st = await getState();
    assertEq(st.day, 1, '版本不兼容回退后 day');
    assertEq(st.money, 1200, '版本不兼容回退后 money');
    assertEq(st.horses.length, 1, '版本不兼容回退后 horses');
    assertEq(st.horses[0].name, '晚霞', '版本不兼容回退后马名');
    const backup = await evalJs(`localStorage.getItem('windbell_ranch_save_backup')`);
    assertEq(backup, bad, 'version 99 原始内容应备份');
    const alive = await evalJs(`document.getElementById('loading-screen').style.display !== 'flex' && document.getElementById('money-num').textContent.trim() === '1200'`);
    assert(alive, '版本不兼容后页面疑似白屏');
    const vis = await evalJs(`(() => {
      const stack = document.getElementById('toast-stack');
      const modal = document.getElementById('modal-root');
      const toasts = Array.from(document.querySelectorAll('#toast-stack .toast'));
      const t = toasts.find((el) => /版本|备份|损坏/.test(el.innerText || ''));
      const cs = stack ? getComputedStyle(stack) : null;
      const cm = modal ? getComputedStyle(modal) : null;
      const ct = t ? getComputedStyle(t) : null;
      const r = t ? t.getBoundingClientRect() : null;
      return {
        modalOpen: !!(modal && !modal.classList.contains('hidden')),
        modalTitle: modal?.querySelector('.modal-head h2')?.textContent?.trim() || '',
        toastText: toasts.map((x) => x.innerText).join(' | '),
        zToast: cs ? cs.zIndex : null, zModal: cm ? cm.zIndex : null,
        rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } : null,
        opacity: ct ? parseFloat(ct.opacity) : null, visibility: ct ? ct.visibility : null, display: ct ? ct.display : null,
        out: t ? t.classList.contains('out') : null, vw: innerWidth, vh: innerHeight,
      };
    })()`);
    assert(vis.modalOpen && vis.modalTitle.includes('欢迎来到风铃马场'), '版本不兼容回退后引导弹窗未打开');
    assert(/版本/.test(vis.toastText) && /备份/.test(vis.toastText), '未显示版本不兼容+备份提示 toast: ' + vis.toastText);
    assert(Number(vis.zToast) > Number(vis.zModal), `Toast 层级应高于弹窗: zToast=${vis.zToast}, zModal=${vis.zModal}`);
    assert(vis.rect && vis.rect.w > 40 && vis.rect.h > 10 && vis.rect.x >= 0 && vis.rect.y >= 0 && vis.rect.right <= vis.vw && vis.rect.bottom <= vis.vh, 'Toast 无可见尺寸/超出视口: ' + JSON.stringify(vis.rect));
    assert(vis.opacity > 0.5 && vis.visibility === 'visible' && vis.display !== 'none' && vis.out === false, `Toast 不可见: opacity=${vis.opacity}, visibility=${vis.visibility}, display=${vis.display}, out=${vis.out}`);
    return `version:99 → 备份原内容、回退新开局（1200/晚霞）；引导打开同时 Toast 可见（z-index ${vis.zToast} > 弹窗 ${vis.zModal}）「${vis.toastText.slice(0, 70)}」`;
  }, '26-corrupt-version99-recover.png');

  /* --------------------------------------------------------
   * 最终检查
   * -------------------------------------------------------- */
  section('十一、汇总检查');
  await check('GLOBAL-01', '全程无未捕获异常、无 console error、无 404、无外链请求', async () => {
    assertEq(exceptions.length, 0, '未捕获异常: ' + exceptions.join(' | '));
    assertEq(consoleErrors.length, 0, 'console error: ' + consoleErrors.join(' | '));
    assertEq(httpErrors.length, 0, 'HTTP >=400: ' + httpErrors.join(' | '));
    assertEq(networkFailures.length, 0, '网络失败: ' + networkFailures.join(' | '));
    const ext = [...new Set(requests)].filter((u) => /^https?:\/\//.test(u) && !u.startsWith(BASE_URL) && !u.includes('127.0.0.1') && !u.includes('localhost'));
    assertEq(ext.length, 0, '外部请求: ' + ext.join(', '));
    return `累计请求 ${requests.length}（含重复），外部请求 0，HTTP 错误 0，console error 0，异常 0`;
  });

  // 附加观察（非断言）：控制台警告汇总
  if (consoleWarnings.length) {
    log(`\n[观察] console warning ${consoleWarnings.length} 条: ${[...new Set(consoleWarnings)].slice(0, 5).join(' | ')}`);
  }
}

/* ============================================================
 * 入口
 * ============================================================ */
let exitCode = 0;
const startedAt = nowIso();
try {
  await main();
} catch (err) {
  console.error('\n[FATAL] E2E 脚本执行中断:', err && err.stack ? err.stack : err);
  record('FAIL', 'FATAL', 'E2E 执行中断', err && err.message ? err.message : String(err));
  exitCode = 2;
} finally {
  cleanupProcesses();
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
const summary = {
  startedAt,
  finishedAt: nowIso(),
  baseUrl: BASE_URL,
  chrome: CHROME,
  node: process.version,
  passed,
  failed,
  total: results.length,
  results,
  consoleErrors,
  consoleWarnings,
  exceptions,
  httpErrors,
  networkFailures,
  requestCount: requests.length,
  externalRequests: [...new Set(requests)].filter((u) => /^https?:\/\//.test(u) && !u.startsWith(BASE_URL) && !u.includes('127.0.0.1') && !u.includes('localhost')),
};
try { fs.writeFileSync(RESULT_JSON, JSON.stringify(summary, null, 2)); } catch { /* ignore */ }

log('\n' + '='.repeat(64));
log(`E2E 汇总: PASS ${passed} · FAIL ${failed} · 总计 ${results.length}`);
if (failed > 0) {
  log('FAIL 列表:');
  for (const r of results.filter((x) => x.status === 'FAIL')) log(`  - [${r.section}] ${r.id} ${r.name}: ${r.detail}`);
}
log('='.repeat(64));
if (failed > 0) exitCode = 1;
process.exit(exitCode);
