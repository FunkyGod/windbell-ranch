# 《风铃马场 Windbell Ranch》系统设计与数值规范（DESIGN_SYSTEMS）

| 项 | 内容 |
|---|---|
| 文档 | `docs/DESIGN_SYSTEMS.md`（简称 **[SYS]**） |
| 适用阶段 | M0 垂直切片 |
| 版本 | v1.0 |
| 负责人 | 游戏策划（系统） |
| 权威基线 | `src/sim/types.ts`、`src/data/**`、`src/sim/**`（以本文件为规则与数值的最终来源；如与代码不一致，按 §9 对齐清单同步代码） |

> **阅读说明**
> 1. 本文所有 ID（训练 `strength/courage/stamina`、赛事 `sj_* / xc_*`、升级 `stable_expand/...`、员工 `stablehand/trainer/vet`、毛色 `chestnut/...`、性格 `gentle/...`、伤病 `saddle_sore/hoof_abscess/scrape`）与 `src/sim/types.ts` 完全一致。
> 2. 属性统一 `0..100`，结算后 `round1`（四舍五入保留 1 位小数，`Math.round(x*10)/10`）；金钱为整数；概率为 0..1。
> 3. 本文的规则与数值已全部在 `src/sim/**`、`src/data/**` 落地并复核（对齐记录与校验结果见 §9）；如后续调参，请同步 `src/data/balance.ts`、`tests/sim.test.ts` 与 §8 曲线。
> 4. 所有随机数只能来自 `state.rngState`（mulberry32，`nextRandom(state)`），禁止 `Math.random / Date.now`；失败的操作不得修改 `state`、不得消费随机数。

---

## 0. 快速索引

| 系统 | 入口 API | 主要数据文件 |
|---|---|---|
| 时间 | `createNewGame`, `tickHour`, `advanceDay` | `src/data/balance.ts` |
| 照料 | `careAction` | `CARE_CONFIG`, `CONDITION_DEFS` |
| 训练 | `trainHorse` | `src/data/training.ts`, `TRAINING_CONFIG` |
| 比赛 | `enterCompetition` | `src/data/competitions.ts`, `COMPETITION_CONFIG` |
| 繁育 | `previewBreeding`, `breedHorses` | `GENETICS_CONFIG`, `src/sim/genetics.ts` |
| 经营 | `buyUpgrade`, `hireStaff`, `buyHorse`, `sellHorse` | `UPGRADES`, `STAFF_DEFS`, `MARKET_OFFERS`, `SALE_CONFIG` |
| 存档 | `serialize`, `deserialize`, `validateState` | `src/sim/types.ts`, `src/sim/save.ts` |

---

## 1. 时间系统

### 1.1 基本规则

| 项 | 规则 |
|---|---|
| 时间单位 | 1 个游戏日 = 24 小时，`hour ∈ [0, 23]`；`day` 从 1 开始 |
| 开局时刻 | `createNewGame()`：`day = 1, hour = 8`（第 1 天 08:00），`money = 1200` |
| 时间推进 API | `tickHour(state, hours = 1)`：`hours` 取 `Math.max(0, Math.floor(hours))`；`<= 0 / NaN` 安全忽略并返回，状态不变 |
| 跨日条件 | `hour` 累加到 24 时：`hour = 0, day += 1`，并执行一次 `runDailyTick(state)`（幂等：每跨 24 小时只结算一次） |
| 整天推进 | `advanceDay(state, days = 1)` 等价于 `tickHour(state, days * 24)` |
| 暂停 / 快进 | 由 UI 控制调用频率，不改 `GameState` 语义：暂停 = 不调用 `tickHour`；快进 = 缩短调用间隔或一次调用多个小时。**暂停、快进、离线都不会带来任何惩罚或额外收益** |
| 操作与时间 | M0 中照料/训练/比赛/繁育/经营动作**不直接消耗时钟小时**，也不要求特定时段；它们受“每日次数 + 每日衰减 + 跨日结算”约束。时钟只是节奏与衰减载体 |
| 结束一天 | UI「结束今天」= `tickHour(state, 24 - state.hour)`（若 `hour === 0` 则传 24），立即完成当日剩余小时的衰减与跨日结算 |
| 无软锁 | 哪怕一直不操作，马匹健康也不会死亡（见 §2.2 下限保护）；金钱不会为负（§6.8） |

### 1.2 推荐时钟节奏（UX，供 developer 实现）

| 模式 | 规则 |
|---|---|
| 1×（默认） | 每 20 秒真实时间推进 1 游戏小时（约 5 分钟 = 08:00→24:00 一个活动日），玩家可随时照料/训练/比赛 |
| 2× / 4× | 每 10 秒 / 每 5 秒推进 1 游戏小时 |
| 暂停 | 随时可暂停；暂停时所有操作仍可执行（操作不依赖时钟） |
| 跨日 | 23:00 后可一键「结束今天」；跨日结算完成后 UI 可自动推进 8 小时回到 08:00 展示（会照常产生 8 次小时衰减），或直接从 00:00 继续 |
| 离线 | 不做离线结算（关闭页面不推进时间） |

> 设计意图：慢节奏治愈，不因为“来不及操作”惩罚玩家；真正的每日压力来自每日训练次数（2 次，教练 +1）、每匹马每日 1 场比赛、喂食每日 2 次与跨日维护费。

### 1.3 一天中的时段（展示与推荐行为，无硬性限制）

| 时段 | 小时 | 时钟/系统事件 | 推荐玩家行为 |
|---|---|---|---|
| 清晨 | 05:00–09:00 | 新一天已结算（年龄、员工自动照料、维护费、自然发病判定完成），马工效果已到账 | 查看日报与伤病；喂食（第 1 顿全额）；刷毛、清蹄；安排当天训练与比赛 |
| 上午 | 09:00–13:00 | 正常小时衰减 | 力量/勇气/耐力训练（每日 2 次）；新人赛/挑战赛（每马每日 1 场）；繁育、马市、经营 |
| 下午 | 13:00–18:00 | 正常小时衰减 | 继续训练/比赛；扩建马厩、雇佣员工、出售马匹 |
| 傍晚 | 18:00–22:00 | 正常小时衰减 | 第二次喂食（效果减半）；补刷毛/清蹄；医疗处理伤病；确认资金是否够次日维护 |
| 夜晚 | 22:00–24:00 | 最后衰减；24:00 触发跨日结算 | 收尾，等待或点击「结束今天」 |
| 深夜 | 00:00–05:00 | 结算完成后计时；建议 UI 暂停或直接跨到清晨 | 无强制操作 |

> M0 不存在“夜间禁止操作”或“马匹睡觉”规则；表中的时段只是文案与引导建议。

### 1.4 每小时衰减（`tickHour` 每推进 1 小时，对每匹马依次执行）

先按当前 `stats` 计算，再一次性 `applyStatChanges`（自动 clamp 到 `[0,100]` 并 `round1`）。

| 属性 | 每小时变化 | 说明 / 修正 |
|---|---|---|
| `cleanliness` 洁净 | `−0.45` | 全天不刷毛：`−10.8/天` |
| `hoof` 蹄部 | `−0.30` | 全天不清蹄：`−7.2/天` |
| `mood` 心情 | `−0.28 × moodDecayMult`；若 `cleanliness < 25` 再 `−0.15` | `moodDecayMult`：`gentle` ×0.9、`spirited` ×1.1（其余 ×1）。全天不理会约 `−6.72/天`（脏时 −10.32） |
| `health` 健康 | **有伤病**（`conditions.length > 0`）：`−0.35 × 伤病数 × healthDecayMult`（此时不恢复）<br>**无伤病且** `health < 100 && cleanliness ≥ 30 && hoof ≥ 25 && mood ≥ 30`：`+0.10`<br>**额外健康损失**（无论是否恢复均叠加）：`cleanliness < 20` 时 `−0.15`；`hoof < 20` 时 `−0.15`；`mood < 15` 时 `−0.10` | `healthDecayMult`：`hardy` ×0.9（其余 ×1）。健康只扣到 0 为止（**不会死亡**）；健康最低可到 0，但无死亡/淘汰事件 |
| 训练三维 `muscle/courage/stamina` | 无自然变化（仅训练/成年时变化） | 幼驹成年时 +2（§5.7） |

**每小时等价日衰减汇总（无照料、无修正）**

| 属性 | 1 小时 | 24 小时（1 天） | 触发额外项 |
|---|---|---|---|
| 洁净 | −0.45 | −10.8 | — |
| 蹄部 | −0.30 | −7.2 | — |
| 心情 | −0.28 | −6.72 | 洁净 <25：额外 −0.15/时（−3.6/天） |
| 健康 | 0（环境良好时 +0.10） | 0（环境良好时 +2.4） | 每伤病 −0.35/时（−8.4/天）；洁净/蹄部 <20 各 −3.6/天；心情 <15 −2.4/天 |

### 1.5 跨日结算 `runDailyTick(state)`（固定顺序，不可乱序）

| 步骤 | 内容 | 细节 |
|---|---|---|
| 1 | 年龄与每日计数重置 | 所有马 `ageDays += 1`；`trainedToday = 0`；`careToday` 全部归零。若 `sex === 'foal' && ageDays >= 14`：`sex = biologicalSex`，`muscle/courage/stamina +2`、`mood +4`，写日志“长大了……” |
| 2 | 马工自动照料 | 若已雇 `stablehand`：所有马 `cleanliness +14, hoof +12, mood +5, health +2`（clamp 100） |
| 3 | 兽医每日效果 | 若已雇 `vet`：所有马 `health +1`；对每匹有伤病的马，`nextRandom() < 0.45` 时治愈最高优先级（`hoof_abscess > saddle_sore > scrape`）的 1 个伤病，并 `health +3, mood +3`，写日志 |
| 4 | 每日维护费 | `upkeep = getDailyUpkeep(state)`（§6.9）；`charged = min(money, upkeep)`；`money -= charged`；`totals.spent += charged`；写日志“日常维护花费 X 金币”（余额永不为负，不足部分不追缴） |
| 5 | 自然发病判定 | 对每匹马依次判定：① **蹄脓肿**：若当前无 `hoof_abscess`，`p = 0`；`hoof < 28` 时 `p += (28 − hoof)/100`；`cleanliness < 25` 时 `p += 0.03`；`p > 0` 时若雇有马工 `p ×= 0.7`；`nextRandom() < p` → 获得 `hoof_abscess`。<br>② **脏垫料鞍伤**：若无 `saddle_sore` 且 `cleanliness < 20`：`p = 0.05 × (有马工 ? 0.7 : 1)`；`nextRandom() < p` → 获得 `saddle_sore`。<br>仅在 `p > 0` 时消费随机数 |
| 6 | 完成 | 结算结束，回到 `tickHour` 循环继续剩余小时 |

> 结算顺序决定了：当天傍晚新获得的伤病会在当晚结算步骤 1 生效（不扣当日健康、不影响已完成的维护费）；马工在维护费之前加状态；维护费在自然发病之前扣除。

### 1.6 幂等与边界

- `tickHour(state, 0)` / `tickHour(state, -5)` / `tickHour(state, NaN)`：直接返回，不衰减、不推进、不消费 RNG。
- `tickHour(state, 24 * k)`：恰好触发 `k` 次跨日结算，每次只扣一次维护费。
- `runDailyTick` 可被测试直接调用；生产路径只由 `tickHour` 在跨日时调用。
- 开局 08:00，因此第 1 天从 08:00 到跨日（24:00）只衰减 16 小时；跨日后新一天从 `hour = 0` 开始。

---

## 2. 照料系统

### 2.1 属性定义、上限与初始值

| 属性 Key | 中文 | 值域 | 作用 | 晚霞初始 | 松风初始 | 月光初始 | 小石头初始 | 新生幼驹初始 |
|---|---|---|---|---|---|---|---|---|
| `health` | 健康 | 0..100 | 训练/比赛发挥；低健康扣状态 | 82 | 86 | 84 | 88 | 88 |
| `cleanliness` | 洁净 | 0..100 | 刷毛提升；过低触发鞍伤/心情/健康损失 | 68 | 72 | 70 | 82 | 85 |
| `hoof` | 蹄部 | 0..100 | 清蹄提升；过低触发蹄脓肿 | 60 | 70 | 66 | 80 | 82 |
| `mood` | 心情 | 0..100 | 训练/比赛发挥；过低扣健康 | 76 | 74 | 78 | 76 | 74 |
| `muscle` | 力量 | 0..`potential.muscle` | 比赛权重、门槛 | 32 | 46 | 28 | 7 | 5..20（遗传） |
| `courage` | 勇气 | 0..`potential.courage` | 比赛权重、门槛 | 28 | 54 | 34 | 6 | 5..20（遗传） |
| `stamina` | 耐力 | 0..`potential.stamina` | 比赛权重、门槛 | 34 | 42 | 30 | 7 | 5..20（遗传） |
| `potential` | 潜力（三项上限） | 50..100 | 训练硬上限；繁育回归均值 | 78/80/84 | 86/90/82 | 80/86/82 | 88/82/86 | 遗传（§5.5） |
| `ageDays` | 年龄（天） | ≥0 | 成年阈值 14 天 | 900（约 2.5 岁） | 1020 | 780 | 4 | 0 |
| `traits` | 性格 | 最多 3 | 训练/衰减/比赛修正 | gentle, curious | brave, steady | gentle, brave | hardy | 遗传（§5.4） |

