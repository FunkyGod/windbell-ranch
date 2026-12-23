# 《风铃马场 Windbell Ranch》M0 集成验收测试报告

| 项 | 内容 |
|---|---|
| 报告版本 | **v1.1（集成终验，含 v1.0 历史记录）**；v1.0 原始验收见 §1–§7，P1/P2 修复复验见 **§8** |
| 测试日期 | 2026-12-23（CST，UTC+8） |
| 测试角色 | tester（Orca Worker） |
| 验收对象 | `D:/Code/game-feed-hourse` 当前工作区 + `dist/` 构建产物（`npm run build` 生成） |
| 权威依据 | `docs/DESIGN_SYSTEMS.md` v1.0（[SYS]）、`docs/PRODUCT_MVP.md` §4 AC-F1~F10、`docs/QA_PLAN.md` v2.0 |
| 产出物 | `docs/QA_REPORT.md`、`qa/e2e.mjs`（可复跑，42 项断言）、`qa/e2e-shots/`（31 张截图）、`qa/e2e-console.log`、`qa/e2e-last-run.json` |
| **v1.1 终验摘要** | Lead 修复原 P1-01 与 P2-01~03 后独立复验：`npm test` 80/80、`npm run build` 成功、`smoke` PASS 14/FAIL 0、**`e2e` PASS 42 / FAIL 0（exit 0）**；原 P1/P2 全部关闭并附证据，最终可交付（详见 §8） |

---

## 1. 环境、时间线与并发变更说明

### 1.1 环境

| 项 | 值 |
|---|---|
| OS | Windows（Git Bash 环境） |
| Node | v22.13.0 |
| 浏览器 | Google Chrome 159.0.8154.108（`C:/Program Files/Google/Chrome/Application/chrome.exe`，无头模式 `--headless=new` + CDP，非 puppeteer） |
| 服务 | `node_modules/vite/bin/vite.js preview`（构建产物，随机空闲端口，`127.0.0.1`） |
| 视口 | 主流程 1440×900；布局专项另测 1280×800、1920×1080 |
| 自动化 | `qa/smoke.mjs`（零依赖）；`qa/e2e.mjs`（零依赖，CDP 驱动真实鼠标点击/按住拖动，非直接调内部 API 完成业务动作） |

### 1.2 时间线与“文件仍在变化”记录

| 时间（CST） | 事件 |
|---|---|
| 16:50:45 | 首次检查工作区：`dist/` 已存在；`src` 最新文件时间为 16:33:45（`src/style.css`），`index.html` 16:27:22 |
| 16:50:59 | `npm test` 通过（80/80） |
| 16:51:23 | `npm run build` 成功（tsc + vite，44 modules） |
| 16:51 | `node qa/smoke.mjs` 通过（PASS 14 / FAIL 0） |
| 16:57–17:14 | `qa/e2e.mjs` 多轮编写与调试运行 |
| **17:15:58** | **观察到并发变化**：`dist/index.html`、`dist/assets/index-CeMl5feT.js`、`dist/assets/index-GfxgcC93.css` 被其他进程重新生成（我未改 `src`；`src` 最新 mtime 仍为 16:33:45）。属“前端/其他成员仍在收尾”的时间点变更，特此记录。 |
| 17:25:05–17:25:09 | 最终复跑：`npm test`（80/80）、`npm run build`（重新生成 `dist`，产物 mtime 17:25:09）、`node qa/smoke.mjs`（PASS 14 / FAIL 0） |
| 17:26:13–17:27:19 | 最终 `node qa/e2e.mjs`（基于 17:25 最新构建产物），结果 **PASS 38 / FAIL 2 / 共 40**；期间未观察到 `src` 再变更（最新仍为 16:33:45） |

> 说明：本报告结论以 17:25 重新构建的 `dist` 与 17:26 的 E2E 结果为准。17:15:58 的并发重建未并入此前中间轮次；若后续有人继续改动 `src`，请重新执行 `npm run build && npm test && node qa/smoke.mjs && node qa/e2e.mjs`。

---

## 2. 命令输出摘要

### 2.1 `npm test`（最终 17:25:06）

```
 ✓ tests/sim.test.ts (80 tests) 119ms
 Test Files  1 passed (1)
      Tests  80 passed (80)
 Exit code: 0
```

- 覆盖：模拟层规则/边界/确定性/存档/零资金保底等 80 项单测全部通过（含 [SYS] §6.8 训练/医疗/1 级赛事零资金保底单测，`tests/sim.test.ts:235/405/997/1221`）。

### 2.2 `npm run build`（最终 17:25:09）

```
> tsc --noEmit && vite build
✓ 44 modules transformed.
dist/index.html                  8.81 kB │ gzip: 2.77 kB
dist/assets/index-GfxgcC93.css  47.75 kB │ gzip: 20.84 kB
dist/assets/index-CeMl5feT.js  156.34 kB │ gzip: 59.35 kB
✓ built in 435ms
Exit code: 0
```

### 2.3 `node qa/smoke.mjs`（最终 17:25）

```
[PASS] 关键文件 index.html / src/main.ts / src/sim/index.ts / package.json
[PASS] package.json 脚本（dev/build/test）
[PASS] 素材引用检查：18 个引用均可解析（静态 12，动态/目录 6；扫描 43 个文件、12412 行）
[PASS] 构建产物 dist/index.html（非空 9.3 KB）
[PASS] dist/index.html 本地资源引用（13 个本地资源均存在）
汇总: PASS 14 · FAIL 0 · SKIP 0 · WARN 0
结果: PASS
Exit code: 0
```

### 2.4 `node qa/e2e.mjs`（最终 17:26，构建产物 preview + 系统 Chrome 无头 CDP）

```
E2E 汇总: PASS 38 · FAIL 2 · 总计 40
Exit code: 1（2 项 FAIL 均为同一 UI 集成缺陷的两个入口，见 §5 P1-01）
```

- 全程累计页面请求 225 次（含重复加载/重载），外部请求 0，HTTP ≥400 响应 0，console error 0，未捕获异常 0，console warning 0。
- 另有 4 项通过 Node `fetch`/CDP 环境观察：`window.__windbell` 调试入口存在（`src/main.ts` 暴露，供自动化读取状态与场景图片信息；业务操作仍全部通过真实鼠标事件触发）。

---

## 3. E2E 逐条结果（与 AC / QA_PLAN 对应）

