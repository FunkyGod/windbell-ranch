# 《风铃马场 Windbell Ranch》M0 质量计划与测试矩阵

> 版本：v2.0（M0 垂直切片，对齐 `DESIGN_SYSTEMS.md` v1.0）　负责人：测试（tester）　最后更新：2026-12-23  
> 权威来源：`docs/DESIGN_SYSTEMS.md`（简称 **[SYS]**，v1.0）为规则与数值的最终权威；字段与 ID 以 `src/sim/types.ts`、`src/data/**`、`src/sim/**` 实际实现为准。  
> 参考：`docs/TEAM_BRIEF.md`（产品目标与模块契约）、`docs/PRODUCT_MVP.md`（AC-F1~F10 验收框架）、`docs/DESIGN_CONTENT.md`（内容与 30 天曲线）。  
> 说明：若发现实现与 [SYS] 不一致，以 [SYS] 为最终口径并回报 Lead，由对应负责人同步代码/文档；本计划随 [SYS] 变更同步修订。

---

## 0. 基准参数速查（[SYS] 定稿口径）

| 项 | 定稿口径（[SYS] v1.0） |
|---|---|
| 开局 | 第 1 天 08:00；**1200 金币**；**1 匹母马「晚霞」**（`h1`，栗色，星斑+白袜，`gentle+curious`，`ageDays=900`，属性 82/68/60/76/32/28/34，潜力 78/80/84）；`staff=[]`、`upgrades={}`、`market.purchased=[]`、`nextHorseId=2` |
| 初始容量 | **3** 匹；`stable_expand` 每次 **+2**（等级 0/1/2/3 → 容量 **3/5/7/9**），升级价 420/760/1300，上限 3 级 |
| 马市（每项只能买一次，`buyHorse`） | `offer_songfeng` 松风 种公马 **600**（骝色，46/54/42，潜力 86/90/82，brave+steady）；`offer_moonlight` 月光 母马 **520**（淡金，28/34/30，潜力 80/86/82，gentle+brave）；`offer_pebble` 小石头 幼驹 **220**（栗色，`ageDays=4`，7/6/7，潜力 88/82/86，hardy）<br>注：旧口径 480/460 已废弃，[SYS] §6.6 与 `src/data/market.ts` 均为 600/520/220（≥ 卖价，杜绝买卖套利）。 |
| 繁育 | 配种费 **90**/次（严格校验，不适用零资金保底）；**无孕期，确认即得幼驹**；母马产后休养 **10 天**（`day+10` 后可再次繁育），种公马无冷却；幼驹 **`ageDays>=14`** 在跨日结算时成年（`sex` 变为 `biologicalSex`，三维 +2、心情 +4） |
| 训练 | 每马每日 **2 次**（雇教练 `trainer` 后 **3 次**），跨日重置；活动 `strength`(8 金币) / `courage`(9) / `stamina`(8)；三维实际上限为各自 `potential`（不是 100）；超过潜力 50% 后增益边际递减；任何伤病禁止训练；**零资金保底**：钱不够也允许训练，`charged = min(money, cost)` |
| 比赛 | 每马每日 **1 场**（`lastCompetedDay === day` 即 `rest`），跨日恢复；无每周场次上限；6 个赛事：`sj_beginner` / `sj_intermediate` / `sj_advanced` / `xc_beginner` / `xc_intermediate` / `xc_advanced`（详见 §3.5）；报名费 20/45/90，第 1 名奖金 110/220/520（越野高级 540），仅前 3 名有奖；任何伤病/幼驹禁止参赛；**零资金保底仅适用于 1 级赛事**（`sj_beginner`、`xc_beginner`），2/3 级仍严格校验 |
| 员工 | `stablehand` 阿禾（马工，雇佣 100，日薪 18）、`trainer` 青岚（教练，180，日薪 30）、`vet` 白露（兽医，220，日薪 38）；每种最多 1 人，**M0 无解雇** |
| 每日维护 | `stableBase = 12 + 3 × stable_expand 等级`；`horsesCost = 6 × 马匹数`；`staffCost = Σ 员工日薪`；`discount = 有 feed_store ? round((stableBase + horsesCost) × 0.20) : 0`；`total = max(0, stableBase + horsesCost − discount) + staffCost`；跨日 `charged = min(money, total)`，余额永不为负、不追缴 |
| 升级 | `stable_expand`(420/760/1300，上限3)、`training_ring`(380/700，上限2，每级训练增益 +12%)、`breeding_lab`(650，上限1，解锁详细繁育预览)、`tack_room`(340，上限1，训练伤病 ×0.6、比赛擦伤 ×0.75)、`feed_store`(300，上限1，维护费基础+草料 −20%)、`vet_kit`(280，上限1，治疗费 ×0.7、医疗额外 +4 健康) |
| 卖出 | `sellHorse`：不能卖最后一匹（`last_horse`）；其余无禁售（幼驹可卖 ×0.55、`ageDays>2400` ×0.8、每个伤病 −40、最低 40）；参考价：晚霞 447、松风 582、月光 515、小石头 168 |
| 存读档 | `localStorage` 键 `windbell_ranch_save`，损坏原始内容备份到 `windbell_ranch_save_backup`；信封 `{version: 1, state}`（UI 层另含 `savedAt`、`ui` 元数据），`schemaVersion/version = 1`；`journal` 最多 60 条、`competitionLog` 最多 80 条；单档 < 1 MB（预期 < 50 KB） |
| 零资金保底范围 | **允许**：训练、医疗、1 级赛事（`charged = min(money, cost)`，可为 0）；**严格校验余额**：喂食（需 ≥5）、2/3 级赛事（需 ≥45/90）、繁育（需 ≥90）、升级、雇佣、马市买马。任何情况下金钱不为负 |
| 时间 | 操作（照料/训练/比赛/繁育/经营）**不直接消耗时钟小时**，受每日次数 + 小时衰减 + 跨日结算约束；`tickHour(state, hours=1)`：`<=0` 或 `NaN` 安全忽略；每跨 24 小时只结算一次 |
| 幼驹 | `sex='foal'` 可照料/可出售，不可训练/参赛/繁育；`ageDays>=14` 跨日成年；出生固定 health 88 / clean 85 / hoof 82 / mood 74，三维 5..20（遗传） |
| 随机与失败约定 | 所有随机只来自 `state.rngState`（mulberry32），同种子同操作结果完全一致；失败操作 `state` 语义深相等不变（不扣钱、不推进、不消费 RNG、不写日志） |

> 错误码速查（[SYS] §10）：`not_found`、`unknown_action`、`already_done`、`no_condition`、`unknown_activity`、`foal`、`condition`、`daily_limit`、`potential_cap`、`rest`、`min_age`、`min_stats`、`insufficient_funds`、`already_hired`、`already_purchased`、`max_level`、`stable_full`、`last_horse`、`same_horse`、`not_mare`、`not_stallion`、`unhealthy`、`cooldown`、`inbred`。

---

## 1. 测试目标与范围

### 1.1 M0 验收目标

验证垂直切片在桌面浏览器（Chrome / Edge，Windows 本机）中**可完整游玩且规则/数值与 [SYS] 一致**：

1. 开局正确（晚霞 + 1200 币 + 容量 3 + 第 1 天 08:00），主场景可渲染马匹、状态、时间；
2. 照料链路（喂食、刷毛、清蹄、医疗）与拖动刷毛有反馈，数值/次数/费用符合 [SYS]；
3. 训练链路（力量/勇气/耐力）遵守每日次数、潜力上限、边际递减、伤病风险与零资金保底；
4. 比赛链路（6 个赛事）可报名、按公式结算成绩/名次/奖金，每马每日 1 场；
5. 繁育链路（实验室预览 + 配种）符合遗传、近亲、冷却、费用与容量规则；
6. 经营链路（马市、升级、出售、每日维护）数值自洽，余额永不为负，无软锁；
7. 员工（马工/教练/兽医）可雇佣并按其精确效果生效；
8. localStorage 自动存档、刷新恢复、损坏兜底可靠；
9. 图书馆（8 条条目）可打开、浏览、关闭；
10. 时间推进与跨日结算顺序、小时衰减、自然发病、幼驹成年正确；
11. 手绘绘本风素材全部加载成功，缺失时有兜底不白屏、不崩溃。

### 1.2 不在 M0 范围（仅记录，不阻塞验收）

- 移动端触控专项适配、多语言、音效音乐、桌面端打包、云存档、多人 / 联机。
- 员工解雇、繁育孕期、对外配种服务收入、每周赛事上限（均为 P1 后续项，见 [SYS] §11）。
- 非 Chrome/Edge 浏览器的像素级兼容（Safari / Firefox 做基本可用性抽查即可）。

### 1.3 优先级定义

| 级别 | 含义 | 处理要求 |
|---|---|---|
| **P0** | 阻塞主流程、崩溃、白屏、数据损坏、经济负值、核心规则错误 | 必须修复后才能通过 M0 验收 |
| **P1** | 主要体验问题、数值明显偏离 [SYS]、存档偶发异常、素材缺失 | 应在本轮修复；如有取舍需 Lead 确认 |
| **P2** | 文案、排版、低概率边缘体验、锦上添花 | 记录并评估，不阻塞 |

---

## 2. 测试环境与测试准备

### 2.1 环境

| 项 | 要求 |
|---|---|
| 操作系统 | Windows 10/11 |
| 浏览器 | Chrome 或 Edge 最新稳定版；重点窗口 1280×800 与 1920×1080（另测 1440×900） |
| Node | ≥ 20（当前机器 v22.13.0） |
| 运行方式 | `npm install` → `npm run dev`（默认 http://localhost:5173） |
| 构建验收 | `npm run build` → `npm run preview` |
| 单元测试 | `npm test`（Vitest，`tests/**/*.test.ts`） |
| 冒烟检查 | `node qa/smoke.mjs` |

### 2.2 每轮测试前置动作

1. `git status` 确认测试对象（或向 Lead 确认本轮构建范围）。
2. 浏览器 DevTools → Console 勾选 **Preserve log**，Network 勾选 **Disable cache**，全程关注 Console 报错与 404。
3. 清空旧存档再开始主流程：
   ```js
   // DevTools Console；损坏备份键也一并清理
   localStorage.removeItem('windbell_ranch_save');
   localStorage.removeItem('windbell_ranch_save_backup');
   location.reload();
   ```
4. 记录种子（默认 `DEFAULT_SEED = 20250601`；开局支持 `createNewGame(seed)`）；复现随机事件（比赛浮动、遗传、伤病判定）时注明 seed。
5. 新开局与“继续游戏”两条路径分别记录结果。

### 2.3 等价输入与确定性

- 模拟层所有随机来自 `state.rngState`（mulberry32），固定 seed 下同操作序列必须完全可复现；禁止 `Math.random` / `Date.now` 参与模拟结果。
- 涉及概率的用例（比赛名次、遗传、伤病/自然发病、兽医 45% 治愈）至少采样 20~30 次验证落在规则区间/分布内，不要求单次命中特定结果；验证“同状态克隆两次结果一致”。
- 属性统一 `0..100` 并 `round1`（保留 1 位小数）；金钱为整数。

---

## 3. M0 功能测试矩阵

> 表格列：**用例 ID / 优先级 / 操作步骤 / 预期结果 / 自动化建议**。  
> 自动化建议：`Sim` = Vitest 模拟层；`Smoke` = `qa/smoke.mjs`；`Manual` = 浏览器手工验收；`Manual+Sim` = 两层都覆盖。  
> 所有失败分支的通用断言：`ok=false` / 明确错误码、`state` 深相等不变、不消费 `rngState`、不写日志、不抛未捕获异常。