> **晚霞**是开局唯一马匹（母马）；其余为马市一次性报价（§6.6）。属性在每次修改后统一 `clamp(0,100)` 并 `round1`；训练三维的实际可提升上限是各自的 `potential`（≤100）。

### 2.2 衰减与健康保护汇总

- 每小时衰减见 §1.4；每天不做任何照料时：洁净约 −10.8、蹄部 −7.2、心情约 −6.72（低于 25 时加速）、健康在环境良好时 +2.4，环境恶劣时扣减。
- 健康最低 0，**无死亡**；健康为 0 时马匹仍可照料/医疗，健康恢复后继续游玩。
- 恢复条件：无任何伤病 + `health < 100` + `cleanliness ≥ 30` + `hoof ≥ 25` + `mood ≥ 30` → 每小时 +0.1 健康。
- 有伤病时反而每小时每个伤病扣 0.35 健康，因此发现伤病应尽快 `medical`（或在队伍里有兽医时等待每日 45% 自动治愈）。

### 2.3 照料动作表

`careAction(state, horseId, action, quality?)`。`quality` 仅对 `groom/hoof` 有设计意义；`feed` 可乘 `quality`；`medical` 忽略 `quality`。`quality` 归一化：`undefined / 非有限数 → 1.0`；否则 `clamp(q, 0.25, 1.5)`。

| 动作 `action` | 中文 | 花费 | 前置条件 | 效果（`q` = 归一化质量） | 每日次数 | 错误码 |
|---|---|---|---|---|---|---|
| `feed` | 喂食 | **5 金币**（不足则拒绝） | `money ≥ 5`；当日喂食次数 < 2 | 第 1 次：`mood +10×q`、`health +4×q`；第 2 次效果 **×0.5**（`mood +5×q`、`health +2×q`）；`careToday.feed += 1` | 2 次/天 | `not_found`, `already_done`, `insufficient_funds` |
| `groom` | 刷毛 | **0 金币** | 无（幼驹也可） | 递增递减：第 n 次（从 1 计）` multiplier = 1/n`；`cleanliness + 32×q×multiplier`、`mood + 6×q×multiplier`；`careToday.groom += 1` | 无上限，但第 2 次起效果 1/2、1/3… | `not_found`, `unknown_action` |
| `hoof` | 清蹄 | **0 金币** | 无（幼驹也可） | 第 n 次 `multiplier = 1/n`；`hoof + 38×q×multiplier`、`mood + 3×q×multiplier`；`careToday.hoof += 1` | 无上限，递减同上 | `not_found`, `unknown_action` |
| `medical` | 医疗 | 按伤病：`saddle_sore` 30、`hoof_abscess` 40、`scrape` 20；兽医雇员 ×0.6、医疗箱升级 ×0.7（可叠乘）；结果 `max(1, round(cost))` | 至少有 1 个伤病；`money ≥ cost`（零资金保底见 §6.8） | 目标 = 优先级最高（`hoof_abscess > saddle_sore > scrape`）的伤病；**100% 治愈**并移除该伤病；`health + 6`（+ 医疗箱 4、+ 兽医 2）；`mood + 4`；`careToday.medical += 1` | 无上限（每次处理 1 个伤病） | `not_found`, `no_condition`, `insufficient_funds` |

**补充规则**

- 失败时状态深相等不变（不扣钱、不消费 RNG、不加日志）。
- `feed` 不改变洁净度；`groom` 不直接提升蹄部；`hoof` 不直接提升洁净度；`medical` 不影响其他伤病（一次只移除优先级最高的一个）。
- 动作成功都会写入 `journal`（kind：`feed/groom/hoof` 为 `care`，`medical` 为 `health`）。
- 员工 `stablehand` 的自动照料在跨日结算执行，不占用玩家动作次数、不写日志（每日维护日志除外）。

### 2.4 刷毛 / 清蹄的 `quality` 判定（0~1）

- 模拟层接口：`quality` 为**效果倍率**，推荐 UI 始终传 `0.25..1.0` 的值；不传时按 `1.0`（满效果）。
- UI 拖动小游戏按以下公式计算，松手结算时调用 `careAction(state, horseId, 'groom', q)`；若玩家使用“快捷刷毛”按钮（无拖动），传 `q = 0.6`。
- 仅单击不拖动或全程未命中马身：**不调用** `careAction`（不扣次数、不推进、不结算）。

**刷毛 `q`（0.25..1.0）**

| 分量 | 权重 | 定义 |
|---|---|---|
| 覆盖率 `C` | 0.45 | 已刷到的身体区域数 / 6；6 个区域：颈部、肩部、背部、腹部、臀部、四肢 |
| 有效度 `M` | 0.15 | 有效刷动次数 / max(1, 总刷动次数)；有效刷动 = 单次按住拖动且马身内轨迹长度 ≥ 30 CSS px |
| 节奏 `R` | 0.10 | `1 − min(1, |有效刷动频率(次/秒) − 3| / 3)`（理想 3 次/秒） |
| 基础分 | 0.30 | 只要发生有效拖动即给 |

`q = clamp(0.30 + 0.45×C + 0.15×M + 0.10×R, 0.25, 1.0)`；全满 → 1.0；只刷一个区域、节奏一般 → 约 0.45–0.55；快捷按钮 → 0.6。

**清蹄 `q`（0.25..1.0）**

| 分量 | 权重 | 定义 |
|---|---|---|
| 覆盖率 `C` | 0.55 | 已清理的蹄子数 / 4 |
| 精确度 `M` | 0.15 | `1 − min(1, 误刮次数 / max(1, 总刮动次数))`；误刮 = 刮动落在蹄底以外区域 |
| 基础分 | 0.30 | 只要发生有效刮动即给 |

`q = clamp(0.30 + 0.55×C + 0.15×M, 0.25, 1.0)`；快捷按钮 → 0.6。

> 示例效果（首次）：刷毛 `q=1.0` → 洁净 +32、心情 +6；`q=0.6` → 洁净 +19.2、心情 +3.6。清蹄 `q=1.0` → 蹄部 +38、心情 +3；`q=0.6` → 蹄部 +22.8、心情 +1.8。

### 2.5 伤病 / 条件系统

| 伤病 ID | 中文 | 严重度 | 触发条件（概率公式） | 即时影响 | 持续影响（每小时/每日） | 允许训练/比赛 | 治疗 |
|---|---|---|---|---|---|---|---|
| `saddle_sore` | 鞍伤 | 2 | ① 训练时（每次训练都判定，见 §3.4）：`baseChance`（力量 0.11 / 勇气 0.07 / 耐力 0.09）× 洁净 <40 时 ×1.6 × 蹄部 <30 时 ×1.1 × 当日第 n 次训练 `(1 + 0.6×(n−1))` × 风险倍率 `riskMult`<br>② 跨日自然发病：`cleanliness < 20` 时 `p = 0.05 ×（马工 ? 0.7 : 1）`<br>③ 比赛**不会**直接触发鞍伤 | 无即时数值变化 | 每小时：健康 −0.35、`mood` 按基础衰减；不享受健康恢复 | **禁止**（`condition`） | `medical`，30 金币（受兽医/医疗箱折扣）；一次治愈 |
| `hoof_abscess` | 蹄脓肿 | 3 | 仅跨日自然发病：`hoof < 28` 时 `p += (28 − hoof)/100`；`cleanliness < 25` 时 `p += 0.03`；乘以 `（马工 ? 0.7 : 1）`；`p > 0` 才掷骰 | 无即时数值变化 | 同上（每小时健康 −0.35/伤病）；路上会持续掉蹄部 | **禁止**（`condition`） | `medical`，40 金币；优先级最高 |
| `scrape` | 擦伤 | 1 | ① 勇气训练：鞍伤未触发时追加判定 `0.06 ×（训练前 mood < 40 ? 1.4 : 1）× riskMult`<br>② 比赛：`scrapeBase[discipline]`（场地障碍 0.08 / 越野 0.18）×（鞍具室 ? 0.75 : 1）×（兽医 ? 0.7 : 1）× 性格风险倍率 | 无即时数值变化 | 同上（每小时健康 −0.35/伤病）；不享受健康恢复 | **禁止**（`condition`） | `medical`，20 金币；优先级最低 |

**通用规则**

- `conditions` 为 `ConditionId[]`，同一 ID 不重复添加；可同时存在多个伤病（最多 3 种）。
- 任何 `conditions.length > 0` 都禁止训练与参赛（`trainHorse` / `enterCompetition` 返回 `error: 'condition'`）；`stablehand/vet` 与 `medical` 仍可用。
- 风险倍率 `riskMult = 性格风险倍率（gentle ×0.8、steady ×0.9，可叠乘）×（有教练 ? 0.8 : 1）×（有鞍具室 ? 0.6 : 1）`。
- 所有伤病按小时扣健康，**没有自然自愈**（仅兽医每日 45% 概率、医疗动作、零资金保底医疗可移除）。治愈后立即停止该伤病的每小时健康损失。
- 比赛擦伤公式不含训练时的洁净/蹄部/场次因子。
- 每天跨日时 `health` 不会额外扣伤病费；只有每小时衰减与训练/比赛的即时消耗。

### 2.6 照料/伤病相关错误码

| 错误码 | 触发 | 提示（示例） |
|---|---|---|
| `not_found` | `horseId` 不存在 | 没有找到这匹马。 |
| `unknown_action` | 非四种 `CareAction` | 未知的照料动作。 |
| `already_done` | 当日喂食已达 2 次 | 已经吃饱了，晚些时候再喂吧。 |
| `insufficient_funds` | 喂食/医疗金币不足（医疗在零资金保底规则下不会触发，见 §6.8） | 金钱不足，…需要 X 金币。 |
| `no_condition` | 马匹没有任何伤病时调用 `medical` | 很健康，不需要治疗。 |

---

## 3. 训练系统

### 3.1 训练活动表（`TrainingActivityId`）

M0 固定 3 项，`src/data/training.ts`：

| id | 名称 | 主属性 | 基础增益 `baseGain` | 费用 | 心情消耗 `moodCost` | 洁净消耗 | 蹄部消耗 | 健康消耗 | 主伤病 | 主伤病基础概率 | 次伤病 | 次伤病基础概率 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `strength` | 力量训练 | `muscle` 力量 | 3.4 | 8 | 7 | 4 | 2 | 1.5 | `saddle_sore` | 0.11 | — | — |
| `courage` | 勇气训练 | `courage` 勇气 | 3.2 | 9 | 6 | 4 | 2 | 1.5 | `saddle_sore` | 0.07 | `scrape` | 0.06 |
| `stamina` | 耐力训练 | `stamina` 耐力 | 3.4 | 8 | 7 | 4 | 2 | 1.5 | `saddle_sore` | 0.09 | — | — |

> M0 **没有“体力”数值**；训练的消耗 = 金币 + 心情 + 洁净 + 蹄部 + 健康 + 当日训练次数。`基础增益`为未乘任何系数时的原始值。

### 3.2 前置校验（顺序，失败即返回且不改状态）

| # | 校验 | 错误码 | 说明 |
|---|---|---|---|
| 1 | 马匹存在 | `not_found` | — |
| 2 | `activity` 属于 `strength/courage/stamina` | `unknown_activity` | — |
| 3 | `sex !== 'foal'`（已成年） | `foal` | 幼驹（<14 天）不可训练 |
| 4 | `conditions.length === 0` | `condition` | 有任何伤病都不能训练 |
| 5 | `trainedToday < maxSessions` | `daily_limit` | `maxSessions = 2 + (已雇 trainer ? 1 : 0)` → 无教练 2 次/天，有教练 3 次/天；跨日重置 |
| 6 | `potential[stat] − stats[stat] ≥ 0.25` | `potential_cap` | 已达潜力上限（不足 0.25 视为满） |
| 7 | `money ≥ def.cost`（零资金保底见 §6.8） | `insufficient_funds` | 正常情况费用不足则拒绝；保底规则下按现有金钱支付并允许训练 |
| — | 无最低心情/健康门槛 | — | 心情/健康低只会通过系数降低增益（不会逆向变高），不做硬性拒绝 |