> 脚本：`qa/e2e.mjs`；完整日志：`qa/e2e-console.log`；结构化结果：`qa/e2e-last-run.json`；截图：`qa/e2e-shots/`。  
> **测试夹具说明（如实披露）**：除以下夹具外，全部流程通过真实 UI 点击/真实鼠标按住拖动完成，并通过 `localStorage` 存档与 `window.__windbell.ctrl.state` 读回断言：
> - 医疗用例（CARE-04/05）：通过内存状态注入伤病 `['scrape','saddle_sore']` 以稳定覆盖“按优先级治疗”（正常训练随机伤病不可控）；
> - 第二阶段经营/员工/新毛色用例（STAFF-01、ECON-04、TRAIN-02、TRAIN-03、TIME-04、COAT-01、SWITCH-02、TIME-05）：在“重新开始”后的新开局中注入测试资金 `money=3000`，以便在单次验收内覆盖高价值升级/雇佣；扣款与数值断言仍按真实规则执行；
> - 新毛色渲染用例（COAT-01）：买入真实马匹「月光」（palomino）验证真实购买路径；`buckskin`、`smoky_black` 通过临时修改选中马 `coat` 字段触发场景渲染验证，随后恢复为 `palomino`（因马市当前无这两色可购买马）；三色均验证了真实 SVG 文件名、`naturalWidth>0`、无占位、请求 HTTP 200。

