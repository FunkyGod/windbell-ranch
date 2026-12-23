# 《风铃马场 Windbell Ranch》美术规范 · 马匹篇 (ART_STYLE)

> 适用范围：`public/assets/art/horse/**` 下全部马匹 / 幼驹 SVG 素材，以及后续新增毛色、姿态时的绘制约定。
> 负责人：美术 (worker-2)。其他目录（背景 / UI / 代码）规范见 `docs/ASSETS_UI.md` 与 `docs/TEAM_BRIEF.md`。
> 全部素材为原创手绘风格矢量图，不照抄任何现有游戏的角色、构图或界面。

---

## 1. 气质与关键词

**手绘绘本 · 软 · 暖 · 毛茸茸 · 低饱和暖色 · 铅笔/墨线手绘抖动线条 · 圆润造型。**

- 造型：圆润厚实的绘本小马（偏矮壮、胸腹饱满、脖子有肉感），不是写实赛马，也不是几何拼贴。
- 线条：深暖墨线 `#3B2F2A`，粗细有层次（外轮廓最粗、内部结构线更细更淡），圆头圆角；所有曲线都带一点呼吸感的不对称，避免机械对称。
- 上色：平涂为主 + 2~3 层赛璐璐式软明暗（腹部阴影、背脊高光、四肢暗面），不使用渐变光效、发光、描边光晕或像素化。
- 毛发：鬃毛、尾巴、额发用"一绺一绺"的圆润发束叠加表现，深色墨线勾边 + 浅色发丝高光；蹄后可有小毛簇感（用腿型收口与腮毛体现）。
- 表情：温和、亲人。大而亮的眼睛（墨色眼仁 + 暖白高光 + 上眼睑线 + 淡眉线），圆鼻头、小鼻孔、轻微上扬的嘴角。
- 每匹马都有"可读的五官与结构"：两只耳朵（近耳 + 远耳）、额发、鬃毛、尾巴、四条腿、四只蹄（近侧亮、远侧暗）、眼睛、鼻孔、嘴、脸颊线与肩/髋结构线。

---

## 2. 色板

### 2.1 主题色板（全项目共用）

| 名称 | Hex | 在马匹素材中的用法 |
|---|---|---|
| 纸底 | `#F6EDDB` | 背景纸色；蹄部高光、鞍垫滚边、眼白/高光提亮可借用 |
| 草绿 | `#8FBF6A` | `horse_eat.svg` 嘴边草叶 |
| 深草 | `#6E9E4E` | `horse_eat.svg` 草叶暗部 |
| 木棕 | `#6B4A2F` | 笼头、缰绳、马鞍皮革、口衔/马镫深色 |
| 浅木 | `#B68B5E` | 皮革高光、鞍具提亮 |
| 天蓝 | `#BFE0E8` | 保留给场景/天空，马匹素材内不使用 |
| 暖黄 | `#F2C94C` | 鞍垫饰带、金属口衔环、马镫 |
| 砖红 | `#C4705A` | 鞍垫主色 |
| 墨线 | `#3B2F2A` | 全部轮廓线与五官线 |

### 2.2 中性色

| 名称 | Hex | 用法 |
|---|---|---|
| 白斑白 | `#FBF3E2` | 流星、星斑、白袜、花斑块、白尾（暖白，不用纯白） |
| 白斑暗部 | `#EADDC6` | 白袜/白斑暗面、白尾内层 |
| 耳内粉 | `#D9A18F` | 近耳内耳廓 |
| 口鼻粉 | `#E3B5A2` | 口鼻下唇暖粉叠加（低透明度） |
| 蹄色默认 | `#4A382E` | 深色蹄（浅色毛色可换暖棕蹄） |
| 眼睛高光 | `#FFF8EC` | 眼仁高光点、鬃毛极浅高光 |

### 2.3 毛色配色表（成年）

`base` 躯干主色 / `shade` 阴影与远侧腿 / `light` 背脊高光 / `mane` 鬃毛尾 / `maneLight` 发丝高光 / `muzzle` 口鼻 / `hoof` 蹄。
带 ★ 的是与 `src/data/coats.ts`（`COATS`）保持一致、便于数据层直接对齐的毛色。