### 3.1 启动与主场景（BOOT）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| BOOT-01 | P0 | 清空存档后打开页面；调用 `createNewGame()` | `day=1`、`hour=8`、`money=1200`、`horses=[晚霞]`（`sex='mare'`、`coat='chestnut'`、`markings=['star','socks']`、`traits=['gentle','curious']`、`ageDays=900`、stats 82/68/60/76/32/28/34、potential 78/80/84）、`staff=[]`、`upgrades={}`、`market.purchased=[]`、`nextHorseId=2`；容量 3；界面直接进入主场景，Console 0 error | Manual + Sim + Smoke |
| BOOT-02 | P0 | 观察主场景与 HUD | Canvas 渲染马厩/牧场与至少 1 匹马（晚霞）；HUD 常驻显示金钱、天数/时段（第 1 天 08:00 附近）、马匹列表（名字+关键状态条）、当前选中马高亮、存档状态；无拉伸/黑块 | Manual |
| BOOT-03 | P0 | 查看 Network 面板 | 所有 `/assets/art/**` 请求返回 200，无 404，无任何外部域名请求；SVG 正常显示 | Manual + Smoke |
| BOOT-04 | P1 | 点击另一匹马切换选中（买马后 ≥2 匹） | 选中态、HUD、操作面板与场景高亮同步切换；后续操作作用于新马，旧马状态不变 | Manual |
| BOOT-05 | P0 | 同一种子 `createNewGame(seed)` 两次（含不传 seed 默认 20250601）；不同 seed 各一次 | 同 seed 两次结果深度相等；不同 seed 允许不同但不报错；马匹 `id` 非空唯一；新增马匹 `h{n}` 不与已有/历史冲突（卖出后也不复用） | Sim |
| BOOT-06 | P1 | 点击“重新开始”：先取消，再确认 | 取消：状态与存档不变；确认：清空 `windbell_ranch_save` 并回到 `createNewGame` 初始状态（第 1 天 08:00、1200 币、仅晚霞、容量 3），HUD/场景同步刷新，目标/引导元数据重置 | Manual + Sim |
| BOOT-07 | P1 | 刷新页面（已有存档） | 不重新初始化，直接恢复上次状态（见 SAVE 组）；不重复弹出新手引导（`guideSeen` 生效） | Manual |
| BOOT-08 | P0 | 调整窗口 1280×800、1920×1080、1440×900 并缩放窗口 | 无横向滚动条；Canvas 自适应铺满主视区且不模糊拉伸；关键 HUD 与按钮不被裁切/遮挡；拖动刷毛命中区域与画面一致 | Manual |
| BOOT-09 | P1 | DevTools 中禁用 `localStorage`（或隐私模式/模拟 setItem 抛异常） | 页面仍可游玩（内存态），不崩溃；给出非阻塞“存档暂不可用”提示，不反复弹窗卡死 | Manual |

### 3.2 时间推进与日常结算（TIME）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| TIME-01 | P0 | 新开局调用 `tickHour(state)`（默认）与 `tickHour(state, 1)` | 均推进 1 小时且结果一致；跨过 24 点时 `hour=0`、`day+1` 并恰好执行一次 `runDailyTick`；`advanceDay(state, days)` 等价于 `tickHour(state, days*24)` | Sim |
| TIME-02 | P0 | 记录日结算前 `money`、马匹数 `N`、`stable_expand` 等级、员工；跨过 1 个游戏日 | 维护费 `total = max(0, (12+3×扩建等级) + 6×N − 折扣) + Σ员工日薪`，`charged = min(money, total)`，`money` 精确减少 `charged`，`totals.spent += charged`；同一天内重复触发不二次扣款（幂等） | Sim |
| TIME-03 | P0 | 无员工不照料，记录开局晚霞状态，推进 24 小时 | 每小时：洁净 −0.45、蹄部 −0.30、心情 −0.28×`moodDecayMult`（晚霞 gentle ×0.9 → −0.252；洁净<25 额外 −0.15）；健康在无伤病且 health<100、洁净≥30、蹄≥25、心情≥30 时 +0.10/时，否则按伤病/恶劣环境扣减；全部 clamp `[0,100]`、`round1`、无 NaN | Sim |
| TIME-04 | P0 | 调用 `tickHour(state, -5)`、`tickHour(state, 0)`、`tickHour(state, NaN)` | 直接返回：不衰减、不推进、不消费 RNG、状态深相等；时间不倒流；不抛异常 | Sim |
| TIME-05 | P0 | 金钱不足以支付日结算时跨日（如 money=10、维护费 18）；观察 HUD 与状态 | `charged = min(money,total)`（此处扣 10），余额为 0、绝不为负、不追缴、不崩溃；HUD/日结算摘要提示“资金不足/维护花费 10”；之后可通过零资金保底恢复（见 EDGE-17） | Sim + Manual |
| TIME-06 | P1 | 连续推进 `24×k` 小时（k=1/7/10/30） | 恰好触发 k 次跨日结算、k 次维护费扣除；`ageDays` 每马 +k；每日 `trainedToday`、`careToday` 清零；不出现负天数、属性溢出或重复结算 | Sim |
| TIME-07 | P1 | 跨日结算顺序验证：构造有马工、兽医、伤病、低资金的状态推进跨日 | 严格按 [SYS] §1.5 顺序：①年龄/计数重置/幼驹成年 → ②马工自动照料 → ③兽医每日效果 → ④维护费扣款 → ⑤自然发病判定；结果与顺序一致 | Sim |
| TIME-08 | P1 | 点击界面“推进时间”/“结束今天”，跨日时观察 | 时间/HUD 同步；“结束今天”= `tickHour(24 − hour)`（`hour===0` 传 24）；跨日出现日结算摘要（维护费/收入明细），可确认关闭且无残留遮罩 | Manual |
| TIME-09 | P1 | 长时间不照料（如连续多天） | 状态值收敛在 0 以上下限，不出现负数/NaN；健康最低到 0 但**无死亡/淘汰**；低蹄部(<28)/低洁净(<25/<20)/低心情(<15) 按规则提高发病或扣健康概率，不软锁 | Sim |
| TIME-10 | P1 | 年龄与幼驹成长：检查开局晚霞 `ageDays=900`；出生幼驹 `ageDays=0`，推进跨日；查看马市小石头 `ageDays=4` | 每跨日 `ageDays+1`；`sex==='foal' && ageDays>=14` 时跨日结算步骤 1 变为 `biologicalSex`，三维各 +2、心情 +4，写“长大了”日志；此前不可训练/参赛（`foal`）；小石头经 10 次跨日成年 | Sim |
| TIME-11 | P2 | 页面切后台再回来、暂停/倍速切换 | 时间推进遵循设计（1×/2×/4×/暂停），不出现计时器叠加导致飞速跳时；暂停时操作仍可执行（操作不依赖时钟） | Manual |

### 3.3 照料（CARE）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| CARE-01 | P0 | 对晚霞执行 `careAction(state,'h1','feed')` 两次 | 每次扣 5 金币（`moneyDelta:-5`、`totals.spent+5`）、`careToday.feed+1`；第 1 次 `mood +10×q`、`health +4×q`；第 2 次效果减半（`mood +5×q`、`health +2×q`）；属性 clamp ≤100；写 care 日志；`q` 未传按 1（首喂 mood+10、health+4） | Sim + Manual |
| CARE-02 | P0 | 同日第 3 次喂食；以及 `money<5` 时喂食 | 第 3 次返回 `ok=false, error='already_done'`（“已经吃饱了”）；`money<5` 返回 `insufficient_funds`；两种失败均 `state` 深相等不变、不扣费、不消费 RNG | Sim |
| CARE-03 | P0 | 执行 `hoof` 两次，传不同 `quality` 或不传 | 免费、`careToday.hoof+1`；第 n 次倍率 `1/n`：`hoof +38×q×(1/n)`、`mood +3×q×(1/n)`；不改变洁净度；属性不超 100；无次数上限但效果递减；幼驹可用 | Sim + Manual |
| CARE-04 | P0 | 构造单伤病（`scrape`/`saddle_sore`/`hoof_abscess`）及多伤病马，执行 `medical` | 无伤病 → `no_condition`，状态不变；有伤病时按优先级 `hoof_abscess > saddle_sore > scrape` 每次移除 1 个；费用基础 30/40/20 × 兽医 0.6 × 医疗箱 0.7，`max(1, round)`（无折扣：30/40/20；仅兽医：18/24/12）；健康 +6（+医疗箱 4、+兽医 2）、心情 +4；`conditionsRemoved` 正确；不误伤其他伤病；`quality` 被忽略 | Sim + Manual |
| CARE-05 | P0 | 点击“快捷刷毛”/不传 quality 执行 `groom` 两次 | 免费、`careToday.groom+1`；第 n 次倍率 `1/n`：`cleanliness +32×q×(1/n)`、`mood +6×q×(1/n)`；不传 q 按 1；快捷按钮按 q=0.6（首次洁净 +19.2、心情 +3.6）；不改变蹄部；幼驹可用；属性不超 100 | Sim + Manual |
| CARE-06 | P0 | **互动刷毛**：激活刷毛工具，指针在晚霞身体有效区域内按住拖动，覆盖多区域并以约 3 次/秒节奏刷动，松开结算 | 按 [SYS] §2.4 计算 `q = clamp(0.30 + 0.45C + 0.15M + 0.10R, 0.25, 1.0)`（6 区域覆盖、有效刷动 ≥30px、节奏 3 次/秒）；松手调用 `careAction('groom', q)` 一次并触发反馈与自动保存；全满 q=1.0；只刷 1 个区域约 0.45–0.55 | Manual |
| CARE-07 | P1 | 互动刷毛：仅单击不拖动；或全程在马身有效区域外拖动后松开 | 不调用 `careAction`、不扣次数/时间、`cleanliness` 不变、无结算弹窗；不报错 | Manual |
| CARE-08 | P1 | 互动刷毛：快速乱拖、拖出画布、拖动中切后台再回来、缩放窗口后拖动 | 不报错/不卡顿/无 NaN；松手或取消后指针捕获释放，不残留“粘住”状态；缩放后命中区域与画面一致；刷毛轨迹/粒子数量受控 | Manual |
| CARE-09 | P0 | 属性已满（100 或潜力上限）时执行照料；对满状态马反复 groom/hoof | 数值保持上限不越界（clamp 100）；groom/hoof 仍按规则成功但无越界；feed 满次数 → `already_done`；失败类操作不扣费、`state` 深相等不变 | Sim |
| CARE-10 | P1 | `careAction` 传不存在的 `horseId`、未知 action 字符串 | 分别返回 `not_found` / `unknown_action`；`state` 深相等不变、不抛异常、不消费 RNG | Sim |
| CARE-11 | P1 | `quality` 取 `undefined` / `NaN` / `0` / `-1` / `0.5` / `3` 分别执行 groom/hoof/feed/medical | 归一化：`undefined/非有限 → 1.0`；否则 `clamp(q, 0.25, 1.5)`；不出现 NaN/负增长；不误伤非联动属性（feed→mood/health；groom→cleanliness/mood；hoof→hoof/mood；medical→health/mood） | Sim |
| CARE-12 | P1 | 界面检查四种照料入口与状态同步 | 按钮中文标签清晰；禁用时显示原因（如“今天已经吃饱了”“很健康，不需要治疗”“金钱不足”）；成功后属性条/飘字/动画可见；刷新后状态一致 | Manual |
| CARE-13 | P2 | 连续快速点击喂食/清蹄/医疗按钮 5~10 次 | 按实际合法次数结算或按钮节流/禁用；不重复扣费、不超上限、不出现一次点击扣多次钱的错位；见 EDGE-07 | Manual + Sim |