| 分组 | 用例 | 结果 | 关键断言/证据（详见 `qa/e2e-last-run.json`） | 截图 |
|---|---|---|---|---|
| 一、首屏加载与引导 | BOOT-01 | **PASS** | 首屏加载完成；console error 0、异常 0、HTTP≥400 为 0、外部请求 0（首屏 90 个请求全部本地） | `01-home-start.png` |
| | BOOT-02 | **PASS** | HUD：1200 金币 / 第 1 天 08:00 / 晚霞；7 项属性顺序正确（health,cleanliness,hoof,mood,muscle,courage,stamina）；10 个菜单（feed,groom,hoof,medical,train,compete,breed,shop,staff,library）；Canvas 可见；初始仅晚霞（mare，ageDays 900，gentle/curious） | `01-home-start.png` |
| | GUIDE-01 | **PASS** | 新手引导弹窗可见，标题「欢迎来到风铃马场」，含 5 步引导 + 目标清单 + 跳过/开始经营按钮 | `02-guide.png` |
| | GUIDE-02 | **PASS** | 点击“跳过引导”后关闭；`ui.guideSeen=true` 已写入 `windbell_ranch_save` | `03-home-after-guide.png` |
| | LAYOUT-01 | **PASS** | 1440×900：#save-label（x 139.0..194.0, y 867.0..881.0）与 #btn-restart（x 211.0..288.9）无重叠；重新开始按钮中心未被遮挡；无横向滚动 | `03-home-after-guide.png` |
| | LAYOUT-02 | **PASS** | 1280×800 与 1920×1080 下无重叠、系统按钮在视口内、无横向滚动 | `04-home-1280.png`、`05-home-1920.png` |
| 二、照料 | CARE-01 | **PASS** | 喂食 2 次：1200→1190（每次 5 币）；mood 76→86→91（+10/+5），health 82→86→88（+4/+2，第 2 次减半）；第 3 次按钮禁用且 title 提示“吃饱” | — |
| | CARE-02 | **PASS** | 清蹄：免费，hoof 60→98（+38），mood 91→94（+3），金币不变 1190 | — |
| | TIME-01 | **PASS** | 下一时段：08:00→09:00，day 不变；clean 68→67.6（−0.45）、hoof 98→97.7（−0.3）、mood 94→93.7（−0.252 取 1 位）；金币不变 | — |
| | TIME-02 | **PASS** | 休息到清晨：第 1 天 09:00 → 第 2 天 06:00；扣维护 18（12+6）；ageDays +1，careToday/trainedToday 重置；日结算弹窗含“每日维护明细/合计应缴维护/开始新的一天” | `06-day-summary.png` |
| | TIME-03 | **PASS** | 关闭日结算弹窗回主场景；HUD 同步 第 2 天 06:00 / 1172 金币 | — |
| | CARE-03 | **PASS** | **真实鼠标按住拖动马身 5.9 秒**（CDP mousePressed→多次 mouseMoved→mouseReleased），进度提示“覆盖 3/9 · 可以松手啦”，toast 显示 `质量 ×0.97`；clean 58.4→89.5（Δ31.1，与 32×0.97=31.0 吻合）；groom 次数 +1；mood 同步按 6×q 增加 | `07-groom-dragging.png`、`08-groom-settled.png` |
| | CARE-04 | **PASS** | 无伤病时医疗按钮禁用，title「晚霞很健康，不需要治疗」 | — |
| | CARE-05 | **PASS** | 注入 `['scrape','saddle_sore']` 后医疗两次：先移除 `saddle_sore` 扣 30、再移除 `scrape` 扣 20；health 每次 +6、mood +4；伤愈后按钮重新禁用；金币 1172→1142→1122 | — |
| 三、训练（无教练） | TRAIN-01 | **PASS** | 每日 2 次：力量 −8（muscle +3.6）、勇气 −9（courage +3.3），mood/clean/hoof 扣减符合 [SYS]；剩余次数 2/2→0/2；三项训练按钮全部禁用并提示次数用完 | — |
| 四、比赛（晚霞） | COMP-01 | **PASS** | 6 个赛事 ID 与顺序正确；sj_beginner 二次确认显示报名费 20；结果面板显示成绩/名次/奖金/报名费/净收入；本局奖金 110，金币 1105→1195（−20+110）；`lastCompetedDay=day`、`competitionLog` 记录、clean −8；同日再次打开全部 `[data-enter]` 禁用且显示“今日已参赛” | `09-competition-result.png` |
| 五、马市与切换 | BREED-00 | **PASS** | 开局无种公马时繁育面板显示空状态与“去马市看看”按钮，不出现确认繁育按钮 | `09b-breed-empty.png` |
| | ECON-02 | **PASS** | 马市可见松风 600/月光 520/小石头 220；买松风扣 600（1195→595），入队为 `h2` 种公马并自动选中，`market.purchased` 记录；场景加载 `horse_bay.svg`（真实 `<img>`，naturalWidth 480） | `10-shop-market.png` |
| | SWITCH-01 | **PASS** | `‹ ›` 按钮切换 松风↔晚霞，HUD 名称/场景图片同步；马匹名册弹窗点击切回，选中态持久化 | — |
| 六、松风比赛与繁育 | COMP-02 | **PASS** | 松风报名 sj_beginner：二次确认、结果面板、奖金 110，金币 595→685（−20+110），lastCompetedDay=day | — |
| | BREED-01 | **PASS** | 繁育预览默认选中晚霞 h1 × 松风 h2；显示“可以繁育”、配种费 90、未建实验室提示；预览前后金币 685 不变、马匹数不变、无副作用 | `11-breed-preview.png` |
| | BREED-02 | **PASS** | 确认弹窗显示 90 金币与休养 10 天；确认后金币 685→595（−90），立即产驹「板栗」；`horses.length=3`；dam `breedingCooldownUntilDay=12`（day 2+10）；幼驹 `sex='foal'`、ageDays 0、bornOnDay 2、pedigree dam/sire 正确；`totals.foals=1`；面板显示新生幼驹横幅 | `12-breed-born.png` |
| | BREED-03 | **PASS** | 满员 3/3 + 母马冷却：再次繁育显示“暂时不能繁育”且 blockers 含休养/马厩已满，确认按钮禁用，金币保持 595、马匹数保持 3；马市小石头按钮禁用并显示“马厩已满”，不扣费 | — |
| 七、经营升级与图书馆 | ECON-03 | **PASS** | 商店升级页初始显示容量 3/3、每日维护 30；购买扩建马厩扣 420（595→175），`upgrades.stable_expand=1`，容量 3/3→3/5，每日维护 30→33（15+18），维护明细显示 15 与 18 | `13-shop-upgrades.png` |
| | LIB-01 | **PASS** | 图书馆打开显示 8 条馆藏（风铃马场的故事/照料入门/常见伤病手册/训练与潜力/赛场规则与奖金/毛色遗传浅说/白斑从何而来/繁育与幼驹）、6 个分类页签、页脚“已解锁 8 条馆藏”；切到繁育分类 3 条；可关闭 | `14-library.png` |
| 八、存档与重开 | SAVE-01 | **PASS** | 刷新后 state 与 meta 与刷新前 JSON 深相等（day=2 hour=6 money=175 horses=3 upgrades={stable_expand:1}）；选中马一致；不重弹引导；无意外弹窗；HUD 同步 | `15-after-reload.png` |
| | BOOT-06 | **PASS** | 重新开始：取消后 state 深相等不变；确认后清空存档 → day=1 08:00 / 1200 金币 / 仅晚霞 / upgrades={} / staff=[] / totals 清零；引导重新弹出；点“开始经营”可完成引导并记录 `guideSeen=true` | `16-restarted-guide.png` |
| 九、员工/升级/跨日/新毛色 | STAFF-01 | **PASS** | 面板展示 马工·阿禾 100/18、教练·青岚 180/30、兽医·白露 220/38；依次雇佣扣 500（3000→2500），员工 3 人，日薪合计 86，页脚 3/3；已雇佣后按钮禁用；面板提示不可解雇/日薪 | — |
| | ECON-04 | **PASS** | 购买 训练场 380、饲料仓 300、繁育实验室 650，合计扣 1330（2500→1170），三项等级均为 1；商店维护明细显示“每日维护：100”（(12+6−4)+86）及饲料仓折扣/员工日薪 86 | `17-shop-upgrades-phase2.png` |
| | TRAIN-02 | **PASS** | 有教练时面板显示 3/3；连续训练力量 3 次成功（每次 8，共 −24），`trainedToday=3`；随后剩余 0/3，三项按钮全部禁用并提示今日次数用完 | — |
| | TIME-04 | **PASS** | 从 hour=8 休息到次日 06:00：维护费精确扣 100（1146→1046）：马厩 12 + 草料 6 − 饲料仓折扣 4 + 员工日薪 86；日结算明细展示员工日薪 86、折扣 4；逐时 round1 衰减 + 马工(+14/+12/+5/+2) + 兽医(+1) 后：clean 56→60.9、hoof 54→59.4、mood 55→53.4、health 77.5→82.7（与按 [SYS] 逐小时模拟完全一致）；trainedToday 重置为 0 | `18-day-summary-staff.png` |
| | TRAIN-03 | **PASS** | 教练在队同一天：勇气（−9，courage +3.5，mood −6）、耐力（−8，stamina +3.6，clean −4/hoof −2）成功；剩余 3/3→1/3；本次随机触发了鞍伤，按规则先医疗（兽医折扣 18）再继续，扣款 = 9+8+18=35（1046→1011） | — |
| | COAT-01 | **PASS** | 买入月光（扣 520，palomino）；场景 `scene.horse.image` 为真实 `HTMLImageElement`，src 指向 `horse_palomino.svg`、naturalWidth=480；临时切至 `buckskin`→`horse_buckskin.svg` (480px)、`smoky_black`→`horse_smoky_black.svg` (480px)，均 `naturalWidth>0`、非占位/blob；三个 URL 均 HTTP 200；随后恢复 palomino | `19-palomino.png`、`20-buckskin.png`、`21-smoky-black.png` |
| | SWITCH-02 | **PASS** | 晚霞(chestnut, 480px) ↔ 月光(palomino, 480px) 用 `‹ ›` 切换：HUD 名称/毛色文案、场景图片、`meta.selectedHorseId` 同步持久化 | `19-palomino.png` |
| 十、余额与异常 | TIME-05 | **PASS** | 注入余额 3 后跨日（应缴 105）：实际扣 3，余额 3→0 不为负；日结算弹窗显示“资金不足/实际扣款/已扣至 0”提示 | `22-day-summary-low-money.png` |
| | TRAIN-10 | **FAIL** | 金币 0 时训练面板将三项训练全部禁用（按钮「暂不可训练」，原因「⚠ 金币不足（需要 8/9）」），但 [SYS] §6.8 规定训练应允许并按 `charged=min(money,cost)=0` 执行（sim 单测已通过）。→ **缺陷 P1-01** | `24-zero-money-train-blocked.png` |
| | COMP-07 | **FAIL** | 金币 0 时 1 级赛事 `sj_beginner`、`xc_beginner` 均被 UI 禁用（原因「⚠ 金币不足（报名费 20）」），但 [SYS] §6.8 规定 1 级赛事允许报名并按 `charged=min(money,20)=0` 结算。→ **缺陷 P1-01** | `25-zero-money-compete-blocked.png` |
| | SAVE-05 | **PASS** | 将 `windbell_ranch_save` 改为 `{bad json` 后刷新：不白屏；回退新开局（第 1 天 08:00 / 1200 / 晚霞）；原始内容完整备份到 `windbell_ranch_save_backup`；主档重建为合法 JSON（version 1）；无未捕获异常/console error | `23-corrupt-save-recover.png` |
| | SAVE-06 | **PASS** | 将主档改为 `{"version":99,"state":{}}` 后刷新：不白屏；回退新开局；原始内容备份到 backup；提示可见 | `26-corrupt-version99-recover.png` |
| 十一、全局 | GLOBAL-01 | **PASS** | 全程 0 未捕获异常、0 console error、0 HTTP 错误、0 网络失败、0 外链请求；累计请求 225（含重复） | — |

