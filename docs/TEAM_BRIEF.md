# 《风铃马场 Windbell Ranch》团队协作简章 (M0)

## 1. 产品目标

做一款 **原创** 的温馨治愈系手绘 2D 马场经营模拟游戏（参考品类气质：慢节奏、照料+训练+比赛+繁育+扩建，但世界观、名称、美术、数值全部原创，不照搬任何现有游戏）。

- **平台**：桌面浏览器（可直接在 Windows 本机用 Chrome/Edge 打开），后续可打包桌面端。
- **M0 目标（本轮）**：可玩的垂直切片（Vertical Slice）。数值与规则以 docs/DESIGN_SYSTEMS.md + src/sim（最终实现）为准：开局 1 匹母马「晚霞」+ 1200 币、初始马厩容量 3（每次扩建 +2，上限 9）、繁育费 90/次、幼驹 14 天成年、马市可买种公马「松风」；PRODUCT_MVP / DESIGN_CONTENT / QA_PLAN 与之一致——
  1. 主场景：马厩/牧场，显示当前马匹、状态与时间；
  2. 照料：喂食、刷毛（拖动刷子互动）、清蹄、医疗（处理擦伤/鞍伤/蹄脓肿）；
  3. 训练：力量、勇气、耐力训练；
  4. 比赛：场地障碍赛、越野赛（按属性计算成绩并结算奖金）；
  5. 繁育：母马 + 种公马 → 幼驹，遗传毛色、白斑、能力、性格；繁育实验室可预览；
  6. 经营：金钱、每日维护成本、员工（简化为自动照料/自动训练加成）、马厩扩建；
  7. 存档：localStorage 自动保存；
  8. 手绘绘本风 2D 美术（原创 SVG 素材，暖色调、软、毛茸茸）。

## 2. 技术栈与运行方式

- Vite 5 + TypeScript（strict）+ 原生 Canvas 2D 渲染主场景 + 原生 DOM/CSS 做 HUD 面板与弹窗；运行时零第三方依赖。
- 单元测试：Vitest。
- 开发：`npm run dev`（默认 http://localhost:5173），构建：`npm run build`，测试：`npm test`。
- 资源根目录：`public/assets/art/`（SVG），运行时通过 `/assets/art/...` 访问。
- 所有操作在 `D:/Code/game-feed-hourse` 内完成。

## 3. 目录与所有权（严格不要越界修改）

| 路径 | 负责人 | 内容 |
|---|---|---|
| `package.json` `tsconfig.json` `vite.config.ts` `.gitignore` | Lead（已建好，勿改） | 工程配置 |
| `index.html` `src/main.ts` `src/style.css` `src/render/**` `src/ui/**` | developer | 入口页、启动、Canvas 渲染、DOM HUD、交互、资源加载、存档适配 |
| `src/sim/**` `src/data/**` `tests/sim.test.ts` | developer-2 | 纯逻辑模拟层 + 内容数据 + 单元测试 |
| `docs/PRODUCT_MVP.md` `docs/ROADMAP.md` | 产品经理 (worker-5) | MVP 范围、验收标准、路线图 |
| `docs/DESIGN_SYSTEMS.md` | 游戏策划 (worker-3) | 系统规则 + 数值表 + 存档 schema |
| `docs/DESIGN_CONTENT.md` | 游戏策划 (worker-4) | 内容库、平衡、开局与 30 天经济曲线 |
| `public/assets/art/horse/**` `docs/ART_STYLE.md` | 美术 (worker-2) | 马匹/幼驹 SVG 素材 + 美术规范 |
| `public/assets/art/bg/**` `public/assets/art/ui/**` `docs/ASSETS_UI.md` | 美术 (worker) | 场景背景 + UI 套件 SVG + 资源清单 |
| `docs/TEAM_BRIEF.md` `docs/QA_PLAN.md` `qa/**` | Lead / tester | 本简章 / 测试计划 / 质量脚本 |

## 4. 模块契约（M0 基线 API）

`src/sim/index.ts` 对外导出（developer-2 负责实现并可扩展，保持向后兼容；developer 只通过 `src/sim/index.ts` 调用模拟层）：

```ts
// 状态与初始化
export function createNewGame(seed?: number): GameState;
export function tickHour(state: GameState, hours?: number): void; // 推进时间与衰减
// 照料：action = 'feed' | 'groom' | 'hoof' | 'medical'
export function careAction(state: GameState, horseId: string, action: CareAction, quality?: number): ActionResult;
// 训练：activity 见 src/data 或 DESIGN_SYSTEMS.md
export function trainHorse(state: GameState, horseId: string, activity: string): ActionResult;
// 比赛
export function enterCompetition(state: GameState, horseId: string, eventId: string): CompetitionResult;
// 繁育
export function previewBreeding(state: GameState, damId: string, sireId: string): BreedingPreview;
export function breedHorses(state: GameState, damId: string, sireId: string): ActionResult;
// 经营
export function buyUpgrade(state: GameState, upgradeId: string): ActionResult;
export function hireStaff(state: GameState, staffId: string): ActionResult;
export function sellHorse(state: GameState, horseId: string): ActionResult;
```

核心类型放在 `src/sim/types.ts` 并由 `src/sim/index.ts` 重新导出：`GameState`、`Horse`、`ActionResult`、`CompetitionResult`、`BreedingPreview`、`CareAction`。
Horse 至少包含：`id, name, sex('mare'|'stallion'|'foal'), ageDays, coat, markings, stats{health, cleanliness, hoof, mood, muscle(strength), courage, stamina}, conditions[], pedigree{sireId,damId}, traits[]`。准确字段以 `src/sim/types.ts` 最终实现为准，developer 写代码前先读该文件。

## 5. 美术规范（全体美术与前端遵循）

- 关键词：手绘绘本、软、暖、毛茸茸、纸质绘本感；铅笔/墨线手绘抖动线条、圆润造型、低饱和暖色。
- 色板（可在 `docs/ART_STYLE.md` 细化）：纸底 `#F6EDDB`，草绿 `#8FBF6A`，深草 `#6E9E4E`，木棕 `#6B4A2F`，浅木 `#B68B5E`，天蓝 `#BFE0E8`，暖黄 `#F2C94C`，砖红 `#C4705A`，墨色线条 `#3B2F2A`。
- 禁止：高饱和霓虹色、赛博/AI 渐变光效、像素风、与参考游戏雷同的角色/界面。所有素材原创，不用生成式 AI 声明与原创手绘路线保持一致。
- SVG 要求：viewBox 尺寸自定但比例与清单一致；透明背景；路径尽量简洁（单文件 < 150 KB）。
- 参考图（仅风格氛围参考，绝不照抄）：`cindy-media://blobs/7d6118efa02307fe7520526e6d8631ec299dc71e26a21cdf4dc84c03a42784f4.jpg`

## 6. 协作纪律

1. 只改自己名下的文件；需要别人改动时，在回报里说明，不要越界编辑。
2. 完成即回报：交付文件清单 + 关键设计/接口摘要 + 已执行的校验命令与结果 + 未决问题。
3. 共享同一工作目录，先读 `docs/TEAM_BRIEF.md`，并优先参考已经落地的 `docs/DESIGN_*.md` 与 `src/sim/types.ts`。
4. 发现契约不一致时以 `src/sim/types.ts` + `docs/DESIGN_SYSTEMS.md` 为准，并在回报里指出。
5. 不要运行会长期占用终端的命令；验证后及时结束进程。