### 3.4 训练（TRAIN）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| TRAIN-01 | P0 | 分别以 `strength` / `courage` / `stamina` 调用 `trainHorse`（晚霞初始状态，无教练无升级） | 均 `ok=true`；分别扣 8/9/8 金币并 `totals.spent` 累加；`mood −7/−6/−7`、`cleanliness −4`、`hoof −2`、`health −1.5`；主属性按公式提升且 `≤ potential`、`round1`；`trainedToday+1`；不消耗时钟小时；返回 `statDeltas`/`moneyDelta`/`message` | Sim + Manual |
| TRAIN-02 | P0 | 对照 [SYS] §3.3 增益样例验证公式与边际递减 | 晚霞初始力量：`dim=1.0`，增益 `3.4×1×0.916×0.928×1×1×1×1.05 = 3.03 → 3.0`；晚霞初始 + 教练 + 训练场 1 级：`≈4.1`；cur=60/78：`≈1.5`；松风初始力量：`≈2.7`；接近潜力时 `dim` 下限 0.10、单次增益 ≥0.1 且不超过剩余潜力；不存在“状态越差收益越高” | Sim |
| TRAIN-03 | P0 | 同一匹马同一天连续训练 3 次；再雇教练后训练 4 次；跨日后重试 | 无教练第 3 次返回 `daily_limit`，属性/金钱不变；有教练 `getTrainingSessionsMax=3`，第 4 次 `daily_limit`；跨日 `trainedToday=0` 恢复；晚霞/其他马各自独立计数 | Sim |
| TRAIN-04 | P0 | 给马添加任意 `conditions`（`saddle_sore`/`hoof_abscess`/`scrape`）后训练 | 返回 `ok=false, error='condition'`，`state` 深相等不变；治疗后（`medical`）恢复可训练；任何伤病均禁止训练 | Sim |
| TRAIN-05 | P0 | 对幼驹（`sex='foal'`，如小石头/新生驹）调用 `trainHorse`；推进到 `ageDays>=14` 成年后再训练 | 幼驹期返回 `foal`，状态不变；成年（跨日结算变为 `mare`/`stallion` 后）可正常训练 | Sim |
| TRAIN-06 | P0 | 将某项属性练到其 `potential`（剩余 `<0.25`）后再次训练该项 | 返回 `ok=false, error='potential_cap'`，`state` 深相等不变；属性不超过 `potential`（如晚霞力量上限 78，不是 100）；其他未满项仍可训练 | Sim |
| TRAIN-07 | P1 | 未知 `activity` / 不存在 `horseId` 调用训练 | 分别返回 `unknown_activity` / `not_found`；失败状态深相等、不消费 RNG、不写日志、不崩溃 | Sim |
| TRAIN-08 | P1 | 对照验证教练、训练场、性格加成 | 教练：训练增益 ×1.20、每日次数 +1、伤病风险 ×0.8、比赛分数 +2；`training_ring` 每级 ×1.12（L1 1.12、L2 1.24）；性格训练倍率（curious 1.05 全项、brave 勇气 1.15、hardy 耐力 1.15、spirited 1.06 全项）与公式一致 | Sim |
| TRAIN-09 | P0 | 固定 seed 多次训练（含勇气训练），检查伤病判定与风险修正 | 每次训练按 [SYS] §3.4 判定：先鞍伤（strength 0.11 / courage 0.07 / stamina 0.09，乘洁净<40 ×1.6、蹄部<30 ×1.1、当日第 n 次 `1+0.6(n−1)`、风险倍率），未触发再判勇气擦伤 0.06（训练后 mood<40 ×1.4）；每次训练至多新增 1 个伤病；新增伤病立即禁止后续训练并写日志；同 seed 结果一致 | Sim |
| TRAIN-10 | P0 | 金钱不足时训练（如 money=3、训练费 8/9）；再对比 money=100 | 零资金保底：`charged = min(money, cost)`（3 金币时扣 3，可为 0），训练仍 `ok=true`、效果不变、`moneyDelta = -charged`、余额不为负；资金充足时正常扣全额；不返回 `insufficient_funds` | Sim |
| TRAIN-11 | P1 | 检查训练面板 UI | 显示三项属性当前值/潜力上限/今日剩余次数与消耗；成功有属性上升反馈与时间提示（不推时钟）；次数用尽/幼驹/有伤病/潜力满时按钮禁用并显示中文原因（如“今日训练次数已用完”“有伤在身”“已达潜力上限”） | Manual |

### 3.5 比赛（COMP）

**赛事表（[SYS] §4.1；`src/data/competitions.ts`）**

| eventId | 名称 | 项目 | 级别 | 报名费 | 奖金（1/2/3） | 对手数 | rivalBase±spread | 权重（力/勇/耐） | 门槛 minStats（力/勇/耐） | minAgeDays |
|---|---|---|---|---|---|---|---|---|---|---|
| `sj_beginner` | 场地障碍赛·新秀杯 | 场地障碍 | 1 | 20 | 110 / 60 / 30 | 5 | 30 ± 9 | 0.45 / 0.35 / 0.20 | 20 / 18 / 20 | 0 |
| `sj_intermediate` | 场地障碍赛·风铃挑战赛 | 场地障碍 | 2 | 45 | 220 / 120 / 65 | 5 | 64 ± 12 | 0.45 / 0.35 / 0.20 | 36 / 32 / 32 | 60 |
| `sj_advanced` | 场地障碍赛·金风铃公开赛 | 场地障碍 | 3 | 90 | 520 / 290 / 150 | 6 | 82 ± 12 | 0.45 / 0.35 / 0.20 | 55 / 50 / 48 | 120 |
| `xc_beginner` | 越野赛·林间小径 | 越野 | 1 | 20 | 110 / 60 / 30 | 5 | 30 ± 9 | 0.25 / 0.30 / 0.45 | 20 / 18 / 20 | 0 |
| `xc_intermediate` | 越野赛·溪谷穿越 | 越野 | 2 | 45 | 220 / 120 / 65 | 5 | 64 ± 13 | 0.25 / 0.30 / 0.45 | 32 / 34 / 38 | 60 |
| `xc_advanced` | 越野赛·风铃山径 | 越野 | 3 | 90 | 540 / 300 / 155 | 6 | 82 ± 13 | 0.25 / 0.30 / 0.45 | 48 / 55 / 58 | 120 |

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| COMP-01 | P0 | 晚霞（成年、健康、无伤病、满足门槛）分别报名 `sj_beginner` 与 `xc_beginner`（用克隆状态） | 返回 `CompetitionResult` 含 `eventId/eventName/discipline/horseId/score/placement/totalEntrants/prize/entryFee/net/rivals/breakdown/statDeltas/moneyDelta`；扣 20 报名费、按名次入账 `110/60/30` 或 0；`totals.competitions+1`、`totals.earned+=prize`、`totals.spent+=20`；名次第 1 时 `totals.wins+1`；`lastCompetedDay=day` | Sim + Manual |
| COMP-02 | P0 | 按 [SYS] §4.3 成绩公式核对 `breakdown` | 场地障碍 `statScore = 0.45×muscle+0.35×courage+0.20×stamina`；越野 `0.25/0.30/0.45`；`wellness=(0.6×health+0.4×mood)/100`；`form=0.80+0.20×wellness`；`traitBonus`：brave 越野 +3、steady 场地障碍 +3；`staffBonus`：教练 +2；`randomDelta∈[−4,4]`；`score=round1(max(0, statScore×form+traitBonus+staffBonus+randomDelta))`；晚霞场地障碍无加成时典型分数 25.7–33.7；`breakdown` 字段与公式一致 | Sim |
| COMP-03 | P0 | 同一 state 克隆两份，分别调用相同 `enterCompetition(horseId,eventId)` 两次 | 两次 `score/placement/prize/rivals/net` 完全一致（可复现）；RNG 消费顺序：玩家随机浮动 1 次 → 对手名字/成绩每名 2 次 → 擦伤判定 1 次；结果不含 NaN/负奖金 | Sim |
| COMP-04 | P0 | A 组属性显著高于 B 组（其他相同），各模拟 ≥30 次（固定种子序列），障碍与越野分别做 | A 组平均分 > B 组平均分，且 A 组平均名次数值更小；两种项目权重差异符合 [SYS]（障碍偏力/勇、越野偏耐/勇） | Sim |
| COMP-05 | P0 | 逐项验证失败条件：未知 `eventId`/`horseId`；幼驹；有伤病；`lastCompetedDay===day`；`ageDays<minAgeDays`；任一 `minStats` 不足；2/3 级赛事 `money<45/90` | 分别返回 `not_found`、`foal`、`condition`、`rest`、`min_age`、`min_stats`、`insufficient_funds`；`ok=false` 且 `score=0, placement=0, prize=0, net=0, rivals=[], moneyDelta=0`；`state` 深相等不变、不扣报名费、不消费 RNG | Sim + Manual |
| COMP-06 | P0 | 同一匹马同日再次报名（任意赛事）；推进跨日后再报名 | 当日返回 `rest`；跨日后 `lastCompetedDay < day` 恢复资格；无每周场次上限，但每马每日严格 1 场 | Sim |
| COMP-07 | P0 | 零资金保底：`money=5` 报名 `sj_beginner`；`money=0` 报名 `xc_beginner`；再尝试 2/3 级赛事 | 1 级赛事允许：`charged=min(money,20)`（5/0），`entryFee=charged`、`net=prize−charged`、`moneyDelta=net`，余额不为负；2/3 级返回 `insufficient_funds` 状态不变；恢复正常资金后照常扣 20/45/90 | Sim |
| COMP-08 | P0 | 完成一场比赛后核对结算明细与副作用 | 名次第 1 心情 +12、第 2–3 名 +6、第 4 名及以后 −6；`cleanliness−8`、`hoof−4`、`health−2`（clamp 0..100）；擦伤概率：场地障碍 0.08 / 越野 0.18 × 鞍具室 0.75 × 兽医 0.7 × 性格风险倍率，命中添加 `scrape`（已存在不重复）并写日志；`competitionLog` 追加记录且最多 80 条（超出移除最旧）；`lastCompetedDay=day` | Sim |
| COMP-09 | P1 | 核对对手生成、名次与奖金规则 | 对手成绩在 `[rivalBase−spread, rivalBase+spread]` 内（`round1`、不低于 0），对手按成绩降序；`placement = 1 + count(rival.score > score)`（同分玩家在前）；仅前 3 名有奖金，第 4 名及以后 0；入榜/排名与结果一致 | Sim |
| COMP-10 | P0 | 30 天模拟（固定 seed，参考 [SYS] §8 策略）检查赛事经济 | 不出现 NaN/负值/无限刷钱；入场费与奖金收支与 [SYS] 一致；参考基线 5 个种子第 31 天资金约 665–1,194，现金大多在 400–1,100 区间（不可据此判失败，但若明显偏离需回报策划确认） | Sim |
| COMP-11 | P1 | 比赛界面与结果弹窗走查 | 列出 6 个赛事的名称、报名费、奖金、门槛（属性/年龄）、当前马是否满足及缺什么；选择赛事有二次确认显示报名费；结果弹窗显示赛事名/马名/名次/分数/奖金−报名费净额/评语；关闭后无残留遮罩，状态与模拟层一致 | Manual |
| COMP-12 | P2 | 快速重复点击“参赛”/确认按钮 | 仅结算一次，不重复扣费/发奖；按钮在结算/动画期间禁用；见 EDGE-07 | Manual + Sim |

