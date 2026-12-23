# 《风铃马场 Windbell Ranch》产品 MVP — M0 垂直切片

| 项 | 内容 |
|---|---|
| 文档 | `docs/PRODUCT_MVP.md` |
| 阶段 | M0 垂直切片（Vertical Slice） |
| 版本 | v1.1（对齐 `DESIGN_SYSTEMS.md` v1.0 与 `src/sim` 实现） |
| 负责人 | 产品经理 |
| 规则与数值权威 | `docs/DESIGN_SYSTEMS.md` v1.0（简称 **[SYS]**）+ `src/sim/types.ts`、`src/data/**`、`src/sim/**`；内容库参考 `docs/DESIGN_CONTENT.md`（**[CONTENT]**） |

> 口径说明：本文 v1.1 已按 `DESIGN_SYSTEMS.md` v1.0（及 `src/data/competitions.ts`、`staff.ts`、`upgrades.ts`、`market.ts`、`starters.ts`、`balance.ts`）逐项对齐。凡本文与 [SYS]/`src/sim` 不一致处，一律以 [SYS]/`src/sim` 为最终权威并在验收前回写本文。§4.0 为验收基准参数总表，各 AC 不再写与之冲突的兜底值。

---

## 1. 产品定位与目标用户

### 1.1 一句话定位

> **在暖洋洋的手绘绘本牧场里，照料、训练并陪伴自己的马匹成长，参加比赛、繁育幼驹、把小马厩经营成风铃马场。**

原创温馨治愈系手绘 2D 马场经营模拟游戏。M0 为浏览器内可玩的垂直切片，完整跑通「照料 → 训练 → 比赛 → 繁育 → 扩建 → 存档」一条主循环。

### 1.2 体验支柱

1. **治愈陪伴**：慢节奏、无失败惩罚压迫；马匹有名字、性格与可见的情绪反馈，马匹不会死亡。
2. **触感照料**：拖动刷子刷毛、刮蹄等直接互动，让照料"有手感"，不是纯点按钮；同时保留快捷按钮兜底。
3. **成长可见**：属性条、毛色/白斑、幼驹成年、马厩容量与外观都随投入产生肉眼可见的变化。
4. **轻策略经营**：时间、每日次数、状态、金钱之间的取舍，但不是硬核数值游戏；资金偏紧但不软锁。
5. **手绘绘本感**：暖色纸底、抖动墨线、圆润毛茸茸的原创 SVG 美术。

### 1.3 目标用户

| 优先级 | 用户群 | 画像与诉求 |
|---|---|---|
| 核心 | 18–35 岁休闲/模拟经营玩家（偏女性向） | 喜欢《星露谷》《牧场物语》《模拟人生》式慢节奏陪伴；碎片时间 15–40 分钟/次；在意氛围、美术、收集与养育。 |
| 次核心 | 马术/动物爱好者 | 在意马匹品种、毛色、白斑、性格、血统与繁育结果。 |
| 扩展 | 轻量网页玩家 | 不想安装大型客户端，打开浏览器即玩，随时存档继续。 |

### 1.4 平台与形态

- 桌面浏览器（Windows 本机 Chrome/Edge 最新版），分辨率 1280×800 起，兼容 1920×1080。
- Vite 5 + TypeScript strict；Canvas 2D 渲染主场景，DOM/CSS 做 HUD 与弹窗；运行时零第三方依赖、无外部网络请求。
- 单机纯前端，`localStorage` 自动存档；不做账号、联网、内购。

### 1.5 M0 体验目标

- 新玩家 **5 分钟内** 无需外部说明即可完成：照料「晚霞」→ 一次训练 → 入门赛拿到奖金 → 在马市买下种公马「松风」（600）→ 在繁育实验室看到预览 / 完成首次繁育（配种费 90）。
- 开局为 1 匹母马「晚霞」+ 1200 金币；马市可买种公马「松风」（600）、母马「月光」（520）、幼驹「小石头」（220）。
- 一次完整演示（10–15 分钟）能覆盖全部 P0 功能且无阻塞错误。

---

## 2. 核心循环

### 2.1 三层循环

| 层级 | 周期 | 玩家行为 | 系统反馈 |
|---|---|---|---|
| 小循环（触感） | 数秒–数分钟 | 观察状态 → 喂食/刷毛/清蹄/医疗 → 训练一次 → 参赛 | 属性即时变化、动画与文字反馈、每日次数变化、自动存档 |
| 中循环（日程） | 1 个游戏日 | 安排当日照料、训练（每马 2 次，教练 3 次）、比赛（每马 1 场）、控制支出 | 跨日结算：年龄与计数重置、马工/兽医自动效果、每日维护扣费、自然发病、状态小时衰减 |
| 大循环（经营） | 数日–数周 | 比赛拿奖金 → 马市买松风 → 繁育幼驹 → 雇马工/教练/兽医 → 扩建马厩/买升级 → 培养新马参加进阶/高级赛 | 收入增长、马匹数量与品质提升、容量 3→5→7→9、幼驹 14 天成年 |

### 2.2 循环示意

```
        ┌──────────── 金钱（初始 1200）────────────┐
        │                                          ▼
  比赛获奖金 ──► 马市买松风(600) / 雇马工·教练·兽医 / 扩建马厩(420 起) / 买升级
        ▲                                          │
        │                                          ▼
  训练/成长 ◄── 照料（喂食 5 币 · 刷毛 · 清蹄 · 医疗） ◄── 繁育（晚霞×松风，90 币，立即得幼驹）
        │                                          │
        └──────────── 时间推进（tickHour / 跨日结算）◄─┘
```

### 2.3 核心设计原则（验收冲突时的裁决顺序）

1. 任何操作都必须有**可理解的结果反馈**（数值、动画或提示至少其一）。
2. 任何失败操作都**不得改变游戏状态**、不得消费随机数、不得扣费，且必须通过 `error`/`message` 告知原因。
3. 游戏**不能软锁**：金钱为 0 时仍可免费（`charged = money`，可为 0）医疗、训练、报名一级赛事；每日维护只扣到 0、不负债；不能卖最后一匹马（`last_horse`）。
4. 随机结果必须来自 `state.rngState`（mulberry32），同种子同操作序列**可复现**，并随存档持久化。
5. 数值以 [SYS] 为准；UI 层不重复实现规则，只调用 `src/sim/index.ts`。

---

## 3. 范围：P0 / P1 / P2 与明确不做

### 3.1 P0 — M0 必须有（本轮交付）

| 编号 | 功能 | 说明 | 关联契约 / 数据 |
|---|---|---|---|
| F1 | 开局与主场景 | 新游戏初始化（1 匹母马晚霞 + 1200 币）；Canvas 马厩/牧场场景；常驻 HUD（金钱、天数/时段、马匹列表与状态条、马厩容量）；选中马匹 | `createNewGame`、`starters.ts`、`balance.ts` |
| F2 | 时间与日常结算 | `tickHour`/`advanceDay`、小时衰减、跨日固定顺序结算、每日维护公式、幂等防重、时钟节奏与暂停/结束今天 | `tickHour`、`advanceDay`、`getDailyUpkeep` |
| F3 | 照料 | 喂食（5 币、2 次/天、第 2 次减半）、刷毛（拖动刷子小游戏，quality 0.25..1.0）、清蹄（4 蹄小游戏）、医疗（擦伤/鞍伤/蹄脓肿，优先治愈） | `careAction`、`CARE_CONFIG`、`CONDITION_DEFS` |
| F4 | 训练 | 力量 `strength`、勇气 `courage`、耐力 `stamina`；增益公式含边际递减与潜力上限；每日 2 次（教练 +1）；训练伤病风险 | `trainHorse`、`training.ts` |
| F5 | 比赛 | 6 项赛事：`sj_beginner/sj_intermediate/sj_advanced`、`xc_beginner/xc_intermediate/xc_advanced`；资格校验、成绩公式、名次、奖金与消耗 | `enterCompetition`、`competitions.ts` |
| F6 | 繁育 | 繁育实验室预览（基础预览始终可用；详细概率需 `breeding_lab`）；母马×种公马→立即产驹（无孕期）；母马休养 10 天；遗传毛色/白斑/潜力/性格；幼驹 14 天成年 | `previewBreeding`、`breedHorses`、`genetics.ts` |
| F7 | 经营 | 金钱、每日维护、马市购买（`buyHorse`：松风/月光/小石头）、员工（马工/教练/兽医）、升级与马厩扩建、出售马匹、零资金保底 | `buyUpgrade`、`hireStaff`、`buyHorse`、`sellHorse`、`getHorseSaleValue` |
| F8 | 存档 | localStorage 自动保存（`windbell_ranch_save`）、启动恢复、损坏备份（`windbell_ranch_save_backup`）、不可用兜底、清档重开 | `serialize`/`deserialize`/`validateState` + UI 适配层 |
| F9 | 引导与可发现性 | 首次开局引导、5 项循环目标清单、禁用原因提示 | UI |
| F10 | 美术与基础质量 | 原创手绘 SVG 场景/马匹/幼驹/UI；暖色绘本风；桌面兼容与性能 | `public/assets/art/**` |

> M0 交付必须同时满足：`npm run build` 通过、`npm test` 全绿、F1–F10 验收标准全部通过。

### 3.2 P1 — 后置（M1 内容扩展）

- 更多毛色/白斑/性格与血统谱系页；更多赛事与等级（如盛装舞步、锦标赛）及排行榜。
- 季节/天气/昼夜氛围变化；节日与限时活动。
- NPC 委托/剧情对话/声望/图鉴/成就；装饰与马厩外观自定义。
- 更多员工类型与升级树、设施等级（如医护室、训练场等级扩展）、**员工解雇**、对外配种服务收入。
- 繁育孕期、幼驹每日自然成长、寄养/租借种公马；马匹老龄化与退役（不含死亡）。
- 音效与音乐；设置面板（音量、画面、语言）；存档多槽位/导入导出。
- 相册/拍照模式、截图分享。

### 3.3 P2 — 远期（M2 打磨与发布）

- 桌面端打包（Tauri/Electron）、多语言（英/日）、Steam/itch.io 发行与成就。
- 马匹行为 AI 与更丰富的 Canvas 动效（奔跑、玩耍、互动动画）。
- 深度繁育（隐性基因、血统系数、毛色图鉴）；长线目标与赛季。
- 无障碍与手柄/触控支持；云存档可选。