| 文件 | 毛色 | base | shade | light | mane / tail | maneLight | muzzle | hoof | 白斑与标记 |
|---|---|---|---|---|---|---|---|---|---|
| `horse_bay.svg` | 枣红 / 骝色 | `#A8683F` | `#8A5132` | `#C88A5F` | `#43312A` | `#755A49` | `#8A6552` | `#4A382E` | 流星 + 近前白袜 + 后蹄冠白 |
| `horse_chestnut.svg` | 栗色 | `#C48455` | `#A2643C` | `#DDA173` | `#9A5730` | `#C68557` | `#A97C66` | `#5A4234` | 细流星 + 近前/近后白袜 |
| `horse_black.svg` | 墨黑 | `#4A403B` | `#332A26` | `#70625A` | `#2A2320` | `#554842` | `#5C4B43` | `#2B2320` | 星斑 + 后蹄冠白 |
| `horse_grey.svg` | 青灰 | `#B7B8B0` | `#92948C` | `#DADAD0` | `#6C6863` | `#A19C94` | `#8E837A` | `#4B4139` | 流星 + 四蹄白袜 |
| `horse_cream.svg` | 奶油 / 沙色 | `#E2C79B` | `#C4A575` | `#F4E3C6` | `#EFE1C5` | `#FDF7EA` | `#C29E85` | `#8A6C52` | 星斑 + 近后浅白袜 |
| `horse_pinto.svg` | 花斑 | `#9B6A47` | `#7C5236` | `#B9805A` | `#47332A`（2 绺白鬃） | `#755A49` | `#8A6552` | `#4A382E` | 躯干 3 块花斑 + 流星 + 近前白袜 + 远后白袜 + 白尾 |
| `horse_grey_dapple.svg` | 青灰沙斑 | `#A6A8A2` | `#858881` | `#C9CBC4` | `#68645F` | `#9B968E` | `#8C8178` | `#4B4139` | 20 枚沙斑圆点 + 星斑 + 近前白袜 |
| ★ `horse_palomino.svg` | 淡金 | `#E0B26B` | `#C89550` | `#F2CE95` | `#F3DCA8` | `#FBF1DA` | `#F0D2B4` | `#B68B5E` | 星斑 + 近后浅白袜 |
| ★ `horse_buckskin.svg` | 鹿皮金 | `#C99A58` | `#A87F45` | `#E2BC84` | `#3B2A22` | `#66534B` | `#E0C3A4` | `#5A4636` | 流星 + 近前白袜 |
| ★ `horse_smoky_black.svg` | 烟黑 | `#5A4A42` | `#43352F` | `#7A665B` | `#2E2521` | `#5A4B44` | `#8B7466` | `#3F352F` | 流星 + 近前/近后白袜 |
| ★ `horse_cremello.svg` | 奶油白 | `#F1E3C8` | `#DCC9A8` | `#FFF8EC` | `#FBF3E2` | `#FFFBF2` | `#E8CDB8` | `#C9B08E` | 细流星（浅白） |
| ★ `horse_perlino.svg` | 珍珠白 | `#F3E6D2` | `#DFCEB2` | `#FFF5E4` | `#EAD6AE` | `#FBF1DA` | `#E5C9B7` | `#C2A98C` | 星斑 + 近前白袜 |
| `horse_ridden.svg` | 备鞍枣红 | 同 `horse_bay` | — | — | — | — | — | — | 加砖红暖黄鞍垫、木棕马鞍/肚带/马镫、笼头与缰绳、金属口衔环 |
| `horse_eat.svg` | 低头吃草枣红 | 同 `horse_bay` | — | — | — | — | — | — | 流星 + 近前白袜 + 后蹄冠白 + 嘴边两簇草 |

> 说明：`horse_bay / chestnut / black / grey / cream` 的色值在绘本观感上做了轻微暖调统一（与 `COATS` 同色系、明度接近，但不逐位相同）；★ 五档（palomino / buckskin / smoky_black / cremello / perlino）直接采用 `src/data/coats.ts` 的 `COATS[*].palette`，方便前端按 id 直读。

### 2.4 幼驹配色表

幼驹比成年同毛色略浅、略暖（模拟胎毛感），鬃尾更短更蓬松，眼圈/口鼻更粉。