### 3.3 增益公式（含递减与上限）【核心】

设 `stat = def.stat`，`cur = horse.stats[stat]`，`pot = horse.potential[stat]`，`room = round1(pot − cur)`：

```text
moodFactor   = 0.65 + 0.35 × mood / 100                 // 0.65..1.00
healthFactor = 0.60 + 0.40 × health / 100               // 0.60..1.00
cleanFactor  = cleanliness < 30 ? 0.80 : 1.00           // 训练前洁净
dim          = clamp((pot - cur) / max(1, 0.50 × pot), 0.10, 1.00)   // 边际递减（dimHalfPoint=0.5, dimFloor=0.1）
ringMult     = 1 + 0.12 × training_ring 等级             // 0..1.24
trainerMult  = 已雇 trainer ? 1.20 : 1.00
traitMult    = Π 性格训练倍率（见 §5.4；如 curious 1.05、brave 对 courage 1.15、hardy 对 stamina 1.15、spirited 1.06）
rawGain      = baseGain × dim × moodFactor × healthFactor × cleanFactor × ringMult × trainerMult × traitMult
gain         = max(0.1, min(room, round1(rawGain)))     // 最低 0.1，最高不超过剩余潜力
```

- **递减机制**：`dim = (pot − cur) / (0.5 × pot)`，在 `cur ≤ 0.5×pot` 时恒为 1（满增益）；超过潜力 50% 后线性衰减，接近上限时最低 0.1；配合硬上限 `pot`，不会溢出，也不会“越差收益越高”。
- 实际增益 `gain` 再经 `applyStatChanges` 做 `round1` 与 `[0,100]` clamp；`statDeltas` 返回实际增量。
- 消耗在增益之后计算，但顺序不影响结果：`mood −moodCost`、`cleanliness −4`、`hoof −2`、`health −1.5`、`money −cost`、`trainedToday += 1`（全部 clamp 0..100；`trainedToday` 在受伤判定前已 +1）。
- 无随机波动（增益完全确定）；随机只用于伤病判定。

**增益示例（`strength`，`baseGain = 3.4`）**

| 马匹/状态 | cur / pot | dim | moodFac | healthFac | cleanFac | ring | trainer | trait | 单次增益 |
|---|---|---|---|---|---|---|---|---|---|
| 晚霞初始 | 32 / 78 | 1.000 | 0.916 | 0.928 | 1.0 | 0 | 无 | 1.05 (curious) | 3.4×1×.916×.928×1.05 = **3.03 → 3.0** |
| 晚霞初始 + 教练 + 训练场1级 | 32 / 78 | 1.000 | 0.916 | 0.928 | 1.0 | 1.12 | 1.20 | 1.05 | **4.07 → 4.1** |
| 晚霞 cur=60 | 60 / 78 | 0.462 | 0.95 | 0.95 | 1.0 | 0 | 无 | 1.05 | 3.4×.462×.95×.95×1.05 = **1.49 → 1.5** |
| 松风初始 | 46 / 86 | 0.930 | 0.909 | 0.944 | 1.0 | 0 | 无 | 1.00 | 3.4×.930×.909×.944 = **2.71 → 2.7** |
| 松风 cur=84 | 84 / 86 | 0.047→0.10 | 0.95 | 0.95 | 1.0 | 0 | 无 | 1.00 | 3.4×.10×.95×.95 = **0.31 → 0.3** |

> 结论：两匹初始马在不投资时，约 30 天才能把三项都练到接近潜力；雇教练 + 训练场后约 20–24 天。训练三维的实际上限为 `potential`（晚霞 78/80/84，松风 86/90/82），不是 100。

### 3.4 训练伤病风险（每次训练必定执行一次判定）

在增益与消耗应用之后，用训练**前**的 `preCleanliness`、`preHoof`（且此时 `trainedToday` 已 +1）：

```text
riskMult       = traitConditionRiskMult × (trainer ? 0.8 : 1) × (tack_room > 0 ? 0.6 : 1)
sessionFactor  = 1 + 0.6 × (trainedToday - 1)        // 当日第 1/2/3 次 = 1.0 / 1.6 / 2.2
cleanFactor    = preCleanliness < 40 ? 1.6 : 1.0
hoofFactor     = preHoof < 30 ? 1.1 : 1.0
soreChance     = clamp(conditionBaseChance × cleanFactor × hoofFactor × sessionFactor × riskMult, 0, 1)

if (nextRandom(state) < soreChance) -> 获得 def.condition (saddle_sore)
else if (def.altCondition) {
  altChance = clamp(altConditionBaseChance × (消耗后的当前 mood < 40 ? 1.4 : 1) × riskMult, 0, 1)
  if (nextRandom(state) < altChance) -> 获得 def.altCondition (scrape)
}
```

- 判定为“先掷 `saddle_sore`，未触发才掷 `scrape`”；每次训练至多新增 1 个伤病。
- 若目标伤病已在 `conditions` 中（例如带伤训练——正常会被前置校验拦住，仅边界调用可能出现），不会重复添加，但随机数已消费。
- 新增伤病立即生效（从下一小时开始扣健康）。
- 风险示例：晚霞初始勇气训练（无教练/无鞍具室，curious 无风险修正，gentle 无——晚霞只有 gentle+curious → riskMult = 0.8）第一次：洁净 68≥40、蹄 60≥30、session=1 → `soreChance = 0.07×0.8 = 0.056`；`altChance = 0.06×0.8 = 0.048`。

### 3.5 训练结果返回

`ActionResult`：`ok: true`、`horseId/horseName`、`moneyDelta: -cost`、`statDeltas`（含主属性正向增量与 mood/cleanliness/hoof/health 负向增量，只含非零项）、`conditionsAdded`（若触发）、`message`（“完成了力量训练，力量 +X。”，伤病追加提示）；写入 `journal`（`train` 与可选 `health`）。

---

## 4. 比赛系统

### 4.1 赛事表（已与 `src/data/competitions.ts` 对齐）

`discipline`：`showjumping` 场地障碍 / `crosscountry` 越野；`level` 1 入门 / 2 进阶 / 3 高级。对手成绩服从均匀分布 `rivalBase ± rivalSpread`（四舍五入到 1 位小数）。

| eventId | 名称 | 项目 | 级别 | 报名费 | 奖金（第1/第2/第3） | 对手人数 | `rivalBase` | `rivalSpread` | 能力权重（力量/勇气/耐力） | 门槛 `minStats`（力量/勇气/耐力） | `minAgeDays` | 路线 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `sj_beginner` | 场地障碍赛·新秀杯 | 场地障碍 | 1 | 20 | 110 / 60 / 30 | 5 | 30 | 9 | 0.45 / 0.35 / 0.20 | 20 / 18 / 20 | 0 | — |
| `sj_intermediate` | 场地障碍赛·风铃挑战赛 | 场地障碍 | 2 | 45 | 220 / 120 / 65 | 5 | 64 | 12 | 0.45 / 0.35 / 0.20 | 36 / 32 / 32 | 60 | — |
| `sj_advanced` | 场地障碍赛·金风铃公开赛 | 场地障碍 | 3 | 90 | 520 / 290 / 150 | 6 | 82 | 12 | 0.45 / 0.35 / 0.20 | 55 / 50 / 48 | 120 | — |
| `xc_beginner` | 越野赛·林间小径 | 越野 | 1 | 20 | 110 / 60 / 30 | 5 | 30 | 9 | 0.25 / 0.30 / 0.45 | 20 / 18 / 20 | 0 | `route_forest_path` |
| `xc_intermediate` | 越野赛·溪谷穿越 | 越野 | 2 | 45 | 220 / 120 / 65 | 5 | 64 | 13 | 0.25 / 0.30 / 0.45 | 32 / 34 / 38 | 60 | `route_creek_valley` |
| `xc_advanced` | 越野赛·风铃山径 | 越野 | 3 | 90 | 540 / 300 / 155 | 6 | 82 | 13 | 0.25 / 0.30 / 0.45 | 48 / 55 / 58 | 120 | `route_windbell_ridge` |

> **调参记录**：初版 `competitions.ts` 为入门奖金 150/80/40、base 28、spread 8/9；进阶 340/190/100、base 46、spread 10/11；高级 760/420/230 与 780/430/240、base 64、spread 12/13。旧值会让两匹起始马在 10–14 天即可稳定日入 600–1500，30 天滚到 2–4 万，严重偏离“资金偏紧”。上表为平衡后数值，已落地并按 §8 验证。

**名次奖金**：仅第 1–3 名有奖金（`prizes[placement-1]`），第 4 名及以后为 0；无参赛保底。`prizes` 类型虽为三元组，UI 展示只列前三。

**路线解锁**（`src/data/routes.ts`）：`route_forest_path` 第 1 天起；`route_creek_valley` 第 8 天起或参加过 `xc_intermediate`；`route_windbell_ridge` 第 18 天起或参加过 `xc_advanced`。路线只影响图书馆/地图展示，不影响数值。

### 4.2 参赛门槛校验（`enterCompetition` 顺序，失败返回 `ok:false` 且不改状态）

| # | 校验 | 错误码 | 说明 |
|---|---|---|---|
| 1 | `eventId` 存在 | `not_found` | — |
| 2 | 马匹存在 | `not_found` | — |
| 3 | `sex !== 'foal'` | `foal` | 幼驹不可参赛 |
| 4 | `conditions.length === 0` | `condition` | 有伤病不可参赛（包含 `scrape`） |
| 5 | `lastCompetedDay !== state.day` | `rest` | **每匹马每日最多 1 场**，跨日恢复 |
| 6 | `ageDays ≥ event.minAgeDays` | `min_age` | 进阶 ≥60 天、高级 ≥120 天；入门不限 |
| 7 | 三项属性均 ≥ `event.minStats` | `min_stats` | 逐项检查并提示缺哪项 |
| 8 | `money ≥ entryFee`（零资金保底见 §6.8；只影响 1 级赛事） | `insufficient_funds` | 2/3 级赛事严格校验 |
| — | 不检查洁净/心情/健康下限、不检查每日全场次 | — | 状态差只通过成绩系数体现；**没有每周场次上限**，仅有“每马每日 1 场” |

### 4.3 成绩公式（`computeScore`）

```text
statScore      = 0.45×muscle + 0.35×courage + 0.20×stamina        （场地障碍）
                 = 0.25×muscle + 0.30×courage + 0.45×stamina        （越野）
wellness       = (0.6 × health + 0.4 × mood) / 100                  // 0..1
formMultiplier = 0.80 + 0.20 × wellness                             // 0.80..1.00
traitBonus     = Σ 性格比赛加成（brave：越野 +3；steady：场地障碍 +3；可叠加）
staffBonus     = 已雇 trainer ? 2 : 0
randomDelta    = (nextRandom(state) × 2 − 1) × 4                    // 均匀分布 [−4, +4]
score          = round1(max(0, statScore × formMultiplier + traitBonus + staffBonus + randomDelta))
```

- 权重来源 `event.weights`（和恒为 1）。
- 只有 `health` 与 `mood` 影响发挥；洁净、蹄部、年龄（超过门槛后）不影响成绩。
- 随机项只消费 1 次 `nextRandom`（在对手生成之前）；对同一状态克隆后重复调用结果完全一致。

### 4.4 对手与名次判定

| 步骤 | 规则 |
|---|---|
| 对手数量 | `event.rivalCount`（入门/进阶 5，高级 6）；总参赛数 `totalEntrants = rivalCount + 1` |
| 对手名字 | 从 `RIVAL_NAMES` 中**不放回**随机抽取（每次 `nextRandom`）；池耗尽时追加序号 |
| 对手成绩 | 每名对手：`rivalScore = round1(max(0, rivalBase + (nextRandom()×2 − 1) × rivalSpread))`；即 `[base−spread, base+spread]` 均匀分布 |
| 排序 | 对手成绩降序排列后写入 `rivals` |
| 名次 | `placement = 1 + count(rival.score > score)`；**同分时玩家排前**（并列名次给玩家更优） |
| 奖金 | `prize = placement ≤ 3 ? prizes[placement−1] : 0` |

**直观参考（玩家成绩 vs 对手区间）**

| 玩家成绩 `score` | 对 `base±spread` 的直觉 |
|---|---|
| ≥ `base + spread` | 必然第 1（对手最高分等于该值也因并列排后） |
| `base` | 约 50% 概率击败单个对手，第 1 概率 `0.5^N` |
| ≤ `base − spread` | 必然垫底 |

### 4.5 结算、消耗与擦伤