**统计**：PASS **38** / FAIL **2** / 合计 **40**；分组通过率：首屏 6/6、照料 8/8、训练 1/1（第一阶段）+ 后续 3 项训练用例通过、比赛/繁育 5/5、经营与图书馆 5/5、存档重开 4/4、员工/升级/维护/新毛色 7/7，仅零资金保底 UI 入口 2 项 FAIL（同一根因）。

---

## 4. 重点嫌疑点核查结论

### 4.1 左下角“已自动保存”文字与“重新开始”按钮是否重叠

**结论：未重叠（嫌疑点不成立）。**

- 1440×900 实测（`LAYOUT-01`）：`#save-label` 边界 `x=139.0..194.0, y=867.0..881.0`；`#btn-restart` 边界 `x=211.0..288.9, y=867.0..881.0`；水平间距约 17px，无交叠；`#btn-restart` 中心 `elementFromPoint` 命中自身；页面无横向滚动。
- 1280×800、1920×1080（`LAYOUT-02`）同样无重叠、系统按钮均在视口内。
- 视觉证据：`qa/e2e-shots/03-home-after-guide.png`、`04-home-1280.png`、`05-home-1920.png`。底部三枚胶囊按钮依次为「🎯 目标 0/5」「💾 已自动保存」「↺ 重新开始」，间距清晰。
- 刷毛模式（groom）下底部栏整体隐藏（`body.grooming #bottom-bar { display: none }`），`07-groom-dragging.png` 中仅在底部显示刷毛进度条，不存在该重叠。
- 备注：极窄移动端布局不在 M0 重点桌面验收范围；本次未复现任何分辨率下重叠。

### 4.2 新毛色（palomino / buckskin / smoky_black 等）是否使用真实 SVG

**结论：通过，均为真实 SVG 立绘，不是内置占位矢量。**