| 文件 | 毛色 | base | shade | light | mane / tail | maneLight | muzzle | hoof | 白斑 |
|---|---|---|---|---|---|---|---|---|---|
| `foal_chestnut.svg` | 栗色幼驹 | `#CE9161` | `#AE7248` | `#E7B489` | `#A2623A` | `#D09060` | `#B98C75` | `#6B5040` | 无（干净脸） |
| `foal_bay.svg` | 枣红幼驹 | `#B47850` | `#955C3A` | `#D29C73` | `#4C3830` | `#7B5F4E` | `#9A735E` | `#54402F` | 星斑 |
| `foal_cream.svg` | 奶油幼驹 | `#E9D0A8` | `#CFB184` | `#F8E9D0` | `#F2E6CC` | `#FEFAEF` | `#CBA890` | `#93755A` | 鼻端淡斑 + 近后淡白袜 |
| `foal_grey.svg` | 青灰幼驹 | `#C2C4BE` | `#A2A59E` | `#DEDFD8` | `#7C7873` | `#A8A39B` | `#9A8F86` | `#4B4139` | 鼻端淡斑 |
| `foal_pinto.svg` | 花斑幼驹 | `#A57450` | `#855A3C` | `#C18B64` | `#4E3A30` | `#7B5F4E` | `#93705C` | `#4A382E` | 臀侧圆花斑 + 近后白袜 |
| `foal_palomino.svg` | 淡金幼驹 | `#ECC081` | `#D5A35E` | `#F7D9A8` | `#F7E4BC` | `#FFF7E6` | `#F3D9BF` | `#B68B5E` | 星斑 |
| `foal_buckskin.svg` | 鹿皮金幼驹 | `#D5AA6A` | `#B78F52` | `#E9C895` | `#3F2D25` | `#6B574C` | `#E4C9AC` | `#5A4636` | 无 |
| `foal_smoky_black.svg` | 烟黑幼驹 | `#6B5A51` | `#53443D` | `#8B786D` | `#382E29` | `#5F5048` | `#9A8274` | `#3F352F` | 星斑 |

---

## 3. 线条与上色规范

1. **墨线**：全部线条使用 `#3B2F2A`，仅允许通过 `opacity` 变淡，不换成纯黑或冷灰。
2. **线宽层级**：
   - 身体 / 头颈 / 四肢主轮廓：`4.6`（圆角 `stroke-linejoin="round"`，圆头 `stroke-linecap="round"`）。
   - 远侧腿、尾巴、鬃毛发束、耳朵、马鞍、蹄：`3.6 ~ 4.4`。
   - 五官（眼睑、鼻孔、嘴线、眉毛）：`2.2 ~ 3.8`。
   - 体内铅笔结构线（肩、髋、脸颊、颈褶、胸褶）：`2.6 ~ 3.2`，`opacity 0.36 ~ 0.42`。
   - 发丝内部阴影线：`2.0 ~ 2.2`，`opacity 0.32 ~ 0.40`。
3. **明暗**：不做渐变。阴影用比 `base` 深的 `shade` 以 `0.28 ~ 0.55` 叠在 `<g clip-path="url(#clipBody)">` 内（腹部下缘、颈下、四肢暗面）；高光用 `light` 以 `0.6 ~ 0.8` 叠在背脊、臀顶、鬐甲与鬃脊；腹底另加一条 `light` 反光。
4. **花斑 / 沙斑 / 白斑**：全部在 `clipBody` 裁剪组内绘制，边缘不超出轮廓；花斑块额外描 `3px` 墨线（`opacity 0.96`）；沙斑为 `fill: light`、`stroke: shade` 1.4、`opacity 0.62` 的圆点，大小 8~11px 错落分布。
5. **手绘感**：避免绝对对称与正圆；每条曲线的手工控制点略有偏移；发束一绺一绺长短错落（顶部有短毛簇，中部最长，近鬐甲收短）。

---

## 4. SVG 尺寸 / 朝向 / 命名约定