| 项 | 规则 |
|---|---|
| 报名费 | 校验通过后立即 `money −= entryFee`，`totals.spent += entryFee` |
| 奖金 | `money += prize`，`totals.earned += prize`；`totals.competitions += 1`；`placement === 1` 时 `totals.wins += 1` |
| 净收入 | `net = prize − entryFee`（`moneyDelta` 同值） |
| 心情 | 第 1 名 `mood +12`；第 2–3 名 `mood +6`；第 4 名及以后 `mood −6`（clamp 0..100） |
| 其他消耗 | `cleanliness −8`、`hoof −4`、`health −2`（clamp 0..100） |
| 擦伤判定 | `p = scrapeBase[discipline]（场地障碍 0.08 / 越野 0.18）× (tack_room ? 0.75 : 1) × (vet ? 0.7 : 1) × traitConditionRiskMult`；`nextRandom() < p` → 添加 `scrape`（已存在则不重复），写入 `addedCondition` 与日志 |
| 记录 | `horse.lastCompetedDay = state.day`；`competitionLog` 追加 `{day, eventId, eventName, horseId, horseName, placement, score, prize}`；超过 80 条移除最旧 |
| 时钟 | 不消耗小时；不自动跨日 |
| 随机数消费顺序 | 玩家 `randomDelta`（1 次）→ 对手名字/成绩（每名 2 次）→ 擦伤判定（1 次，`nextRandom() < p`；即使 `p` 为 0 也照常消费一次） |

**比赛结果 `CompetitionResult`**：失败时 `ok:false`、`error`、`message`，`score=0, placement=0, prize=0, net=0, rivals=[], moneyDelta=0`，`state` 不变。成功时含 `score/placement/totalEntrants/prize/entryFee/net/rivals/breakdown/statDeltas/addedCondition/moneyDelta`。

### 4.6 场次限制汇总

| 限制 | 值 | 重置 |
|---|---|---|
| 每匹马每日参赛次数 | 1 | 跨日（`lastCompetedDay` 与 `state.day` 比较） |
| 每匹马每日训练次数 | 2（教练 3） | 跨日（`trainedToday` 清零） |
| 每匹马每日喂食次数 | 2 | 跨日（`careToday.feed` 清零） |
| 每个赛事每日举办次数 | 无独立限制（同一赛事可被不同马在同一天各参加 1 次，但受“每马每日 1 场”与马数约束） | — |
| 每周场次上限 | **M0 无**（P1 可加赛季/周赛） | — |

### 4.7 起始马分数样例（无教练、无随机项时）

| 马匹 | 项目 | `statScore` | `wellness` | `form` | `traitBonus` | 典型 `score` 范围（±4） | 入门赛（30±9）预期 | 进阶赛（64±12） |
|---|---|---|---|---|---|---|---|---|
| 晚霞（32/28/34，mood76，health82，gentle+curious） | 场地障碍 | 31.0 | 0.796 | 0.959 | 0 | 25.7–33.7 | 第 1–3 名有竞争力 | 无竞争力 |
| 晚霞 | 越野 | 0.25×32+0.30×28+0.45×34 = 8.0+8.4+15.3 = **31.7** | 0.796 | 0.959 | 0 | 26.4–34.4 | 有竞争力 | 无竞争力 |
| 松风（46/54/42，mood74，health86，brave+steady） | 场地障碍 | 0.45×46+0.35×54+0.20×42 = **48.0** | 0.812 | 0.962 | +3（steady） | 45.2–53.2 | 基本必胜 | 无竞争力（垫底） |
| 松风 | 越野 | 0.25×46+0.30×54+0.45×42 = **46.6** | 0.812 | 0.962 | +3（brave） | 43.8–51.8 | 基本必胜 | 无竞争力（垫底） |

> 门槛 `minStats` 只是“能报名”，并不代表有竞争力。以进阶赛为例：对手区间 52–76（跳）/51–77（越），玩家要稳定进前三通常需要成绩 ≥ 65，即对应三维约 65–72；高级赛对手区间 70–94（跳）/69–95（越），需要成绩 ≥ 80，即三维接近潜力上限（约 82–88）并配合教练/性格加成。UI 建议同时展示“对手水平参考”（如显示 `rivalBase` 或“推荐能力”），避免新手按门槛报名后垫底。

---

## 5. 繁育系统

> M0 简化：**没有孕期字段**。`breedHorses` 成功确认后立即产下幼驹（加入 `state.horses`），母马进入 10 天休养冷却；不设父本冷却；P1 再考虑孕期。

### 5.1 繁育条件、费用与冷却

`evaluateBreeding` 校验（`previewBreeding` 返回阻断项；`breedHorses` 失败时 `ok:false`、`error` 为首个错误码、`state` 不变、不消费 RNG）：

| # | 条件 | 错误码 | 提示 |
|---|---|---|---|
| 1 | 母马存在、父马存在 | `not_found` | 没有找到这匹母马/种公马。 |
| 2 | 不是同一匹马 | `same_horse` | 不能和同一匹马繁育。 |
| 3 | `dam.sex === 'mare'`（成年母马） | `not_mare` | X 不是成年母马，不能作为母本。 |
| 4 | `sire.sex === 'stallion'`（成年种公马） | `not_stallion` | X 不是成年种公马，不能作为父本。 |
| 5 | 双方无任何伤病 | `condition` | X 有伤在身，需要先治疗。 |
| 6 | 双方 `health ≥ 40` | `unhealthy` | X 身体太虚弱，不适合繁育。 |
| 7 | `state.day ≥ dam.breedingCooldownUntilDay` | `cooldown` | X 刚产过驹，需要休养到第 N 天。 |
| 8 | **近亲检查（新增）**：直系亲子或全同胞 → 禁止；半同胞 → 允许但降潜力 | `inbred` | 近亲不能繁育。 |
| 9 | 马厩有空位：`horses.length < capacity` | `stable_full` | 马厩已满，请先扩建马厩再来繁育。 |
| 10 | `money ≥ 90`（**零资金保底不适用于繁育**） | `insufficient_funds` | 金钱不足，配种费需要 90 金币。 |

**费用与冷却**

| 项 | 数值 |
|---|---|
| 配种费 `BREEDING_FEE` | **90 金币**（成功即扣，`totals.spent += 90`） |
| 母马产后休养 `BREEDING_COOLDOWN_DAYS` | **10 天**：`dam.breedingCooldownUntilDay = state.day + 10`；即下一次可繁育日为 `day + 10`（第 1 天配种 → 第 11 天可再次繁育；出生幼驹此时 10 天大，尚未成年） |
| 种公马冷却 | 无（同一天可同时与多匹母马配种） |
| 母马孕期 | 无（立即产驹） |
| 新马 id | `h{nextHorseId}` 递增，保证不与现有/历史 id 冲突（买家/卖出后的空缺也跳过） |
| 幼驹名字 | 从 `NAME_POOL` 中未占用名字随机抽 1 个；池空时随机基础名 + 唯一后缀 |
| 幼驹基础信息 | `sex='foal'`、`biologicalSex` 50/50、`ageDays=0`、`bornOnDay=state.day`、`generation = max(dam.generation, sire.generation)+1`、`conditions=[]`、`breedingCooldownUntilDay=0`、`lastCompetedDay=0`、`trainedToday=0`、`careToday` 全 0 |
| 统计 | `totals.foals += 1`；写入 `journal`（`breeding`） |

### 5.2 毛色遗传（3 个基因座：`e` / `a` / `cr`）

**基因型写法**（显性在前）：`e: EE|Ee|ee`；`a: AA|Aa|aa`；`cr: CrCr|Crcr|crcr`。每个基因座父母各以 50% 概率随机传 1 个等位基因，子代基因型按“显性在前”规范化。

**等位基因频率参考（用于理解稀有度；初始/马市马为固定模板，不做随机生成）**：E 0.65 / e 0.35；A 0.55 / a 0.45；Cr 0.08 / cr 0.92。

**表型判定表（先判 `e`，再判 `a`，再看 `cr` 剂量）**

| `e` | `a` | `cr = crcr` | `cr = Crcr` | `cr = CrCr` |
|---|---|---|---|---|
| `ee`（栗色底） | 任意 `a` | `chestnut` 栗色 | `palomino` 淡金 | `cremello` 奶油白 |
| `E_`（有黑色素） | `aa`（无刺鼠） | `black` 墨黑 | `smoky_black` 烟黑 | `smoky_black` 烟黑（代码映射；表型视为烟黑） |
| `E_`（有黑色素） | `A_`（骝色底） | `bay` 骝色 | `buckskin` 鹿皮金 | `perlino` 珍珠白 |

- `ee + aa` 与 `ee + A_` 都表现为栗色（`a` 被 `ee` 掩盖）；`E_ aa` 为黑色；`E_ A_` 为骝色。
- 毛色价值加成（卖马用，`src/data/coats.ts`）：chestnut 0、bay 20、black 50、palomino 70、buckskin 60、cremello 120、perlino 140、smoky_black 90。

**初始/马市马基因型（固定）**

| 马 | 毛色 | `e` | `a` | `cr` | `face` | `legs` | 白斑 |
|---|---|---|---|---|---|---|---|
| 晚霞 | chestnut | `ee` | `Aa` | `crcr` | `Ff` | `Ll` | star, socks |
| 松风 | bay | `Ee` | `Aa` | `crcr` | `FF` | `LL` | blaze, stockings |
| 月光 | palomino | `ee` | `aa` | `Crcr` | `Ff` | `ll` | star |
| 小石头 | chestnut | `ee` | `Aa` | `crcr` | `ff` | `Ll` | socks |

**示例：晚霞（`ee Aa crcr`）× 松风（`Ee Aa crcr`）的毛色概率**

| 子代 `e` | 概率 | 子代 `a`（`Aa × Aa` → `A_` 3/4、`aa` 1/4） | 子代 `cr` | 结果毛色 | 概率 |
|---|---|---|---|---|---|
| `Ee`（晚霞传 E 50% × 松风必传 e） | 0.50 | `A_`（3/4） | `crcr` | `bay` 骝色 | 0.50 × 0.75 = **0.375** |
| `Ee` | 0.50 | `aa`（1/4） | `crcr` | `black` 墨黑 | 0.50 × 0.25 = **0.125** |
| `ee`（晚霞传 e 50%） | 0.50 | 任意（`a` 被掩盖） | `crcr` | `chestnut` 栗色 | **0.50** |

即出生幼驹 **37.5% 骝色、12.5% 墨黑、50% 栗色**（`a` 基因来自双方 `Aa`，所以有 1/8 概率得到墨黑）；白斑见 §5.3。

### 5.3 白斑遗传（2 个基因座：`face` / `legs`）

**基因型写法**：`face: FF|Ff|ff`；`legs: LL|Ll|ll`；显性等位基因 `F/L` 使白色区域更大。

| 基因座 | `FF` / `LL` | `Ff` / `Ll` | `ff` / `ll` |
|---|---|---|---|
| `face` | `blaze` 流星 | `star` 星斑 | 无面部白斑 |
| `legs` | `stockings` 长白袜 | `socks` 白袜 | 无腿部白斑 |

- 子代 `markings` 为数组，顺序恒为“面部在前、腿部在后”，可取值 `['blaze'|'star'|'socks'|'stockings']` 的任意子集（最多 2 项）。
- 每个基因座同样父母各随机传 1 个等位基因。
- **示例：晚霞（`Ff`,`Ll`）× 松风（`FF`,`LL`）**：
  - `face`：父必传 `F`，母传 `F/f` 各 50% → `FF`（blaze）50% / `Ff`（star）50%。
  - `legs`：父必传 `L`，母传 `L/l` 各 50% → `LL`（stockings）50% / `Ll`（socks）50%。
  - 组合分布：blaze+stockings 25%、blaze+socks 25%、star+stockings 25%、star+socks 25%（4 种组合等概率，白斑组合 4 种内均匀）。

### 5.4 性格（`traits`）遗传与效果

**遗传规则**（`rollInheritedTraits`；`GENETICS_CONFIG.traitInheritChance = 0.65`，`newTraitChance = 0.12`，`ALL_TRAIT_IDS = [gentle, spirited, brave, steady, curious, hardy]`）：

1. 依次处理母本、父本：若该亲本至少 1 个性格且 `nextRandom() < 0.65`，则消费 1 次随机从该亲本的**去重排序**性格中抽 1 个加入子代集合。
2. 新变异：`nextRandom() < 0.12` 时，消费 1 次随机从全部 6 种性格中抽 1 个加入集合。
3. 若集合为空：从父母性格并集（为空则全部 6 种）中随机取 1 个。
4. 去重并按 `ALL_TRAIT_IDS` 顺序排序；自然上限 3 个（母 1 + 父 1 + 变异 1）。`MAX_TRAIT_COUNT = 3`。

