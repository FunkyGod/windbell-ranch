# 发布准备（本地打包产物）

> 只做了本地打包与预检，没有登录平台、没有上传、没有提交审核。上传与提审由作者本人在平台官方入口完成。

## B 站 Toy（已备好本地包）

| 文件 | 说明 |
|---|---|
| `bilibili-toy/windbell-ranch-toy-1.0.0.zip` | 解压根目录即 `index.html`，全部资源使用相对路径；51 个文件，压缩后约 274 KB，解压约 0.96 MB（2026-12-23 终验后重建） |
| `bilibili-toy/cover.jpg` | 4:3 封面，1200×900 |
| `bilibili-toy/icon.png` | 1:1 图标，320×320 |
| `publish.json` | 供 `toy-publish` 类工具读取的本地发布配置（标题/ slug / 分类 / 包与图片路径） |

本地预检结果：

- 官方 Toy 内容预检脚本 `toy_doctor.py`：`ok: true`，无 ERROR / WARN（入口 `index.html` 约 9.3 KB，小于 1 MB 上限；无绝对路径引用）。
- 模拟子路径 `/toy/windbell-ranch/index.html` 运行：首页正常加载（晚霞 / 1200 金币），无 Console 错误、无 404、无外链请求。
- 图片比例符合 Toy 要求（封面 4:3，图标 1:1）。

后续由作者本人操作（本机尚未安装官方 `toy` CLI，也未登录）：

1. 安装官方 Toy CLI：`irm https://boss.hdslb.com/toy-cli/toy/install.ps1 | iex`（或参考 https://github.com/bilibili/toy）。
2. `toy login` 完成 B 站授权。
3. `toy whoami --json` / `toy mylist --json` 核对账号与 slug（`windbell-ranch`）。
4. 先用 `toy create release/bilibili-toy/windbell-ranch-toy-1.0.0.zip` 相关参数生成预览（不加 `--yes`，具体 flag 以 `toy create --help-json` 为准），检查预览链接后由本人确认提交审核。

## 抖音小站（未打包：需要先改成 Canvas 工程）

抖音小站的官方 CLI（`douyin-interact-bridge-cli`，见 https://creator.douyin.com/doubridge/sdk?tab=cli）要求工程包含 `game.js`，流程为 `check <目录> --json` → `pack <目录> --out <zip> --json`，并需要 9:16 竖版封面。

《风铃马场》当前是 Vite + TypeScript + Canvas 2D + DOM/CSS 的 H5 游戏，不是抖音小站 Canvas 工程格式，因此**不能直接把 `dist` 当作抖音小站包上传**。需要先把 UI/HUD 与交互移植到抖音小站的 Canvas 工程骨架，安装其官方 CLI 并在本机 `check` / `pack` 通过后再上传。本机尚未安装该 CLI，也未做这一步移植。

## 抖音兴趣卡（不是普通网页游戏包）

兴趣卡是抖音创作者中心「AI 工坊」里通过自然语言生成的互动内容体裁（卡面轻交互 + 落地页），与上传 ZIP 的小游戏包不是同一形态；官方入口为抖音创作者中心，本机未核实其 CLI/上传命令，未生成对应产物。