### 3.4 明确不做（M0 边界）

- 不做移动端触控适配、多人/联机、排行榜、账号系统、后端服务、内购。
- 不做马匹死亡、疾病恶化致死、残酷/写实伤病描写。
- 不做写实 3D、像素风、高饱和霓虹/赛博/发光渐变风格。
- 不做开放世界地图、角色步行探索、复杂剧情分支、UGC/模组。
- **M0 不做**：繁育孕期字段（确认配种即得幼驹）、员工解雇 API、每周场次上限、每晚/每周结算、离线结算。
- 运行时零第三方依赖（仅开发期 Vite/Vitest/TS），不引 CDN、不联网拉资源。
- 不照搬任何现有游戏的名称、角色、美术、数值与界面布局。

---

## 4. P0 验收标准

### 4.0 基准参数总表（与 `DESIGN_SYSTEMS.md` v1.0 一致）

> 以下为唯一基准，各 AC 与之一致。记号：**G**=Given，**W**=When，**T**=Then；`[单测]` 纯逻辑可测，`[集成]` 模拟层+渲染/DOM，`[手工]` 浏览器人工走查。数值结算统一 `round1`（保留 1 位小数）、属性 clamp 到 `[0,100]`（训练三维上限为 `potential`）。

| 参数 | M0 基准值 |
|---|---|
| 开局时间 | `day=1`、`hour=8`（第 1 天 08:00）；`day` 从 1 起，`hour ∈ [0,23]` |
| 初始金钱 | **1200 金币**（非负整数） |
| 初始马匹 | **1 匹母马「晚霞」`h1`**：栗色（`chestnut`）、星斑+白袜（`star`,`socks`）、`gentle+curious`、`ageDays=900`；health 82 / cleanliness 68 / hoof 60 / mood 76；muscle 32 / courage 28 / stamina 34；potential 78/80/84；基因 `ee/Aa/crcr/Ff/Ll`；`nextHorseId=2` |
| 初始马厩容量 | **3**（已用 1，空位 2）；`stable_expand` 每级 +2，最高 3 级：**3 → 5 → 7 → 9** |
| 初始员工/升级/马市 | `staff=[]`；`upgrades={}`；马市 3 个报价均未购买（`market.purchased=[]`） |
| 马市报价（一次性） | `offer_songfeng` 松风 600（种公马，1020 天，骝色+流星+长白袜，`brave+steady`，三维 46/54/42，潜力 86/90/82）；`offer_moonlight` 月光 520（母马，780 天）；`offer_pebble` 小石头 220（幼驹，4 天，10 天后成年） |
| 属性值域 | health/cleanliness/hoof/mood ∈ [0,100]；muscle/courage/stamina ∈ [0, `potential`]；`potential` 每项 50..100 整数 |
| 时间推进 | `tickHour(state, hours=1)`：`hours<=0/NaN` 安全忽略且不消费 RNG；每累计 24 小时 `day+1` 并执行一次 `runDailyTick`（幂等）；`advanceDay(state, days=1)` = `tickHour(days×24)` |
| 操作与时钟 | 照料/训练/比赛/繁育/经营**不消耗时钟小时**、不要求特定时段；受每日次数 + 小时衰减 + 跨日结算约束 |
| 推荐时钟节奏（UX） | 1×：20 秒真实时间 = 1 游戏小时（约 5 分钟一个活动日）；2×/4×：10/5 秒；可暂停；「结束今天」= `tickHour(24-hour)`（`hour===0` 传 24）；关闭页面不推进时间 |
| 每小时衰减 | cleanliness −0.45；hoof −0.30；mood −0.28×`moodDecayMult`（洁净 <25 再 −0.15）；health：有伤病时 −0.35×伤病数×`healthDecayMult`（不恢复）；无伤病且 health<100、clean≥30、hoof≥25、mood≥30 时 +0.10；额外损失：clean<20 −0.15、hoof<20 −0.15、mood<15 −0.10；health 最低 0，**不会死亡** |
| 跨日结算顺序 | ① 年龄+1、`trainedToday=0`、`careToday` 归零、幼驹 `ageDays>=14` 成年（`sex=biologicalSex`，muscle/courage/stamina +2、mood +4）→ ② 马工自动照料 → ③ 兽医每日效果 → ④ 每日维护费 → ⑤ 自然发病判定 |
| 每日维护公式 | `stableBase = 12 + 3×stable_expand 等级`；`horsesCost = 6×马匹数`（含幼驹）；`staffCost = Σ员工 wagePerDay`；`discount = feed_store ? round((stableBase+horsesCost)×0.20) : 0`；`total = max(0, stableBase+horsesCost−discount)+staffCost`；跨日 `charged = min(money, total)`，余额不为负、不足不追缴。示例：1 马 18；3 马 30；3 马+马工 48；3 马+马工+教练 78；4 马+马工+教练+扩建 Lv1 87；同上+饲料仓 79 |
| 员工（每种最多 1 人，无解雇） | `stablehand` 阿禾·马工：雇佣 100 / 日薪 18；`trainer` 青岚·教练：180 / 30；`vet` 白露·兽医：220 / 38 |
| 员工效果 | 马工：跨日所有马 cleanliness +14、hoof +12、mood +5、health +2，自然发病概率 ×0.7。教练：训练增益 ×1.20、每马每日训练次数 +1（2→3）、训练伤病风险 ×0.8、比赛成绩 +2。兽医：治疗费 ×0.6、跨日所有马 health +1、对有伤病的马 45% 概率自动治愈优先级最高的 1 个伤病并 health +3、mood +3、比赛擦伤风险 ×0.7 |
| 升级项（`buyUpgrade`） | `stable_expand` 扩建马厩 420/760/1300（Lv1–3，容量 +2/级、每日马厩基础维护 +3/级）；`training_ring` 训练场 380/700（Lv1–2，每级训练增益 +12%）；`breeding_lab` 繁育实验室 650（解锁详细预览）；`tack_room` 鞍具室 340（训练伤病风险 ×0.6、比赛擦伤 ×0.75）；`feed_store` 饲料仓 300（马厩基础+草料 −20% 四舍五入）；`vet_kit` 医疗箱 280（治疗费 ×0.7、治疗额外 health +4） |
| 喂食 `feed` | 5 金币/次（`money≥5` 才可喂，否则 `insufficient_funds`）；每马每日 2 次（`already_done`）；第 1 次 mood +10×q、health +4×q，第 2 次效果 ×0.5 |
| 刷毛 `groom` | 0 金币、无每日上限但第 n 次效果 ×1/n：cleanliness +32×q/n、mood +6×q/n |
| 清蹄 `hoof` | 0 金币、无每日上限但第 n 次效果 ×1/n：hoof +38×q/n、mood +3×q/n |
| 医疗 `medical` | 目标为优先级最高的 1 个伤病（`hoof_abscess` 蹄脓肿 > `saddle_sore` 鞍伤 > `scrape` 擦伤），**100% 治愈并移除**；health +6（+医疗箱 4、+兽医 2）、mood +4；费用基础 30/40/20 × 兽医 0.6 × 医疗箱 0.7，`max(1, round)`（兽医+医疗箱时 18/24/12）；无伤病 `no_condition` |
| `quality` 规则 | 模拟层：`undefined/非有限→1.0`，否则 clamp 到 `[0.25,1.5]`；UI 拖动小游戏传 0.25..1.0，快捷按钮传 0.6 |
| 刷毛小游戏 q | `q = clamp(0.30 + 0.45×C + 0.15×M + 0.10×R, 0.25, 1.0)`；C=已刷到区域数/6（颈、肩、背、腹、臀、四肢）；M=有效刷动次数/总刷动次数（单次按住拖动在马身内轨迹 ≥30 CSS px 为有效）；R=`1−min(1, |有效刷动频率(次/秒)−3|/3)` |
| 清蹄小游戏 q | `q = clamp(0.30 + 0.55×C + 0.15×M, 0.25, 1.0)`；C=已清理蹄子数/4；M=`1−min(1, 误刮次数/max(1,总刮动次数))`；快捷按钮 0.6 |
| 训练活动 | `strength` 力量（muscle，baseGain 3.4，费用 8，mood −7，clean −4，hoof −2，health −1.5，主伤病 `saddle_sore` 基础概率 0.11）；`courage` 勇气（courage，3.2，费用 9，mood −6，其余同上，鞍伤 0.07，次伤病 `scrape` 0.06）；`stamina` 耐力（stamina，3.4，费用 8，mood −7，其余同上，鞍伤 0.09） |
| 训练增益 | `rawGain = baseGain × dim × moodFactor(0.65+0.35×mood/100) × healthFactor(0.60+0.40×health/100) × cleanFactor(clean<30?0.8:1) × ringMult(1+0.12×训练场等级) × trainerMult(教练?1.2:1) × traitMult`；`dim = clamp((potential−cur)/max(1, 0.5×potential), 0.10, 1.00)`；`gain = max(0.1, min(room, round1(rawGain)))` |
| 训练前置 | 马存在→活动合法→非幼驹（`foal`）→无任何伤病（`condition`）→`trainedToday < 2`（教练 3，否则 `daily_limit`）→剩余潜力 ≥0.25（否则 `potential_cap`）→费用校验（零资金保底见下）；**无最低心情/健康硬门槛** |
| 训练次数 | 每马每日 **2 次**；已雇 `trainer` 时 **3 次**；跨日重置 |
| 训练伤病 | 每次训练判定一次：`soreChance = baseChance × (clean<40?1.6:1) × (hoof<30?1.1:1) × (1+0.6×(trainedToday−1)) × riskMult`，`riskMult = 性格伤病倍率 × (教练?0.8:1) × (鞍具室?0.6:1)`；勇气训练鞍伤未触发时追加 `scrape`：`0.06 × (训练后 mood<40?1.4:1) × riskMult`；每次至多新增 1 个伤病 |
| 赛事（6 项） | 场地障碍：`sj_beginner` 新秀杯（报名 20，奖金 110/60/30，5 对手，rivalBase 30±9，门槛 20/18/20，年龄 0）；`sj_intermediate` 风铃挑战赛（45，220/120/65，64±12，门槛 36/32/32，年龄 60）；`sj_advanced` 金风铃公开赛（90，520/290/150，6 对手，82±12，门槛 55/50/48，年龄 120）。越野：`xc_beginner` 林间小径（20，110/60/30，30±9，门槛 20/18/20，年龄 0）；`xc_intermediate` 溪谷穿越（45，220/120/65，64±13，门槛 32/34/38，年龄 60）；`xc_advanced` 风铃山径（90，540/300/155，6 对手，82±13，门槛 48/55/58，年龄 120） |
| 比赛成绩 | 场地障碍 `statScore = 0.45×muscle + 0.35×courage + 0.20×stamina`；越野 `= 0.25×muscle + 0.30×courage + 0.45×stamina`；`wellness = (0.6×health + 0.4×mood)/100`；`form = 0.80 + 0.20×wellness`；`traitBonus`（`brave` 越野 +3、`steady` 场地障碍 +3，可叠加）；`staffBonus`（教练 +2）；`randomDelta = (nextRandom×2−1)×4`；`score = round1(max(0, statScore×form + traitBonus + staffBonus + randomDelta))` |
| 比赛名次/奖金 | `placement = 1 + count(rival.score > score)`（同分玩家排前）；仅第 1–3 名有奖金 `prizes[placement−1]`；`net = prize − entryFee` |
| 比赛门槛（顺序） | 赛事存在→马匹存在→非幼驹（`foal`）→无任何伤病（`condition`）→`lastCompetedDay !== day`（每马每日 **1 场**，否则 `rest`）→`ageDays ≥ minAgeDays`（`min_age`）→三项属性均 ≥ `minStats`（`min_stats`）→`money ≥ entryFee`（2/3 级严格；1 级零资金保底） |
| 比赛消耗 | 报名费立即扣、奖金入账；mood：第 1 名 +12、第 2–3 名 +6、其余 −6；cleanliness −8、hoof −4、health −2；擦伤判定 `p = 0.08(场地)/0.18(越野) × (鞍具室?0.75:1) × (兽医?0.7:1) × 性格伤病倍率`；记录 `lastCompetedDay = day`、`competitionLog`（最多 80 条）；**不消耗时钟小时** |
| 繁育（无孕期） | 配种费 **90 金币/次**（成功即扣）；确认后**立即产下幼驹**（无孕期字段）；母马产后休养 **10 天**（`breedingCooldownUntilDay = day+10`），种公马无冷却；每次 1 匹 |
| 繁育条件 | 母马存在且 `sex='mare'`、父马存在且 `sex='stallion'`、不同马（`same_horse`）、双方无任何伤病（`condition`）、双方 health ≥ 40（`unhealthy`）、`day ≥ dam.breedingCooldownUntilDay`（`cooldown`）、非近亲（`inbred`：直系亲子或全同胞禁止；半同胞允许但幼驹三项潜力各 −4）、马厩有空位（`stable_full`）、`money ≥ 90`（`insufficient_funds`，不适用零资金保底） |
| 遗传规则 | 毛色 3 基因座 `e/a/cr`、白斑 2 基因座 `face/legs`，父母各 50% 传 1 等位基因；性格：母本 65% 传 1 个、父本 65% 传 1 个、12% 新变异，最多 3 个；潜力 `mean = 72 + ((父+母潜力均值)−72)×0.85`，`±8` 三角噪声，clamp 50..100；出生三维 `clamp(round(5 + 0.04×(母+父当前该项) + rng×2), 0, 20)`；出生其他属性固定 health 88 / clean 85 / hoof 82 / mood 74 |
| 繁育预览 | **基础预览随时可用**：`ok/canBreed/blockers/message`、双亲信息、`fee=90`、`possibleCoats/possibleMarkings/possibleTraits`；**详细预览**需已购 `breeding_lab`（650）：额外返回 `coatProbabilities/markingProbabilities/traitProbabilities/potentialRange/expectedStats/sampleOutcomes`；预览为纯函数，不改状态、不消费 RNG |
| 幼驹成长 | `FOAL_MATURE_DAYS = 14`；幼驹 `sex='foal'`、`ageDays=0`；`ageDays>=14` 当天跨日成年：`sex = biologicalSex`、muscle/courage/stamina +2、mood +4；14 天内不可训练/参赛/繁育，可照料、可出售（估值 ×0.55） |
| 出售马匹 | `statSum = muscle+courage+stamina`；`potentialSum = 潜力三项和`；`base = 120 + 2.2×statSum + 0.6×potentialSum + 毛色加成`；`value = base×(0.70+0.30×health/100)`；幼驹 ×0.55；`ageDays>2400` ×0.80；`max(40, round(value − 40×伤病数))`；参考：晚霞初始 447、松风 582、月光 515、小石头 168；唯一禁售：最后一匹马（`last_horse`） |
| 零资金保底 | 训练、医疗、**一级赛事**（`sj_beginner`/`xc_beginner`）在 `money < cost` 时允许执行，`charged = money`（可为 0），`totals.spent += charged`；喂食、二级/三级赛事、繁育、马市、升级、雇佣仍严格校验 `insufficient_funds`；每日维护 `charged = min(money,total)`；**余额永不为负** |
| 存档 | 主键 `windbell_ranch_save`；损坏备份键 `windbell_ranch_save_backup`；信封 `{version: 1, state}`（`SAVE_VERSION=1`，`state.version=1`）；UI 可另附 `savedAt` 等元数据，`savedAt` 不写入 `GameState`；`validateState` 失败抛 `SaveError`（`parse|version|invalid`）；`journal` ≤60 条、`competitionLog` ≤80 条；单档预期 <50 KB（上限 1 MB） |
| 随机数 | 仅来自 `state.rngState`（mulberry32 / `nextRandom`）；禁止 `Math.random`/`Date.now`；同 seed + 同操作序列结果一致；失败操作不消费随机数、不改状态、不写日志 |
| 默认种子 | `DEFAULT_SEED = 20250601` |