**性格效果表（`src/data/traits.ts`）**

| TraitId | 名称 | 效果（数值） | 说明 |
|---|---|---|---|
| `gentle` | 温顺 | `conditionRiskMult 0.8`、`moodDecayMult 0.9` | 训练/比赛伤病风险 ×0.8；心情每小时衰减 ×0.9 |
| `spirited` | 活泼 | `trainMult 1.06`、`moodDecayMult 1.1` | 全部训练增益 ×1.06；心情衰减 ×1.1 |
| `brave` | 勇敢 | `statTrainMult.courage 1.15`、`crossCountryBonus +3` | 勇气训练 ×1.15；越野赛成绩 +3 |
| `steady` | 沉稳 | `conditionRiskMult 0.9`、`showJumpBonus +3` | 伤病风险 ×0.9；场地障碍赛成绩 +3 |
| `curious` | 好奇 | `trainMult 1.05` | 全部训练增益 ×1.05 |
| `hardy` | 耐劳 | `statTrainMult.stamina 1.15`、`healthDecayMult 0.9` | 耐力训练 ×1.15；健康衰减（含伤病与恶劣环境） ×0.9 |

**示例：晚霞（gentle, curious）× 松风（brave, steady）**

- 母本 65% 传 `gentle` 或 `curious`（各 50%）；父本 65% 传 `brave` 或 `steady`；12% 追加随机新性格；全空兜底从 `{gentle,curious,brave,steady}` 随机 1 个。
- 单性格出现率：`gentle`/`curious` ≈ 0.65×0.5 = 32.5%+（兜底/变异少量）；`brave`/`steady` 同理；`hardy`/`spirited` 仅变异（每只约 12%/6 = 2%）或兜底（父母并集不含 → 0）→ 约 2%。

### 5.5 潜力与出生属性

| 项 | 公式 / 数值 |
|---|---|
| 潜力均值（每项） | `mean = 72 + ((父潜力 + 母潜力)/2 − 72) × 0.85`（向 72 回归 15%；`potentialBase=72, regression=0.85`） |
| 潜力掷骰 | `noise = (rng1 + rng2 − 1) × 8`（三角分布，范围 ±8）；`potential = clamp(round(mean + noise), 50, 100)`；`nextRandom` 消费 2 次/项，顺序 `muscle → courage → stamina` |
| 潜力预览区间 | `[floor(mean − 8), ceil(mean + 8)]` 各自 clamp 到 50..100；`expectedStats` 为出生能力期望（见下） |
| 出生三维（`muscle/courage/stamina`） | `clamp(round(5 + 0.04 × (母当前该项 + 父当前该项) + rng × 2), 0, 20)`；每项消费 1 次 `nextRandom`，顺序 `muscle → courage → stamina`；`birthStatBase=5, parentFactor=0.04, random=2, max=20` |
| 出生其他属性 | `health 88 / cleanliness 85 / hoof 82 / mood 74`（固定，`GENETICS_CONFIG.foal*`） |
| 示例：晚霞×松风 | `mean(muscle)=72+((78+86)/2−72)×0.85=80.5`；`courage=72+((80+90)/2−72)×.85=83.05`；`stamina=72+((84+82)/2−72)×.85=80.9`。出生三维期望：`muscle= round(5+0.04×78+1)=9`、`courage= round(5+0.04×82+1)=9`、`stamina= round(5+0.04×76+1)=9`（实际 8–10） |

### 5.6 近亲规则（已落地 `breeding.ts`）

M0 只使用 `Horse.pedigree` 中的 `sireId/damId`（不含祖代谱系），规则简化如下：

| 关系 | 判定方式（基于双方 `pedigree.sireId/damId` 与 `id`） | 处理 |
|---|---|---|
| 同一匹马 | `dam.id === sire.id` | 禁止（`same_horse`） |
| 直系亲子 | 一方是另一方父母：`dam.pedigree.sireId === sire.id` 或 `dam.pedigree.damId === sire.id`，或反向 | **禁止**（`error: 'inbred'`，blocker “有直系血缘，不能繁育。”） |
| 全同胞（同父同母） | 双方 `sireId` 非空且相等，且双方 `damId` 非空且相等 | **禁止**（`inbred`） |
| 半同胞（同父异母或同母异父） | 双方至少一个非空 parentId 相等（且不是全同胞） | **允许**，但子代**三项潜力各 −4**（`clamp(rollPotential − 4, 50, 100)`）；预览的 `potentialRange` 同步 −4（下限 50）；`message` 追加“这对组合血缘较近，幼驹潜力会下降 4 点。” |
| 无共同父母记录（含初始马、马市马：父母为 null） | 无 | 正常允许；不做祖代/表亲计算（P1 扩展） |

- 两匹初始马（父母均为 `null`）不算同胞：同胞判定要求相应 parentId 非空。
- 卖出后的马不存在于 `state.horses`，但后代 `pedigree` 仍保留其 id，因此“父女/母子/兄妹”判定依然有效。
- 半同胞惩罚与 `previewBreeding` 的 `potentialRange`、实际 `rollPotential` 必须一致。

### 5.7 幼驹成长时间线（`FOAL_MATURE_DAYS = 14`）

| 年龄 `ageDays` | 阶段 | `sex` | 可照料 | 可训练 | 可参赛 | 可繁育 | 可出售 | 属性成长 |
|---|---|---|---|---|---|---|---|---|
| 0（出生当天） | 新生驹 | `foal` | 可（feed/groom/hoof/medical） | 否（`foal`） | 否（`foal`） | 否 | 可（按 foalFactor 0.55 计价） | 出生三维 5..20；health 88 / clean 85 / hoof 82 / mood 74 |
| 1–13 | 幼驹 | `foal` | 可 | 否 | 否 | 否 | 可 | 无每日成长；只随小时衰减（可用照料回复） |
| 14（当天跨日结算时成年） | 青年/成年 | 变为 `biologicalSex`（`mare`/`stallion`） | 可 | **可** | **可**（满足赛事门槛时） | **可**（母马无冷却；公马即可作父本） | 可（正常成年价） | 成年瞬间：`muscle +2, courage +2, stamina +2, mood +4`（clamp 100）；写“长大了”日志 |
| ≥15 | 成年 | mare/stallion | 可 | 可 | 可 | 可：母马需满足 `day ≥ breedingCooldownUntilDay`；公马无冷却 | 可 | 仅靠训练提升至 `potential` |

- `ageDays` 在每个跨日结算步骤 1 统一 +1；因此第 D 天出生的幼驹在第 D+14 天跨日结算后成年（例如第 1 天出生 → 第 15 天开始时成年）。
- 马市幼驹「小石头」`ageDays=4`：买回后经过 10 次跨日结算成年。
- 幼驹每日仍可喂食/刷毛/清蹄/医疗（`sex==='foal'` 只拦训练、比赛、繁育）；幼驹也会按 §1.4 小时衰减与自然发病。

### 5.8 繁育实验室预览（`previewBreeding`）

**前置条件**

| 层级 | 条件 |
|---|---|
| 基础预览（`detailed=false`） | 可随时调用；不需要繁育实验室。先做 §5.1 的全部校验，返回 `ok/canBreed/blockers/message` 与 `possibleCoats / possibleMarkings / possibleTraits`（候选集合，不含概率）。合法组合但没有实验室时仍可繁育，`message` 提示“建造繁育实验室后可查看详细遗传概率”。 |
| 详细预览（`detailed=true`） | 需要 **已购买升级 `breeding_lab` 且等级 ≥ 1（价格 650）**。额外返回精确 `coatProbabilities`、`markingProbabilities`、`traitProbabilities`、`potentialRange`、`expectedStats`、`sampleOutcomes`（按概率降序的前 8 个“毛色+白斑组合”）。 |
| 无副作用 | 预览是纯函数：不扣钱、不改状态、不消费 `state.rngState`；重复调用结果一致（同状态）。 |
| 双亲不存在时 | 仍返回完整 `BreedingPreview` 结构，`ok=false`，`damCoat/sireCoat` 用 `'chestnut'` 兜底，候选数组为空。 |
| 预览字段 `expectedStats` | 是**出生三维期望**（`round(5 + 0.04×(母+父当前能力) + 1)`），不是成年能力；`potentialRange` 才是三项潜力范围（半同胞时各减 4）。 |
| 预览费用 | 预览免费；`fee` 恒显示 90（实际配种费）。 |

**字段清单**见 §7.5。

### 5.9 繁育的随机数消费顺序（保证可复现）

`breedHorses` 成功时按以下顺序消费 `nextRandom`（每次一个 0..1 数）：

1. 子代基因型：每个基因座 2 次（先母方传哪个等位基因、再父方），顺序 `e → a → cr → face → legs`（共 10 次）。
2. 性格：母本继承（1 次判定；命中则 1 次抽选）→ 父本继承（同）→ 新变异（1 次判定；命中则 1 次抽选）→ 若为空则 1 次抽选。
3. 潜力：每项 2 次（三角噪声），顺序 `muscle → courage → stamina`（6 次）。
4. 出生三维：每项 1 次，顺序 `muscle → courage → stamina`（3 次）。
5. `biologicalSex`：1 次（`< 0.5 → 'mare'`，否则 `'stallion'`）。
6. 名字：1 次从可用名字池抽取。
7. **不消费**：名称冲突追加后缀、id 分配不消费随机数。

> 改了消费顺序会改变同种子结果；任何新增随机（如近亲判定本身不需要随机）必须放在末尾并在文档登记。

---

## 6. 经济系统

### 6.1 开局资金与资产

| 项 | 数值 |
|---|---|
| 初始金钱 | **1200 金币** |
| 初始马匹 | 1 匹：**晚霞**（母马，栗色，星斑+白袜，`gentle+curious`，属性见 §2.1；卖价 447） |
| 初始马厩容量 | **3** 匹（未扩建） |
| 初始员工 / 升级 | 无（`staff=[]`、`upgrades={}`） |
| 初始马市 | 3 个报价均未购买（松风 600 / 月光 520 / 小石头 220） |
| 初始时间 | 第 1 天 08:00 |
| 初始 `nextHorseId` | 2（晚霞为 `h1`） |
| 启动路径 | 买种公马「松风」600 → 剩 600；配种 90 → 剩 510；或先攒钱/先比赛。开局不要买马也能靠晚霞参加入门赛与训练滚动 |

### 6.2 收入来源

| 来源 | 金额 | 说明 |
|---|---|---|
| 比赛奖金 | 见 §4.1 奖金表 | 第 1–3 名；每匹马每日 1 场；入门/进阶/高级差异见 §4.1 |
| 出售马匹 | 见 §6.7 估值公式 | 任意非最后一匹马（幼驹可卖，系数 0.55）；出售不可逆 |
| 繁育变现 | 无独立收入项；通过**出售幼驹/成年后代**或留下自用体现 | M0 无对外配种服务收入（P1 可加） |
| 其他 | 无 | 无利息、无被动产金、无离线收益 |

### 6.3 支出总表

| 类别 | 项目 | 金额 | 备注 |
|---|---|---|---|
| 每日维护 | 马厩基础 | `12 + 3 × stable_expand 等级` | 等级 0/1/2/3 → 12/15/18/21 |
| 每日维护 | 每匹马草料 | `6 × 马匹数`（含幼驹） | — |
| 每日维护 | 员工日薪 | 员工 `wagePerDay` 之和：马工 18 / 教练 30 / 兽医 38 | — |
| 每日维护 | 饲料仓折扣 | `round((马厩基础 + 每匹马草料) × 0.20)`（仅当已购 `feed_store`） | 员工工资不参与折扣 |
| 每日维护 | 合计 | `max(0, 基础+草料−折扣) + 工资`；跨日 `charged = min(money, total)` | 余额不足只扣到 0，**不负债** |
| 照料 | 喂食 | 5 / 次，每日 2 次（第 2 次效果减半） | 零资金保底不适用，钱不够则不可喂 |
| 照料 | 刷毛 / 清蹄 | 0 | 免费 |
| 医疗 | 鞍伤 / 蹄脓肿 / 擦伤 | 30 / 40 / 20 金币 × 兽医 0.6 × 医疗箱 0.7，`max(1, round)` | 兽医+医疗箱：18 / 24 / 12 |
| 训练 | 力量 / 勇气 / 耐力 | 8 / 9 / 8 金币 / 次 | 每日 2 次（教练 +1） |
| 繁育 | 配种费 | 90 / 次 | 不可用保底 |
| 比赛 | 报名费 | 20 / 45 / 90（级别 1/2/3） | 1 级可用零资金保底 |
| 马市 | 松风 / 月光 / 小石头 | 600 / 520 / 220（一次性） | 需有空位 |
| 升级 | 见 §6.5 | 一次性或分级 | 不可用保底 |
| 雇佣 | 见 §6.4 | 一次性雇佣费 + 每日工资 | 不可用保底；M0 无解雇 API |

