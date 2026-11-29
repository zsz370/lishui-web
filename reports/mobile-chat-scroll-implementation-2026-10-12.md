# 手机聊天滚动与最新消息修复

已发布到 https://lsguide.cn/guide 。手机网页刷新后加载新版。

## 原因与行为变化

旧版手机样式要求消息列表 `overflow:visible`、`flex:none`，但更高优先级的桌面尺寸规则仍将外层对话框限制为固定高度，外层还设置 `overflow:hidden`，结果是旧消息和新回答被裁切，内部也无法滚动。手机专用更新分支同时停止了底部跟随，只尝试把新用户问题滚入整个页面。

现在手机和桌面统一按消息列表位置判断是否跟随：发送或重试主动定位最新；在底部阅读时随 SSE 增量、最终答案和尺寸变化持续跟随；上滑离开底部后保持旧内容位置，收到新内容时提供“查看最新内容”；点击后恢复持续跟随。页面切换保留列表阅读位置。

手机对话框高度限制为 `min(560px,70dvh)`，消息列表恢复 `overflow-y:auto` 和可收缩的 flex 布局；输入框及最新内容按钮回到对话框内部，避免浮层覆盖消息。消息列表使用 `overscroll-behavior-y:auto`，允许滑到边缘后将滚动交给页面。软键盘检测和可视区域定位保留。消息列表新增键盘焦点支持。

## 改动文件

- `src/components/ChatPanel.jsx`：统一底部跟随、上滑暂停、回到最新、导航位置保存，并观察内容与容器尺寸变化。
- `src/services/chatViewport.js`：替换按手机宽度切换页面滚动的旧策略，集中判断新内容到来时的目标位置与最新内容提示。
- `src/components/ChatUsability.css`：调整手机对话框高度、按钮收缩规则和触控滚动行为。
- `src/styles/WholeSiteDesign.css`：消除移动端固定外框与不可内部滚动的冲突，将输入框和最新内容按钮放回对话框。
- `scripts/mobile-usability.test.mjs`：替换过时的页面滚动断言，新增连续增量、旧内容阅读、强制定位、空对话和尺寸变化回归。

## 验证命令与结果

- 基线 `node --test scripts/mobile-usability.test.mjs scripts/entrance.test.mjs`：24/24 通过，说明原测试未覆盖实际的 CSS 冲突与自动跟随缺失。
- `node --test scripts/mobile-usability.test.mjs scripts/batch3-usability.test.mjs`：20/20 通过。
- `npm run build`：通过；prebuild 简介检查 29/29。
- 服务器 Node 20.20.2 全部 `scripts/*.test.mjs`，`--test --test-concurrency=1`：583/583 通过。
- 浏览器使用独立 localhost 来源、模拟供应商与真实现有 SSE 管线；没有使用真实账号或外部服务。持续输出时底部误差在 1px 内；上滑期间内容高度继续增加而 scrollTop 保持一致；点击最新后在回答过程中恢复底部；最终答案、发送下一问和停止查询后仍位于底部。
- 导航到发现页再返回：旧消息阅读位置差值 0；刷新恢复对话后仍定位最新。
- 360×640、390×844、768×1024、1440×900：列表均为 `overflow-y:auto`、`overscroll-behavior-y:auto`，且可滚动；手机输入框为普通布局，未覆盖列表。
- HTTPS 首页引用当前构建，主脚本、主样式、Guide 脚本与样式返回 200，SHA-256 与本地生产构建一致。

详见 `mobile-chat-scroll-browser-2026-10-12.json`、`mobile-chat-scroll-public-2026-10-12.json`、`mobile-chat-scroll-node20-tests-2026-10-12.log`。截图 `mobile-chat-scroll-2026-10-12/mobile-latest-390.jpg` 来自本地同版本，最后一问使用真实已审天生桥问答。

## 发布与未覆盖项

发布版本：`20261012-mobile-chat-scroll-43f23113a148`。

上一版回滚备份：`/var/backups/lishui-guide/20261012-mobile-chat-scroll-43f23113a148-static-v2/site`。

仅发布前端；后端源代码、API 进程、Anna 语音、Nginx、cyberemotionlab.cn 的文件与进程均未变。

尚未在截图同款手机浏览器实机复测惯性滚动和软键盘；浏览器模拟尺寸与原有键盘可视区域单元测试已通过。