- 真实购买链路：马市买入「月光」（palomino，扣 520）→ 场景 `scene.horse.image` 为 `HTMLImageElement`，`src` 指向 `./assets/art/horse/horse_palomino.svg`，`complete=true`、`naturalWidth=480`；截图 `19-palomino.png` 可见淡金色真实立绘（含星斑、浅色鬃尾）。
- 渲染切换校验：`buckskin` → `horse_buckskin.svg` (480px，深色鬃尾+鹿皮金身躯，截图 `20-buckskin.png`）；`smoky_black` → `horse_smoky_black.svg` (480px，截图 `21-smoky-black.png`)。均非占位路径/blob，对应网络请求 HTTP 200。
- 现有 10 个成年马素材文件齐全（bay/black/buckskin/chestnut/cream/cremello/grey/palomino/perlino/smoky_black/pinto 等位于 `public/assets/art/horse/`），`qa/smoke.mjs` 素材引用检查 18 项全部可解析。
- 观察：`buckskin` / `smoky_black` 目前马市无常驻马匹，需通过繁育随机获得；本次通过测试夹具切换 `coat` 字段验证了渲染层与素材加载，不代表已存在可购买入口。

### 4.3 不同毛色/坐骑切换

**结论：通过。** `‹ ›` 按钮、马匹名册切换、买马后自动选中均正常：HUD 马名/性别毛色文案/7 项属性条、Canvas 场景马匹立绘、`meta.selectedHorseId` 同步更新并持久化；刷新后保持选中。证据见 `SWITCH-01`、`SWITCH-02`、`SAVE-01`。

---

## 5. 缺陷清单（按 P0 / P1 / P2 分级）

### P0（阻断主流程 / 崩溃 / 数据损坏 / 负值）——本轮未发现

- 无白屏、无未捕获异常、无 console error/404/外链；余额在跨日不足时正确钳制为 0；损坏存档与版本不兼容均安全回退并备份；核心闭环（照料→训练→比赛→繁育→扩建→存档）全部可走通。

### P1（影响体验 / 功能规则不一致 / 验收标准缺口）

#### P1-01　零资金保底规则 UI 层未与 [SYS] §6.8 对齐（训练面板与 1 级赛事报名被“金币不足”禁用）

| 项 | 内容 |
|---|---|
| 严重级别 | **P1**（注：对应 `PRODUCT_MVP.md` AC-F7-07「金钱花到 0 且无可售马时仍存在恢复路径、不软锁」的 `[集成]` 验收条目；sim 层已通过单测，仅 UI 层未对齐。若严格把 AC-F7-07 作为 P0 门禁，则该条应视为 P0 阻断项） |
| 影响范围 | 金币低于单次费用时的训练入口；金币低于报名费时的 1 级赛事（`sj_beginner`、`xc_beginner`）报名入口；在“仅剩 1 匹马且金钱为 0”时，玩家无法从 UI 走“免费训练→1 级赛事拿奖金”的恢复路径（免费医疗与刷毛/清蹄仍可用） |
| 复现步骤（训练） | 1. 让金币变为 0（测试中通过 `state.money = 0` 夹具；正常游玩可将钱花光）；2. 点击右下角「训练」；3. 观察三项训练按钮 |
| 预期结果 | 依据 [SYS] §6.8：`strength/courage/stamina` 在 `money < cost` 时仍允许训练，`charged = min(money, cost) = 0`，`moneyDelta = 0`，属性正常提升，按钮可点击（可提示“金币不足，本次免费/按现有余额支付”） |
| 实际结果 | 三个训练按钮全部 `disabled`，文案「暂不可训练」，禁用原因「⚠ 金币不足（需要 8）」「需要 9」「需要 8」；无法触发训练。截图：`qa/e2e-shots/24-zero-money-train-blocked.png` |
| 复现步骤（比赛） | 1. 金币为 0，选一匹满足 1 级赛事属性/年龄/健康/当日次数条件的成年马（如月光 28/34/30，满足 sj_beginner/xc_beginner 门槛）；2. 点击「比赛」；3. 观察「场地障碍赛·新秀杯」「越野赛·林间小径」报名按钮 |
| 预期结果 | 依据 [SYS] §6.8：1 级赛事允许报名，`charged = min(money, 20) = 0`，`entryFee=charged`、`net=prize−charged`、`moneyDelta=net`，余额不为负；2/3 级赛事仍按 `insufficient_funds` 拦截 |
| 实际结果 | `sj_beginner` 与 `xc_beginner` 按钮均 `disabled`，原因「⚠ 金币不足（报名费 20）」，与 2/3 级赛事同样被拦截，无法报名。截图：`qa/e2e-shots/25-zero-money-compete-blocked.png` |
| 代码定位 | `src/ui/panels.ts:216`（训练面板 `else if (state.money < def.cost) reason = ...`）；`src/ui/panels.ts:287`（`eventBlockers` 对所有级别统一 `if (state.money < event.entryFee) reasons.push(...)`，未区分 `event.level > 1`） |
| 已有单测 | `tests/sim.test.ts:997`（零资金训练）、`:1221`（零资金 1 级赛事）、`:405`（零资金医疗）均通过；因此问题局限在 `src/ui/panels.ts` 展示/禁用逻辑 |
| 建议修复 | 训练卡片移除 `state.money < def.cost` 的禁用条件（改为提示“余额不足时按现有金币支付，本次可能免费”）；`eventBlockers` 中仅当 `event.level > 1 && state.money < event.entryFee` 时加入金币不足原因，1 级赛事在 `money < 20` 时保持可报名并提示“余额不足，报名费将扣除现有金币”；同步更新 `docs/QA_PLAN.md` 相关 UI 描述（本轮未改） |
| 关联 FAIL 用例 | `TRAIN-10`、`COMP-07`（本轮唯一 2 个 FAIL） |

### P2（打磨 / 文案 / 非阻塞体验）

#### P2-01　损坏存档回退时，“存档损坏已备份”Toast 被同时弹出的新手引导弹窗遮挡

- 复现步骤：向 `localStorage` 的 `windbell_ranch_save` 写入 `{bad json` 或 `{"version":99,"state":{}}`，刷新页面。
- 预期结果：玩家能看到“存档损坏/不兼容，已备份并开始新游戏”的提示。
- 实际结果：页面不白屏且确实回退新开局；Toast 文本存在且被写入 `#toast-stack`（`z-index: 30`），但首启新手引导 `#modal-root`（`z-index: 60`，带半透明遮罩）同时弹出，截图中无法看到损坏提示（`qa/e2e-shots/23-corrupt-save-recover.png`、`26-corrupt-version99-recover.png`）。玩家会以为只是普通新开局，未必知道旧档已损坏并已备份。
- 建议：损坏回退时延后到引导关闭后再弹 Toast，或提高 Toast 层级/在引导页顶部展示提示条，或文案放进引导标题；同时告知备份键位置。

#### P2-02　繁育成功横幅文案承诺“可以先给它取个名字”，但界面无改名功能

- 复现步骤：购买松风 → 繁育 → 确认产驹，查看新生幼驹横幅。
- 预期结果：文案与实际功能一致（要么提供改名入口，要么改为“可以好好照料它”）。
- 实际结果：横幅写“幼驹需要 14 天长大成年，现在可以先给它取个名字、好好照料它。”，但全项目未检索到改名/rename 功能（`src/` 无相关实现）。截图：`qa/e2e-shots/12-breed-born.png`。
- 建议：修改文案，或增加幼驹改名功能（[SYS] 未要求改名，本项属文案打磨）。

#### P2-03　刷毛 quality 公式与 [SYS] §2.4 存在偏差，“快捷刷毛 q=0.6”未实现

- 依据 [SYS] §2.4：UI 拖动小游戏应按 6 个区域覆盖率 `C`、有效度 `M`、节奏 `R` 计算 `q = clamp(0.30 + 0.45C + 0.15M + 0.10R, 0.25, 1.0)`；快捷刷毛按钮（不拖动）传 `q = 0.6`。
- 实际实现（`src/ui/groom.ts`）：使用 9 格网格（提示显示“覆盖 3/9”），`quality = clamp(0.55 + coverage*0.55 + feel*0.3, 0.5, 1.4)`；本次实测覆盖 3/9 时 `quality ×0.97`，按 [SYS] 6 区域折算约 0.78，存在数值口径差异。另「完成刷毛」按钮（`#groom-done` → `exitGroom(true)`）仅退出刷毛模式，不调用 `careAction('groom')`，即当前没有 q=0.6 的快捷刷毛入口（但清蹄/喂食等照料链路不受影响）。
- 影响：核心拖动刷毛体验正常（清洁度上升且 quality 生效，`CARE-03` PASS），但与规范公式及快捷兜底不一致；若策划/产品要求严格对齐 [SYS]，需统一公式或回写设计文档，并明确“完成刷毛”按钮语义。
- 证据：`qa/e2e-shots/07-groom-dragging.png`（进度“覆盖 3/9”）、`08-groom-settled.png`（结算 toast）、`qa/e2e-console.log` CARE-03 行。

#### P2-04　`dist/` 在验收期间被并发重建（流程记录，非产品缺陷）

- 17:15:58 观察到 `dist/` 三个产物文件被其他进程重建（此前 16:51 构建；`src` 最新修改仍为 16:33:45）。已在 17:25:09 重新执行 `npm run build` 并基于新产物完成最终 E2E，报告结论以 17:25 构建为准。若后续仍有代码变更，请重新构建后复跑验收脚本。

---

## 6. 与 PRODUCT_MVP / QA_PLAN 的偏差说明

| 项 | 文档口径 | 实际实现/验收结果 | 处理建议 |
|---|---|---|---|
| 零资金保底（AC-F7-07 / [SYS] §6.8） | 训练、医疗、1 级赛事在余额不足时允许执行并 `charged=min(money,cost)`；存在 UI 可走的恢复路径 | sim 层与单测通过；UI 训练面板与 1 级赛事报名被“金币不足”禁用（P1-01） | 按 P1-01 修复 UI 后复测 `TRAIN-10`、`COMP-07` |
| 开局/数值基准 | `QA_PLAN.md` v2.0 按 [SYS]：1200 币、仅晚霞、容量 3、松风 600、繁育 90/冷却 10 天/成年 14 天、每日训练 2（教练 3）、每马每日 1 场、员工 3 人、维护公式 | 本轮 E2E 实测全部一致（`BOOT-02/ECON-02/BREED-02/TRAIN-01/TRAIN-02/COMP-01/ECON-03/ECON-04/STAFF-01/TIME-04`） | 无需变更；`PRODUCT_MVP.md` §4.0 的旧兜底值（500/2 匹等）已被 [SYS] 覆盖，仅保留 AC 编号引用 |
| 繁育孕期（AC-F6-05 旧表述） | `PRODUCT_MVP` 提到“孕期 ≤7 天或即时产出，以 [SYS] 为准” | [SYS] 定为无孕期、确认即得幼驹 + 母马 10 天休养；实测符合 [SYS] | 按 [SYS] 验收；如需孕期属 P1 后续 |
| 图书馆条目数 | `DESIGN_CONTENT.md` 提到现有 8 条，另有 20 条科普扩展包待决定 | 实际 8 条全部开局可读（`LIB-01` PASS）；数据层预留 `unlockDay`/`unlockUpgrade` 但数据未使用 | 待产品/策划决定是否并入 20 条；如并入，复跑 LIB 解锁相关用例 |
| 刷毛 quality 公式 | [SYS] §2.4：6 区域权重公式 + 快捷按钮 q=0.6 | UI 为 9 格 + `0.55+0.55*coverage+0.3*feel`；无快捷刷毛按钮（P2-03） | 策划/前端对齐后同步 QA_PLAN 与测试断言 |
| 新手引导/目标卡 | 首屏可跳过/开始经营、目标 5 项、`guideSeen` 持久化 | 实测通过；重新开始后引导正常再次出现并可“开始经营”完成（`GUIDE-01/02`、`BOOT-06`） | 无 |
| 测试夹具 | QA_PLAN 要求尽量真实操作 | 医疗伤病与高额资金/新毛色 `coat` 使用内存夹具（已在 §3 开头披露），其余为真实点击/拖动/购买/刷新 | 不影响真实规则断言；如需 100% 纯游玩路径覆盖新毛色，需增加可购买马匹或开启繁育种子脚本 |
| QA 脚本新增 | 本轮授权写 `qa/**` | 新增 `qa/e2e.mjs`、`qa/e2e-console.log`、`qa/e2e-last-run.json`、`qa/e2e-shots/*.png`；未改 `qa/smoke.mjs`、`qa/README.md`、`src`、`docs/QA_PLAN.md` 等 | `qa/README.md` 如需登记 e2e 用法可由后续维护补充（本轮按指示仅写报告与 qa 脚本/截图） |

---

## 7. 结论（v1.0 历史记录；最终结论见 §8）

- **自动化健康度**：`npm test` 80/80 通过；`npm run build` 成功；`node qa/smoke.mjs` PASS 14 / FAIL 0（退出码 0）；`node qa/e2e.mjs` PASS 38 / FAIL 2（退出码 1，两个 FAIL 为同一 UI 集成缺陷 P1-01）。
- **核心主流程**：首屏/引导/布局、照料（喂食、真实拖动刷毛、清蹄、医疗）、时间推进与跨日结算（维护费、衰减、员工效果、余额非负）、训练（力量/勇气/耐力、每日 2 次与教练 3 次）、比赛（报名结算、奖金、每马每日 1 场）、繁育（无种马空状态→买松风 600→预览→确认扣 90→产驹→冷却 10 天/满栏拒绝且不扣费）、经营（扩建 3→5 扣 420、设施升级、雇佣 3 员工、图书馆 8 条）、存档（刷新保持、重新开始、非法 JSON/未知版本损坏兜底）均**实测通过**。
- **已知嫌疑点**：左下角存档文字与重新开始按钮**不重叠**（3 个分辨率实测 + 截图）；新毛色 palomino/buckskin/smoky_black **均使用真实 SVG**；毛色/坐骑切换正常。
- **缺陷统计**：**P0：0 项**；**P1：1 项**（P1-01：零资金保底 UI 未对齐，表现为 `TRAIN-10`、`COMP-07` 两条 FAIL，涉及 AC-F7-07）；**P2：3 项产品级**（P2-01 损坏提示被引导遮挡、P2-02 无改名功能但文案承诺改名、P2-03 刷毛 quality 公式与快捷刷毛偏差）+ 1 条流程记录（dist 并发重建）。
- **是否达到可交付标准**：**基本达到 M0 可交付标准（有条件）**——主循环和绝大多数 P0/P1 验收点实测通过，无崩溃/白屏/负余额/数据损坏等阻断问题；但若按 `PRODUCT_MVP` 将 **AC-F7-07（零资金不软锁恢复路径）** 作为硬性验收门禁，则当前 UI 层尚未完全达标（P1-01）。建议本轮内按 P1-01 修改 `src/ui/panels.ts` 的两处禁用逻辑（改动很小），随后重跑 `npm run build && node qa/e2e.mjs` 预期达到 40/40 PASS；P2 项可按时间排期打磨。

---

## 8. v1.1 终验（P1-01 / P2-01~03 修复复验）

> 背景：Lead 已接手修复 v1.0 报告中的全部 P1/P2（`src/ui/panels.ts` 18:32、`index.html` 18:32、`src/ui/groom.ts` 18:33、`src/ui/app.ts` 18:37、`src/style.css` 18:37；本 worker 未改 `src/`，仅扩展 `qa/e2e.mjs` 并更新本报告）。

### 8.1 终验环境与时间线（2026-12-23 CST）

| 时间 | 事件 |
|---|---|
| 18:32–18:37 | Lead 完成 P1/P2 修复：`panels.ts`、`index.html`、`groom.ts`、`app.ts`、`style.css` 更新；`src` 最新 mtime 18:37 |
| 18:54:40 | `npm test` 重跑：80/80 passed，exit 0 |
| 18:54:47 | `npm run build` 重跑：成功（44 modules；`index.html` 8.92 kB、`index-DMlyZ1xk.css` 47.75 kB、`index-CTJcsmov.js` 158.20 kB；356ms），exit 0 |
| 18:54:55 | `node qa/smoke.mjs`：PASS 14 / FAIL 0 / SKIP 0 / WARN 0，exit 0 |
| 18:59:13–19:00:23 | `node qa/e2e.mjs`（基于 18:54 最新构建产物 + 无头 Chrome 159）：**PASS 42 / FAIL 0 / 总计 42**，exit 0；验证期间 `src` 无变更 |

> 环境：Node v22.13.0；Google Chrome 159.0.8154.108（`--headless=new` + CDP）；预览服务 `vite preview`；视口 1440×900（布局专项 1280×800 / 1920×1080）。

### 8.2 终验命令输出摘要

| 命令 | 结果 | 关键输出 |
|---|---|---|
| `npm test` | **PASS**（exit 0） | `tests/sim.test.ts (80 tests)` 全部通过，114ms |
| `npm run build` | **PASS**（exit 0） | `tsc --noEmit && vite build`；44 modules transformed；8.92 kB / 47.75 kB / 158.20 kB，356ms |
| `node qa/smoke.mjs` | **PASS**（exit 0） | 关键文件 4 项、素材引用 18 项（静态 12 + 动态 6）、`dist/index.html` 9.5 KB、本地资源 13 项；汇总 PASS 14 · FAIL 0 · SKIP 0 · WARN 0 |
| `node qa/e2e.mjs` | **PASS**（exit 0） | **PASS 42 · FAIL 0 · 总计 42**；累计请求 225（含重复），外部请求 0，HTTP ≥400 为 0，console error 0，console warning 0，未捕获异常 0 |

### 8.3 原 P1/P2 缺陷复验结果

| 原缺陷 | 状态 | 复验证据（v1.1 实测） | 证据截图/日志 |
|---|---|---|---|
| **P1-01** 零资金保底 UI（训练/1 级赛事被禁用） | ✅ **已修复** | **TRAIN-10 PASS**：金币 0 时训练面板三项按钮可点击，卡片显示「金币不足 9：按零资金保底规则仍可训练，本次只扣现有 0 金币。」；实测勇气训练成功 `courage 34→38.6`、金币保持 0。**COMP-07 PASS**：金币 0 时 `sj_beginner`/`xc_beginner` 可报名且卡片显示「金币不足：入门赛享受零资金保底，报名费只扣现有 0 金币，余额不会为负」；确认弹窗说明按现有 0 金币扣款、按钮「确认报名（0 金币）」；2/3 级赛事仍禁用；`xc_beginner` 结算名次 2、奖金 60，余额 0→60。**REV-01 PASS（零资金医疗）**：金币 0 + 擦伤时医疗按钮可点击（title「医疗：处理擦伤」），擦伤治愈、health 89.4→97.4（医疗 +6 + 兽医 +2）、mood 75.8→79.8、余额保持 0。 | `29-zero-money-train-allowed.png`、`30-zero-money-compete-allowed.png`、`27-zero-money-medical.png`；`qa/e2e-console.log` TRAIN-10/COMP-07/REV-01 |
| **P2-01** 损坏存档提示被引导弹窗遮挡 | ✅ **已修复** | **SAVE-05 PASS**：非法 JSON 刷新后引导同时打开；Toast 文本含“损坏/备份”，`#toast-stack` z-index=**80** > `#modal-root` z-index=**60**，Toast rect 460×58 完全在视口内，`opacity>0.5 / visibility=visible / display≠none / 无 out 类`。**SAVE-06 PASS**：`version:99` 同样在引导打开时可见（“存档版本不兼容（需要 v1），已保留备份并开始新游戏。”），z-index 80>60。截图目视确认 Toast 浮于引导之上可见。 | `23-corrupt-save-recover.png`、`26-corrupt-version99-recover.png`（v1.1 已更新，Toast 可见） |
| **P2-02** 繁育横幅“取名”文案与功能不符 | ✅ **已修复** | **BREED-02 PASS**：新生幼驹横幅不再包含“取个名字”，改为“幼驹需要 14 天长大成年，现在可以好好照料它，陪它一起长大。”；其余产驹字段/扣费/冷却断言全部通过。 | `12-breed-born.png`（v1.1 已更新） |
| **P2-03** 刷毛 quality 公式与快捷刷毛/取消 | ✅ **已修复** | **CARE-03 PASS**：真实鼠标拖动 5916ms，进度显示「覆盖 3/6 · 可以松手啦」，松手前 tip「预计质量 ×0.72」与结算 toast「质量 ×0.72」一致；清洁 58.4→81.3（Δ22.9 ≈ 32×0.72=23.0）；按 6 区域制（x/6）与 `0.25..1.0` 范围校验通过。**REV-02 PASS**：刷毛条含「取消」「快捷刷毛」按钮；点“取消”后马匹状态 JSON 与金钱完全不变、不结算；不拖动直接点“快捷刷毛”后清洁 72.6→91.8（**+19.2 = 32×0.6**）、mood +3.6（= 6×0.6）、toast 显示「快捷刷毛 · 质量 ×0.60」、金币保持 0，且不出现拖动覆盖度文案。 | `07-groom-dragging.png`、`08-groom-settled.png`、`28-quick-groom-settled.png`；`qa/e2e-console.log` CARE-03/REV-02 |

### 8.4 本轮 E2E 脚本新增/修改的断言（`qa/e2e.mjs`，40 → 42 项）

- 更新 `CARE-03`：断言进度为“覆盖 x/6”、松手前预计质量与结算 quality 一致、quality ∈ `[0.25, 1.0]`、清洁/心情增量与 32×q / 6×q 吻合。
- 更新 `BREED-02`：断言繁育横幅已移除“取个名字”，包含“好好照料/陪它一起长大”。
- 收紧 `TRAIN-10`：断言金币 0 时训练按钮可用、卡片含“零资金保底/只扣现有”提示、训练成功且 `moneyDelta=0`。
- 收紧 `COMP-07`：断言金币 0 时 1 级赛事可用且显示保底提示、2/3 级仍禁用、确认弹窗/按钮显示 0 金币、赛后余额 = 奖金（entryFee=0）。
- 新增 `REV-01`：零资金医疗可点击、扣 0、擦伤治愈、health（含兽医 +2）/ mood 变化正确、余额不为负。
- 新增 `REV-02`：刷毛“取消”不结算；“快捷刷毛”（不拖动）按 q=0.6 精确结算（清洁 +19.2、心情 +3.6），toast 显示 `质量 ×0.60`。
- 更新 `SAVE-05` / `SAVE-06`：断言损坏回退/版本不兼容时引导弹窗打开的同时 Toast 满足 z-index 80 > 60、有可见尺寸且在视口内、opacity/visibility/display 正常。

> v1.0 的 40 项断言仍全部保留并通过；上述新增/收紧后终验 42/42 PASS。测试夹具与 v1.0 §3 开头披露一致（医疗伤病注入、第二阶段 `money=3000`、`buckskin/smoky_black` coat 字段切换）；零资金测试通过夹具将 `money` 置为 0/3。

### 8.5 遗留风险与新观察（非阻塞）

1. **新 P2-04（低，文案）：非法 JSON 损坏 Toast 拼接了英文原生错误。** SAVE-05 中 Toast 实际文本为 `Expected property name or '}' in JSON at position 1 (line 1 column 2) 已把损坏存档备份到备份键，并开始新游戏。`——原因是 `loadSave` 的 `JSON.parse(raw)` 直接抛出原生 SyntaxError 并拼接其 `message`。功能、备份与可见性均正常；但与“全中文提示/无未翻译英文”相左。建议在 `src/ui/save.ts` 捕获 `SyntaxError` 时使用固定中文文案（如“存档数据损坏：无法解析存档内容。”）。本次未将其列为 FAIL（不影响 P2-01 修复目标）。
2. **观察（低，文案）：零资金 1 级赛事报名按钮仍显示名义费用 `报名（20 金币）`**（卡片提示与确认弹窗/确认按钮已明确“只扣现有 0 金币/确认报名（0 金币）”，实际扣费为 0）。不影响功能与余额；如需可统一按钮文案为“报名（按现有余额）”。
3. **测试夹具依赖（沿用 v1.0）**：零资金/医疗/高额升级/新毛色渲染仍依赖少量内存状态夹具；核心业务动作全部由真实鼠标事件驱动。
4. **自动化入口依赖 `window.__windbell`**（`src/main.ts` 暴露的调试句柄）读取 `state/meta/scene`；若后续移除该句柄，需要改为通过 `localStorage` 存档与 DOM 文本断言（业务操作仍走 UI 事件）。
5. **历史截图说明**：`24-zero-money-train-blocked.png`、`25-zero-money-compete-blocked.png` 为 v1.0 修复前证据，已保留；v1.1 修复后证据为 `29-zero-money-train-allowed.png`、`30-zero-money-compete-allowed.png`、`27-zero-money-medical.png`。
6. **并发构建**：v1.0 阶段 17:15:58 的 dist 并发重建已记录在 §1.2；v1.1 终验前已重新构建（18:54）并基于新产物验证，验证期间未观察到 `src` 变更。

### 8.7 收尾修复（Lead，终验后追加，2026-12-23 19:25）

- **P2-04 已关闭**：`src/ui/save.ts` 在 `SyntaxError` 时改用固定中文文案。复验 SAVE-05 Toast 为「存档数据损坏：无法解析存档内容。 已把损坏存档备份到备份键（windbell_ranch_save_backup），并开始新游戏。」，SAVE-06 仍正常。
- **按钮文案观察已关闭**：零资金 1 级赛事卡片与按钮改为「已达标，可以报名（保底扣 0 金币）」「报名（按现有 0 金币）」，确认弹窗仍为「确认报名（0 金币）」。
- **收尾复跑（19:25）**：`npm test` 80/80；`npm run build` 成功；`node qa/smoke.mjs` PASS 14 / FAIL 0；`node qa/e2e.mjs` **PASS 42 / FAIL 0（exit 0）**；`dist` 与 `release/bilibili-toy/windbell-ranch-toy-1.0.0.zip` 已按最终构建重建。

### 8.6 v1.1 最终结论

- **缺陷状态**：P0 = **0 项**（无新增）；P1 = **0 项未关闭**（原 P1-01 已修复并复验通过）；原 P2-01/02/03 全部修复并复验通过；新增 1 条 **P2-04 非阻塞文案观察**（英文 JSON 解析错误拼接）与 1 条按钮文案观察（名义报名费展示）。
- **最终自动化结果**：`npm test` **80/80 PASS**；`npm run build` **成功**；`node qa/smoke.mjs` **PASS 14 / FAIL 0**；`node qa/e2e.mjs` **PASS 42 / FAIL 0（exit 0）**；全程 0 console error/warning、0 HTTP 错误、0 外链请求、0 异常。
- **最终可交付结论**：**通过，达到 M0 垂直切片可交付标准。** 核心闭环、照料/刷毛/训练/比赛/繁育/经营/图书馆/存档、零资金保底恢复路径（训练/医疗/1 级赛事）、损坏存档兜底与可见提示均经独立真实验收确认；遗留仅 P2 级文案/展示类观察，不阻塞交付，可并入后续打磨。

---

## 附录：复跑方式与产物索引

```bash
cd D:/Code/game-feed-hourse
npm test
npm run build
node qa/smoke.mjs
node qa/e2e.mjs      # 自动启动 vite preview + 无头 Chrome；退出码 0=全 PASS，1=有 FAIL
```

- E2E 脚本：`qa/e2e.mjs`（零依赖；Chrome 路径可用环境变量 `CHROME_PATH` 覆盖）
- 结构化结果：`qa/e2e-last-run.json`（含每个用例状态、详情、时间戳、网络/Console 统计）
- 控制台日志：`qa/e2e-console.log`
- 截图目录：`qa/e2e-shots/`
  - `01-home-start.png` / `02-guide.png` / `03-home-after-guide.png` / `04-home-1280.png` / `05-home-1920.png`
  - `06-day-summary.png` / `07-groom-dragging.png` / `08-groom-settled.png`
  - `09-competition-result.png` / `09b-breed-empty.png` / `10-shop-market.png` / `11-breed-preview.png` / `12-breed-born.png` / `13-shop-upgrades.png` / `14-library.png`
  - `15-after-reload.png` / `16-restarted-guide.png` / `17-shop-upgrades-phase2.png` / `18-day-summary-staff.png`
  - `19-palomino.png` / `20-buckskin.png` / `21-smoky-black.png`
  - `22-day-summary-low-money.png` / `23-corrupt-save-recover.png` / `24-zero-money-train-blocked.png`（v1.0 历史）/ `25-zero-money-compete-blocked.png`（v1.0 历史）/ `26-corrupt-version99-recover.png`
  - **v1.1 新增/更新**：`27-zero-money-medical.png` / `28-quick-groom-settled.png` / `29-zero-money-train-allowed.png` / `30-zero-money-compete-allowed.png`；`23`、`26`、`12`、`07`、`08` 已在终验中刷新

> 备注：`qa/screenshots/` 为其他成员此前产出的截图目录，本轮未修改；本轮 E2E 截图统一输出在 `qa/e2e-shots/`。v1.1 终验日志见 `qa/e2e-console.log` 与 `qa/e2e-last-run.json`（42 项结果）。