### 6.4 员工表（`STAFF_DEFS`，每种最多雇 1 人；`hireStaff`）

| staffId | 姓名 | 角色 | 雇佣费 | 日薪 | 效果（精确数值） |
|---|---|---|---|---|---|
| `stablehand` | 阿禾 | 马工 | 100 | 18 | 跨日时所有马 `cleanliness +14、hoof +12、mood +5、health +2`；跨日自然发病（蹄脓肿、脏垫料鞍伤）概率 ×0.7 |
| `trainer` | 青岚 | 教练 | 180 | 30 | 训练增益 ×1.20；每匹马每日训练次数 +1（2 → 3）；训练伤病风险 ×0.8；比赛成绩 +2（固定分） |
| `vet` | 白露 | 兽医 | 220 | 38 | 治疗费 ×0.6；跨日时所有马 `health +1`；对每匹有伤病的马 45% 概率自动治愈优先级最高的 1 个伤病并 `health +3、mood +3`；比赛擦伤风险 ×0.7 |

- 雇佣校验顺序：员工 id 存在（`not_found`）→ 未重复雇佣（`already_hired`）→ `money ≥ hireFee`（`insufficient_funds`）；成功后 `money -= hireFee`、`totals.spent += hireFee`，`staff.push({id, name, role, roleName, wagePerDay, hiredOnDay: state.day})`。
- 工资从下一个跨日结算开始计入 `getDailyUpkeep`（`hiredOnDay` 仅记录，不按天折算）。
- 员工效果全部即时生效（有教练立刻 +1 训练次数；有兽医立刻改治疗费），自动照料/自动治疗在跨日结算执行。
- M0 没有解雇员工 API（`fireStaff`）；员工是长期承诺，雇佣前 UI 应展示日薪与“不可解雇”提示或至少明确日薪。

### 6.5 升级表（`UPGRADES`；`buyUpgrade(state, upgradeId)` 逐级购买）

| upgradeId | 名称 | 最大等级 | 各级价格（0→1, 1→2, 2→3） | 效果（精确数值） |
|---|---|---|---|---|
| `stable_expand` | 扩建马厩 | 3 | 420 / 760 / 1300 | 容量 `3 + 2×等级` → 3/5/7/9；每日马厩基础维护 +3/级 |
| `training_ring` | 训练场 | 2 | 380 / 700 | 每级训练增益 +12%（`ringMult = 1 + 0.12×等级`） |
| `breeding_lab` | 繁育实验室 | 1 | 650 | 解锁 `previewBreeding` 详细概率/潜力范围/示例组合（`detailed=true`） |
| `tack_room` | 鞍具室 | 1 | 340 | 训练伤病风险 ×0.6；比赛擦伤风险 ×0.75 |
| `feed_store` | 饲料仓 | 1 | 300 | 每日维护中“马厩基础 + 草料”费用 −20%（四舍五入） |
| `vet_kit` | 医疗箱 | 1 | 280 | 治疗费 ×0.7；医疗时额外恢复健康 +4 |

- 校验：`upgradeId` 存在（`not_found`）→ 未满级（`max_level`）→ `money ≥ cost`（`insufficient_funds`）；成功后扣款、`totals.spent += cost`、`upgrades[id] = level + 1`、写日志。
- 升级立即生效（例如买完 `stable_expand` 容量立刻 +2；`horses.length` 不会因升级变化）。
- 注意：`src/data/upgrades.ts` 中价格与效果已与上表一致（无需改）。

### 6.6 马市（`MARKET_OFFERS`，每项只能购买一次；`buyHorse(state, offerId)`）

| offerId | 马匹模板 | 价格 | 性别/年龄 | 毛色/白斑 | 基因型 | 初始三维 | 潜力 | 性格 | 说明 |
|---|---|---|---|---|---|---|---|---|---|
| `offer_songfeng` | 松风 | **600** | 种公马 / 1020 天 | bay；blaze, stockings | Ee Aa crcr FF LL | 46/54/42 | 86/90/82 | brave, steady | 关键种公马；也可直接参赛 |
| `offer_moonlight` | 月光 | **520** | 母马 / 780 天 | palomino；star | ee aa Crcr Ff ll | 28/34/30 | 80/86/82 | gentle, brave | 第二匹母马，扩充繁育 |
| `offer_pebble` | 小石头 | 220 | 幼驹（将来种公马）/ 4 天 | chestnut；socks | ee Aa crcr ff Ll | 7/6/7 | 88/82/86 | hardy | 10 天后成年；买回即成年公马 |

- 初始属性（health/clean/hoof/mood）：松风 86/72/70/74；月光 84/70/66/78；小石头 88/82/80/76。
- 购买校验顺序：报价存在（`not_found`）→ 未购买过（`already_purchased`）→ 有空位 `horses.length < capacity`（`stable_full`）→ `money ≥ price`（`insufficient_funds`）。成功后扣款、克隆模板、分配新 id `h{n}`、重名追加后缀、`resetHorseTransientState`（`lastCompetedDay=0, trainedToday=0, careToday` 清零、`breedingCooldownUntilDay=0`）、`market.purchased.push(offerId)`。
- **调价说明**：初版价格下“买入立即卖出”存在无风险套利（松风 480 买 → 556~582 卖；月光 460 买 → 515 卖）。已将价格设为 ≥ 出售估值（600、520）消除套利，同时让开局更紧（1200 − 600 − 90 = 510）。若不想调价，替代方案是给新购马加 3 天 70% 回收折价（需新增字段，已否决）。

### 6.7 出售马匹（`sellHorse` 与 `getHorseSaleValue`）

- 校验：马匹存在（`not_found`）→ `state.horses.length > 1`（否则 `last_horse`：“不能卖掉最后一匹马”）。没有其他禁售限制：幼驹可卖、带伤可卖、冷却中母马可卖（M0 无孕期）。
- 成功后 `money += value`、`totals.earned += value`，从 `horses` 移除并写日志；对该 id 的后续操作返回 `not_found`。

**估值公式**

```text
statSum      = muscle + courage + stamina
potentialSum = potential.muscle + potential.courage + potential.stamina
base         = 120 + 2.2 × statSum + 0.6 × potentialSum + COATS[coat].valueBonus
value        = base × (0.70 + 0.30 × health / 100)
if (sex === 'foal')      value ×= 0.55
if (ageDays > 2400)      value ×= 0.80
value        = max(40, round(value - 40 × conditions.length))
```

| 毛色加成 `valueBonus` | chestnut | bay | black | palomino | buckskin | cremello | perlino | smoky_black |
|---|---|---|---|---|---|---|---|---|
| 金币 | 0 | 20 | 50 | 70 | 60 | 120 | 140 | 90 |

- 结算顺序：先乘健康系数，再乘幼驹/老年系数，再逐伤病扣 40，最后 `max(40, round)`。
- 参考估值：晚霞初始 **447**；松风初始 **582**；月光初始 **515**；小石头初始 **168**；晚霞×松风新生幼驹约 **174–190**（取决于毛色/潜力）；养到成年的高潜力后代（经训练）约 480–650。
- 出售不退还训练/医疗投入；幼驹出售是最快回本方式但单价低；成年高潜力马更值钱。

### 6.8 零资金保底（已落地 `care.ts` / `train.ts` / `competition.ts`）

为保证 QA `AC-F7-07 / TIME-05 / EDGE-04 / ECON-07` 的“不软锁、余额不为负”，同时尽量保持消费校验：

| 情形 | 规则 |
|---|---|
| 每日维护/工资 | 已有实现：`charged = min(money, total)`；余额不为负，不追缴，不处罚 |
| 三项训练（`strength/courage/stamina`） | 若 `money < def.cost`：**允许训练**，实际扣款 `charged = money`（可为 0），`totals.spent += charged`，返回 `moneyDelta: -charged`；正常资金时照常扣 `cost`。不再返回 `insufficient_funds` |
| 医疗（`medical`） | 若 `money < cost`：**允许治疗**，`charged = money`，`moneyDelta: -charged`；治愈效果不变。正常资金时照常扣 `cost` |
| 一级赛事（`sj_beginner`、`xc_beginner`） | 若 `money < entryFee(20)`：**允许报名**，`charged = money`；`CompetitionResult.entryFee = charged`、`net = prize − charged`、`moneyDelta = net`；正常资金照常扣 20 |
| 喂食 | 仍校验 `money ≥ 5`，不足返回 `insufficient_funds`（不影响恢复：不喂食不会阻止训练/比赛） |
| 二级/三级赛事 | 仍校验 `money ≥ 45/90`，不足返回 `insufficient_funds` |
| 繁育 / 马市 / 升级 / 雇佣 | 仍严格校验，不足返回 `insufficient_funds` |

- **恢复路径示例**（金钱 = 0、仅剩 1 匹带伤且属性略低的马）：免费（`charged=0`）医疗治伤 → 免费训练把三项补到 `minStats` → 免费报名 `sj_beginner`/`xc_beginner` → 争取 110/60/30 奖金 → 恢复正常消费。无任何依赖真实时间/充值/出售最后一匹马的外部路径。
- **不可利用**：资金 < 费用时收取全部余额，不会积累金钱；正常有资金时照常收费。只有“身无分文”时才实际免费。
- QA 注意：验证 `insufficient_funds` 请使用喂食（money<5）、二级/三级赛事（money<45/90）、繁育（money<90）、升级、雇佣、马市；训练/医疗/一级赛事按保底规则不再因余额不足失败。

### 6.9 每日维护公式（`getUpkeepBreakdown` / `getDailyUpkeep`）

```text
stableBase = 12 + 3 × stable_expand 等级
horsesCost = 6 × horses.length
staffCost  = Σ staff.wagePerDay
discount   = feed_store ? round((stableBase + horsesCost) × 0.20) : 0
total      = max(0, stableBase + horsesCost - discount) + staffCost
```

| 场景示例 | 计算 | 每日维护 |
|---|---|---|
| 开局 1 匹马，无升级员工 | 12 + 6 | 18 |
| 3 匹马（晚霞+松风+幼驹），无员工 | 12 + 18 | 30 |
| 3 匹马 + 马工 | 12 + 18 + 18 | 48 |
| 3 匹马 + 马工 + 教练 | 12 + 18 + 18 + 30 | 78 |
| 4 匹马 + 马工 + 教练 + 扩建 1 级 | 15 + 24 + 48 | 87 |
| 4 匹马 + 同上 + 饲料仓 | 15+24−round(39×0.2=7.8→8)=31，+48 | 79 |
| 5 匹马 + 马工 + 教练 + 扩 1 级 + 饲料仓 | 15+30−9=36，+48 | 84 |

---

## 7. 存档结构

### 7.1 存储位置与信封

| 项 | 规则 |
|---|---|
| localStorage key | `windbell_ranch_save`（主存档）；损坏时原始内容备份到 `windbell_ranch_save_backup` |
| 序列化信封 | `{ "version": 1, "state": GameState }`（`serialize(state)` 输出；`version` 取 `SAVE_VERSION = 1`，与 `state.version` 一致） |
| 额外元数据 | UI 适配层可在 localStorage 对象中附加 `savedAt`（ISO 时间字符串）用于展示，但 `serialize/deserialize/validateState` 只要求 `{version, state}`；`savedAt` 不得写入 `GameState` 本体，避免破坏 `serialize` 的确定性 |
| 校验 | `validateState(raw)`：`version === 1`、`seed/rngState/day/hour/money` 为有限数、`1 ≤ hour ≤ 23`、`day ≥ 1`、`horses` 为数组且每匹含 string `id/name` 与 `stats/potential/genotype/conditions/traits/markings`、`staff` 数组、`upgrades` 对象；失败抛 `SaveError`（code: `parse | version | invalid`），UI 备份并回退新游戏 |
| 不存 | `paused / speed` 等 UI 瞬时状态不入 `GameState`（由 UI 自己管理）；`savedAt` 不入 `state` |
| 读档恢复 | 状态深相等恢复；读档后任意操作不报错；新马 id 从 `nextHorseId` 继续且跳过已占用 id |
| 大小 | 单档预期 < 50 KB（远小于 1 MB 上限）；`journal` 最多 60 条、`competitionLog` 最多 80 条 |

### 7.2 `GameState` 字段表