| 项目 | 约定 |
|---|---|
| `viewBox` | 所有文件统一 `0 0 480 360`，并同时写 `width="480" height="360"`（Canvas `drawImage` 需要固有尺寸） |
| 背景 | **透明**，无背景 `<rect>`，无地面阴影（引擎 `src/render/horse.ts` 自行绘制落影；不要把阴影烘进素材） |
| 朝向 | 马头朝**左**、尾巴在右、四蹄着地站姿。渲染层会水平翻转让马朝右（见 `src/render/horse.ts` `drawHorse`：`scale(-1, 1)`） |
| 落地基线 | 成年马：近侧蹄底路径 `y = 323`，整体下移 6px 后落在 `y = 329`（远侧 `y = 319`）；幼驹：路径 `y = 321`，整体下移 8px 后落在 `y = 329`（远侧 `y = 318`）。与渲染层 `330/360` 贴地锚点误差约 1px |
| 水平居中 | 画面内容横向约 `x = 40 ~ 435`，视觉重心在 `x ≈ 235 ~ 240`；纵向约 `y = 41 ~ 331`（含下移） |
| 结构 | 根 `<svg>` 下含 `<title>`、`<desc>`、`<defs><clipPath id="clipBody">…</clipPath></defs>`，以及一个包住全部图层的 `<g id="sprite" transform="translate(0,6)">`（幼驹为 `translate(0,8)`，用于把蹄底对齐到渲染层 `330/360` 贴地锚点） |
| 图层 `id`（`#sprite` 内自下而上） | `tail` → `far-legs` → `ear-far` → `body`（含 `#silhouette`、`clipBody` 内的阴影/高光/花斑/白斑、结构线）→ `[grass]`（仅吃草）→ `ears` → `mane` → `face` → `near-hooves` → `[tack]`（仅备鞍） |
| 命名 | 成年：`horse_<coat>.svg`；幼驹：`foal_<coat>.svg`；姿态：`horse_<pose>.svg`（如 `horse_eat`、`horse_ridden`）。`<coat>` 使用小写英文 id，与 `src/data/coats.ts` 的 `CoatId` 对齐（`bay` `chestnut` `black` `palomino` `buckskin` `cremello` `perlino` `smoky_black`；扩展观感款：`grey` `cream` `pinto` `grey_dapple`） |
| 禁止 | `<script>` `<image>` `<text>` `<foreignObject>` `<filter>` 渐变（`linearGradient` / `radialGradient`）、外部 `href` / `url(...)`、纯黑 `#000`、高饱和霓虹色；`id` 不可重复 |
| 体积预算 | 单个 `< 80 KB`（当前最大 `horse_ridden.svg` ≈ 16.4 KB）；元素数控制在 ~140 以内 |
| 编码 | UTF-8，LF 换行；`<title>` / `<desc>` 中英对照便于无障碍与调试 |

---

## 5. 换色 / 新增毛色指南

同一套马型的所有成年马共用**同一条躯干剪影路径**（`ADULT_BODY`）与同一套远侧腿 / 尾巴 / 鬃毛发束 / 耳朵 / 五官坐标，因此换色只需替换调色板与白斑清单，比例 100% 一致：

- 母版路径：`ADULT_BODY`（身体 + 颈 + 头 + 近侧前后腿，一条闭合路径）、`ADULT_FAR_FRONT`、`ADULT_FAR_HIND`；幼驹对应 `FOAL_BODY`、`FOAL_FAR_FRONT`、`FOAL_FAR_HIND`。
- 生成新文件时保留最外层 `<g id="sprite" transform="translate(0,6)">`（幼驹 `translate(0,8)`）包裹，否则蹄底会高出渲染层贴地线约 5px。
- 可换参数（9 个）：`base`、`shade`、`light`、`mane`、`maneLight`、`tail`、`tailLight`、`muzzle`、`hoof`。
- 白斑模块（均为参数开关，可自由组合）：`star`（星斑）、`blaze`（流星）、`narrow_blaze`（细流星）、`snip`（鼻端淡斑）、`sock_front` / `sock_hind`（近侧前/后白袜）、`sock_front_far` / `sock_hind_far`（远侧白袜）、`coronet_hind`（后蹄冠白）、`pinto`（花斑块）、`dapple`（沙斑）、`white_tail`（白尾）。幼驹另支持 `sock` 与 `pinto` 臀斑。
- 需要新增毛色时：复制 `horse_cream.svg` 作为模板，替换上表色值（保留 `#3B2F2A` 墨线与 `#FBF3E2` 白斑），并同步在 `src/render/assets.ts` 的 `HORSE_ASSET_KEYS` 增加映射即可。

---

## 6. 素材清单

全部位于 `public/assets/art/horse/`，`viewBox` 均为 `0 0 480 360`。大小以最终文件字节为准。