> 验收执行方式：`tests/sim.test.ts` 覆盖全部 `[单测]` 条目（Vitest）；`qa/**` 与手工走查覆盖 `[集成]`/`[手工]` 条目。每条标准在 QA 计划中有对应编号。

### F1 开局与主场景

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F1-01 | **G** 浏览器无存档；**W** 打开页面；**T** 调用 `createNewGame(seed)` 得到初始状态：`version=1`、`day=1`、`hour=8`、`money=1200`；`horses` 恰为 1 匹母马「晚霞」（`id='h1'`、`sex='mare'`、`biologicalSex='mare'`、`ageDays=900`、`coat='chestnut'`、`markings=['star','socks']`、`traits=['gentle','curious']`、`stats` health 82/cleanliness 68/hoof 60/mood 76、muscle 32/courage 28/stamina 34、`potential` 78/80/84）；每匹马字段完整（`id,name,sex,biologicalSex,ageDays,coat,markings,genotype,stats,potential,conditions,pedigree,traits,generation,bornOnDay,breedingCooldownUntilDay,lastCompetedDay,trainedToday,careToday`）；`staff=[]`、`upgrades={}`、`market.purchased=[]`、马厩容量 = 3、`nextHorseId=2`；所有数值有限非 NaN；界面直接进入主场景，控制台 0 个 error。 | `[集成]` |
| AC-F1-02 | **G** 已进入主场景；**W** 观察 HUD；**T** 常驻可见：金钱（1200）、天数/时段（第 1 天 08:00 起）、马棚容量 `1/3`、马匹列表（晚霞的名字与关键状态条）、当前选中马高亮、存档状态；Canvas 渲染马厩/牧场与至少 1 匹马；时间推进时场景/HUD 同步。 | `[集成]` `[手工]` |
| AC-F1-03 | **G** 已有 ≥2 匹马（如马市买下「松风」后）；**W** 点击另一匹马；**T** 选中态切换，HUD 状态条、操作面板与场景高亮同步到新马；后续照料/训练/比赛作用于新选中的马，旧马状态不变。 | `[集成]` |
| AC-F1-04 | **G** 同一 `seed` 调用 `createNewGame(seed)` 两次；**T** 两次结果深度相等；不同 `seed` 允许不同随机状态但不报错，初始马匹固定为晚霞与 1200 金币。 | `[单测]` |
| AC-F1-05 | **G** 桌面窗口宽度 1280 与 1920；**W** 加载页面并缩放窗口；**T** 无横向滚动条、Canvas 自适应铺满主视区、关键 HUD 与按钮不被裁切/遮挡。 | `[手工]` |
| AC-F1-06 | **G** 新开局；**W** 检查全部马匹 `id`；**T** `h1` 为晚霞且 `nextHorseId=2`；马市买马/繁育幼驹依次分配 `h2`、`h3`…，与现有 id 不重复、不因卖出产生冲突。 | `[单测]` |