### 3.6 繁育（BREED）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| BREED-01 | P0 | 开局（未买种公马）调用 `previewBreeding(state,'h1','h2')` 等非法状态；再买松风后调用 `previewBreeding(晚霞, 松风)` | 无种公马/无母马等返回 `ok=false, canBreed=false` 与中文 `blockers`（如 `not_stallion`）；合法组合返回 `fee=90`、`possibleCoats/possibleMarkings/possibleTraits`；**无副作用**：不扣钱、不改状态、不消费 `rngState`；未建 `breeding_lab` 时 `detailed=false` 且 `message` 提示建实验室可看概率；函数可重复调用结果一致 | Sim + Manual |
| BREED-02 | P0 | 建造 `breeding_lab`（650）后再次预览晚霞×松风 | `detailed=true`；`coatProbabilities` 和为 1，且晚霞×松风为 **bay 37.5% / black 12.5% / chestnut 50%**；白斑组合 blaze+stockings、blaze+socks、star+stockings、star+socks 各 25%（`markingProbabilities` 反映出现概率）；`potentialRange` 为均值 ±8（clamp 50..100；半同胞各 −4）；`expectedStats` 出生三维期望约 9（8–10）；`sampleOutcomes` 最多 8 条按概率降序；`traitProbabilities` 反映 65% 亲本继承 + 12% 变异 | Sim |
| BREED-03 | P0 | 合法组合（晚霞 × 松风、资金充足、有空位）调用 `breedHorses` | `ok=true`；扣 90 金币且 `totals.spent+=90`；**立即产下幼驹**（无孕期中转）加入 `state.horses` 且不覆盖已有马；幼驹：`id` 唯一（`h{n}`，不与历史冲突）、`sex='foal'`、`biologicalSex` 为 mare/stallion（50/50）、`ageDays=0`、`bornOnDay=day`、`generation=max(双亲)+1`、`pedigree.sireId/damId` 与 sireName/damName 正确、`conditions=[]`、`lastCompetedDay=0`、`trainedToday=0`、`careToday` 全 0、`breedingCooldownUntilDay=0`；`coat/markings/genotype` 来自遗传规则；`stats` 三维 5..20 且 ≤ `potential`，health 88/clean 85/hoof 82/mood 74；`traits` 最多 3、来自遗传池；`totals.foals+1`、写繁育日志 | Sim + Manual |
| BREED-04 | P0 | 母马冷却与父本冷却 | 成功后 `dam.breedingCooldownUntilDay = day + 10`；第 10 天前（`day < 该值`）再次以该母马繁育返回 `cooldown`；`day === 该值`（如第 1 天配种→第 11 天）恢复；种公马无冷却，同一天可与多匹母马配种 | Sim |
| BREED-05 | P0 | 逐一验证非法组合：不存在亲本、同一匹、母本非 mare、父本非 stallion、任一方有伤病、任一方 `health<40`、母马冷却中、近亲（直系亲子/全同胞）、马厩满、`money<90` | 返回对应错误码 `not_found/same_horse/not_mare/not_stallion/condition/unhealthy/cooldown/inbred/stable_full/insufficient_funds`；`previewBreeding` 同样 `canBreed=false` 并给出 blockers；`breedHorses` 失败时 `state` 深相等不变、不扣费、不消费 RNG、不产驹 | Sim + Manual |
| BREED-06 | P0 | 近亲规则：父子/母女（直系）与同父同母（全同胞）配对；半同胞（同父异母或同母异父）配对 | 直系亲子与全同胞禁止（`inbred`），状态不变；半同胞允许但幼驹三项潜力各 −4（下限 50），`previewBreeding` 的 `potentialRange` 同步 −4 且 `message` 提示“血缘较近，幼驹潜力会下降 4 点”；初始/马市马父母为 null，不误判；卖出亲本后谱系仍保留 id，近亲判定仍生效 | Sim |
| BREED-07 | P0 | 固定 seed 克隆同一 state 各 `breedHorses` 一次；再换 seed/亲本多次采样 | 同状态两次幼驹结果（基因型/毛色/白斑/性格/潜力/出生三维/性别/名字）完全一致；不同 seed 允许不同但均落在预览候选/区间内；随机数消费顺序符合 [SYS] §5.9；多次采样毛色/性格分布合理 | Sim |
| BREED-08 | P1 | 无可用种公马/母马场景：开局只有晚霞（母马）尝试繁育；卖出所有种公马；母马冷却/健康<40/伤病中；仅有种公马无母马 | 繁育入口与预览给出明确空状态/不可行原因（“暂无可用种公马/母马”“需要先治疗/休养”等），确认按钮禁用；接口返回对应错误；不扣费、不崩溃；买松风后可正常繁育 | Sim + Manual |
| BREED-09 | P0 | 幼驹成长：新生驹推进至 `ageDays>=14`（跨日）；马市小石头（4 天）推进 10 次跨日 | 幼驹 0–13 天为 `foal`，可照料/可出售（×0.55），不可训练/参赛/繁育；跨日结算步骤 1 达到 14 天即变为 `biologicalSex`，三维各 +2、心情 +4，写日志；之后可训练/参赛/繁育；小石头 10 次跨日后成年为种公马 | Sim + Manual |
| BREED-10 | P1 | 马厩满（初始容量 3）时配种；扩建 `stable_expand` 到 5 后再配种 | 满员返回 `stable_full`（“马厩已满，请先扩建”），不扣费、不产驹；扩建后 `capacity=5` 可正常产驹且 `horses.length ≤ capacity`；不产生“幽灵马” | Sim + Manual |
| BREED-11 | P1 | 繁育实验室界面走查 | 可从母马/种公马列表选择；预览区分基础/详细（已建实验室后显示精确概率、潜力区间、出生能力预测与示例组合）；确认前不扣钱不改状态；确认时展示配种费 90；成功显示新生幼驹与遗传结果；失败显示原因；无 console 报错 | Manual |
| BREED-12 | P2 | 连续繁育/多次产驹与名字池 | 连续合法繁育每次独立消费 RNG、正确扣费、各自幼驹 id/名字不冲突；名字从名字池抽取，池空时生成唯一后缀；多代后 `generation` 递增、pedigree 正确 | Sim |

### 3.7 经济、升级、马市与出售（ECON）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| ECON-01 | P0 | 新开局核对初始资产与可售参考值 | 金钱 1200；仅晚霞（`h1`）；容量 3；无员工/升级/已购马市；`nextHorseId=2`；`getHorseSaleValue(晚霞)===447`；所有数值有限非 NaN | Sim |
| ECON-02 | P0 | 马市购买：买松风（600）、月光（520）、小石头（220）；检查容量 3 下的第 4 匹购买 | `buyHorse(state, offerId)` 成功扣款、加入新 id 马匹（名字重名时加后缀）、重置临时状态、`market.purchased` 记录；同一报价再次购买 `already_purchased`；满员 `stable_full`；钱不够 `insufficient_funds`；不存在的报价 `not_found`；失败状态不变；价格 600/520/220 ≥ 卖价（松风 582、月光 515），买入立即卖出不获利 | Sim + Manual |
| ECON-03 | P0 | 购买 `stable_expand` 连续 4 次（每次资金充足）：420 → 760 → 1300 → 再买 | 容量依次 3→5→7→9；每次扣款正确、`upgrades.stable_expand` 等级 1/2/3；每日马厩基础维护 12→15→18→21；第 4 次返回 `max_level`，不扣费、状态不变；`insufficient_funds` 时拒绝并不改状态 | Sim + Manual |
| ECON-04 | P0 | 验证其余升级项（`training_ring` 380/700 上限2；`breeding_lab` 650 上限1；`tack_room` 340 上限1；`feed_store` 300 上限1；`vet_kit` 280 上限1） | 逐级价格/上限正确；效果立即生效（训练场每级 +12%、鞍具室训练伤病 ×0.6/比赛擦伤 ×0.75、饲料仓维护折扣、医疗箱治疗费 ×0.7 且医疗 +4 健康、繁育实验室解锁详细预览）；满级 `max_level`；未知 id `not_found`；资金不足 `insufficient_funds`；失败状态不变 | Sim + Manual |
| ECON-05 | P0 | 出售马匹：尝试卖最后一匹晚霞；买松风后卖松风；卖幼驹；卖带伤/高龄马；卖后再次操作该马 | 仅 1 匹时返回 `last_horse`（不能卖最后一匹）；其余可卖：`money += getHorseSaleValue(horse)`、`totals.earned += value`、从 `horses` 移除、写日志；之后照料/训练/出售该 id 返回 `not_found`；估算公式 `base=120+2.2×statSum+0.6×potentialSum+毛色加成`，乘 `0.70+0.30×health/100`，幼驹 ×0.55、`ageDays>2400` ×0.80、每伤病 −40、最低 40；参考价 松风 582、月光 515、小石头 168；选中马被卖时 UI 切到其他马或空状态 | Sim + Manual |
| ECON-06 | P0 | 按 [SYS] §6.9 验证每日维护公式与样例 | 公式 `total = max(0, 12+3×扩建等级 + 6×马数 − 饲料仓折扣) + Σ日薪`；样例：开局 1 马 = 18；3 马 = 30；3 马+马工 = 48；3 马+马工+教练 = 78；4 马+马工+教练+扩建1级 = 87；4 马+同上+饲料仓 = 79（`round(39×0.2)=8`）；5 马+马工+教练+扩建1+饲料仓 = 84；`getUpkeepBreakdown` 各字段与 `getDailyUpkeep` 一致 | Sim |
| ECON-07 | P0 | 资金不足时分别尝试：喂食（<5）、2/3 级赛事（<45/<90）、繁育（<90）、升级、雇佣、马市买马 | 全部严格拒绝并返回 `insufficient_funds`；`state` 深相等不变、不扣费、不产生负余额/NaN；与训练/医疗/1 级赛事的零资金保底区分清楚（见 EDGE-03） | Sim + Manual |
| ECON-08 | P0 | 零资金不软锁：将 money 设为 0、仅剩 1 匹带伤且属性略低的马，按“免费医疗 → 免费训练至门槛 → 免费报名 1 级赛事 → 获奖金”走通 | 每一步按零资金保底可执行（`charged=0`），1 级赛事可抵押 0 报名并获得 110/60/30 奖金，余额恢复且始终 ≥0；不存在必须充值/等待真实时间/卖最后一匹马的死路 | Sim + Manual |
| ECON-09 | P1 | 30 天基准模拟（seed 20250601 及 1/42/777/123456，参考 [SYS] §8 策略） | 不出现 NaN、负值溢出、资金软锁、id 冲突、容量越界；参考第 31 天资金 665–1,194、现金多在 400–1,100（用于核对平衡，不替代单点断言）；30 天内可体验买马→繁育→幼驹成年→升级；不出现单一无限刷钱路径 | Sim |
| ECON-10 | P2 | 金额精度与统计 | 金钱始终为非负整数，不出现小数/`-0`/NaN；`totals.earned/spent/competitions/wins/foals` 与操作一致；卖出/奖金/退款累加正确 | Sim + Manual |
| ECON-11 | P1 | 商店/经营面板 UI 走查 | 马市显示报价、价格、已购/可买状态与原因（资金不足/马厩已满）；升级显示等级、下一级价格、效果与满级状态；出售显示估值与二次确认（不可逆提示）；购买/雇佣/出售后金钱、容量、列表即时刷新 | Manual |

### 3.8 员工（STAFF）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| STAFF-01 | P0 | 分别雇佣 `stablehand`（阿禾 100，日薪 18）、`trainer`（青岚 180，日薪 30）、`vet`（白露 220，日薪 38） | 各返回 `ok=true`，扣雇佣费、`totals.spent+=hireFee`，`state.staff` 追加 `{id,name,role,roleName,wagePerDay,hiredOnDay}`；重复雇佣返回 `already_hired`；未知 id `not_found`；资金不足 `insufficient_funds`；失败状态不变；M0 无解雇接口 | Sim + Manual |
| STAFF-02 | P0 | 对照组：相同状态 A 无员工、B 雇马工，均 `tickHour(state,24)` 不手动照料 | B 组在跨日结算步骤 2 获得 `cleanliness+14、hoof+12、mood+5、health+2`（clamp 100）；自然发病概率 ×0.7；B 组照料相关属性至少一项高于 A 组且差值符合规则；不影响其他结算顺序 | Sim |
| STAFF-03 | P0 | 对照组：无教练 vs 有教练，验证训练次数、增益、风险与比赛加成 | 有教练：`getTrainingSessionsMax=3`（立即生效）、训练增益 ×1.20、训练伤病风险 ×0.8、比赛成绩 +2；同条件对比高于无教练组；失败/边界按 [SYS] | Sim |
| STAFF-04 | P0 | 对照组：无兽医 vs 有兽医（含伤病马、医疗操作、比赛）；固定 seed 多次跨日 | 有兽医：治疗费 ×0.6 立即生效（30/40/20 → 18/24/12）；每日跨日健康 +1；对每匹有伤病的马按 `nextRandom()<0.45` 自动治愈最高优先级 1 个伤病并 health+3、mood+3、写日志（无伤病不消费该随机数）；比赛擦伤风险 ×0.7；固定 seed 结果可复现 | Sim |
| STAFF-05 | P1 | 验证员工工资计入每日维护、折扣范围与雇佣日 | 跨天 `staffCost = Σ wagePerDay`（18/30/38 组合正确）；工资不参与饲料仓 20% 折扣；`hiredOnDay` 仅记录、不按天折算，雇佣当天当次维护即计入（下一次跨日）；员工效果与维护费顺序符合 [SYS] §1.5 | Sim |
| STAFF-06 | P1 | 雇佣后重复/边界：资金不足、连续点击、满员/多员工组合 | 资金不足严格拒绝；已雇佣不可重复扣费；3 名员工全部雇佣后 `staff.length=3`、日薪合计 86；`getUpkeepBreakdown().staff` 正确 | Sim |
| STAFF-07 | P2 | 员工/经营界面展示 | 显示员工姓名、角色、雇佣费、日薪、精确效果说明；已雇佣状态清晰；由于 M0 不可解雇，界面有“日薪 X、不可解雇”提示；无 console 报错 | Manual |