### 6.1 成年马（站立侧视，马头朝左）

| 文件名 | 用途 | 体积 | 毛色 / 特征 | 来源 |
|---|---|---|---|---|
| `horse_bay.svg` | 骝色 / 枣红成年马，主力通用立绘 | 13,367 B | 棕红身 + 深棕鬃尾，流星 + 白袜 | 任务必需 |
| `horse_chestnut.svg` | 栗色成年马（开局母马「晚霞」等） | 13,495 B | 栗红身 + 红棕鬃尾，细流星 + 白袜 | 任务必需 |
| `horse_black.svg` | 墨黑成年马 | 13,335 B | 暖黑身 + 更黑鬃尾，星斑 + 后蹄冠白 | 任务必需 |
| `horse_grey.svg` | 青灰 / 灰白成年马 | 13,718 B | 灰身 + 灰棕鬃尾，流星 + 四白袜 | 任务必需 |
| `horse_cream.svg` | 奶油 / 沙色成年马（同时被 cremello / perlino 复用） | 13,465 B | 暖奶油身 + 浅亚麻鬃尾，星斑 + 淡白袜 | 任务必需 |
| `horse_pinto.svg` | 花斑成年马（白斑/花色展示） | 14,101 B | 棕身 + 3 块白斑 + 流星 + 白尾 + 2 绺白鬃 | 任务必需 |
| `horse_grey_dapple.svg` | 青灰沙斑成年马（可选款） | 16,614 B | 青灰身 + 20 枚沙斑圆点，星斑 + 近前白袜 | 任务可选（已交付） |
| `horse_palomino.svg` | 淡金成年马（`COATS.palomino`） | 13,480 B | 金色身 + 奶油长鬃尾，星斑 + 浅白袜 | 额外补全 |
| `horse_buckskin.svg` | 鹿皮金成年马（`COATS.buckskin`） | 13,318 B | 金棕身 + 黑鬃尾，流星 + 近前白袜 | 额外补全 |
| `horse_smoky_black.svg` | 烟黑成年马（`COATS.smoky_black`） | 13,494 B | 烟棕黑身 + 深棕鬃尾，流星 + 白袜 | 额外补全 |
| `horse_cremello.svg` | 奶油白成年马（`COATS.cremello`，可与 `horse_cream` 区分） | 13,223 B | 奶油白身 + 近白鬃尾，淡细流星 | 额外补全 |
| `horse_perlino.svg` | 珍珠白成年马（`COATS.perlino`，可与 `horse_cream` 区分） | 13,364 B | 珍珠白身 + 暖米色鬃尾，星斑 + 白袜 | 额外补全 |
| `horse_eat.svg` | 低头吃草姿态（喂食 / 牧场待机，可与 `horse_bay` 换用） | 13,789 B | 同 `horse_bay` 毛色；嘴边两簇草叶 | 可选加分（已交付） |
| `horse_ridden.svg` | 备鞍姿态（比赛 / 训练画面，与 `horse_bay` 同构图） | 16,832 B | 同 `horse_bay` + 砖红暖黄鞍垫、木棕马鞍/肚带/马镫、笼头、缰绳、金属口衔 | 可选加分（已交付） |

### 6.2 幼驹（头大身短、圆腹细腿、大眼、蓬松短鬃尾）

| 文件名 | 用途 | 体积 | 毛色 / 特征 | 来源 |
|---|---|---|---|---|
| `foal_chestnut.svg` | 栗色幼驹（开局幼驹「桂圆」等） | 9,905 B | 浅栗身 + 红棕蓬松鬃尾，无斑 | 任务必需 |
| `foal_bay.svg` | 枣红幼驹 | 10,033 B | 浅棕身 + 深棕鬃尾，小星斑 | 任务必需 |
| `foal_cream.svg` | 奶油幼驹（同时被 cremello / perlino 复用） | 9,970 B | 奶油身 + 米白鬃尾，鼻端淡斑 + 淡白袜 | 任务必需 |
| `foal_grey.svg` | 青灰幼驹 | 9,970 B | 浅灰身 + 灰棕鬃尾，鼻端淡斑 | 额外补全 |
| `foal_pinto.svg` | 花斑幼驹 | 10,194 B | 浅棕身 + 臀侧白花斑 + 淡白袜 | 额外补全 |
| `foal_palomino.svg` | 淡金幼驹 | 10,048 B | 金身 + 奶油蓬松鬃尾，星斑 | 额外补全 |
| `foal_buckskin.svg` | 鹿皮金幼驹 | 9,899 B | 金棕身 + 黑棕蓬松鬃尾，无斑 | 额外补全 |
| `foal_smoky_black.svg` | 烟黑幼驹 | 10,059 B | 炭棕黑身 + 深色鬃尾，星斑 | 额外补全 |

