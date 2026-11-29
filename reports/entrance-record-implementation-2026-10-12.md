# 开门页备案号上线记录

已发布到 https://lsguide.cn/，版本 `20261012-entrance-record-9493b6d6ced8`。

## 改动文件

- `src/design/EntranceCover.jsx`：在封面底部加入“苏ICP备2026032900号-2”，链接到 `https://beian.miit.gov.cn/`，新标签打开并设置 `noopener noreferrer`。
- `src/design/EntranceCover.css`：桌面底部三列，备案号居中；手机底部第二行独立居中；链接高度 44px，保留清晰的键盘焦点。

仅上述两个界面文件增加了功能改动。未改变三图五秒轮播、开门与跳过行为、账号、行程、Agent 或安全规则。

## 验证

- `npm run build`：prebuild 简介检查 29/29，生产构建通过。
- `node --test scripts/entrance.test.mjs`：18/18 通过。
- 服务器 Node 20.20.2 全量测试：581/581 通过。
- 浏览器实际尺寸 1280×720：备案号位于横向中心，高度 44px。
- 浏览器实际尺寸 390×844：备案号完整位于屏幕内，不与跳过按钮重叠，高度 44px。
- Tab 键可从进入按钮到备案链接；链接文字、URL、打开方式及 rel 属性均经 DOM 核对。
- 公网 HTTPS 首页、新开门 JS/CSS 均返回 200；资源 SHA256 与构建一致，JS 中包含准确备案号和工信部链接。
- 发布时核验 99 个静态文件；Nginx、Agent 服务进程、Anna 语音和 cyberemotionlab.cn 的 532 个文件及运行状态不变。

## 证据与回滚

截图为本地同版本排版验证：`entrance-record-2026-10-12/cover-1280.jpg`、`cover-390.jpg`。

机器记录：`entrance-record-browser-2026-10-12.json`、`entrance-record-public-2026-10-12.json`、`entrance-record-deployment-2026-10-12.json`。

上一版完整静态备份：`/var/backups/lishui-guide/20261012-entrance-record-9493b6d6ced8-static-v2/site`。保留旧资源兼容已打开的标签页，无需重启后端或重载 Nginx。

本轮未进行真实手机设备复测，已完成浏览器手机尺寸走查与公网资源核验。