### 3.9 存档（SAVE）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| SAVE-01 | P0 | 执行任意状态变更操作（照料/训练/比赛/繁育/购买/雇佣/出售/跨日）后检查 `localStorage` | 写入键 `windbell_ranch_save`；内容可解析，包含 `version: 1`、`savedAt`、完整 `state`、`ui`（`selectedHorseId/guideSeen/goals`）；写入发生在操作结算之后；HUD 显示“已保存”；`serialize(state)` 输出确定性的 `{version:1,state}`（不含时间戳） | Manual + Sim |
| SAVE-02 | P0 | 操作后刷新页面或关闭标签页重开 | 自动读档恢复：金钱、`day/hour`、马匹（含幼驹、属性、潜力、基因型、血统、性格、伤病、冷却/次数计数）、员工、升级、马市已购、`competitionLog`、`journal`、`totals`、`nextHorseId`、`rngState/seed`、选中马、目标勾选、引导已读状态与刷新前一致；不被新游戏覆盖；不重复弹引导 | Manual |
| SAVE-03 | P0 | 在每个核心操作后立即刷新（不等待） | 操作后立即落盘或不超过约定延迟；刷新后金钱/马匹/属性/条件/时间/员工/升级/目标状态不丢失、不重复结算 | Manual |
| SAVE-04 | P0 | 任意状态 `serialize` → `JSON.parse` → `deserialize`；再次序列化对比 | 游戏语义状态与保存前深相等；同状态重复 `serialize` 输出字符串完全一致；读档后立即执行任意操作不报错；新马 id 继续 `nextHorseId` 且不与既有/历史冲突；`savedAt`/`ui` 不入 `GameState` 本体 | Sim |
| SAVE-05 | P0 | 存档损坏：把 `windbell_ranch_save` 改为非法 JSON、空串、`{"version":99,...}`、缺字段（去掉 horses/stats）、非法值（`money:-1`、`hour:24`、`day:0`、非数组 horses）后刷新 | 不白屏、不抛未捕获异常；`deserialize/validateState` 抛出对应 `SaveError`（`parse`/`version`/`invalid`）；UI 将原始损坏内容备份到 `windbell_ranch_save_backup`、移除主档并以友好提示回退到新游戏（初始晚霞+1200 币）；无 NaN 属性/undefined 马匹/死循环弹窗；再次刷新可正常进入 | Manual + Sim |
| SAVE-06 | P1 | 正常游玩 2 天后检查存档体积、日志上限与读档耗时 | 序列化长度 < 1 MB（预期 < 50 KB）；`journal ≤ 60`、`competitionLog ≤ 80`（超出移除最旧）；读档解析不影响首屏（< 100 ms） | Manual + Sim |
| SAVE-07 | P1 | 损坏回退后重启两次；检查备份键 | 首次损坏回退后 `windbell_ranch_save_backup` 保存原始内容；随后正常写入新的主存档；再次重启能读取新档且不反复报错；之后若再次损坏按同样流程备份 | Manual |
| SAVE-08 | P0 | localStorage 不可用/配额满：禁用 storage 或模拟 `setItem` 抛 `QuotaExceededError`，执行操作并刷新 | 探测失败时进入内存模式：游戏可正常游玩、不崩溃、不反复弹窗；HUD/Toast 非阻塞提示“存档暂不可用/本地存储空间不足”；配额异常时给出对应提示；不产生未捕获异常 | Manual |
| SAVE-09 | P1 | UI 元数据清洗：删除 `ui` 字段、写入错误类型、`selectedHorseId` 指向不存在马；检查目标推断 | 缺失/非法 `ui` 恢复默认值；`selectedHorseId` 无效时回退到第一匹马；目标勾选可从 `journal.kind`（care/train）、`totals.competitions/foals`、`staff/upgrades` 推断；`guideSeen` 为 true 后不再弹引导；元数据随存档持久化 | Sim + Manual |
| SAVE-10 | P2 | 多标签页同时打开；操作后立刻关闭标签页再打开 | 不出现数据互相覆盖导致存档损坏的严重问题（至少最后写入者一致、刷新后可用）；最近一次已结算操作已持久化，存档不损坏 | Manual |

### 3.10 图书馆（LIB）

> 图书馆入口与面板已实现（`src/ui/panels.ts`），数据在 `src/data/library.ts`：**8 条**条目（分类：`story` 1 条、`care` 2 条、`training` 1 条、`competition` 1 条、`breeding` 3 条），当前均开局可读；`LibraryEntry` 预留 `unlockDay` / `unlockUpgrade` 字段，`getUnlockedLibraryEntries` 已支持解锁过滤。

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| LIB-01 | P0 | 点击主界面“图书馆”入口 | 面板正常打开，标题为“图书馆”，显示分类页签与 8 条条目（风铃马场的故事 / 照料入门 / 常见伤病手册 / 训练与潜力 / 赛场规则与奖金 / 毛色遗传浅说 / 白斑从何而来 / 繁育与幼驹）；无 Console 报错；主场景操作不被破坏 | Manual |
| LIB-02 | P1 | 逐条浏览并切换分类/条目 | 标题、摘要、正文段落正确完整显示；切换无残留、无空白页；长内容可滚动；图标正常显示 | Manual |
| LIB-03 | P1 | 关闭图书馆（关闭按钮 / ESC / 遮罩，按最终交互） | 面板关闭并回到主场景；游戏状态不丢失；遮罩不残留、不误触底层按钮 | Manual |
| LIB-04 | P1 | 解锁逻辑（按数据配置验证） | 当前 8 条均无解锁限制 → 开局全部可见；`getUnlockedLibraryEntries` 对配置了 `unlockDay`（`state.day >= unlockDay`）或 `unlockUpgrade`（对应升级等级 > 0）的条目按规则过滤；若后续并入带解锁条件的条目，验证读到/达到条件后出现且随存档保持 | Sim + Manual |
| LIB-05 | P1 | 打开图书馆时观察时间/暂停与背景场景 | 行为与设计一致：不推进时钟/不产生跨日结算；关闭后主场景时间与状态无错乱；不触发底层操作 | Manual |
| LIB-06 | P2 | 图书馆内图标/素材加载与缺失兜底 | UI 图标正常加载；若某 SVG 缺失显示占位或隐藏而不裂图/不崩溃；见 EDGE-01 | Manual |
| LIB-07 | P2 | 1280×800 窄窗口下打开图书馆 | 条目列表可滚动，关闭按钮始终可见；不遮挡主界面导致无法退出 | Manual |

### 3.11 界面、交互、美术与性能（UI/ART/PERF）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| ART-01 | P0 | 走查全部主要界面与马匹/幼驹/背景 | 视觉为暖色手绘绘本风；无高饱和霓虹/赛博渐变/像素风；无参考游戏雷同素材；场景背景、马匹、幼驹均来自 `public/assets/art/` 的 `/assets/art/...` SVG | Manual |
| ART-02 | P1 | 检查全部 SVG 资源 | 单文件 < 150 KB、透明背景、viewBox 比例与清单一致、XML 合法；`/assets/art/` 引用均能在 `public/assets/art` 找到对应文件；`qa/smoke.mjs` 无缺失 FAIL | Smoke + Manual |
| ART-03 | P1 | 快速切换选中马匹/时间背景/界面 | 素材切换无明显闪烁、错图、残影；Canvas 无持续内存增长；加载失败有可见占位而不白屏 | Manual |
| UI-01 | P0 | 检查弹窗（训练/比赛/比赛结果/繁育/商店/员工/图书馆/目标/日结算/确认框）打开与关闭 | 同一时刻不叠加冲突弹窗；遮罩下无法误触底层操作；关闭后状态/金钱/马匹与模拟层同步刷新；无残留禁用遮罩 | Manual |
| UI-02 | P1 | 检查所有按钮禁用态与原因 | 不满足条件时按钮禁用或点击后给出原因（中文）；不会出现可点但无任何反馈；禁用原因覆盖：资金不足、次数用尽、有伤病、幼驹、潜力上限、马厩已满、冷却中、无可用种马/母马等 | Manual |
| UI-03 | P1 | 全界面中文文案与数值显示 | 全部简体中文；无乱码、无 `undefined`/`NaN`/`null`/调试占位文本；金钱为整数、属性保留 1 位小数以内、百分比/概率格式一致 | Manual |
| UI-04 | P2 | 键盘可达性基本检查 | Tab 能到达主要按钮；ESC 能关闭当前弹窗；焦点不明显丢失；Enter 可触发主要确认操作 | Manual |
| PERF-01 | P1 | 连续运行 5 分钟并反复拖动刷毛/切换马匹/开合弹窗/训练/比赛 | 交互反馈延迟 < 100 ms；动画流畅无明显掉帧（目标 60fps）；DevTools Memory 无持续增长泄漏；刷毛粒子数量受控 | Manual |
| PERF-02 | P0 | 离线运行 `npm run build` 产物（本地静态服务，断网）走完主循环 | 运行时不发起任何外部网络请求（Network 无第三方域名）；无未捕获异常；全部素材本地加载；`dist/index.html` 非空且引用资源完整 | Manual + Smoke |
| PERF-03 | P2 | 页面长时间停留/后台恢复 | 不出现计时器叠加、内存暴涨、Canvas 尺寸错乱；HUD 刷新正常 | Manual |

### 3.12 引导与目标卡（GUIDE / 对应 AC-F9）

| 用例 ID | 优先级 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|
| GUIDE-01 | P0 | 首次打开（无存档）进入主场景 | 自动出现简短引导/目标卡（≤5 步或 1 张目标卡），说明核心循环“照料→训练→比赛→繁育→扩建/雇佣”（含“去马市挑种公马”的指引）；可一键跳过；引导层不阻塞主场景操作超过必要范围 | Manual |
| GUIDE-02 | P1 | 跳过/完成引导后刷新或重开 | `guideSeen` 随存档/元数据保存，引导不再重复弹出 | Manual + Sim |
| GUIDE-03 | P1 | 查看循环目标清单并逐一达成 5 项目标：照料 1 次 / 训练 1 次 / 参赛 1 次 / 迎来幼驹 / 升级或雇佣 1 次 | 每项达成后自动勾选并提示；读档后勾选保留；旧存档缺失目标元数据时从 `journal.kind`、`totals.competitions/foals`、`staff/upgrades` 推断回填 | Manual + Sim |
| GUIDE-04 | P1 | 遍历所有按钮与禁用态 | 按钮均有中文标签；禁用时悬停或旁侧可见中文原因（如“健康不足，先治疗”“资金不足”“今日训练次数已用完”“马厩已满，请先扩建”）；见 UI-02 | Manual |
| GUIDE-05 | P1 | 全界面文案与关键操作确认走查 | 全部简体中文，无未翻译英文/`undefined`/`NaN`/调试占位；参赛、繁育、出售、重新开始等关键操作有二次确认或明确结果反馈 | Manual |
| GUIDE-06 | P1 | 新玩家 5 分钟路径：按引导完成 照料→训练→比赛→繁育预览 | 新用户无需外部文档即可走通：照料晚霞 → 训练 → 报名 `sj_beginner`/`xc_beginner` 拿奖金 → 去马市买松风（600）→ 看到繁育预览（费用 90）；全程无阻断报错 | Manual |

---

## 4. 边界与异常用例

> 这些用例重点验证“永不崩溃、永不产生非法数值、永不丢数据、永不软锁”四条底线。

