# 《风铃马场 Windbell Ranch》场景背景与 UI 资源清单（M0）

> 所有者：美术（worker） · 范围：`public/assets/art/bg/**`、`public/assets/art/ui/**`、本文件
> 风格：原创手绘绘本 / 软 / 暖 / 毛茸茸 / 低饱和暖色 / 铅笔墨线抖动轮廓 / 圆润造型
> 全部素材为手写 SVG 矢量（无外链图片、无外链字体、无脚本、无位图嵌入），可离线运行。

---

## 1. 背景（`public/assets/art/bg/`）

所有背景统一 `viewBox="0 0 1280 720"`（16:9），透明背景不适用（整幅铺满），单文件均 **< 120 KB**。

| 文件 | 大小 | 画面 | 推荐使用场景 | 中央留白 / 角色落位 |
|---|---:|---|---|---|
| `stable_yard.svg` | 114,968 B (112.3 KB) | 破旧歪斜的木屋（瓦片屋顶、苔藓、烟囱炊烟、暖光窗、门边风铃）、木栅栏与中央土场、干草垛、水桶、右侧大树、远山与云 | **主场景**：马厩日常、喂食/刷毛/清蹄/医疗、马匹列表与状态主界面；也可作商店/图鉴/繁育弹窗底图 | 中央土场约 x 300–980、y 490–660；建议马匹脚底基线 y≈625，角色中心 x≈640 |
| `pasture.svg` | 108,928 B (106.4 KB) | 开阔牧场：低地平线大天空、远山雪顶、横贯木栅栏（中央门柱）、左侧孤立大橡树、树桩与蘑菇、野花草地 | **力量训练 / 放牧 / 户外日常**；也可作繁育、图鉴等轻量界面底图 | 草地开阔区约 x 380–900、y 470–700；建议马匹脚底基线 y≈640 |
| `forest_trail.svg` | 116,170 B (113.4 KB) | 森林小径：两侧高树干框景、顶部层叠树冠、蜿蜒泥土小路通向远处暖光、蕨类、蘑菇、萤火虫、斜射光柱 | **勇气 / 耐力训练（林间越野跑）**、探索事件、越野赛场景 | 泥土小路及两侧空地约 x 430–880、y 500–700；建议马匹脚底基线 y≈625 |
| `beach_trail.svg` | 48,739 B (47.6 KB) | 海边：暖阳、海鸥、远岬、层叠海面、白帆船、浪花与湿沙、左右沙丘与海滩草、木桩绳栏、路牌、浮木、贝壳海星、水桶与小铲 | **海滩小径 / 休闲放牧 / 郊游事件 / 越野赛（海滩段）**，也可做繁育幼驹展示的轻松背景 | 中部沙滩约 x 360–900、y 470–700；建议马匹脚底基线 y≈630 |
| `competition_jump.svg` | 69,467 B (67.8 KB) | 障碍赛场地：三角彩旗、远山、奶油色围栏、条纹赛事帐篷、裁判小屋、沙地竞技场；左侧**轮胎障碍**、右侧**木板障碍（含花箱）** | **障碍赛比赛场景**、比赛结算/成绩展示、赛事入口 | 两侧障碍之间约 x 380–900、y 480–700 为干净沙地；建议马匹脚底基线 y≈635，跳跃动作可横向移动 |

### 1.1 场景 ↔ 背景 配对建议

| 游戏场景 / 功能 | 首选背景 | 备选 / 说明 |
|---|---|---|
| 主界面（马厩/牧场） | `stable_yard.svg` | 视觉信息最丰富，小屋+风铃点题；配合 HUD 面板放左上/右上，避免遮挡中央土场 |
| 喂食、刷毛、清蹄、医疗 | `stable_yard.svg` | 土场颜色 `#DCC59C`–`#E6D2AB`，马匹（暖棕/奶油/栗色）轮廓对比清楚 |
| 力量训练（跑步/草地训练） | `pasture.svg` | 草地明亮，适合展示力量数值提升；栅栏线在角色身后不抢主体 |
| 勇气 / 耐力训练（越野跑） | `forest_trail.svg` | 林间小路引导视线；较暗的四周让中央小路成为舞台，HUD 需要不透明纸底面板 |
| 海滩小径 / 休闲 | `beach_trail.svg` | 低信息密度、最轻快；适合作为休闲互动与幼驹成长展示 |
| 障碍赛（场地障碍） | `competition_jump.svg` | 轮胎/木栏分别位于左右，中央留空给马匹与起跳动画 |
| 越野赛 | `forest_trail.svg` 为主，`beach_trail.svg` 为辅 | 可在赛程切换时做交叉淡入；`competition_jump.svg` 作终点/颁奖底图 |
| 繁育 / 图鉴 / 商店 / 员工 | `stable_yard.svg`（默认）或 `pasture.svg` | 这些界面主要由 `panel_frame.svg` 面板承载；背景可加 0.25–0.35 暖色压暗遮罩 `rgba(59,47,42,.28)` 提升可读性 |