### F2 时间与日常结算

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F2-01 | **G** 任意非终局状态；**W** `tickHour(state)`（默认 1 小时）与 `tickHour(state, 1)`；**T** 两者都推进 1 小时且结果一致；`hour` 到 24 时 `hour=0, day+1` 并仅触发一次 `runDailyTick`；`advanceDay(state, k)` 等价于 `tickHour(state, 24×k)`；照料/训练/比赛/繁育/经营动作本身不改变 `hour`。 | `[单测]` |
| AC-F2-02 | **G** 某日结算前记录金钱 `M`、马匹数 `N`、升级等级与员工；**W** 跨过 1 个游戏日；**T** 每日维护按公式 `stableBase(12+3×stable_expand 等级) + 6×N − feed_store 折扣 + Σ员工日薪` 计算；`money` 精确减少 `charged = min(M, total)`，`totals.spent += charged`；核对示例：1 马无员工=18、3 马=30、3 马+马工=48、3 马+马工+教练=78、4 马+马工+教练+扩建 Lv1=87、再加饲料仓=79；同一游戏日不二次扣款（幂等）。 | `[单测]` |
| AC-F2-03 | **G** 无员工、不执行任何照料；**W** 连续推进 24 小时；**T** 每匹马按 [SYS] §1.4 衰减：cleanliness −0.45/h、hoof −0.30/h、mood −0.28×moodDecayMult/h（cleanliness<25 额外 −0.15/h）；health 无伤病且 clean≥30/hoof≥25/mood≥30 时 +0.10/h（不降），有伤病时每伤病 −0.35×healthDecayMult/h 且不恢复，另按 clean<20/hoof<20 各 −0.15/h、mood<15 −0.10/h 叠加；全部 clamp 到 [0,100]、无 NaN；health 最低 0 且不死亡；跨日结算按「年龄/计数→马工→兽医→维护费→自然发病」顺序执行。 | `[单测]` |
| AC-F2-04 | **G** 任意状态；**W** `tickHour(state, -5)`、`tickHour(state, 0)`、`tickHour(state, NaN)`；**T** 状态不变（`hour/day/rngState` 均不变），时间不倒流，不抛异常。 | `[单测]` |
| AC-F2-05 | **G** 金钱不足以支付日结算（`money < total`）；**W** 跨日；**T** `charged = min(money, total)`、`money` 减少 `charged` 且始终 ≥0，不负债、不出现 NaN/崩溃；HUD 显示明确的"资金不足"提示；玩家仍可通过零资金保底（医疗/训练/一级赛事）恢复（见 AC-F7-07）。 | `[单测]` `[集成]` |
| AC-F2-06 | **G** 任意马匹；**W** 调用 `tickHour(state, 24*k)` 推进 k 天；**T** 恰好触发 k 次跨日结算；`day` 增加 k、`hour` 回到起点；`ageDays` 增加 k；`trainedToday=0`、`careToday` 全 0；状态值均在合法范围内，不出现负数天数或属性溢出。 | `[单测]` |
| AC-F2-07 | **G** 界面运行中；**W** 按推荐节奏（1× 每 20 秒 1 小时、2×/4×、暂停）推进时间，或点击「结束今天」；**T** 场景/HUD 时间同步更新；「结束今天」等价于 `tickHour(24−hour)`（`hour===0` 时传 24）；跨日时出现日结算摘要（维护费/员工/收入支出明细），玩家可确认关闭；关闭后状态一致。 | `[集成]` `[手工]` |

### F3 照料（喂食 / 刷毛 / 清蹄 / 医疗）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F3-01 | **G** 任意马匹且满足前置条件；**W** 分别调用 `careAction(state, id, 'feed' | 'groom' | 'hoof' | 'medical', quality)`（不传 quality 按 1.0）；**T** 返回 `ok=true` 且 `message` 中文；`feed`：扣 5 金币，当日第 1 次 mood +10×q、health +4×q，第 2 次 ×0.5；`groom`：0 金币，第 n 次 cleanliness +32×q/n、mood +6×q/n；`hoof`：0 金币，第 n 次 hoof +38×q/n、mood +3×q/n；`medical`：按 §4.0 医疗规则治愈 1 个伤病；`careToday[action]+=1`；全部属性 clamp 到 [0,100] 并 `round1`；动作不改变 `hour`，成功写入 `journal`。 | `[单测]` |
| AC-F3-02 | **G** 不存在的 `horseId` 或未知 `action`；**W** 调用 `careAction`；**T** 返回 `ok=false` 且带 `error`（`not_found`/`unknown_action`）与中文 `message`，`state` 深相等不变（不扣钱、不消费 RNG、不写日志），不抛未捕获异常。 | `[单测]` |
| AC-F3-03 | **G** 不满足前置条件；**W** 调用 `careAction`；**T** 当日喂食已达 2 次 → `already_done`；喂食时 `money<5` → `insufficient_funds`；无任何伤病时 `medical` → `no_condition`；均返回 `ok=false`、说明原因且 `state` 深相等不变。 | `[单测]` |
| AC-F3-04 | **G** 马匹带有一个或多个 `conditions`（`hoof_abscess`/`saddle_sore`/`scrape`）；**W** 调用 `medical`；**T** 只治愈并移除优先级最高的 1 个伤病（`hoof_abscess` > `saddle_sore` > `scrape`），health +6（有 `vet_kit` 再 +4、有兽医再 +2）、mood +4；费用 = `max(1, round(基础 30/40/20 × 兽医 0.6 × 医疗箱 0.7))`（兽医+医疗箱时 18/24/12），资金不足时按零资金保底 `charged=money` 仍可治疗；其他伤病不受影响、不相关属性不误改。 | `[单测]` |
| AC-F3-05 | **G** 选中一匹马，刷毛工具激活；**W** 鼠标/指针在马身有效区域内按住并拖动，每次有效刷动为单次按住拖动且马身内轨迹 ≥30 CSS px，累计覆盖 6 个身体区域（颈、肩、背、腹、臀、四肢）后松开；**T** 按 `q = clamp(0.30 + 0.45×C + 0.15×M + 0.10×R, 0.25, 1.0)` 计算质量并调用 `careAction(state, id, 'groom', q)`：`cleanliness`、`mood` 按 q 提升且不超上限；出现刷毛粒子/进度等视觉反馈；松手后自动存档。使用“快捷刷毛”按钮时传 `q=0.6`。 | `[集成]` `[手工]` |
| AC-F3-06 | **G** 同上；**W** 仅单击不拖动，或拖动全程在马身有效区域外（轨迹 <30 CSS px）；**T** 不调用 `careAction`，`cleanliness`/`careToday.groom`/时间均不变，不报错。 | `[集成]` `[手工]` |
| AC-F3-07 | **G** 四种照料均有 UI 入口；**W** 选中马匹；**T** 每个入口中文标签清晰，执行成功属性条有可见变化与文字/飘字反馈；禁用时可见中文原因（如“已经吃饱了”“金币不足，需要 5 金币”“很健康，不需要治疗”）；喂食显示当日 0/2 次。 | `[集成]` `[手工]` |
| AC-F3-08 | **G** 任意合法照料操作完成；**W** 检查属性值；**T** 全部属性在合法范围（health/cleanliness/hoof/mood ∈ [0,100]，三训练项 ≤ potential）、无 NaN；单次操作不误伤其他属性（groom 不升 hoof、hoof 不升 cleanliness、medical 只影响目标伤病及 health/mood，按 [SYS] 联动）。 | `[单测]` |
| AC-F3-09 | **G** 选中马匹，清蹄工具激活；**W** 依次刮 4 只蹄并松开（含误刮蹄底以外区域的情形）；**T** 按 `q = clamp(0.30 + 0.55×C + 0.15×M, 0.25, 1.0)`（C=已清理蹄数/4，M=1−误刮次数/总刮动次数）结算 `careAction(state, id, 'hoof', q)`；`hoof`、`mood` 按规则提升且不超过上限；“快捷清蹄”按钮传 `q=0.6`。 | `[集成]` `[手工]` |

### F4 训练（力量 / 勇气 / 耐力）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F4-01 | **G** 成年、无伤病、有剩余潜力的马匹；**W** 分别以 `strength`/`courage`/`stamina` 调用 `trainHorse`；**T** 返回 `ok=true`，分别提升 `muscle`/`courage`/`stamina`，增量按 §4.0 训练增益公式计算且不超过 `potential`；同时扣费 8/9/8 金币（零资金保底时 `charged=min(money,cost)`）、mood −7/−6/−7、cleanliness −4、hoof −2、health −1.5，`trainedToday += 1`，写入 `journal` 并返回 `statDeltas` 与 `moneyDelta`；示例：晚霞初始（32/78，mood 76，health 82，`curious`）力量训练 +3.0；雇教练 + 训练场 Lv1 时 +4.1；动作不改变 `hour`。 | `[单测]` |
| AC-F4-02 | **G** 未知活动名或不存在的 `horseId`；**W** 调用 `trainHorse`；**T** 返回 `ok=false` 带 `error`（`unknown_activity`/`not_found`）与中文 `message`，`state` 深相等不变，不消费 RNG。 | `[单测]` |
| AC-F4-03 | **G** 同一匹马当日训练次数已达上限（默认 2 次；雇教练后 3 次）；**W** 再次调用 `trainHorse`；**T** 返回 `ok=false`、`error='daily_limit'` 并提示已达上限，属性与金钱不变；跨日后 `trainedToday` 归 0，可再次训练；雇教练后当日上限立即为 3。 | `[单测]` |
| AC-F4-04 | **G** 同一匹马分别处于不同 `mood`/`health`/`cleanliness`（0、40、100 等）；**W** 调用同一训练活动并比较结果；**T** 不设硬性拒绝门槛；增益随 `moodFactor`（0.65..1.00）、`healthFactor`（0.60..1.00）、`cleanFactor`（clean<30 时 ×0.8）单调变化——状态越差增益越低或持平，不存在“状态越差收益越高”；低心情/低健康仍可训练并扣正常消耗。 | `[单测]` |
| AC-F4-05 | **G** 幼驹（`sex='foal'`，`ageDays<14`）或有任意伤病的马匹；**W** 调用 `trainHorse`；**T** 幼驹返回 `ok=false`、`error='foal'`；有伤病返回 `ok=false`、`error='condition'`；`state` 深相等不变；幼驹满 14 天成年且无伤病后可正常训练。 | `[单测]` |
| AC-F4-06 | **G** 某训练项已达潜力上限或剩余潜力 <0.25；**W** 执行对应训练；**T** 返回 `ok=false`、`error='potential_cap'`，`state` 不变；任意训练后三项属性均不超过各自 `potential`（可低于 100，如晚霞上限 78/80/84），不产生负值/溢出/NaN；初始无加成时力量训练增益符合 `dim` 边际递减（如晚霞 cur=60 时约 +1.5）。 | `[单测]` |
| AC-F4-07 | **G** 主界面选中马匹并打开训练面板；**W** 点击任一训练项；**T** 显示当前值/潜力上限、费用、剩余次数（默认 2，教练 3）、训练结果反馈（属性上升动画/文字/伤病提示）；不可用时按钮禁用并显示中文原因（如“今日训练次数已用完”“已达潜力上限”“有伤在身，需要先治疗”）。 | `[集成]` `[手工]` |
| AC-F4-08 | **G** 洁净 <40、蹄部 <30 或当日第 2/3 次训练等高风险状态；**W** 多次训练并统计；**T** 每次训练按 §4.0 伤病公式判定 `saddle_sore`；勇气训练鞍伤未触发时再判定 `scrape`；每次至多新增 1 个伤病并返回 `conditionsAdded`；新伤病立即进入 `conditions`，次日/治疗后消失；随机可复现，风险倍率（教练/鞍具室/性格）生效。 | `[单测]` |