| 用例 ID | 优先级 | 场景 | 操作步骤 | 预期结果 | 自动化建议 |
|---|---|---|---|---|---|
| EDGE-01 | P0 | **素材缺失兜底** | 在 DevTools Network 中 Block 某个 `/assets/art/**` 请求（或临时改名一个非关键 SVG，如 `public/assets/art/bg/stable_yard.svg`），刷新进入对应界面 | 页面不白屏、不崩溃；缺失素材显示占位图/内置矢量兜底或安全跳过绘制（如 `AssetStore`/`horse.ts` 的兜底）；Console 有明确警告而非未捕获异常；其余素材正常显示；验完恢复文件 | Manual + Smoke |
| EDGE-02 | P0 | **损坏存档** | 向 `windbell_ranch_save` 写入：① 非法 JSON（`"{bad json"`）；② 空字符串；③ 结构错误（`{"money":"abc"}`、缺 `horses`/`stats`）；④ 未知版本 `{"version":99,"state":{}}`；⑤ 非法值（`money:-1`、`hour:24`、`day:0`）；⑥ 截断字符串，刷新页面 | 不白屏、不抛未捕获异常；`deserialize/validateState` 抛 `SaveError`（`parse`/`version`/`invalid`）；UI 将原始内容备份到 `windbell_ranch_save_backup`、清主档并提示“存档损坏/不兼容，已备份并开始新游戏”；回退状态为干净新开局（晚霞+1200），无 NaN/undefined/死循环弹窗；再次刷新可正常进入 | Manual + Sim |
| EDGE-03 | P0 | **金钱不足（区分严格校验与零资金保底）** | 分别测试：① 喂食（money<5）→ `insufficient_funds`；② 2/3 级赛事（money<45/90）→ `insufficient_funds`；③ 繁育（money<90）→ `insufficient_funds`；④ 升级/雇佣/马市买马余额不足 → `insufficient_funds`；⑤ 训练（money<8/9）、医疗（money<治疗费）、1 级赛事（money<20）→ 允许，`charged=min(money,cost)` | ①~④ 统一拒绝：`ok=false` + `insufficient_funds`，按钮禁用/提示“金钱不足”，`state` 深相等不变、无任何副作用；⑤ 按保底规则成功执行、效果不变、`moneyDelta=-charged`、余额不为负；所有入口均不出现负金钱/NaN；UI 禁用原因与 [SYS] 一致 | Sim + Manual |
| EDGE-04 | P0 | **余额不为负** | ① 金钱不足以支付每日维护/工资时跨日（如 10 vs 48）；② 连续多天 money=0 跨日；③ 金钱恰好等于成本；④ 零资金训练/医疗/1 级赛事扣费 | `charged=min(money,total)`，余额最低为 0，**绝不出现负数/`-0`/NaN**；不足部分不追缴、不产生负债；HUD/日结算摘要给出“资金不足/维护花费 X”；扣费与 `totals.spent` 只累加实际扣除值；恢复路径不被阻断 | Sim |
| EDGE-05 | P1 | **无可用种公马 / 母马** | ① 开局只有晚霞（母马），未买种公马直接打开繁育实验室/调用接口；② 只买种公马不买母马（无第二匹母马时晚霞仍是母马，可测卖出/冷却构造无母马）；③ 将唯一公马/母马设为不可繁育（冷却中/健康<40/有伤病）；④ 对应性别马全部不存在 | 繁育界面显示明确空状态或原因（“暂无可用种公马”并引导去马市，或“暂无可用母马”）；确认按钮禁用；`previewBreeding` 返回 `ok=false/canBreed=false` 与 `blockers`；`breedHorses` 返回 `not_stallion`/`not_mare`/`not_found`/`cooldown`/`unhealthy`/`condition` 等错误且 `state` 不变、不扣费、不崩溃；买松风后恢复正常 | Sim + Manual |
| EDGE-06 | P1 | **幼驹/马厩栏位已满** | ① 初始容量 3：晚霞 + 松风 + 月光（或幼驹）填满；② 尝试买第 4 匹（小石头）→ `stable_full`；③ 尝试繁育 → `stable_full`；④ 购买 `stable_expand` 1 级（容量 5，扣 420）后重试；⑤ 继续扩建至容量 9 再尝试超员 | 满员时拒绝并提示“马厩已满，请先扩建”；不扣费（繁育不扣 90、买马不扣款）、不丢失已有马匹、不产生“幽灵马”、`horses.length ≤ capacity`；升级后容量 5/7/9 立即生效，可正常购入/繁育；已有马匹不受升级影响 | Sim + Manual |
| EDGE-07 | P0 | **重复点击** | 对喂食/训练/比赛确认/繁育确认/升级/雇佣/买马/出售/重新开始按钮快速双击或连点（5 次以上）；对同一 `horseId` 连续调用模拟层接口 | 按设计节流/禁用或每次独立合法结算；**不得**重复扣费而状态只生效一次、不得重复发奖、不得重复生成幼驹、不得重复升级、不得数值越界；UI 按钮在请求/动画/弹窗期间禁用；最终状态与操作次数一致 | Manual + Sim |
| EDGE-08 | P0 | **刷新后状态保持** | 在每个核心操作（喂食/刷毛/清蹄/医疗/训练/比赛/繁育/买马/升级/雇佣/出售/时间推进/图书馆浏览/目标达成）后立即刷新页面 | 状态与刷新前一致（允许约定范围内的落盘时序）；金钱、马匹列表（含幼驹）、属性、潜力、伤病、冷却、每日次数、时间、员工、升级、马市已购、图鉴/目标状态均不丢失、不重复结算 | Manual |
| EDGE-09 | P1 | 非法/越界输入 | 对模拟层传入不存在的 `horseId/eventId/upgradeId/staffId/offerId/activity/action`；`quality` 为 `NaN`/负数/超大值；`tickHour` 传负数/`NaN`；`buyHorse` 传已购/不存在报价；`sellHorse` 传不存在马匹 | 返回对应错误码或安全忽略（`hours<=0/NaN` 不推进）；失败时 `state` 深相等、不消费 RNG、不写日志、不抛未捕获异常；`quality` 归一化到 `[0.25,1.5]`；不出现 NaN 传播 | Sim |
| EDGE-10 | P1 | 最后一匹马 / 无马可操作 | 仅剩晚霞时尝试出售 → `last_horse`；若通过测试构造 0 匹马状态，检查主界面与各入口 | 正常流程永远不能卖最后一匹（`last_horse`）；0 马边界下主场景显示“暂无马匹，去马市接一匹”空状态，照料/训练/比赛/繁育/出售入口禁用或安全返回 `not_found`，不崩溃 | Manual + Sim |
| EDGE-11 | P1 | 状态数值上下界与伤病 | 循环照料/训练/跨日把洁净/蹄部/心情/健康/三维推至上下限；叠加多种伤病；把健康打到 0；将潜力练满 | 所有 `stats` clamp `[0,100]` 并 `round1`、无 NaN；训练三维 ≤ 各自 `potential`（`potential ∈ [50,100]`）；健康最低 0 但**无死亡**、可继续医疗恢复；`conditions` 不重复、最多 3 种；伤病按优先级每次移除 1 个；不出现“越差收益越高” | Sim |
| EDGE-12 | P1 | localStorage 不可用 / 配额满 | 禁用 localStorage（或隐私模式/模拟 getItem/setItem 抛异常）、模拟 `QuotaExceededError` 后执行操作与刷新 | 游玩不中断（内存态）；非阻塞提示“存档暂不可用/本地存储空间不足”；不产生未捕获异常、不无限弹窗；恢复可用后下次保存成功 | Manual |
| EDGE-13 | P2 | 时间快进边界 | `tickHour(state, 0/-5/NaN)`、`tickHour(state, 24)`、`tickHour(state, 240)`、`advanceDay(state, 1/7)`、不传 hours；`hour=0` 时“结束今天” | `<=0/NaN` 完全 no-op；`24` 恰好 1 次跨日结算；`24×k` 恰好 k 次（维护费扣 k 次）；`advanceDay(days)` 等价 `tickHour(days×24)`；`结束今天` 在 `hour===0` 时传 24；不出现多结算/漏结算 | Sim |
| EDGE-14 | P2 | 存档跨版本/缺字段 | 使用旧版本/未知 `version`/缺少新字段（如缺 `market`/`totals`/`nextHorseId`/`ui`）的存档读取 | `version !== 1` 抛 `SaveError('version')` → 备份原档并回退新游戏并提示；缺必要字段抛 `invalid` → 同样兜底；`ui` 元数据缺失安全补默认值并保留游戏状态（不因 UI 元数据缺失丢掉主档） | Sim + Manual |
| EDGE-15 | P2 | 连续操作竞态 | 弹窗动画期间快速切换选中马并操作；日结算摘要尚未关闭时点击底层按钮 | 操作绑定正确的 `horseId`，不串马（A 马操作不会加到 B 马）；底层被遮罩阻止；关闭弹窗后 UI 与状态一致 | Manual |
| EDGE-16 | P2 | 页面卸载/关闭瞬间 | 操作后立即关闭标签页再打开；快速刷新 | 最近一次已结算操作已持久化（或最多丢失设计允许的瞬时 UI 状态）；存档不损坏；重开后可继续游玩 | Manual |
| EDGE-17 | P0 | 零资金软锁恢复 | money=0、仅剩 1 匹晚霞且带伤病、属性略低于 1 级赛门槛；按“免费医疗 → 免费训练补足 `minStats` → 零元报名 `sj_beginner`/`xc_beginner` → 获奖金”执行 | 每一步按 [SYS] §6.8 可执行：医疗/训练/1 级赛事 `charged=0` 成功；比赛获得 110/60/30 奖金后金钱恢复且 ≥0；全程无外部充值/真实等待/卖最后一匹马；不软锁、不出现负余额 | Sim |
| EDGE-18 | P1 | 每日次数与递减边界 | ① 同日喂食第 3 次；② 无教练训练第 3 次、有教练第 4 次；③ 同日第 2 场比赛；④ 连续多次 groom/hoof；⑤ 跨日后重试 | ① `already_done`；② `daily_limit`（教练上限 3）；③ `rest`；④ 效果按 `1/n` 递减且属性不超上限（无无限增益/无负增量）；⑤ 跨日全部重置（`careToday`、`trainedToday`、`lastCompetedDay` 比较失效）；失败不扣费不改状态 | Sim |
| EDGE-19 | P1 | 近亲/半同胞边界 | ① 晚霞×松风所生幼驹成年后与松风（父女）或晚霞（母子）配对；② 同父同母的两个后代配对；③ 同父异母/同母异父配对；④ 卖出亲本后再配对；⑤ 初始马/马市马（父母 null）配对 | ① 直系亲子 → `inbred` 禁止；② 全同胞 → `inbred` 禁止；③ 半同胞允许，幼驹三项潜力各 −4（下限 50），预览 `potentialRange` 同步 −4 并提示；④ 卖出亲本后谱系保留 id，判定仍生效；⑤ 父母 null 不误判为同胞；失败均不改状态/不扣费 | Sim |
| EDGE-20 | P1 | 升级上限与重复购买 | 对每个升级项连续购买超出上限（`stable_expand` 4 次、`training_ring` 3 次、其余 2 次）；资金不足时购买 | 满级后返回 `max_level`，不扣费、`state` 不变；各级扣款与效果正确；资金不足返回 `insufficient_funds` 且状态不变；升级不会改变已有马匹数量 | Sim |
| EDGE-21 | P1 | 容量/扩建联动 | 容量 3 时购买 2 匹马（晚霞 + 松风 + 月光 = 3）后尝试买小石头；扩建到 5 后买小石头/繁育；再连续扩建到 9 并尝试超员 | `getStableCapacity` 3/5/7/9；购买与繁育均按当前容量校验；满员返回 `stable_full`；扩建立即生效；任何路径 `horses.length ≤ capacity`；不覆盖已有马 | Sim + Manual |
| EDGE-22 | P2 | 随机确定性与无外部随机 | 固定 seed 执行完整操作序列两次；检查 `src/sim` 无 `Math.random/Date.now` 参与规则 | 两次最终状态与日志完全一致；失败操作不消费 RNG（`rngState` 不变）；读档后继续操作与未读档前同一路径结果一致；不同 seed 允许差异 | Sim |
| EDGE-23 | P2 | 兽医每日随机边界 | 固定 seed，有兽医且马匹无伤病 vs 有伤病跨日多次 | 无伤病马匹不消费兽医治愈判定随机数；有伤病按 45% 概率治愈优先级最高 1 个伤病并 health+3、mood+3、写日志；同一 seed 结果可复现；不影响后续 RNG 序列的确定性 | Sim |
| EDGE-24 | P2 | 30 天经济极端路径 | 连续 30 天完全不操作；以及按基准策略再投资；检查 NaN/负值/软锁/数值溢出 | 不操作：金钱被维护费扣到 0 为止，不为负，马匹健康最低 0 不死亡，无软锁；再投资：不出现单一无限刷钱路径、id 冲突、容量越界、NaN；结果可作为经济平衡回归参考 | Sim |

---

## 5. 浏览器手工验收清单

> 每轮验收按顺序执行，在 `[ ]` 中勾选；全部 P0 项通过方可视为 M0 可交付。打印/复制后逐项勾选。

### 5.1 环境与启动

- [ ] 使用 Chrome 或 Edge，重点窗口 1280×800 与 1920×1080；DevTools Console 开 Preserve log，Network 开 Disable cache
- [ ] `npm run dev` 启动成功（http://localhost:5173 可访问）
- [ ] 清空 `windbell_ranch_save` 与 `windbell_ranch_save_backup` 后刷新
- [ ] 页面首屏 3 秒内可交互，无白屏；Console 无红色未捕获错误
- [ ] Network 中所有 `/assets/art/**` 均 200、无 404、无外部域名请求；页面无裂图/黑块

### 5.2 核心玩法走查（按玩家路径，数值按 [SYS]）