| 字段 | 类型 | 初值 | 说明 / 不变量 |
|---|---|---|---|
| `version` | `number` | 1 | 存档结构版本，必须为 1 |
| `seed` | `number` | 入参 seed（空则 `DEFAULT_SEED = 20250601`） | `>>> 0` 归一；只读参考，不参与后续随机 |
| `rngState` | `number` | 同 `seed` | 每次随机由 `nextRandom` 推进（32 位整数状态）；随存档持久化 |
| `day` | `number` | 1 | ≥1 整数；跨日 +1 |
| `hour` | `number` | 8（0..23） | 跨日归 0；`tickHour` 使其递增 |
| `money` | `number` | **1200** | 非负整数；不允许小数/NaN/负数（每日扣费 `min(money,total)`） |
| `horses` | `Horse[]` | `[晚霞]` | 至少 1 匹（禁止卖最后一匹）；`length ≤ capacity` 正常成立 |
| `staff` | `Staff[]` | `[]` | 每 id 最多 1 人；`{id,name,role,roleName,wagePerDay,hiredOnDay}` |
| `upgrades` | `Record<string, number>` | `{}` | 键为 `upgradeId`，值为等级（缺省视为 0）；上限见 §6.5 |
| `market` | `{ purchased: string[] }` | `{purchased: []}` | 已购马市报价 id 列表（幂等防重复购买） |
| `competitionLog` | `CompetitionRecord[]` | `[]` | 最多 80 条，超出移除最旧；每条 `{day,eventId,eventName,horseId,horseName,placement,score,prize}` |
| `journal` | `JournalEntry[]` | 1 条开局日志 | 最多 60 条，超出移除最旧；每条 `{day,hour,text,kind}`，`kind ∈ care|train|competition|breeding|economy|health|system` |
| `totals` | `GameTotals` | `{earned:0,spent:0,competitions:0,wins:0,foals:0}` | 累计统计；`earned` 含奖金+卖马，`spent` 含维护+训练+医疗+配种+升级+雇佣+买马+报名费 |
| `nextHorseId` | `number` | 2 | 下一匹新马 id 序号；分配时格式 `h{n}` 并递增，若冲突继续递增，保证唯一 |

### 7.3 `Horse` 字段表

| 字段 | 类型 | 取值 / 说明 |
|---|---|---|
| `id` | `string` | `h1`、`h2`… 唯一；马市模板 id 为 `offer_*`，购买后重新分配 |
| `name` | `string` | 显示名，当前马匹中唯一；幼驹由名字池生成 |
| `sex` | `'mare' \| 'stallion' \| 'foal'` | 对外性别；幼驹期恒为 `foal`，14 天后变为 `biologicalSex` |
| `biologicalSex` | `'mare' \| 'stallion'` | 生理性别；幼驹期也可预知（繁育 50/50，马市模板固定） |
| `ageDays` | `number` | ≥0 整数；每个跨日 +1；初始马为模板值（900/1020/780/4） |
| `coat` | `CoatId` | `chestnut \| bay \| black \| palomino \| buckskin \| cremello \| perlino \| smoky_black`；由 `genotype` 推导 |
| `markings` | `MarkingId[]` | 子集：`star \| blaze \| socks \| stockings`；顺序：面部在前、腿部在后 |
| `genotype` | `{ e, a, cr, face, legs }` | `e: EE/Ee/ee`；`a: AA/Aa/aa`；`cr: CrCr/Crcr/crcr`；`face: FF/Ff/ff`；`legs: LL/Ll/ll`；显性在前 |
| `stats` | `{health,cleanliness,hoof,mood,muscle,courage,stamina}` | 每项 0..100，1 位小数；训练三维 ≤ `potential` |
| `potential` | `{muscle,courage,stamina}` | 每项 50..100 整数（初始马/马市固定，幼驹遗传）；训练硬上限 |
| `conditions` | `ConditionId[]` | 子集：`saddle_sore \| hoof_abscess \| scrape`，不重复；任何一项都禁止训练/比赛 |
| `pedigree` | `{sireId,damId,sireName,damName}` | 各为 `string \| null`；初始/马市马全 null；幼驹记录双亲 id 与当时名字 |
| `traits` | `TraitId[]` | 子集：`gentle \| spirited \| brave \| steady \| curious \| hardy`；最多 3 个，按 `ALL_TRAIT_IDS` 顺序 |
| `generation` | `number` | 初始/马市为 1；幼驹 = `max(父母 generation)+1` |
| `bornOnDay` | `number` | 幼驹 = 出生当天 `state.day`；初始/马市为 0 |
| `breedingCooldownUntilDay` | `number` | 母马产驹后 = `出生当天 day + 10`；`state.day < 该值` 时不可作母本；公马恒 0；初始/马市为 0 |
| `lastCompetedDay` | `number` | 最近一次参赛的 `day`；等于 `state.day` 时当天不可再赛；初始 0 |
| `trainedToday` | `number` | 当日已训练次数；跨日归 0；上限 2（教练 3） |
| `careToday` | `{feed,groom,hoof,medical}` | 当日各照料动作次数；跨日全部归 0；`feed` 上限 2 |

### 7.4 JSON 示例（节选，真实字段）

```json
{
  "version": 1,
  "state": {
    "version": 1,
    "seed": 20250601,
    "rngState": 123456789,
    "day": 6,
    "hour": 14,
    "money": 545,
    "horses": [
      {
        "id": "h1",
        "name": "晚霞",
        "sex": "mare",
        "biologicalSex": "mare",
        "ageDays": 905,
        "coat": "chestnut",
        "markings": ["star", "socks"],
        "genotype": { "e": "ee", "a": "Aa", "cr": "crcr", "face": "Ff", "legs": "Ll" },
        "stats": { "health": 86.2, "cleanliness": 80.5, "hoof": 66.8, "mood": 82.1, "muscle": 42.3, "courage": 37.9, "stamina": 42.7 },
        "potential": { "muscle": 78, "courage": 80, "stamina": 84 },
        "conditions": [],
        "pedigree": { "sireId": null, "damId": null, "sireName": null, "damName": null },
        "traits": ["gentle", "curious"],
        "generation": 1,
        "bornOnDay": 0,
        "breedingCooldownUntilDay": 0,
        "lastCompetedDay": 5,
        "trainedToday": 1,
        "careToday": { "feed": 1, "groom": 1, "hoof": 0, "medical": 0 }
      }
    ],
    "staff": [{ "id": "stablehand", "name": "阿禾", "role": "stablehand", "roleName": "马工", "wagePerDay": 18, "hiredOnDay": 1 }],
    "upgrades": {},
    "market": { "purchased": ["offer_songfeng"] },
    "competitionLog": [],
    "journal": [{ "day": 1, "hour": 8, "text": "你回到了外婆留下的风铃马场……", "kind": "system" }],
    "totals": { "earned": 1210, "spent": 1290, "competitions": 8, "wins": 5, "foals": 1 },
    "nextHorseId": 4
  }
}
```

### 7.5 关键结果类型字段表

**`ActionResult`**（`careAction` / `trainHorse` / `breedHorses` / `buyUpgrade` / `hireStaff` / `buyHorse` / `sellHorse`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `ok` | `boolean` | 成功 true；失败 false（失败时除日志外不改任何持久状态；实现中失败不写日志、不消费 RNG） |
| `error?` | `string` | 机器可读错误码（见 §10）；成功时缺省 |
| `message` | `string` | 面向玩家的中文提示 |
| `horseId? / horseName?` | `string` | 相关马匹 |
| `moneyDelta?` | `number` | 实际金钱变化（正收入/负支出）；失败时不出现或 0 |
| `statDeltas?` | `Partial<HorseStats>` | 实际生效的属性变化（只含非零项） |
| `conditionsAdded?` | `ConditionId[]` | 新增伤病 |
| `conditionsRemoved?` | `ConditionId[]` | 移除伤病（医疗） |
| `newHorse?` | `Horse` | 新产幼驹（繁育）或新购马（买马） |
| `upgradeId? / upgradeLevel?` | `string / number` | 升级结果 |
| `staffId?` | `string` | 雇佣结果 |

**`CompetitionResult`**：见 §4.5；字段 `ok, error?, message, eventId, eventName, discipline?, horseId, horseName?, score, placement, totalEntrants, prize, entryFee, net, rivals[{name,score}], breakdown{statScore,wellness,formMultiplier,traitBonus,staffBonus,randomDelta}, statDeltas, addedCondition?, moneyDelta`。

**`BreedingPreview`**

| 字段 | 类型 | 说明 |
|---|---|---|
| `ok` / `canBreed` | `boolean` | 是否满足繁育条件（两者同值） |
| `blockers` | `string[]` | 不满足条件的中文原因列表（空数组表示可繁育） |
| `message` | `string` | 总结文案 |
| `damId / sireId / damName / sireName` | `string` | 亲本信息（不存在时为空字符串） |
| `damCoat / sireCoat` | `CoatId` | 亲本毛色（不存在时 `'chestnut'` 兜底） |
| `fee` | `number` | 配种费 90 |
| `detailed` | `boolean` | 是否已建繁育实验室（true 才会填充以下详细字段） |
| `possibleCoats` | `CoatId[]` | 可能毛色（按概率降序；总是返回） |
| `possibleMarkings` | `MarkingId[]` | 可能出现概率 >0 的白斑（总是返回） |
| `possibleTraits` | `TraitId[]` | 可能出现概率 >0 的性格（总是返回） |
| `coatProbabilities` | `{coat, probability}[]` | 精确概率，和为 1（四舍五入到 4 位）；仅 detailed |
| `markingProbabilities` | `{marking, probability}[]` | 每种白斑“出现”的概率（0..1）；仅 detailed |
| `traitProbabilities` | `{trait, probability}[]` | 每种性格“出现”的概率（>0 项）；仅 detailed |
| `potentialRange` | `{muscle:[min,max], courage:[min,max], stamina:[min,max]} \| null` | 各项潜力区间（mean±8，clamp 50..100；半同胞各 −4，下限 50）；仅 detailed |
| `expectedStats` | `{muscle,courage,stamina} \| null` | 出生三维期望（整数）；仅 detailed；不是成年能力 |
| `sampleOutcomes` | `{coat, markings, probability}[]` | 概率最高的前 8 个“毛色+白斑组合”；仅 detailed |

---

## 8. 前 30 天预期节奏

> 验证基准：按本文 §4（新赛事数值）、§3.3（训练递减 `dim`）、§6.6（马市 600/520/220）与 §5.6（近亲禁止/半同胞降潜力）调整后，用实际 `src/sim` 代码（临时副本）跑 5 个种子的 30 天脚本。脚本策略：买松风 → 配种 → 雇马工/教练 → 按期望收益选赛事、每日每匹 2–3 次训练、按优先级再投资升级、不卖主力马、母马冷却结束且有空位就配种。这不是唯一玩法，仅作为“稳健经营”参考线。

### 8.1 基准路径（seed 20250601，保守再投资）

| 天 | 日末资金 | 马匹数 | 关键事件 / 状态 |
|---|---|---|---|
| 1 | 462 | 3 | 买松风 −600 → 余额 600；配种 −90 得栗色幼驹「海棠」；雇马工 −100；晚霞/松风各训练 2 次 + 入门赛；晚霞成绩 32.5 第 3（+30），松风入门第 1（+110） |
| 2–5 | 471 → 627 | 3 | 每天训练（各 2 次）+ 入门赛；松风稳定第 1（净 +90/天），晚霞从第 2–3 名逐步到第 1 |
| 6–10 | 545 → 681 | 3 | 第 6 天雇教练 −180，每天可训练 3 次；第 10 天晚霞 54/53/55、松风 67/71/61；日净收入约 20–100；海棠倒计时成年中 |
| 11–16 | 725 → 730 | 3 | 第 11 天松风转进阶赛（第 2 名 120），第 12 天进阶第 1 名 220 并买训练场 L1 −380（余额 425）；第 15 天海棠成年（初始 24/12/11） |
| 17–20 | 402 → 464 | 3 | 第 17 天买扩建马厩 L1 −420（容量 5）；第 20 天买饲料仓 −300；晚霞继续入门赛（第 1 名 110），海棠开始训练与入门赛 |
| 21–24 | 395 → 673 | 4 | 第 21 天第二次配种得幼驹「霜降」；晚霞转越野进阶赛（第 22 天第 3 名、第 23 天第 1 名）；第 24 天买鞍具室 −340；资金在 395–760 间波动 |
| 25–30 | 764 → 744 | 4 | 第 27 天训练场 L2 −700；第 30 天买繁育实验室 −650（解锁详细预览）；松风 83/87/79（接近上限 86/90/82）、晚霞 75/77/81（上限 78/80/84）；高级赛约在第 30–35 天成为可选（当前 EV 仍略低于进阶赛） |
| 31 日初 | 665 | 4 | 累计 `earned = 10,115`、`spent = 10,650`、`competitions 71`、`wins 63`、`foals 2`；升级：训练场 2、扩建 1、饲料仓、鞍具室、繁育实验室（5 项 6 级，未买医疗箱）；员工：马工、教练 |

