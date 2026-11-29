# 公安备案图标与链接上线记录

已发布到 https://lsguide.cn/。开门页底部与全站页脚均展示用户提供的公安备案图标和“苏公网安备32011302323448号”，链接为 https://beian.mps.gov.cn/#/query/webSearch?code=32011302323448 。现有“苏ICP备2026032900号-2”及工信部链接保留。两条链接均在新标签打开，使用 `noopener noreferrer`。

## 改动文件

- `src/components/RegistrationLinks.jsx`：共用两条备案链接，公安链接同时显示图标，供开门页与全站页脚使用。
- `src/components/RegistrationLinks.css`：限定备案区域的图标尺寸、链接间距、换行及 44px 点击高度。
- `src/components/Layout.jsx`：全站页脚接入共用备案组件。
- `src/design/EntranceCover.jsx`：开门页底部接入共用备案组件。
- `src/design/EntranceCover.css`：调整两条备案链接的桌面与移动端排列，为短横屏保留进入按钮和备案区间距。
- `public/assets/registration/police-badge.png`：原样复制 `E:\数媒\备案图标.png`，1403 字节，原文件与复制文件 SHA-256 一致。

## 验证

- `npm run build`：通过；prebuild 简介检查 29/29，通过 Vite 生产构建。
- `node --test scripts/entrance.test.mjs`：18/18 通过。
- 服务器 Node 20.20.2 执行全部 `scripts/*.test.mjs`，使用 `--test --test-concurrency=1`：581/581 通过。
- 本地浏览器：1440×900、768×1024、390×844、360×640、667×375；两条开门页链接均完整显示、点击高度至少 44px，图标实际显示 20×20px，进入按钮与底部备案区无重叠。
- 手机页脚：备案号与图标显示在固定手机导航上方；核对两处公安链接的完整地址、文本、新窗口属性和 noreferrer。
- 线上 HTTPS 首页、主脚本、主样式、开门页脚本与样式、公安图标均 HTTP 200；静态资源 SHA-256 与本地构建一致，首页引用本次构建。

详细记录：`security-record-build-2026-10-12.log`、`security-record-tests-2026-10-12.log`、`security-record-node20-tests-2026-10-12.log`、`security-record-browser-2026-10-12.json`、`security-record-public-2026-10-12.json`。

截图来自本地同版本浏览器：`security-record-2026-10-12/cover-1440.jpg`、`cover-390.jpg`、`footer-390.jpg`。

## 发布与遗留

- 发布版本：`20261012-security-record-ee57d88f2742`，仅原子替换 lsguide.cn 静态目录。
- 上一版回滚备份：`/var/backups/lishui-guide/20261012-security-record-ee57d88f2742-static-v2/site`。
- 发布前后核验：Nginx 配置、cyberemotionlab.cn 的 532 个文件及进程、API 进程与服务端源代码均保持一致，Anna 语音仍可用。
- 本批无遗留功能问题。浏览器截图为本地验证；线上另以 HTTPS 资源哈希和源站检查核验部署结果。