### F5 比赛（场地障碍赛 / 越野赛）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F5-01 | **G** 满足参赛条件的马匹与赛事（如晚霞/松风参加 `sj_beginner` 或 `xc_beginner`；满足门槛后参加 `sj_intermediate`/`xc_intermediate`/`sj_advanced`/`xc_advanced`）；**W** 调用 `enterCompetition`；**T** 返回 `ok=true` 的 `CompetitionResult`，含 `eventId,eventName,discipline,horseId,horseName,score,placement,totalEntrants,prize,entryFee,net,rivals,breakdown,statDeltas,addedCondition?,moneyDelta`；报名费按 20/45/90 扣除、奖金按名次 1–3 名发放（第 4 名起 0）；mood（第 1 名 +12/第 2–3 名 +6/其余 −6）、cleanliness −8、hoof −4、health −2；`lastCompetedDay=day`；`competitionLog` 追加；`totals.competitions` 与胜场更新；不改变 `hour`。 | `[单测]` |
| AC-F5-02 | **G** 相同 `state`（含 `rngState`、马匹状态、赛事、种子）克隆两份；**W** 各调用一次 `enterCompetition`；**T** 结果完全一致（分数、名次、奖金、对手名单与成绩）；失败操作不消费 RNG。 | `[单测]` |
| AC-F5-03 | **G** 不满足资格：未知 `eventId`/马匹不存在（`not_found`）、幼驹（`foal`）、有伤病（`condition`）、当日已参赛（`lastCompetedDay===day`，`rest`）、年龄不足（`min_age`：进阶 <60 天、高级 <120 天）、三项属性任一项低于 `minStats`（`min_stats`）、二级/三级赛事资金不足（`insufficient_funds`）；**W** 调用 `enterCompetition`；**T** 返回 `ok=false` 的 `CompetitionResult`（含 `error`、`message`，`score=0,placement=0,prize=0,net=0,rivals=[],moneyDelta=0`），`state` 深相等不变、不扣报名费、不消费 RNG。 | `[单测]` |
| AC-F5-04 | **G** 两组马匹：A 组相关属性显著高于 B 组（其余条件相同）；**W** 对同一赛事用固定种子序列各模拟 ≥30 次；**T** 成绩按 §4.0 权重与公式计算；A 组平均分高于 B 组且平均名次更优（数值更小）；参考样例：晚霞初始入门赛典型分数 25.7–33.7（对手 21–39），松风典型 45.2–53.2（基本第 1）；存在性格/教练加成时成绩按 +3/+2 计入。 | `[单测]` |
| AC-F5-05 | **G** 同一马匹当日已参加 1 场比赛；**W** 再次报名任意赛事；**T** 返回 `ok=false`、`error='rest'` 并提示今日已参赛，状态不变；同日另一匹马仍可参赛 1 场；跨日后该马恢复参赛资格。 | `[单测]` |
| AC-F5-06 | **G** 打开比赛界面；**W** 查看赛事列表；**T** 显示 6 项赛事（场地障碍/越野 × 入门/进阶/高级：`sj_beginner`、`sj_intermediate`、`sj_advanced`、`xc_beginner`、`xc_intermediate`、`xc_advanced`），含赛事名称、报名费、前三名奖金、`minStats` 门槛、`minAgeDays`、对手水平参考/推荐能力（避免按门槛误判竞争力）；对当前选中马显示是否可参赛及缺失原因（如“勇气还差 4”“年龄需满 60 天”“今日已参赛”）；不可参赛时按钮禁用。 | `[集成]` `[手工]` |
| AC-F5-07 | **G** 完成一次比赛；**W** 观察结算；**T** 弹出结果面板：赛事名、马匹名、名次/总参赛数、分数、奖金、报名费、净收入（`net`）、属性贡献（`breakdown`）、对手成绩；若触发擦伤则显示 `addedCondition` 提示；关闭后金钱与状态已更新、无残留遮罩、页面可继续操作。 | `[集成]` `[手工]` |

### F6 繁育（预览 + 幼驹遗传）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F6-01 | **G** 任意状态；**W** 调用 `previewBreeding(state, damId, sireId)`；**T** 返回完整 `BreedingPreview`：`ok/canBreed`、`blockers[]`、`message`、双亲 id/name/coat、`fee=90`、`detailed`、`possibleCoats/possibleMarkings/possibleTraits`；若已购 `breeding_lab`（Lv≥1）则 `detailed=true` 并额外返回 `coatProbabilities`（和为 1）、`markingProbabilities`、`traitProbabilities`、`potentialRange`（mean±8，clamp 50..100）、`expectedStats`（出生三维期望）、`sampleOutcomes`（前 8 组合）；函数**无副作用**（`state` 与 `rngState` 不变，重复调用结果一致）。未购 `breeding_lab` 时 `detailed=false`，仅返回基础字段并提示可建实验室查看详细概率。 | `[单测]` |
| AC-F6-02 | **G** 非法组合：`horseId` 不存在（`not_found`）、同一匹马（`same_horse`）、dam 非 `mare`（`not_mare`）、sire 非 `stallion`（`not_stallion`）、任一方有伤病（`condition`）、任一方 health<40（`unhealthy`）、母马在 10 天休养期内（`cooldown`）、直系亲子或全同胞（`inbred`）、马厩已满（`stable_full`）、`money<90`（`insufficient_funds`）；**W** 调用 `previewBreeding` 与 `breedHorses`；**T** 预览返回 `ok=false, canBreed=false`，`blockers` 列出中文原因；`breedHorses` 返回 `ok=false`、`error` 为首个错误码、`message` 中文；`state` 深相等不变、不扣费、不消费 RNG。半同胞允许繁育（不触发 `inbred`），幼驹潜力 −4。 | `[单测]` |
| AC-F6-03 | **G** 合法组合（如晚霞×松风）且资金 ≥90、马厩有空位、母马不在冷却；**W** 调用 `breedHorses`；**T** 返回 `ok=true`；扣除 90 金币并 `totals.spent+=90`；**立即产下幼驹**加入 `state.horses`（M0 无孕期字段），母马 `breedingCooldownUntilDay = day + 10`；幼驹满足：`id` 唯一且来自 `nextHorseId`、`sex='foal'`、`biologicalSex` 为 mare/stallion、`ageDays=0`、`bornOnDay=day`、`generation=max(父母)+1`、`pedigree{sireId,damId,sireName,damName}` 正确指向双亲、基因型由 5 个基因座各 50% 遗传、`coat`/`markings`（面部在前腿部在后）由基因型推导、`traits` 来自遗传/变异池且 ≤3、`potential` 按 `mean = 72 + (父母潜力均值−72)×0.85` 再叠加 ±8 三角噪声（clamp 50..100；半同胞 −4）、出生三维 ∈ [0,20] 按公式遗传、health 88/cleanliness 85/hoof 82/mood 74、`conditions=[]`、计数类字段 0；不覆盖任何已有马；`totals.foals+=1`；以晚霞×松风为例详细预览：毛色 bay 37.5% / black 12.5% / chestnut 50%，白斑 4 种组合各 25%，潜力均值约 80.5/83.05/80.9。 | `[单测]` |
| AC-F6-04 | **G** 同一 `state`（含种子）克隆两份；**W** 各执行一次 `breedHorses`；**T** 两次幼驹的基因型、毛色、白斑、性格、潜力、出生三维完全一致；不同种子/不同亲本允许不同结果，但毛色/白斑/性格均落在预览候选集合内，详细预览开启时实际潜力落在 `potentialRange` 内；半同胞组合三项潜力各 −4 在预览区间与幼驹实际值中一致体现。 | `[单测]` |
| AC-F6-05 | **G** 繁育成功得到幼驹；**W** 用 `tickHour`/`advanceDay` 推进至 `ageDays>=14`；**T** 0–13 天 `sex='foal'`：可照料、可出售（估值 ×0.55），不可训练/参赛/繁育（`foal`/`not_mare`/`not_stallion`）；每次跨日 `ageDays+1`（三维无每日成长）；满 14 天当天跨日结算时成年：`sex` 变为 `biologicalSex`（mare/stallion）、muscle/courage/stamina 各 +2、mood +4、写“长大了”日志；成年后可按规则训练、参赛（满足赛事门槛），母马可作 dam（冷却已过）、公马可作 sire；UI 可见阶段变化。 | `[单测]` `[集成]` |
| AC-F6-06 | **G** 繁育实验室界面；**W** 选择母马（如晚霞/月光）与种公马（如松风）；**T** 实时显示预览：双亲信息、后代可能毛色/白斑/性格候选、费用 90、可行性与 `blockers`；已购繁育实验室（650）时显示详细概率、潜力区间、出生三维期望与示例组合，否则提示“建造繁育实验室后可查看详细遗传概率”；未点“确认繁育”前不扣钱、不改状态；确认后成功显示新生幼驹与遗传结果，失败显示原因；开局只有晚霞时提示先到马市买下种公马松风。 | `[集成]` `[手工]` |
| AC-F6-07 | **G** 马厩已满（`horses.length >= capacity`，如初始容量 3 且已有 3 匹马）；**W** 尝试预览/繁育；**T** `previewBreeding` 返回 `blockers` 含马厩已满、`ok=false`；`breedHorses` 返回 `ok=false`、`error='stable_full'`；不产生超容量马匹、不扣费、不消费 RNG；购买 `stable_expand`（Lv1，容量 5）后同一组合可正常繁育。 | `[单测]` |