### 1.2 背景使用建议

- 运行时以 `<img>`、CSS `background-image` 或 Canvas `drawImage` 加载，例如：
  ```css
  .scene-bg {
    background: url("/assets/art/bg/stable_yard.svg") center / cover no-repeat;
  }
  ```
- 画布按 1280×720 等比缩放（`cover`）；所有关键内容位于画面内，无需裁切即可完整显示。
- 每张背景的中央角色区域都已**降低细节密度、去除高对比线条**，可直接叠放 `horse/**` 的马匹/幼驹 SVG 与 Canvas 互动元素（水花、刷子、爱心特效等）。
- 背景中不烘焙任何文字与 UI；木屋上的风铃是「风铃马场」的视觉记忆点，不是可交互对象。
- 由于背景内含柔和纸纹 `<pattern id="grain">`，建议通过 `<img>` / CSS / Canvas 加载（独立文档），避免在同一 DOM 内多个 inline SVG 的 `id`（如 `sky`、`grain`、`sunGlow`）冲突。

---

## 2. UI 素材（`public/assets/art/ui/`）

全部为透明背景、圆角手绘风、无需外链资源；描边统一为墨色 `#3B2F2A`（2.4–4.5 px，随尺寸设计），圆头圆角连接。

### 2.1 面板与按钮

| 文件 | 大小 | viewBox | 用途与使用建议 |
|---|---:|---|---|
| `panel_frame.svg` | 2,823 B | `0 0 256 256` | **通用面板框（可拉伸）**：外层木框 + 内层奶油纸面 + 四角木钉。采用 CSS 9-slice：`border-image-slice: 48 fill`，四角 48 单位固定，边与中心纯色可任意拉伸。建议显示 `border-width: 20–32px`（如 24px）。纸面中心保持纯净，可放任意 HUD 内容。 |
| `button_wood.svg` | 1,613 B | `0 0 240 80` | **主要按钮（木牌）**：木纹、高光、铆钉与底部阴影；宽度建议 3:1 等比（如 180×60、210×70、240×80），也可横向微拉至约 3.4:1。文字建议用墨色 `#3B2F2A` 或暖白 `#FFF7E8`。 |
| `button_cream.svg` | 1,701 B | `0 0 240 80` | **次要按钮 / 轻量按钮（奶油纸片）**：缝线虚线边 + 两端小叶子装饰；尺寸同木按钮，适合「取消/返回/稍后」等次级操作。文字建议用墨色 `#3B2F2A`。 |

**9-slice 参考写法：**

```css
.wb-panel {
  border: 24px solid transparent;
  border-image: url("/assets/art/ui/panel_frame.svg") 48 fill stretch;
  background: transparent;
  color: #4a3a2c;
}
```

> 说明：`panel_frame.svg` 的四角装饰与木纹均限制在 48 单位切片区以内；边部与中心为均匀平涂/细线，因此可拉伸不变形。
> 两个按钮均自带 4–6 px 底部阴影，四周保留 6 px 透明安全边，直接作为 `button` 背景不会裁切描边；悬停/按下可用 CSS `transform: translateY(1px)` 或 `filter: brightness(.97)`。

### 2.2 功能图标（11 个，`viewBox="0 0 64 64"`，透明背景）

| 文件 | 大小 | 图形 | 用途与建议 |
|---|---:|---|---|
| `icon_feed.svg` | 1,923 B | 红苹果 + 麦穗/干草 | 喂食按钮、饲料/商店条目 |
| `icon_groom.svg` | 2,198 B | 木背马刷 | 刷毛按钮、清洁互动 |
| `icon_hoof.svg` | 1,275 B | 木柄弯头蹄钩 | 清蹄按钮、蹄部护理 |
| `icon_medical.svg` | 1,271 B | 带十字的医药箱 | 医疗/治疗按钮、伤病提示 |
| `icon_train.svg` | 1,281 B | 哑铃 | 训练入口（力量/勇气/耐力通用） |
| `icon_compete.svg` | 1,946 B | 金星奖杯 + 砖红丝带 | 比赛入口、赛事/荣誉 |
| `icon_breed.svg` | 1,416 B | 大玫瑰心 + 小金心 + 星光 | 繁育入口、繁育实验室 |
| `icon_shop.svg` | 2,179 B | 条纹雨棚小摊 + 苹果/面包 | 商店、市场、购买入口 |
| `icon_staff.svg` | 1,606 B | 草帽马场员工头像 | 员工/雇佣入口、员工卡片 |
| `icon_library.svg` | 1,478 B | 摊开的书 + 书签带 | 图鉴、档案、记录 |
| `icon_coin.svg` | 1,290 B | 带马蹄铁徽记的金币 | 金钱数值、价格标签、结算 |