> 合计 22 个 SVG，全部通过 `xml.etree.ElementTree` 解析校验（`viewBox="0 0 480 360"`、无重复 `id`、无禁用元素、无外链、单文件 < 80 KB）。

---

## 7. 与渲染 / 数据层的对接说明

1. **已对接**：`src/render/assets.ts` 的 `HORSE_ASSET_KEYS` 当前把 `chestnut / bay / black / cream / grey / pinto` 映射到对应文件；`src/render/horse.ts` 以 480×360、朝左素材为输入，水平翻转后按蹄底 `330/360` 锚点绘制，并自行叠加地面阴影与泥点。**素材内已移除地面阴影，避免双重投影**；素材内容整体下移 6px（幼驹 8px），近侧蹄底落在 `y = 329`，与 `330/360` 锚点对齐。
2. **待前端改映射（不属于美术所有权）**：
   - `HORSE_ASSET_KEYS` 中 `palomino`、`buckskin`、`smoky_black` 目前为 `null`（走程序化占位马）；本目录已提供 `horse_palomino.svg`、`horse_buckskin.svg`、`horse_smoky_black.svg`（及对应 `foal_*.svg`），把映射改为同名字符串即可启用。
   - `cremello`、`perlino` 目前都指向 `cream`；如需区分，可分别指向 `cremello`、`perlino`（`horse_cremello.svg` / `horse_perlino.svg` 已交付）。
   - 幼驹：`HORSE_ASSET_KEYS` 同源解析，`foal_chestnut / foal_bay / foal_cream` 会被自动探测；`foal_grey / foal_pinto / foal_palomino / foal_buckskin / foal_smoky_black` 已备好但需映射命中（未命中时按现有逻辑回退成年立绘）。
3. **姿态素材**：`horse_eat.svg`（吃草）与 `horse_ridden.svg`（备鞍）暂未被 `src/render/**` 引用，可供后续「喂食 / 训练 / 比赛」场景直接按同尺寸、同锚点加载（两者同为马头朝左、近蹄底路径 `y = 323` + 整体下移 6px、尾/腿/鬃位置与 `horse_bay.svg` 完全对齐，可在两者间原地切换不跳位）。
4. **白斑由数据层动态决定的问题**：`src/data/markings.ts` 有 4 种白斑组合（`star` / `blaze` × `socks` / `stockings`），目前立绘上的白斑是按毛色身份"烘焙"进每张图的（用于展现各毛色差异）；单张 SVG 无法在运行时任意组合 8 种面 × 腿白斑。若 M0 要求立绘严格反映 `Horse.markings`，可选方案：① 渲染层继续用程序化白斑叠加（保持现有 `drawProceduralHorse` 逻辑或给 SVG 加覆盖层）；② 后续由美术按「无白斑底图 + 可叠加白斑图层」拆分素材。此为待产品 / 前端确认项。

---

## 8. 质量自查记录

- 校验脚本：Python `xml.etree.ElementTree` 解析 22 个 SVG + 规则检查（`viewBox` / `width` / `height` / 重复 `id` / 禁用标签 / 外链 / 体积 / `<title>` 存在 / 无 `ground-shadow` / `#sprite` 平移组存在）。
- 结果：22/22 通过，总大小 275,673 B（≈ 269.2 KB），最大文件 `horse_ridden.svg` 16,832 B，最小文件 `foal_buckskin.svg` 9,899 B。
- 视觉校验：使用 Edge 无头浏览器分别在纸底 `#F6EDDB` 与草地底 `#8FBF6A` 上栅格化检查全部马匹 / 幼驹 / 吃草 / 备鞍姿态，确认耳朵、眼、口鼻、鬃毛、尾巴、四肢、四蹄完整，朝向、比例、白斑与鞍具位置正确。