### F7 经营（金钱 / 马市 / 员工 / 升级 / 出售 / 零资金保底）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F7-01 | **G** 资金充足、满足前置；**W** 调用 `buyUpgrade(state, upgradeId)`；**T** 返回 `ok=true`，按表扣款并写入 `state.upgrades[id] = 等级+1`，效果立即生效：`stable_expand` 420/760/1300（Lv1–3，容量 3+2×等级 → 5/7/9，每日马厩基础维护 +3/级）；`training_ring` 380/700（Lv1–2，每级训练增益 +12%）；`breeding_lab` 650（解锁详细繁育预览）；`tack_room` 340（训练伤病风险 ×0.6、比赛擦伤 ×0.75）；`feed_store` 300（每日维护马厩基础+草料 ×0.8 四舍五入）；`vet_kit` 280（治疗费 ×0.7、治疗 health 额外 +4）；`totals.spent` 累加；UI 可见容量/等级/价格变化。 | `[单测]` `[集成]` |
| AC-F7-02 | **G** 未知 `upgradeId` / 已满级（`max_level`）/ 资金不足（`insufficient_funds`）；**W** 调用 `buyUpgrade`；**T** 返回 `ok=false` 并带错误码与中文原因，`state` 深相等不变，不出现负金钱或 NaN。 | `[单测]` |
| AC-F7-03 | **G** 资金充足且未雇佣该员工；**W** 调用 `hireStaff(state, staffId)`：`stablehand`（阿禾·马工，雇佣 100、日薪 18）、`trainer`（青岚·教练，180、30）、`vet`（白露·兽医，220、38）；**T** 返回 `ok=true`，扣除雇佣费，`state.staff` 新增 `{id,name,role,roleName,wagePerDay,hiredOnDay:day}`；同一 `staffId` 不可重复雇佣（`already_hired`）；未知 id → `not_found`；资金不足 → `insufficient_funds` 且状态不变；下一次跨日结算起按 `wagePerDay` 计入每日维护；同一天雇佣 `stablehand` 后维护费示例：3 马 = 12+18+18 = 48；M0 无解雇 API。 | `[单测]` |
| AC-F7-04 | **G** 两组相同初始状态（A 组无员工、B 组雇对应员工）；**W** 分别 `tickHour(state, 24)` 或执行训练/比赛/医疗；**T** 严格按 [SYS] 生效：马工——跨日所有马 cleanliness +14、hoof +12、mood +5、health +2（clamp 100），自然发病概率 ×0.7；教练——训练增益 ×1.20、每马每日训练次数 2→3、训练伤病风险 ×0.8、比赛成绩 +2；兽医——治疗费 ×0.6、跨日所有马 health +1、对有伤病的马每匹 45% 概率自动治愈优先级最高的 1 个伤病并 health +3、mood +3、比赛擦伤风险 ×0.7；量化对比 B 组与 A 组的差值符合公式且不超上限。 | `[单测]` |
| AC-F7-05 | **G** 拥有 ≥2 匹马且选中可出售马匹；**W** 调用 `sellHorse(state, horseId)`；**T** 返回 `ok=true`，按估值公式 `base = 120 + 2.2×(muscle+courage+stamina) + 0.6×(potential 三项和) + 毛色加成`（chestnut 0/bay 20/black 50/palomino 70/buckskin 60/cremello 120/perlino 140/smoky_black 90）；`value = base×(0.70+0.30×health/100)`；幼驹 ×0.55；`ageDays>2400` ×0.80；`max(40, round(value − 40×伤病数))`；金额正确入账并 `totals.earned` 累加，该马从 `state.horses` 移除；参考值：晚霞初始 447、松风 582、月光 515、小石头 168；此后对该 id 的任何操作返回 `not_found` 且不崩溃；选中马被出售时 UI 自动切到另一匹。 | `[单测]` `[集成]` |
| AC-F7-06 | **G** 不可出售情形；**W** 调用 `sellHorse`；**T** 只剩最后一匹马 → `ok=false`、`error='last_horse'`、提示“不能卖掉最后一匹马”；未知马匹 → `not_found`；`state` 深相等不变、不增加金钱；幼驹、带伤马、冷却中母马均可正常出售（无其他禁售限制）。 | `[单测]` |
| AC-F7-07 | **G** 金钱花到 0（如 0 金币）、仅剩 1 匹带伤且属性略低的马；**W** 依次执行医疗 → 训练 → 报名一级赛事（`sj_beginner`/`xc_beginner`）→ 获得奖金；**T** 零资金保底生效：医疗 `charged = min(money,cost)` 且治愈效果不变、训练 `charged = min(money,cost)` 且正常获得增益、一级赛事 `charged = min(money,entryFee)` 且可参赛，`entryFee=charged`、`net=prize−charged`；期间 `money` 始终 ≥0、不出现 NaN；存在至少一条不依赖充值/等待真实时间/出售最后一匹马的恢复路径，游戏不软锁；喂食、二级/三级赛事、繁育、马市、升级、雇佣仍因资金不足被拒绝。 | `[单测]` `[集成]` |
| AC-F7-08 | **G** 打开经营面板；**W** 查看马市、升级、员工、出售入口；**T** 显示：金钱、容量 `当前/上限`、马市报价与价格/已购状态、升级价格/等级/效果、员工名称/雇佣费/日薪/效果（并明确“日薪 X，不可解雇”）、出售按钮与预计卖价；不可购买/不可雇佣/不可出售时显示中文原因；购买/雇佣/出售成功后金钱、容量、员工、列表即时刷新。 | `[集成]` `[手工]` |
| AC-F7-09 | **G** 马市有 3 个未购买报价、马厩有空位、资金充足；**W** 调用 `buyHorse(state, offerId)` 购买 `offer_songfeng`（松风 600）、`offer_moonlight`（月光 520）、`offer_pebble`（小石头 220）；**T** 返回 `ok=true` 且带 `newHorse`；扣款正确，克隆模板并分配新 id（`h{n}`，跳过已占用）、重名自动追加后缀、`market.purchased` 记录该 `offerId`、重置当日计数与冷却；松风购入后立即可作为种公马与晚霞繁育（开局路径：1200 − 600 = 600，配种 −90 = 510）；重复购买同一报价 → `already_purchased`；未知报价 → `not_found`；马厩已满 → `stable_full`；资金不足 → `insufficient_funds`；失败时状态不变。 | `[单测]` `[集成]` |

### F8 存档（localStorage）

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F8-01 | **G** 进入游戏并执行任意状态变更操作（照料/训练/比赛/繁育/购买/雇佣/出售/买马/跨日）；**W** 操作完成后检查 `localStorage`；**T** 存在键 `windbell_ranch_save`，内容为可解析 JSON，含信封 `{version: 1, state}`（`state` 为完整 `GameState`，`version` 与 `state.version` 均为 1），UI 适配层可另附加 `savedAt` 等元字段（不得写入 `GameState`）；`serialize(state)` 输出确定的 `{version:1,state}`；写入发生在操作结算之后，HUD 显示“已保存”。 | `[集成]` |
| AC-F8-02 | **G** 进行若干操作后；**W** 刷新页面（或关闭重开标签页再打开）；**T** 自动读档恢复：金钱、`day/hour`、马匹（含幼驹、潜力、基因型、血统、性格、状态、计数）、员工、升级、`market.purchased`、`competitionLog`、`journal`、`totals`、`rngState`、`nextHorseId` 与刷新前一致；不出现“新游戏覆盖旧档”；不重复弹新手引导。 | `[集成]` `[手工]` |
| AC-F8-03 | **G** 任意已序列化状态；**W** `serialize` → `JSON.parse` → `deserialize` 读回；**T** 读回的游戏语义状态与保存前深相等（允许 `savedAt` 等信封/UI 元字段差异）；读档后立即执行任意操作不报错；新建/购入/繁育马匹 id 从 `nextHorseId` 继续且不与既有冲突；`GameState` 本体不含 `savedAt`。 | `[单测]` `[集成]` |
| AC-F8-04 | **G** `localStorage` 中内容为非法 JSON / 缺字段 / 未知 `version`；**W** 打开页面并调用 `validateState`/`deserialize`；**T** 抛出 `SaveError`（`code` 为 `parse`/`version`/`invalid` 之一）；页面不白屏、不抛未捕获异常；将原始损坏内容备份到 `windbell_ranch_save_backup`，提示存档损坏/不兼容并自动回退到新游戏，玩家可继续游玩。 | `[集成]` |
| AC-F8-05 | **G** `localStorage` 不可用（隐私模式/配额满，`setItem` 抛异常）；**W** 执行任意操作；**T** 游戏继续可玩（内存态），界面给出“存档暂不可用”的非阻塞提示，不反复弹窗卡死；操作结算不丢数据（当次会话内）。 | `[集成]` `[单测]` |
| AC-F8-06 | **G** 主界面或设置中有“重新开始”入口；**W** 点击并二次确认；**T** 清空 `windbell_ranch_save` 与状态，回到 `createNewGame` 初始状态（第 1 天 08:00、1200 金币、仅晚霞 `h1`、容量 3、`nextHorseId=2`、无员工/升级/已购马），HUD 与场景同步刷新；取消则状态与存档不变。 | `[集成]` `[手工]` |
| AC-F8-07 | **G** 正常游玩 2 天后；**W** 检查存档体积与读档耗时；**T** 单档序列化长度 < 1 MB（M0 预期 < 50 KB）；`journal` ≤60 条、`competitionLog` ≤80 条；读档解析 < 100 ms，不影响首屏。 | `[集成]` |

### F9 引导与可发现性

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F9-01 | **G** 首次打开（无存档）；**W** 进入主场景；**T** 自动出现简短引导（≤5 步或 1 张目标卡），说明核心循环与开局路径：照料晚霞→训练→参加入门赛→去马市买种公马「松风」（600）→繁育/扩建；可一键跳过；引导层不阻塞主场景操作超过必要范围，且不会重复弹出（存档/UI 记录已读）。 | `[集成]` `[手工]` |
| AC-F9-02 | **G** 任意存档；**W** 查看循环目标清单；**T** 显示 5 项 M0 目标（完成 1 次照料 / 1 次训练 / 1 次比赛 / 1 次繁育 / 1 次扩建或雇佣），达成后自动勾选并持久化；读档后勾选状态保留。 | `[集成]` `[手工]` |
| AC-F9-03 | **G** 任意按钮处于禁用态；**W** 悬停或查看其旁文案；**T** 可见中文原因说明（如“有伤在身，需要先治疗”“金币不足”“今日训练次数已用完”“今日已参赛”“马厩已满，请先扩建”“已达潜力上限”“幼驹还小，成年后才能训练/参赛”）；所有按钮有中文标签。 | `[集成]` `[手工]` |
| AC-F9-04 | **G** 主场景界面全量走查；**W** 遍历全部面板；**T** 文案为简体中文，无未翻译英文、`undefined`、`NaN`、调试占位文本；关键操作（参赛、繁育、出售、清档、雇佣）有明确结果反馈或二次确认。 | `[手工]` |

### F10 美术、性能与兼容