**使用建议：** 按钮/列表中显示 **28–40 px**（最小 24 px；线条与色块为此尺寸设计）。保持 `1:1` 比例，使用 `object-fit: contain`；不要叠加高饱和滤镜。图标透明区域较大（约 5–8 px 安全边），与文字并排时建议 `gap: 6–8px`。

### 2.3 状态图标（7 个，`viewBox="0 0 64 64"`，圆形粉彩徽章）

统一结构：圆形暖色徽章（墨线外圈 + 内浅色细环 + 左上高光 + 底部柔影）+ 中心符号，适合放在 HUD 状态条、马匹卡片和详情面板中。

| 文件 | 大小 | 徽章底色 | 图形 | 对应属性 |
|---|---:|---|---|---|
| `stat_health.svg` | 1,102 B | 玫瑰粉 `#F5D3C8` | 砖红爱心 + 奶油脉搏线 | `health` 健康 |
| `stat_clean.svg` | 1,448 B | 浅湖蓝 `#D8EBEE` | 一组透明泡泡 + 闪光 | `cleanliness` 清洁 |
| `stat_hoof.svg` | 1,409 B | 燕麦棕 `#EFE0C6` | 金色马蹄铁 + 蹄钉孔 | `hoof` 蹄部 |
| `stat_mood.svg` | 1,364 B | 暖鹅黄 `#F8EAB9` | 闭眼微笑脸 + 腮红 | `mood` 心情 |
| `stat_muscle.svg` | 1,880 B | 蜜桃 `#F2D8C4` | 弯举手臂 + 力量火花 | `muscle / strength` 力量 |
| `stat_courage.svg` | 1,513 B | 鼠尾草绿 `#DCE7C8` | 盾牌 + 金色五角星 | `courage` 勇气 |
| `stat_stamina.svg` | 1,211 B | 淡薰衣草 `#E3DDEC` | 金黄色闪电 + 风线 | `stamina` 耐力 |

**使用建议：** HUD 状态 chips / 进度条左侧用 **28–36 px**（最小 24 px）；与数值条搭配时保持基线居中。属性偏低时可选做 `filter: grayscale(.35) opacity(.85)` 的弱化处理（不要改 SVG 内部颜色）。

---

## 3. 设计参数（供前端/后续美术统一）

### 3.1 色板

| 名称 | 色值 | 典型用途 |
|---|---|---|
| 纸底 / 纸面 | `#F6EDDB` / `#FBF4E4` | 面板、按钮、云朵、书页 |
| 墨线 | `#3B2F2A` | 全部轮廓线 |
| 草绿 / 浅草 | `#8FBF6A` / `#A6CE80` | 草地、叶片、衣服 |
| 深草 | `#6E9E4E` / `#638F52` | 树冠暗部、草丛 |
| 木棕 / 浅木 | `#6B4A2F` / `#B68B5E`（高光 `#DDB98E`） | 木框、栅栏、树干、按钮 |
| 天蓝 | `#BFE0E8` / `#9DCCD3` | 天空、海水、泡泡 |
| 暖黄 | `#F2C94C` / `#F7D88F` | 奖杯、金币、太阳、灯光、麦穗 |
| 砖红 | `#C4705A` / `#CC8370` | 屋顶、果实、丝带、警示 |
| 奶油白 | `#FFF8EA` / `#F6ECD8` | 云、围栏、斑纹 |
| 辅助 | 沙地 `#E6CEA2` / 泥土 `#D9C196` / 海沙 `#EAD7AE` / 淡紫 `#E3DDEC` | 地面与状态徽章 |

### 3.2 线条与质感