- [ ] 新开局：第 1 天 08:00、金钱 1200、仅母马晚霞、初始容量 3；HUD 显示金钱/天数时段/马匹列表/选中高亮/存档状态；Canvas 渲染场景与晚霞
- [ ] 新手引导/目标卡：首次进入出现简短引导（可跳过），记录已读后不重复弹出；5 项循环目标（照料/训练/比赛/繁育/升级或雇佣）可勾选并持久化
- [ ] 选马切换（买第 2 匹马后）：HUD/面板/场景高亮同步，操作作用于新马且旧马不变
- [ ] 照料：喂食扣 5 币、同日 2 次且第 2 次减半、第 3 次禁用并提示；清蹄/快捷刷毛免费且重复效果递减；医疗在有伤病时可用并按优先级 1 次治 1 个，无伤病时禁用并提示“很健康，不需要治疗”
- [ ] 互动刷毛：激活工具后在马身有效区域内按住拖动 ≥ 阈值后松开，按覆盖/有效度/节奏计算质量并触发结算与视觉反馈；仅单击/区域外拖动不结算
- [ ] 训练：分别完成力量/勇气/耐力训练，属性提升且不超过各自潜力（晚霞力量上限 78 等）；当日 2 次用尽后禁用并提示，跨日重置；有教练后每日 3 次且增益更高
- [ ] 比赛：填写/查看 6 个赛事（`sj_beginner`/`sj_intermediate`/`sj_advanced`/`xc_beginner`/`xc_intermediate`/`xc_advanced`），显示报名费/奖金/门槛/是否满足；完成一场入门赛，确认报名费 20、结果弹窗显示名次/分数/奖金−报名费净额，奖金入账正确；同日再次报名提示已参赛
- [ ] 繁育：开局仅晚霞时繁育入口提示“暂无可用种公马/去马市”；去马市买松风（扣 600）后，打开实验室选择晚霞+松风，预览费用 90 且不扣钱不改状态；确认后扣 90、立即获得幼驹、双亲正确、母马进入 10 天休养；建繁育实验室后能看到精确概率
- [ ] 经营：马市买马（松风 600/月光 520/小石头 220，每项一次、需空位）；购买扩建（420，容量 3→5）效果可见；出售一匹马（二次确认）按估值加钱且马消失、不能卖最后一匹
- [ ] 员工：雇佣马工（100/日薪18）、教练（180/日薪30）、兽医（220/日薪38）；跨天后马工自动照料、兽医自动治疗/加健康、维护费包含日薪；教练使训练次数 2→3、增益更高；界面提示不可解雇
- [ ] 图书馆：打开、浏览 8 条条目与分类、关闭；内容完整且不卡住主界面
- [ ] 时间推进：推进 1 小时与“结束今天”跨日，时间/维护费/小时衰减/次次数重置/日结算摘要正确
- [ ] 重新开始：点击后先取消（无变化），再确认（清档回到第 1 天 08:00、1200 币、仅晚霞）
- [ ] 文案：全界面简体中文，无 `undefined`/`NaN`/未翻译英文；禁用按钮均显示中文原因

### 5.3 边界与异常抽查（每轮至少全做 P0）

- [ ] 素材兜底：Block/改名一个非关键 SVG 后刷新，不白屏、不崩溃、有占位/兜底，其余正常
- [ ] 损坏存档：向 `windbell_ranch_save` 写入非法 JSON、缺字段、`version:99` 后刷新，出现友好提示、原内容备份到 `windbell_ranch_save_backup`、回退新开局且可继续游玩
- [ ] 金钱不足（严格校验）：喂食余额<5、2/3 级赛事余额<45/90、繁育余额<90、升级/雇佣/买马余额不足 → 均被拦截且无副作用
- [ ] 零资金保底：money=0 时训练、医疗、1 级赛事可执行且扣 0，不出现负余额；1 级赛事获奖金后恢复
- [ ] 无可用种公马/母马：开局仅晚霞繁育入口给出明确空状态与去马市引导，不崩溃、不扣费
- [ ] 栏位已满：晚霞+松风+月光填满容量 3 后，买小石头/繁育被 `stable_full` 拦截且不扣费；扩建到 5 后成功
- [ ] 余额不为负：低金钱推进跨天，余额保持 ≥ 0，不追缴；连续 0 币跨日正常
- [ ] 重复点击：对消费/训练/比赛/繁育/升级/雇佣/买马/出售按钮连点，不重复扣费/发奖/产驹
- [ ] 刷新后状态保持：在每个核心操作后刷新，金钱/马匹/属性/时间/员工/升级/目标勾选一致且不重复结算
- [ ] localStorage 不可用：禁用后仍可游玩，出现非阻塞“存档暂不可用”提示，不反复弹窗
- [ ] 30 天模拟（脚本/测试）：不出现 NaN、负值溢出、资金软锁、id 冲突、容量越界

### 5.4 构建与自动化

- [ ] `npm test` 全部通过（记录用例数；覆盖 [SYS] 规则/边界/30 天模拟）
- [ ] `npm run build` 成功，无 TypeScript 报错
- [ ] `node qa/smoke.mjs` 退出码 0，FAIL 为 0（SKIP 项已确认原因）
- [ ] `npm run preview` 启动构建产物，按 5.2 抽查主流程可用（至少完成一次开局→照料→训练→比赛→刷新恢复）

### 5.5 存档与收尾

- [ ] 关闭标签页后重新打开，存档恢复成功并显示正确数据（含目标勾选、选中马、幼驹）
- [ ] 使用“重新开始”后旧数据被干净替换
- [ ] 测试结束：关闭不再需要的 dev/preview 进程，不残留后台服务
- [ ] 记录发现的问题（编号、复现步骤、截图/Console 日志、seed）并回报 Lead

---

## 6. 自动化测试策略

### 6.1 分层策略

| 层 | 工具 | 职责 | 运行命令 | 负责人 |
|---|---|---|---|---|
| 静态/工程冒烟 | `qa/smoke.mjs`（零依赖 Node） | 关键文件存在、`/assets/art/` 引用可解析、构建产物非空/引用完整 | `node qa/smoke.mjs` | tester |
| 模拟层单元测试 | Vitest（`tests/sim.test.ts` 及可扩展 `tests/**/*.test.ts`） | [SYS] 规则正确性、边界、不变量、确定性、存档序列化、30 天经济模拟 | `npm test` | developer-2 编写 / tester 用例评审与回归 |
| 类型与构建 | `tsc --noEmit` + Vite | 类型错误、构建失败、产物缺失 | `npm run build` | developer / Lead |
| 浏览器手工验收 | 第 5 节清单 | 渲染、交互、动画、素材兜底、刷新持久化 | 手工 | tester |

> 所有权约定：tester 不修改 `tests/`、`src/`、`package.json`、`qa/`（本轮仅维护 `docs/QA_PLAN.md` 与 `qa/**` 既有脚本文档）；测试用例设计写入本文件，由 developer-2 在 `tests/sim.test.ts` 实现，tester 通过运行结果与手工场景验收并回报缺口。

### 6.2 Vitest 模拟层测试设计（`tests/sim.test.ts`）

**基础原则**

- 只通过 `src/sim/index.ts` 公开导出调用（`createNewGame` / `tickHour` / `advanceDay` / `careAction` / `trainHorse` / `enterCompetition` / `previewBreeding` / `breedHorses` / `buyUpgrade` / `hireStaff` / `buyHorse` / `sellHorse` / `serialize` / `deserialize` / `validateState` 及 `getStableCapacity` / `getDailyUpkeep` / `getHorseSaleValue` / `getTrainingSessionsMax` 等选择器），不依赖内部实现细节。
- 固定 `seed`（如 `createNewGame(20250601)`）保证可复现；对随机结果做区间/集合断言，不断言单一具体名次/毛色，除非按概率区间验证。
- 每个测试独立新建状态（或 `structuredClone`），不共享可变对象；对比失败前后快照用 `expect(state).toEqual(before)`。

**必测类别与建议用例**

| 类别 | 建议用例（对应本文件用例 ID；数值按 [SYS]） |
|---|---|
| 初始状态 | 第 1 天 08:00、1200 币、仅晚霞、容量 3、`nextHorseId=2`；同 seed 深相等；id 唯一（BOOT-01/05, ECON-01） |
| 时间推进 | 默认 1 小时；`hours<=0/NaN` no-op；24 小时触发 1 次跨日；衰减数值；跨日固定顺序与幂等；幼驹 14 天成年（TIME-01~10, EDGE-13） |
| 照料 | 喂食 5 币/2 次/第二次减半；刷毛/清蹄 38/32 与 1/n 递减；医疗优先级 30/40/20 与折扣；quality 归一化；失败错误码（CARE-01~13） |
| 训练 | 三项费用与增益公式/递减；每日 2 次（教练 3 次）；潜力上限；伤病禁止；幼驹禁止；教练/训练场/性格加成；伤病风险；零资金保底（TRAIN-01~11） |
| 比赛 | 6 赛事数值表；成绩公式与 breakdown；同 seed 可复现；A/B 对照 ≥30 次；全部资格失败条件；每马每日 1 场；1 级零资金保底；结算消耗/擦伤/日志上限（COMP-01~10） |
| 繁育 | 预览无副作用；详细预览门槛；晚霞×松风概率；幼驹字段/双亲/cooldown 10 天；非法组合；近亲/半同胞；满员/资金不足；幼驹成年（BREED-01~12, EDGE-19） |
| 经济与升级 | 马市三报价/一次购买/容量/资金；6 项升级价格/上限/效果；出售公式/最后一批保护；维护公式全部样例；零资金保底边界与恢复路径（ECON-01~11, STAFF-05/06, EDGE-03/04/17/20/21） |
| 员工 | 雇佣校验/费用/重复；马工/教练/兽医对照实验；工资入维护；随机确定性（STAFF-01~06, EDGE-23） |
| 存档 | `serialize` 确定性；序列化→反序列化深相等；`validateState` 各类损坏输入；`rngState`/`nextHorseId` 恢复；版本不匹配错误码（SAVE-01~09, EDGE-02/14） |
| 不变量（property/fuzz） | 固定 seed 随机执行 300~500 步合法操作，每步后断言：`money` 为非负整数且 finite；所有 `stats` 在 `[0,100]` 且 finite；训练三维 ≤ `potential`（50..100）；`horses.length ≤ capacity`；马匹 id/名字唯一；`pedigree` 引用可解析或 null；`conditions` 无重复且最多 3；`journal ≤ 60`、`competitionLog ≤ 80`；不会出现负天数/负小时；失败操作 `rngState` 不变；同 seed 两次运行轨迹一致 |
| 30 天模拟 | 按 [SYS] §8 基准策略（买松风→配种→马工/教练→再投资）在 5 个 seed 上跑 30 天，断言无 NaN/负值/软锁/id 冲突/容量越界，并输出 D31 资金供平衡对照（COMP-10, ECON-09） |

**建议的通用不变量断言（每个操作后都可运行）**

```ts
function assertInvariants(state: GameState) {
  expect(Number.isInteger(state.money)).toBe(true);
  expect(state.money).toBeGreaterThanOrEqual(0);
  expect(state.day).toBeGreaterThanOrEqual(1);
  expect(state.hour).toBeGreaterThanOrEqual(0);
  expect(state.hour).toBeLessThanOrEqual(23);
  for (const h of state.horses) {
    for (const [k, v] of Object.entries(h.stats)) {
      expect(Number.isFinite(v), `${h.id}.stats.${k}`).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
    expect(h.stats.muscle).toBeLessThanOrEqual(h.potential.muscle);
    expect(h.stats.courage).toBeLessThanOrEqual(h.potential.courage);
    expect(h.stats.stamina).toBeLessThanOrEqual(h.potential.stamina);
    expect(new Set(h.conditions).size).toBe(h.conditions.length);
  }
  expect(new Set(state.horses.map((h) => h.id)).size).toBe(state.horses.length);
  expect(state.horses.length).toBeLessThanOrEqual(getStableCapacity(state));
  expect(state.journal.length).toBeLessThanOrEqual(60);
  expect(state.competitionLog.length).toBeLessThanOrEqual(80);
}
```

**“操作函数必须不抛异常 / 失败不改状态”测试**

