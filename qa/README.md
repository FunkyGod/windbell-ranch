# QA 质量脚本与验收说明

本目录存放《风铃马场 Windbell Ranch》的轻量质量工具；完整测试矩阵与验收标准见 [`docs/QA_PLAN.md`](../docs/QA_PLAN.md)。

| 文件 | 说明 |
|---|---|
| `qa/smoke.mjs` | 零依赖 Node 冒烟检查：关键文件、素材引用、构建产物 |
| `qa/README.md` | 本说明 |
| `docs/QA_PLAN.md` | M0 测试矩阵、边界用例、浏览器手工验收清单、自动化策略与验收记录 |

## 1. 运行冒烟脚本

要求：Node.js ≥ 20（本机 v22），**无需安装任何依赖**，在项目根目录执行：

```bash
node qa/smoke.mjs
```

也可以指定其他项目根目录（自测用）：

```bash
node qa/smoke.mjs D:/path/to/project
```

### 检查内容

1. **关键文件**：`index.html`、`src/main.ts`、`src/sim/index.ts`、`package.json` 是否存在且非空；`package.json` 可解析且包含 `dev/build/test` 脚本（缺失时只记 WARN）。
2. **素材引用**：扫描 `src/` 下的文本类源码与 `index.html`，找出所有 `/assets/art/...` 引用，并到 `public/assets/art/` 下核对：
   - 写全后缀的（如 `/assets/art/horse/bay.svg`）按原路径核对；
   - 没写后缀的（如 `/assets/art/horse/bay`）会自动尝试 `.svg / .png / .webp / .jpg / .jpeg / .gif / .avif`；
   - 模板字符串（`` `/assets/art/horse/${coat}.svg` ``）、字符串拼接（`'/assets/art/ui/panel-' + id`）、目录引用（`/assets/art/horse/`）属于动态引用，只校验其所在的静态目录存在；
   - 找不到的引用会逐条列出 `缺失素材 路径 — 原因；引用位置: 文件:行号`，并记为 **FAIL**；
   - 若源码里目前还没有任何 `/assets/art/` 引用，本项记为 **SKIP** 并注明（不算失败；实现落地后自动生效）。
3. **构建产物**：若 `dist/index.html` 存在：
   - 非空且体积合理（小于 64 字节视为空产物，FAIL；超过 5 MB 仅 WARN）；
   - 检查 `dist/index.html` 中引用的本地 JS/CSS 等资源文件确实存在（缺失记 FAIL）。
   - 若尚未构建（`dist/index.html` 不存在），记为 **SKIP** 并提示先运行 `npm run build`。

### 输出与退出码

| 退出码 | 含义 |
|---|---|
| `0` | 通过：`FAIL` 为 0（允许存在说明原因的 `SKIP` / 提示性的 `WARN`） |
| `1` | 未通过：存在 `FAIL` 项，按输出中的 `[FAIL]` 条目逐项修复 |
| `2` | 脚本自身异常或根目录不存在（脚本错误，不是游戏问题） |

输出末尾会打印汇总，例如：

```
汇总: PASS 8 · FAIL 0 · SKIP 1 · WARN 0
结果: PASS —— 冒烟检查通过（含跳过项，见上方 [SKIP] 说明）。
```

> 项目尚未完成时运行脚本出现 `FAIL`（如缺少 `index.html`、`src/main.ts`、`src/sim/index.ts`）是预期现象；脚本本身不会崩溃。

## 2. 完整验收流程（M0）

在项目根目录按顺序执行：

```bash
# 1) 安装依赖（首次）
npm install

# 2) 模拟层单元测试（Vitest，需全绿）
npm test

# 3) 类型检查 + 生产构建
npm run build

# 4) 冒烟检查（需退出码 0、FAIL 为 0）
node qa/smoke.mjs

# 5) 启动开发服务器，按 docs/QA_PLAN.md 第 5 节手工走查
npm run dev
#   浏览器打开 http://localhost:5173（Chrome / Edge）

# 6) 构建产物预览验收（可选但推荐）
npm run preview
```

### 手工验收要点（详见 `docs/QA_PLAN.md` 第 5 节）

1. 打开 DevTools Console（Preserve log）与 Network（Disable cache），先清空旧存档：`localStorage.clear(); location.reload();`
2. 按玩家路径走查：新开局 → 照料（喂食/拖动刷毛/清蹄/医疗）→ 训练（力量/勇气/耐力）→ 比赛（场地障碍/越野）→ 繁育（实验室预览 + 配种）→ 升级/出售 → 员工 → 图书馆 → 时间推进/跨天结算。
3. 抽查边界：素材缺失兜底、损坏存档、金钱不足、无可用种公马/母马、幼驹栏位已满、余额不为负、重复点击、各操作后刷新状态保持。
4. 记录结果：通过项打勾，失败项按 `docs/QA_PLAN.md` 第 7 节缺陷格式记录并回报 Lead。

### 手工模拟“素材缺失兜底”

- 方法 A：DevTools → Network → 右键某个 `/assets/art/**` 请求 → Block request URL，刷新并进入使用该素材的界面。
- 方法 B：临时重命名一个非关键 SVG（验完改回），刷新页面。
- 预期：页面不白屏、不崩溃，缺失处显示占位/安全跳过绘制，Console 有明确警告，其余素材正常。

## 3. 测试边界与所有权

- `qa/**` 与 `docs/QA_PLAN.md` 归 tester 维护；**不修改** `src/`、`tests/`、`package.json`、`public/` 等其他目录文件。
- 发现规则/契约不一致或缺陷，回报 Lead 并指明涉及的模块、复现步骤与证据，不越界修改代码。
- 新增自动化脚本（如后续加浏览器脚本）放在 `qa/` 下并在此登记；若素材命名规则或存档 key 变化，同步更新 `qa/smoke.mjs` 与本说明。