| ID | 验收标准 | 类型 |
|---|---|---|
| AC-F10-01 | **G** 构建产物运行；**W** 打开主场景；**T** 场景背景、马匹、幼驹、UI 套件均来自 `public/assets/art/` 的原创 SVG（`/assets/art/...`），加载失败有可见占位；视觉符合暖色纸感绘本风色板（TEAM_BRIEF §5），无高饱和霓虹/AI 渐变光效/像素风。 | `[手工]` |
| AC-F10-02 | **G** 离线环境运行 `npm run build` 产物（本地静态服务）；**W** 走完主循环；**T** 运行时不发起任何外部网络请求（控制台 Network 无第三方域名）；无未捕获异常。 | `[集成]` `[手工]` |
| AC-F10-03 | **G** Chrome 与 Edge 最新版，1280×800 / 1920×1080；**W** 进行拖动刷毛、切换马匹、开合弹窗、训练、比赛；**T** 交互反馈延迟 < 100 ms，动画流畅无明显掉帧（目标 60fps）；连续运行 5 分钟无持续增长的内存泄漏。 | `[手工]` |
| AC-F10-04 | **G** 缩放浏览器窗口 / 改变设备像素比；**W** 观察 Canvas；**T** 画面不模糊拉伸、不出现空白区域或坐标偏移（拖动命中区域与画面一致）。 | `[手工]` |

### 4.1 P0 验收汇总检查清单（QA 可直接勾选）

- [ ] `npm test` 全部通过，且覆盖 AC-F1-01/04/06、F2-01~06、F3-01~04/08、F4-01~06/08、F5-01~05、F6-01~05/07、F7-01~07/09、F8-03/05 的单测条目。
- [ ] `npm run build` 通过，`npm run dev` 可打开；离线运行无外部请求。
- [ ] 开局断言与 §4.0 一致：`day=1, hour=8, money=1200`、唯一马匹「晚霞」`h1`、容量 3、`nextHorseId=2`；买松风 600 → 配种 90 → 510 路径可复现。
- [ ] 每日维护、每日次数（喂食 2、训练 2/教练 3、比赛 1）、幼驹 14 天成年、母马 10 天休养、繁育费 90 与 §4.0 数值一致。
- [ ] 零资金保底（训练/医疗/一级赛事）与「余额永不为负、不软锁」验证通过。
- [ ] 刷新页面后存档完整恢复；损坏存档（备份键 `windbell_ranch_save_backup`）与 localStorage 不可用两种异常均有兜底；信封为 `{version:1, state}`。
- [ ] 新玩家 5 分钟内走通：照料 → 训练 → 入门赛 → 马市买松风 → 繁育预览/首次繁育。
- [ ] 10–15 分钟完整演示覆盖 F1–F8，无阻塞性错误。
- [ ] 30 天模拟（脚本/测试）不出现 NaN、负值溢出、资金软锁、id 冲突、容量越界；日末资金走势与 [SYS] §8 的「偏紧但不破产」（约 400–1,100 区间波动）相符。
- [ ] 走查无 P0/P1 缺陷；文案无英文泄露/占位符。
- [ ] 美术资源全部为原创 SVG，风格符合规范。

---

## 5. 关键 UX 流程

### 5.0 界面信息架构（M0）

- **主场景（Canvas 全屏背景）**：牧场/马厩、选中马匹与幼驹、刷毛/清蹄等动效、轻量 HUD。
- **顶部 HUD**：金钱、第 X 天 · 时段/时钟（如 08:00）、时钟倍速（1×/2×/4×/暂停）与「结束今天」、存档状态（已保存/存档不可用）、设置/重开入口。
- **左侧/底部马匹马厩栏**：马匹卡片列表（名字、性别/阶段、关键状态条、状态标记如伤病）、马棚容量 `当前/上限`，点击切换选中。
- **右侧选中马面板**：马匹详情（年龄、毛色/白斑、性格、属性/潜力、伤病、当日次数）+ 操作页签：照料 / 训练 / 比赛 / 繁育实验室 / 出售。
- **经营面板**：马市（松风 600 / 月光 520 / 小石头 220）、升级（扩建马厩、训练场、繁育实验室、鞍具室、饲料仓、医疗箱）、员工（马工/教练/兽医）、出售马匹、每日维护明细预览。
- **弹窗（DOM Modal）**：日结算摘要、比赛结果、繁育预览确认、引导/目标卡、确认对话框、错误/提示 Toast。
- **目标卡**：循环目标清单（可折叠）。
- 所有可操作入口必须满足：看得见 → 知道为什么可用/不可用 → 点完知道发生了什么。

### 5.1 流程 A：开局（首次进入）

1. 加载 → 无存档 → `createNewGame()` → 渲染主场景：1 匹母马「晚霞」`h1`、1200 金币、第 1 天 08:00、容量 1/3，默认选中晚霞。
2. 展示目标卡/简短引导（可跳过）：照料晚霞 → 训练 → 参加入门赛 → 去马市买种公马松风（600）→ 繁育/扩建。
3. 玩家用时钟（1×/2×/4×/暂停/结束今天）控制节奏；点击经营面板可查看马市报价（松风 600、月光 520、小石头 220）。
4. **异常分支**：存档存在 → 直接读档；读档失败 → 备份并提示后回退新游戏（见 AC-F8-04）。

### 5.2 流程 B：照料（含拖动刷毛 / 清蹄）

1. 选中马匹 → 查看 health/cleanliness/hoof/mood、伤病标记与当日次数。
2. 喂食：点击喂食（5 金币/次，每日 2 次，第 2 次效果减半）→ 立即结算 → 属性条变化 + 飘字 + Toast → 自动存档；金币不足或已喂 2 次时按钮禁用并显示原因。
3. 刷毛：点击刷毛工具激活 → 在马身上按住拖动，每次有效刷动 ≥30 CSS px，尽量覆盖 6 个身体区域并保持约 3 次/秒节奏 → 轨迹/粒子与进度反馈 → 松开按 `q` 公式结算 `groom`（快捷刷毛按钮传 q=0.6）→ 属性变化 → 自动存档。
4. 清蹄：点击清蹄工具 → 依次刮 4 只蹄（避开蹄底外区域）→ 松开按 `q` 公式结算 `hoof`（快捷清蹄 q=0.6）→ 属性变化 → 自动存档。
5. 医疗：仅当马匹有伤病时可用；点击后按优先级（蹄脓肿 > 鞍伤 > 擦伤）治愈 1 个，扣除费用（30/40/20 × 兽医 0.6 × 医疗箱 0.7，最低 1；资金不足按保底 `charged=money`）→ 移除伤病、health/mood 回升；无伤病时禁用并提示“很健康，不需要治疗”。
6. 照料动作不消耗时钟小时，但受每日次数、小时衰减与跨日结算约束。
7. **失败分支**：未选中马/不满足条件/冷却中 → 按钮禁用或提示原因，状态不变。

### 5.3 流程 C：训练

1. 选中成年、无伤病的马匹 → 打开"训练"页签 → 查看力量/勇气/耐力当前值与潜力上限（晚霞 78/80/84）、费用（8/9/8）、今日剩余次数（默认 2，教练 3）。
2. 选择训练项 → 展示消耗（金币、心情、洁净、蹄部、健康）与预计收益 → 点击执行。
3. 结算：对应属性提升（含边际递减）→ 状态消耗 → 可能触发鞍伤/擦伤提示 → 剩余次数更新、自动存档；必要时跨日弹出结算摘要。
4. **失败分支**：次数用尽（`daily_limit`）、有伤病（`condition`）、幼驹（`foal`）、剩余潜力 <0.25（`potential_cap`）、金币不足且不属保底情形 → 禁用/提示原因，状态不变；心情/健康低不会拒绝，但收益按公式降低。

### 5.4 流程 D：比赛

1. 打开"比赛"页签 → 展示 6 项赛事（场地障碍/越野 × 入门/进阶/高级）：报名费、前三名奖金、门槛 `minStats`、`minAgeDays`、对手水平参考/推荐能力；标注当前选中马是否可参赛。
2. 选择可参赛赛事 → 二次确认（显示报名费；一级赛事在资金不足时提示“零资金保底，本次不收费/仅收取余额”）→ `enterCompetition`。
3. 结果弹窗：赛事名、名次/总人数、分数、奖金、报名费、净收入、属性贡献、对手成绩、可能的擦伤提示 → 领取/关闭 → 金钱入账、状态更新、`lastCompetedDay` 记录、自动存档。
4. **失败分支**：有伤病、幼驹、年龄不足、属性未达门槛、今日已参赛、二/三级赛事资金不足 → 赛前即禁用并说明，或调用失败返回原因且不扣费。
5. 每马每日 1 场，次日恢复；不同马可同日各参赛 1 场。

### 5.5 流程 E：繁育

1. 若马厩只有晚霞：先到经营面板→马市买下种公马「松风」（600）→ 剩 600；或等待小石头 10 天后成年。
2. 打开"繁育实验室" → 从可用母马中选 dam（晚霞/月光）、从可用种公马中选 sire（松风）→ 实时显示基础预览：可能毛色/白斑/性格候选、费用 90、可行性与阻断原因；已购繁育实验室（650）时显示精确概率、潜力区间、出生三维期望与示例组合，否则提示可建实验室。
3. 点击"确认繁育" → 二次确认费用 90 → `breedHorses`。
4. 成功：扣 90（余额 510）→ **立即产下幼驹**加入马厩并自动选中/高亮，显示遗传结果（毛色/白斑/性格/潜力/三维）；母马进入 10 天休养（`breedingCooldownUntilDay=day+10`），种公马无冷却 → 自动存档。
5. 幼驹 0–13 天为 `foal`：可照料、可出售（估值 ×0.55），不可训练/参赛/繁育；满 14 天当天跨日成年（`sex=biologicalSex`，三维 +2、心情 +4）。
6. **失败分支**：非母马/非种公马、同一匹、近亲（直系/全同胞）、有伤病、health<40、母马冷却中、马厩已满、资金不足 → 确认按钮禁用并显示原因；半同胞允许但提示潜力 −4；状态不变、不扣费。

### 5.6 流程 F：经营（马市 / 扩建 / 员工 / 出售）