- 对每个公开 API 传入非法参数，使用 `expect(() => fn(...)).not.toThrow()`，并断言返回 `ok=false`（或 `CompetitionResult.ok=false` / 预览 `canBreed=false`）且状态快照不变（`expect(state).toEqual(before)`），含 `rngState` 不变。
- 对 `careAction` 的 `quality` 传 `NaN` / `-1` / `999` 也不得把 NaN 写入状态（归一化为 1 / 0.25 / 1.5）。

**运行与记录**

- `npm test` 必须全绿；输出写入验收记录（通过用例数）。
- 若现有 `tests/sim.test.ts` 用例与 [SYS] 不一致，先回报 Lead 确认，不擅自改测试断言掩盖问题。

### 6.3 `qa/smoke.mjs` 冒烟脚本（既有，本轮不改动）

**用途**：无浏览器环境下快速确认工程骨架、素材引用与构建产物没有断裂，可在每次提交/合并后运行。

**检查内容**

1. **关键文件**：`index.html`、`src/main.ts`、`src/sim/index.ts`、`package.json` 存在且非空；`package.json` 可解析且含 `dev/build/test` 脚本（缺失时 WARN）。
2. **素材引用**：扫描 `src/**` 文本类源码与 `index.html` 中所有 `/assets/art/...` 引用，映射到 `public/assets/art/...` 校验：
   - 静态引用可带后缀或不带后缀（自动尝试 `.svg/.png/.webp/.jpg/.jpeg/.gif/.avif`）；
   - 模板字符串、字符串拼接、目录引用、glob `*.svg` 视为动态引用，校验其静态目录前缀存在（glob 额外校验有匹配文件）；
   - 缺失时逐条列出引用路径、原因与源码位置，记为 FAIL；源码中尚无任何 `/assets/art/` 引用时记为 SKIP 并注明。
3. **构建产物**：若 `dist/index.html` 存在，检查非空且体积合理（< 64 字节判 FAIL；> 5 MB 给 WARN），并校验其引用的本地 JS/CSS 等资源存在；若未构建则 SKIP 并注明。

**退出码**：`0` 通过（允许 SKIP/WARN）；`1` 存在 FAIL；`2` 脚本或参数异常。

### 6.4 回归与准入/准出标准

**进入验收（准入）**

- `npm run build` 成功；`npm test` 无失败；`node qa/smoke.mjs` 无 FAIL。
- Dev server 可启动，核心界面可打开。

**通过 M0 验收（准出）**

- 本文件第 3 节所有 **P0** 用例通过；第 4 节 **P0** 边界用例通过。
- 第 5 节手工验收清单全部勾选通过（P1 未通过项有 Lead 确认的豁免记录）。
- 无未解决的 P0 缺陷；P1 缺陷有明确处理结论。
- `node qa/smoke.mjs` 退出码为 0；`npm test` 全绿；`npm run build` 成功。
- [SYS] 定稿数值核对通过：开局 1200/晚霞/容量 3、松风 600、繁育 90/冷却 10 天/成年 14 天、每日训练 2（教练 3）、每日 1 场比赛、6 赛事表、员工 3 人、维护公式与样例。

---

## 7. 缺陷记录与回报格式

发现缺陷时按以下格式记录并回报 Lead（含在最终验收报告）：

```
[缺陷编号] 标题（模块-简短描述）
优先级：P0/P1/P2
环境：Chrome x.y / 1280×800 或 1920×1080 / 构建或 dev / seed
复现步骤：
  1. ...
  2. ...
预期结果：（注明依据 [SYS] 章节或本计划用例 ID）
实际结果：
证据：Console 报错 / 截图 / 存档片段 / 复现 seed / 当前 state 摘要
影响范围：
```

**M0 建议重点观察的缺陷类型**

- 金钱/属性出现负数、NaN、超过上限或超过潜力；
- 刷新后丢失或重复结算（`savedAt`/`ui` 写入导致状态不一致）；
- 快速点击导致重复扣费/重复发奖/重复幼驹；
- 开局无种公马、栏位已满时崩溃或错误扣费；
- 损坏存档导致白屏无法进入游戏；
- 素材 404 导致 Canvas 绘制中断或整页崩溃；
- 维护费/赛事奖金/训练增益与 [SYS] 数值不一致（尤其旧值 480 松风、旧赛事奖金表、无边际递减等历史差异）。

---

## 8. 验收记录（每轮填写）

| 轮次 | 日期 | 构建/提交 | `npm test` | `npm run build` | `node qa/smoke.mjs` | 手工清单 | P0 缺陷 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 骨架搭建轮 | 2026-12-23 | 初始 | 未就绪 | 未就绪 | FAIL（缺 index.html / src，预期） | 未开始 | — | 质量体系已就绪 |
| 规则对齐轮 | 2026-12-23 | DESIGN_SYSTEMS v1.0 已落地 | 待运行 | 待运行 | 待运行 | 待开始 | — | QA 计划已按 [SYS] v1.0 更新 |
| M0 验收轮 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 | 待填 |

---

## 9. 口径说明与待对齐事项

1. **权威来源**：`docs/DESIGN_SYSTEMS.md` v1.0 为规则与数值的最终权威，`src/sim/**`、`src/data/**` 已按其实施；本计划已全部按 [SYS] 口径更新（包括开局 1 匹马/1200 币、容量 3 与扩建 +2/上限 9、繁育 90/冷却 10 天/成年 14 天、训练 2 次/教练 +1、每马每日 1 场、6 赛事 ID、员工三人、维护公式、零资金保底范围）。
2. **松风价格口径**：`DESIGN_SYSTEMS.md` §6.6 与 `src/data/market.ts` 当前均为 **600**（旧值 480 已废弃，用于消除买后立卖的套利：松风卖价 582、月光 520/卖价 515）。本计划按 600 编写；Lead 补充消息中“松风 480”与权威文档/代码不一致，已向 Lead 说明——若最终决定改回 480，需要同步修改 [SYS] §6.6、`src/data/market.ts`、测试与本计划。
3. **图书馆**：`src/data/library.ts` 当前有 8 条条目（故事 + 玩法说明），均无解锁条件（开局全部可读）；`getUnlockedLibraryEntries` 支持 `unlockDay`/`unlockUpgrade`。`docs/DESIGN_CONTENT.md` §8 提出的 20 条科普扩展包尚未并入代码，是否并入及是否配置解锁条件待 Lead/策划确认；并入后本计划 LIB-04 用例将自动覆盖解锁验证。
4. **零资金保底范围**：仅训练、医疗、1 级赛事（`sj_beginner`/`xc_beginner`）允许 `charged = min(money, cost)`（可为 0）；喂食（需 ≥5）、2/3 级赛事（≥45/90）、繁育（≥90）、升级、雇佣、马市买马仍严格校验。验证 `insufficient_funds` 时请使用严格校验入口，勿用训练/医疗/1 级赛事。
5. **员工不可解雇与繁育无孕期**：按 [SYS] 现状，M0 员工为永久日薪承诺（无 `fireStaff`），繁育确认即得幼驹、母马仅 10 天休养冷却（无孕期中转）；UI 应提示“不可解雇/日薪”，本计划按此验收；若 P1 增加解雇或孕期，需同步修订 STAFF/BREED 用例。
6. **`buyHorse` 契约补充**：`TEAM_BRIEF.md` 的基线 API 未列出 `buyHorse(state, offerId)`，但 `src/sim/index.ts` 与 UI 已导出/使用，且 [SYS] §6.6 定义其规则；本计划将其纳入 ECON-02 等用例，建议 Lead 在模块契约中补记。
7. **`PRODUCT_MVP` 兜底值差异**：`PRODUCT_MVP.md` §4.0 的兜底默认值（500 币/2 匹马/容量 2/繁育 80 等）已被 [SYS] 覆盖，仅保留其 AC 编号作为验收框架引用；若后续 PM 文档回写，以 [SYS] 为准。
8. **30 天经济参考线**：[SYS] §8 的 5 个种子结果（D31 665–1,194）为“稳健经营策略”的参考基线，不是唯一玩法；回归时重点断言无 NaN/负值/软锁/id 冲突/容量越界/无限刷钱，数值明显偏离时回报策划确认。

---

## 附录 A：PRODUCT_MVP 验收标准 ↔ QA 用例对照

> 用于验收时双向查阅：每条 AC 均至少有一个本计划用例承接。具体数值以 [SYS] 定稿口径为准；`LIB-*`（图书馆）为本任务要求的附加验收模块，不直接对应现有 AC。

| AC 编号 | 对应 QA 用例 |
|---|---|
| AC-F1-01 | BOOT-01, ECON-01, TIME-01 |
| AC-F1-02 | BOOT-02 |
| AC-F1-03 | BOOT-04 |
| AC-F1-04 | BOOT-05 |
| AC-F1-05 | BOOT-08 |
| AC-F1-06 | BOOT-05 |
| AC-F2-01 | TIME-01 |
| AC-F2-02 | TIME-02, TIME-06 |
| AC-F2-03 | TIME-03, TIME-09 |
| AC-F2-04 | TIME-04, EDGE-13 |
| AC-F2-05 | TIME-05, EDGE-04, EDGE-17 |
| AC-F2-06 | TIME-06, EDGE-11 |
| AC-F2-07 | TIME-08, TIME-07 |
| AC-F3-01 | CARE-01, CARE-03, CARE-04, CARE-05 |
| AC-F3-02 | CARE-10, EDGE-09 |
| AC-F3-03 | CARE-02, CARE-09 |
| AC-F3-04 | CARE-04 |
| AC-F3-05 | CARE-06 |
| AC-F3-06 | CARE-07 |
| AC-F3-07 | CARE-12 |
| AC-F3-08 | CARE-11 |
| AC-F4-01 | TRAIN-01, TRAIN-02 |
| AC-F4-02 | TRAIN-07 |
| AC-F4-03 | TRAIN-03, EDGE-18 |
| AC-F4-04 | TRAIN-02, TRAIN-09 |
| AC-F4-05 | TRAIN-05 |
| AC-F4-06 | TRAIN-06 |
| AC-F4-07 | TRAIN-11, GUIDE-04 |
| AC-F5-01 | COMP-01, COMP-02, COMP-08 |
| AC-F5-02 | COMP-03 |
| AC-F5-03 | COMP-05, COMP-07 |
| AC-F5-04 | COMP-04 |
| AC-F5-05 | COMP-06 |
| AC-F5-06 | COMP-11 |
| AC-F5-07 | COMP-11 |
| AC-F6-01 | BREED-01, BREED-02 |
| AC-F6-02 | BREED-05 |
| AC-F6-03 | BREED-03, BREED-04 |
| AC-F6-04 | BREED-07 |
| AC-F6-05 | BREED-09, TIME-10 |
| AC-F6-06 | BREED-11 |
| AC-F6-07 | BREED-10, EDGE-06 |
| AC-F7-01 | ECON-03, EDGE-21 |
| AC-F7-02 | ECON-03, ECON-04, ECON-07 |
| AC-F7-03 | STAFF-01, STAFF-05 |
| AC-F7-04 | STAFF-02, STAFF-03, STAFF-04 |
| AC-F7-05 | ECON-05 |
| AC-F7-06 | ECON-05 |
| AC-F7-07 | ECON-08, EDGE-17, TIME-05 |
| AC-F7-08 | ECON-11, STAFF-07 |
| AC-F8-01 | SAVE-01 |
| AC-F8-02 | SAVE-02, EDGE-08 |
| AC-F8-03 | SAVE-04 |
| AC-F8-04 | SAVE-05, EDGE-02 |
| AC-F8-05 | SAVE-08, EDGE-12, BOOT-09 |
| AC-F8-06 | BOOT-06 |
| AC-F8-07 | SAVE-06 |
| AC-F9-01 | GUIDE-01, GUIDE-02, GUIDE-06 |
| AC-F9-02 | GUIDE-03 |
| AC-F9-03 | GUIDE-04, UI-02 |
| AC-F9-04 | GUIDE-05, UI-03 |
| AC-F10-01 | ART-01, ART-02, EDGE-01 |
| AC-F10-02 | PERF-02, BOOT-03 |
| AC-F10-03 | PERF-01, CARE-08 |
| AC-F10-04 | BOOT-08, CARE-08 |

> 补充：AC-F6-05 的“孕期”表述已被 [SYS] 覆盖为“确认即得幼驹 + 14 天成年”，按 [SYS] 验收；AC-F2-05 的“负债”表述按 [SYS] 统一为“余额不为负（`charged=min(money,total)`，不追缴）”。