**日末资金范围（同路径）**：D1–5 `462–627`；D6–10 `545–681`；D11–15 `425–725`；D16–20 `402–730`；D21–25 `395–764`；D26–30 `626–1123`；最终 665。

### 8.2 多种子结果（同一策略，30 天）

| 种子 | 第 31 天资金 | 马匹数 | 累计收入 | 累计支出 | 比赛/胜场 | 幼驹数 | 升级完成度 |
|---|---|---|---|---|---|---|---|
| 20250601 | 665 | 4 | 10,115 | 10,650 | 71 / 63 | 2 | 训练场2、扩建1、饲料仓、鞍具室、繁育实验室 |
| 1 | 876 | 4 | 9,675 | 9,999 | 72 / 61 | 2 | 训练场2、扩建1、饲料仓、鞍具室 |
| 42 | 836 | 4 | 9,459 | 9,823 | 64 / 53 | 3 | 训练场2、扩建1、饲料仓、鞍具室 |
| 777 | 1,041 | 4 | 10,704 | 10,863 | 68 / 58 | 3 | 训练场2、扩建1、饲料仓、鞍具室、繁育实验室 |
| 123456 | 1,194 | 4 | 10,402 | 10,408 | 71 / 61 | 3 | 训练场2、扩建1、饲料仓、鞍具室 |

- **资金偏紧**：整个 30 天里现金几乎始终在 **400–1,150** 区间（单点最低 395）；任何大额升级（650–760）都会把余额压到 400–500 附近，但不会破产；第 31 天也仅 665–1,194，不足以同时买下所有剩余大件。
- **能滚起来**：靠比赛奖金 + 训练提升成绩 + 马市买种公马 + 繁育幼驹并培养/出售 + 员工与升级提效，30 天内可完成“买马 → 配种 → 2–5 匹幼驹 → 4–5 项核心升级 → 高级赛在望”的完整循环（医疗箱可选，未在本参考路径中购买）。
- **不投资则更宽松但更慢**：若玩家不雇教练/不买训练场，训练速度约慢 40–50%，进阶/高级赛到来更晚；但基础维护低，现金更安全。
- 旧数值（未调整前）对照：同一策略下 D30 资金 2.1 万–2.9 万、65 场 60 胜，明显失衡——这是本次调参的原因。

### 8.3 玩家节奏预期（体验层）

| 阶段 | 天数 | 玩家在做什么 | 目标感 |
|---|---|---|---|
| 安顿 | 1–5 | 照料晚霞、买松风、第一次配种、入门赛拿名次 | 5 分钟内完成“照料→训练→比赛→繁育预览” |
| 打底 | 6–12 | 雇教练/马工、日常训练、进阶赛试水、攒钱买训练场/扩建 | 每天净赚 50–150，余额 400–700 |
| 扩张 | 13–22 | 第一匹幼驹成年、第二次配种、买饲料仓/鞍具室 | 马匹数 3→4，第一次资金到 1000+ 又花掉 |
| 突破 | 23–30 | 训练场 L2、繁育实验室、幼驹训练后出售或留用、高级赛试水 | 主力马三维 80+，日收入 300–500，开始为第二代做规划 |
| 之后 | 30+ | 把第一代练满 → 稳定高级赛 → 用高潜力后代替换/扩群 | 长线目标：perlino/cremello 稀有毛色、高潜力幼驹、全部升级 |

---

## 9. 对齐与校验记录（已全部落地）

`src/sim/**`、`src/data/**` 已按本文完成对齐；`TEAM_BRIEF.md` 与 `DESIGN_CONTENT.md` 已同步为同一口径（晚霞/松风、1200 币、容量 3、繁育 90、幼驹 14 天成年）。落地时处理的关键点：

| # | 文件 | 落地内容 | 校验 |
|---|---|---|---|
| 1 | `src/data/competitions.ts` | 赛事表改为 §4.1：入门 110/60/30、base 30、spread 9；进阶 220/120/65、base 64、spread 12/13；高级 520/290/150 与 540/300/155、base 82、spread 12/13 | 数据文件逐项核对；§8 30 天模拟 |
| 2 | `src/sim/train.ts` / `balance.ts` | 增益乘以 `dim = clamp((pot−cur)/max(1, 0.5×pot), 0.1, 1)`；常量 `dimHalfPoint=0.5, dimFloor=0.1` | 复核 `train.ts` 计算顺序与 §3.3 一致（先算 gain，再扣费/应用） |
| 3 | `src/sim/breeding.ts` / `balance.ts` | `kinRelation` 区分 `direct / full_sibling / half_sibling`；直系与全同胞报 `inbred`；半同胞三项潜力 −4（下限 50），`previewBreeding` 的 `potentialRange` 同步 −4 并在 message 提示；`halfSiblingPotentialPenalty=4` | 实测：父女配对 `ok:false, error:'inbred'`；半同胞可繁育，三项潜力/区间比无血缘低 4 |
| 4 | `src/sim/care.ts`、`train.ts`、`competition.ts` | 医疗/训练/一级赛事 `charged = min(money, cost)`（钱不够时允许执行，`moneyDelta=-charged`）；二级/三级赛事、喂食、繁育、升级、雇佣、买马仍严格校验 `insufficient_funds` | 实测 money=0：`trainHorse('strength')` ok（charged 0）；`medical` ok（charged 0）；`sj_beginner` ok（entryFee 0）；`feed` 返回 `insufficient_funds` |
| 5 | `src/data/market.ts` | 松风 600、月光 520、小石头 220 | 实测卖价：松风 582 < 600、月光 515 < 520、小石头 168 < 220，无买后立卖套利 |

**已核对无偏差的模块**：`types.ts`、`balance.ts`、`time.ts`（小时衰减/跨日顺序/马工/兽医）、`genetics.ts`（E/A/Cr 与 face/legs 基因座、毛色/白斑/性格/潜力/出生属性、RNG 顺序）、`selectors.ts`（维护/容量/卖价/训练次数）、`economy.ts`、`staff.ts`、`upgrades.ts`、`traits.ts`、`coats.ts`、`conditions.ts`、`training.ts`、`routes.ts`、`library.ts`、`save.ts`。

**已执行的校验**

- `tests/sim.test.ts`：80 个用例全部通过（`npx vitest run --pool=threads --poolOptions.threads.singleThread`；本机默认多线程池会因 minThreads/maxThreads 环境限制报错，属于运行环境问题，非测试失败）。
- 5 个种子的 30 天脚本模拟结果与 §8.2 一致。
- 规则抽查：开局状态 `day=1, hour=8, money=1200, 晚霞, nextHorseId=2, upkeep=18, capacity=3`；无实验室预览 `ok=true, detailed=false, fee=90`；父女配对拦截；半同胞 −4。

**备注**：`tests/sim.test.ts` 已同步为新口径（若后续再调 §4/§6 数值需重跑并更新断言）。`src/data/balance.ts` 中的 `dimHalfPoint / dimFloor / halfSiblingPotentialPenalty / altLowMoodThreshold / altLowMoodMult` 为对应常量。

---

## 10. 错误码总表

| 错误码 | 出现位置 | 含义 |
|---|---|---|
| `not_found` | 全部 | 马匹/赛事/升级/员工/报价不存在 |
| `unknown_action` | `careAction` | 未知照料动作 |
| `already_done` | `careAction('feed')` | 当日喂食已达 2 次 |
| `no_condition` | `careAction('medical')` | 没有需要治疗的伤病 |
| `unknown_activity` | `trainHorse` | 未知训练活动 |
| `foal` | `trainHorse` / `enterCompetition` | 幼驹（<14 天）不可训练/参赛 |
| `condition` | 训练/比赛/繁育 | 有伤病 |
| `daily_limit` | `trainHorse` | 当日训练次数已满（2，教练 3） |
| `potential_cap` | `trainHorse` | 该项能力已达潜力上限（剩余 <0.25） |
| `rest` | `enterCompetition` | 该马今日已参赛 |
| `min_age` | `enterCompetition` | 年龄未达赛事 `minAgeDays` |
| `min_stats` | `enterCompetition` | 三项能力有未达 `minStats` 的项 |
| `insufficient_funds` | 喂食、二级/三级赛事、繁育、升级、雇佣、买马、买马市 | 金币不足（训练/医疗/一级赛事的保底例外见 §6.8） |
| `already_hired` | `hireStaff` | 员工已雇佣 |
| `already_purchased` | `buyHorse` | 马市报价已购买 |
| `max_level` | `buyUpgrade` | 升级已满级 |
| `stable_full` | `buyHorse` / 繁育 | 马厩已满（`horses.length ≥ capacity`） |
| `last_horse` | `sellHorse` | 不能卖掉最后一匹马 |
| `same_horse` | 繁育 | 母马与父马是同一匹 |
| `not_mare` / `not_stallion` | 繁育 | 性别不符合母本/父本要求 |
| `unhealthy` | 繁育 | 亲本 `health < 40` |
| `cooldown` | 繁育 | 母马仍在产后 10 天休养期 |
| `inbred` | 繁育 | 直系亲子或全同胞（半同胞允许但潜力 −4） |

> 失败约定：`ActionResult` 返回 `{ok:false, error, message}`；`CompetitionResult` 返回 `{ok:false, error, message, ...零值}`；`BreedingPreview` 由预览返回 `ok:false, canBreed:false, blockers`；所有失败分支**不得**修改 `state`（不扣钱、不推进时间、不消费 `rngState`、不写日志）。

---

## 11. 未决问题 / 后续（不阻塞 M0 实现）

1. **对外配种服务收入**：任务描述提到“比赛与配种服务收入”；M0 实际经济中“繁育收入”通过出售幼驹/后代实现，没有独立的对外配种/寄养收入（无对应 API 与员工）。如需被动收入，建议 P1 以 `studService` 事件或月度配种订单加入，本文不虚构。
2. **员工不可解雇**：`types.ts` 无 `fireStaff`，雇教练/马工/兽医是永久日薪承诺；若玩家破产（金钱 0）日薪会被 `min(money,total)` 吸收，不产生负债，但会长期压低现金。建议 P1 加解雇，或 M0 UI 在雇佣确认框强提示“日薪 X，不可解雇”。当前 §6.8 保底可让玩家恢复，不影响验收。
3. **繁育无孕期**：按现有 `types.ts`（无 pregnancy 字段）与 `BREEDING_COOLDOWN_DAYS=10`，确认配种即得幼驹；PM 的“孕期 ≤7 天”兜底被本文覆盖。若产品坚持孕期，需加字段并改 `tickHour`，属于 P1。
4. **幼驹成长**：现实现只有“14 天成年瞬间 +2/+2/+2、心情 +4”，没有每日自然成长；幼驹 0–13 天三维停在出生值（5..20）。若希望幼驹“肉眼可见地长大”，P1 可在跨日结算给幼驹三维加 `+0.5~1/天` 的成长（需同步 `GENETICS_CONFIG` 与测试）。M0 当前成年后靠训练补足即可，不影响闭环。
5. **卖马估值与马市价格**：若不接受调价（松风 600、月光 520），替代方案是“新购 3 天内出售按 70% 估值”，但需要给 `Horse` 加 `acquiredOnDay` 字段（改动更大）；建议直接调价。
6. **高级赛门槛 vs 竞争力**：`minStats` 仅保证能报名，高级赛真正有竞争力需要三维约 80+；UI 需要显示对手参考或推荐属性，避免新手按门槛参赛赔报名费。若测试/产品希望门槛即“有竞争力”，可下调高级 `rivalBase` 至 72–74（但会使 30 天后期收入略升，需要重跑 §8）。
7. **`initial money` 与 PM 兜底 500**：`PRODUCT_MVP.md` 兜底为 500/2 匹马，本文与 `balance.ts`/`starters.ts` 定为 1200/1 匹马（晚霞）。PM 文档已声明“以 [SYS]/[CONTENT] 为准”，请 QA 按 **1200、晚霞、初始容量 3、马市松风 600** 更新 ECON-01/BOOT-01 断言。
8. **测试断言**：`tests/sim.test.ts` 已按新口径同步（80 用例通过）。若后续由产品/数据再调整赛事奖金、卖价或训练公式，请同步更新 §8 曲线与测试断言。

---

*文档结束。数值与规则变更请同步更新本文件、`src/data/balance.ts` 与 `tests/sim.test.ts`。*