- 轮廓：`#3B2F2A`，圆头圆角（根节点已设 `stroke-linecap="round" stroke-linejoin="round"` 继承），背景主轮廓 2.6–3.2，小物件 1.8–2.2，UI 图标 2.6–3.4。
- 手绘抖动：所有长线/山脊/栅栏/云边使用固定随机种子生成的轻微摆动平滑曲线（非机械直线）。
- 纸纹：背景内嵌 120×120 的 `<pattern id="grain">`（细点与短纤维），以整体 0.6 透明度叠加，不依赖外部纹理。
- 阴影：采用低透明度暖棕/深绿软斑块与偏移投影，不使用高饱和/霓虹渐变或发光特效；仅太阳光晕与森林中心光使用低透明度径向渐变。
- 每个 SVG 根节点带 `role="img"` 与中文 `aria-label`（说明画面内容），便于无障碍与调试。

---

## 4. 校验记录

校验命令（在项目根目录 `D:/Code/game-feed-hourse` 执行）：

```bash
python - <<'EOF'
import os, glob, xml.etree.ElementTree as ET
for p in sorted(glob.glob("public/assets/art/bg/*.svg") + glob.glob("public/assets/art/ui/*.svg")):
    root = ET.parse(p).getroot()
    txt = open(p, encoding="utf-8").read()
    bad = [k for k in ["<image","<text","<script","foreignObject","font-family","@font-face","href="] if k in txt]
    ext = [m for m in ["http://","https://","//"] if m in txt.replace("http://www.w3.org/2000/svg","")]
    print(p, os.path.getsize(p), root.attrib.get("viewBox"), "OK" if not bad and not ext else (bad, ext))
EOF
```

结果（26 个 SVG）：

- **XML 解析：26/26 通过**（`xml.etree.ElementTree` 无异常），根元素均为 `svg`。
- **viewBox 检查**：5 个背景 = `0 0 1280 720`；2 个按钮 = `0 0 240 80`；`panel_frame.svg` = `0 0 256 256`；18 个图标/状态图标 = `0 0 64 64`。
- **外链/依赖检查**：全部 `bad=[]`、`ext=[]` — 无 `<image>`、`<text>`、`<script>`、`foreignObject`、`href`、`@font-face`、`font-family`，除 SVG 命名空间 `http://www.w3.org/2000/svg` 外无任何 URL。
- **体积检查**：全部背景单文件 < 120 KB（最大 `forest_trail.svg` 116,170 B；`stable_yard.svg` 114,968 B）；全部 UI 单个 ≤ 2,823 B。
- **视觉抽查**：使用本机 Chrome headless 将 5 张背景按 1280×720 渲染为 PNG 逐张检查构图、中央留白与文字无乱码；UI 制作了 1280 宽联络表检查 96 px、30 px 及 9-slice 拉伸效果，图形均可辨认、无裁切。

---

## 5. 交付清单汇总

- 背景 5 个：`bg/stable_yard.svg`、`bg/pasture.svg`、`bg/forest_trail.svg`、`bg/beach_trail.svg`、`bg/competition_jump.svg`
- 面板/按钮 3 个：`ui/panel_frame.svg`、`ui/button_wood.svg`、`ui/button_cream.svg`
- 功能图标 11 个：`ui/icon_feed.svg`、`icon_groom.svg`、`icon_hoof.svg`、`icon_medical.svg`、`icon_train.svg`、`icon_compete.svg`、`icon_breed.svg`、`icon_shop.svg`、`icon_staff.svg`、`icon_library.svg`、`icon_coin.svg`
- 状态图标 7 个：`ui/stat_health.svg`、`stat_clean.svg`、`stat_hoof.svg`、`stat_mood.svg`、`stat_muscle.svg`、`stat_courage.svg`、`stat_stamina.svg`
- 说明文档：`docs/ASSETS_UI.md`（本文件）

### 未决 / 协作提示

1. **马匹素材不在本包内**：`public/assets/art/horse/**` 由 worker-2 负责；背景中央留白按「马匹主体约占 240–320 px 高、脚底基线 y≈620–640、中心 x≈640」预留。若最终马匹素材比例差异较大，可调整 Canvas 中的落位而无需改背景。
2. **背景不含文字**：所有按钮/面板/属性名称由前端 DOM 叠加，避免字体依赖；背景中的路牌、招牌、旗帜均为无字图形。
3. **文件体积接近阈值**：`forest_trail.svg`（113.4 KB）与 `stable_yard.svg`（112.3 KB）最接近 120 KB 上限但仍达标；后续若需增加元素，建议先精简重复草丛/纸纹或拆分为独立叠加层。
4. **9-slice 面板**：若实际 CSS 采用 `border-image-width` 而非 `border-width`，建议显示宽度 20–28 px 并保持 `fill` 关键字；已按切片区 48 单位验证无接缝。
5. 未改动任何代码、`horse/` 目录或其他同事文件。