1. 打开"经营"面板 → 查看资金、马厩容量 `当前/上限`、每日维护明细（马厩基础 + 草料 − 饲料仓折扣 + 员工日薪）、马市报价、升级列表、员工列表与日薪（标注不可解雇）、出售预计价格。
2. 马市买马：松风 600 / 月光 520 / 小石头 220 → 校验报价、未购、空位、资金 → 扣款 → 新马 `h{n}` 入伍、列表与容量刷新。
3. 购买升级：扩建马厩 420 起（容量 +2：3→5→7→9；每日基础维护 +3/级）、训练场、繁育实验室、鞍具室、饲料仓、医疗箱 → 扣款 → 效果立即生效。
4. 雇佣员工：马工 100/18、教练 180/30、兽医 220/38 → 扣雇佣费 → 列表更新；次日起跨日结算自动生效并展示在日结算摘要中；二次确认中明确“日薪 X，不可解雇”。
5. 出售马匹 → 二次确认（显示售价与不可逆提示）→ 入账 → 列表与选中态刷新；最后一匹不可出售。
6. **失败分支**：资金不足/重复购买或雇佣/已满级/马厩已满/最后一匹 → 提示原因，状态不变。

### 5.7 流程 G：存档与恢复

1. 任一操作结算后 → 自动将 `{version:1, state}`（UI 可附 `savedAt` 等元数据）写入 `windbell_ranch_save` → HUD 短暂显示“已保存”；失败则显示“存档暂不可用”提示（不阻塞，内存态继续）。
2. 刷新/重开页面 → 读取存档 → `validateState` 校验 `version===1` 与必需字段 → 恢复状态并直接进入主场景（不重复弹新手引导）。
3. 设置/菜单 → "重新开始" → 二次确认 → 清空存档 → `createNewGame` 初始状态（第 1 天 08:00、1200 金币、仅晚霞）。
4. **异常分支**：JSON 损坏/字段缺失/版本不支持 → `SaveError` → 原始内容备份到 `windbell_ranch_save_backup` → 回退新游戏并提示。

---

## 6. 风险与对策

| # | 风险 | 影响 | 对策 | 责任 |
|---|---|---|---|---|
| R1 | **范围膨胀**：M0 想做的太多，切片延期 | 交付不完整 | 冻结 §3.1 P0 清单；新想法一律进 P1 backlog；变更需 PM+Lead 同意；按验收清单而非"感觉"判定完成 | PM / Lead |
| R2 | **模块契约漂移**：UI 直接读 `state` 内部结构、sim API 变动 | 集成失败、返工 | 只通过 `src/sim/index.ts` 调用；类型以 `src/sim/types.ts` 为准；先写契约测试（Vitest）再联调；`ActionResult`/`CompetitionResult` 失败不改状态、不消费 RNG；以 `DESIGN_SYSTEMS.md` v1.0 为数值权威 | developer / developer-2 |
| R3 | **数值失衡**：比赛奖金过高刷钱，或维护费过高必破产 | 经营循环失去意义/软锁 | 按 [SYS] §4/§8 平衡值（入门奖金 110/60/30、进阶 220/120/65、高级 520/290/150 与 540/300/155；马市 600/520/220）；30 天模拟测试断言：不 NaN、不软锁、无单一无限刷钱路径、日末资金在 400–1,100 区间波动、30 天内可体验扩建与繁育；零资金保底保证可恢复 | 策划 / PM |
| R4 | **随机性不可复现**：测试不稳定、读档后结果变化 | 测试 flaky、存档体验差 | 随机状态 `rngState` 入 `GameState` 并随存档持久化；失败操作不消费随机数；同种子同操作可复现（AC-F1-04、F5-02、F6-04） | developer-2 |
| R5 | **刷毛/清蹄拖拽交互不稳定**：鼠标事件丢失、命中区偏移、窗口缩放后失效 | 核心"触感"卖点失效 | 使用 Pointer Events + `setPointerCapture`；命中检测按 CSS 尺寸换算；拖动小游戏按 [SYS] §2.4 q 公式结算；保留快捷按钮兜底（`groom/hoof` 传 q=0.6）；覆盖 1280/1920 与缩放手工用例 | developer |
| R6 | **localStorage 异常**：额度满、隐私模式、存档损坏/旧版本 | 丢档、白屏 | 统一存档适配层 try/catch；信封 `{version:1,state}` + `validateState`；损坏备份到 `windbell_ranch_save_backup` 后回退新游戏；失效时内存模式可玩；导出/导入留待 M1 | developer |
| R7 | **美术资源延迟或加载失败**：SVG 缺失、体积过大 | 场景空白、卡顿 | 先定义资源路径清单与占位兜底（`ART_STYLE.md`/`ASSETS_UI.md`）；单 SVG <150KB；预加载 + 失败占位不报错 | 美术 / developer |
| R8 | **性能问题**：Canvas 粒子/重绘、DOM 状态条频繁刷新 | 掉帧、拖动不跟手 | 限制同屏粒子数；HUD 仅状态变化时更新；离屏缓存背景；5 分钟内存走查 | developer |
| R9 | **并行文档/实现不一致**：DESIGN_SYSTEMS、DESIGN_CONTENT、QA_PLAN、src/sim 口径漂移 | 验收争议、返工 | 以 `DESIGN_SYSTEMS.md` v1.0 + `src/sim` 为唯一权威；本文档已对齐；对 `DESIGN_CONTENT.md`/`QA_PLAN.md` 中残留旧值（马价 480/460、旧奖金、兜底 500、schemaVersion、ageDays≥7 等）由 PM 列出差异并在集成对齐会统一回写 | 全员 / PM |
| R10 | **原创与风格风险**：美术/命名过于接近参考游戏，或跑偏为写实/像素 | 返工、合规问题 | 命名、设定、数值全部原创；美术自查对照 TEAM_BRIEF §5 色板与禁止项；参考图仅作氛围 | 美术 / PM |
| R11 | **引导不足/按钮不可发现**：新玩家不知道下一步（尤其开局只有晚霞、需先买松风） | 体验目标（5 分钟）不达标 | 目标卡 + 首个引导明确“买松风（600）→ 繁育”；禁用原因提示；5 分钟新人走查（不看文档） | PM / tester |
| R12 | **软锁与边界状态**：钱为 0/马厩满/只剩 1 匹带伤马/幼驹无法成长/天数跳跃 | 无法继续游戏 | 零资金保底（训练/医疗/一级赛事 `charged=money`）；每日维护只扣到 0 不负债；禁止卖最后一匹马；容量与冷却校验；`tickHour` 大步长安全；清档入口兜底 | developer-2 / tester |
| R13 | **高级赛预期落差**：`minStats` 只是报名门槛，实际有竞争力需三维约 80+ | 新手按门槛报名后垫底、挫败 | UI 在赛事列表显示对手水平参考/推荐能力；不把“可报名”等同于“推荐参加”（[SYS] §11.6） | developer / PM |

---

## 7. 口径对齐记录与未决问题

### 7.1 v1.1 已对齐项（此前兜底值已全部作废）

- 开局：**1 匹母马「晚霞」`h1` + 1200 金币 + 第 1 天 08:00**；马市可买种公马「松风」600（月光 520、小石头 220）；`nextHorseId=2`。
- 马厩容量：初始 **3**，`stable_expand` 每次 **+2**，上限 **9**（3/5/7/9）。
- 繁育费 **90/次**；**无孕期、确认即产驹**；母马产后休养 **10 天**；种公马无冷却；直系/全同胞禁止，半同胞潜力 −4。
- 幼驹成年 **`ageDays >= 14`**，成年时 `sex=biologicalSex`、三维 +2、mood +4；幼驹可照料、可出售（×0.55），不可训练/参赛/繁育。
- 训练：每马每日 **2 次**，雇教练 **+1（共 3 次）**；无硬性心情/健康门槛，收益按公式随状态降低；受 `potential` 上限与 `dim` 边际递减约束。
- 赛事：6 项，ID 为 `sj_beginner`、`sj_intermediate`、`sj_advanced`、`xc_beginner`、`xc_intermediate`、`xc_advanced`（按 `src/data/competitions.ts`）；每马每日 1 场。
- 员工：**马工 `stablehand` / 教练 `trainer` / 兽医 `vet`**；维护费按日维护公式（§4.0）。
- 零资金保底：训练、医疗、一级赛事在资金不足时 `charged=money` 仍可执行；其余消费严格校验；余额永不为负。
- 存档：`windbell_ranch_save` / 备份 `windbell_ranch_save_backup` / 信封 `{version: 1, state}`（`SAVE_VERSION=1`），`savedAt` 不入 `GameState`。
- 操作不消耗时钟小时；`结束今天` = `tickHour(24−hour)`。

### 7.2 未决问题（不阻塞 M0）

1. **`DESIGN_CONTENT.md` 残留旧值**：马市价格仍见 480/460、赛事奖金/训练次数/经济曲线有旧口径，与 [SYS] v1.0 不一致；本次按 [SYS] 对齐，建议策划同步更新 [CONTENT]（不在本文修改范围）。
2. **`QA_PLAN.md` 残留旧断言**：BOOT-01（马匹 ≥2）、ECON-01（兜底 500）、TIME-05（负仅钳制到 0 或有限负债）、SAVE-01（`schemaVersion`）、GUIDE-03、BREED-08（`ageDays>=7`）、CARE-03/04/05（时间推进/疗程）等仍引用旧基线，建议 tester 按 [SYS] 与本文 §4.0 更新。
3. **员工不可解雇**：M0 无 `fireStaff`，UI 雇佣确认须明确“日薪 X，不可解雇”；解雇留 M1（[SYS] §11.2）。
4. **幼驹 0–13 天无每日成长**：仅 14 天成年瞬间 +2/+2/+2、mood +4；“肉眼长大”留 M1（[SYS] §11.4）。
5. **高级赛门槛 ≠ 竞争力**：M0 仅保证“可报名”，UI 需展示对手参考/推荐能力（R13、[SYS] §11.6）。
6. **对外配种服务收入**：M0 无独立收入，繁育收益通过出售幼驹/后代或留用体现；留 M1（[SYS] §11.1）。
7. **F9 目标清单/首启引导**：PM 建议保留为 P0 可发现性最低要求，待 Lead 最终确认；音效/音乐按 TEAM_BRIEF 未列 P0，默认后置 M1。
