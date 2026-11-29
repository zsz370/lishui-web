# 开门页保留与全站改版撤回

交付日期：2026-10-12。按用户“放弃更改，仅保留开门页”的最新要求，全站排版、色板与 A/B 工具改动已撤回，本批停在本地，不部署服务器。

## 改动文件

| 文件 | 最终改动 |
| --- | --- |
| `src/design/EntranceCover.jsx` | 独立开门封面，复用湖畔实景，点击进入、直接跳过、Esc 关闭，进入后聚焦首页标题；不播放声音。 |
| `src/design/EntranceCover.css` | 样式仅作用于封面，双侧向外揭开 750ms，适配小屏与横屏；保留键盘焦点和减少动态效果。 |
| `src/design/introPolicy.js` | 首次无参数、无锚点首页资格判断及访问标记；处理存储异常，本地重播不写正式标记。 |
| `src/components/Layout.jsx` | 在原有页面外层接入封面，开发环境提供重播与图片失败测试入口。 |
| `src/components/HomeHero.jsx` | 仅在封面打开期间暂缓首页轮播，进入后继续原有三景五秒渐变；此前确认的标题仍无标点。 |
| `src/data/designReview.jsx` | 增加封面打开状态，供封面与首页轮播衔接，原有设计预览逻辑恢复。 |
| `public/assets/fonts/lishui-entrance-serif.woff2` | Noto Serif SC 仅“山水之间遇见美溧”八字子集，3,764 字节；只用于封面标题，加载失败回退系统宋体。 |
| `public/assets/fonts/OFL-NotoSerifSC.txt` | 保留字体许可证。 |
| `scripts/entrance.test.mjs` | 新增 13 项开门资格、直达、回访标记、重播与存储失败测试。 |

`src/main.jsx`、`src/App.jsx`、账号与行程 Context、`DesignPreview.jsx`、`DesignReviewBar.jsx` 已恢复本批前版本。`src/design/` 仅保留封面组件、封面样式及资格策略；模拟账号、模拟对话、全站 B 样式及新 A/B 比较器已退出项目源码。

已撤回的本批源文件和比较截图保存在 gitignored 的 `.web_review/visual-ab-abandoned-20261011/`，可恢复。此前已完成的图鉴、Agent、Anna 语音、账号、行程、已审内容均保留。

## 本地使用

- 重播封面：<http://127.0.0.1:15199/?entrancePreview=1>，开发环境每次刷新可重播，不修改首次访问标记。
- 正常首页：<http://127.0.0.1:15199/>，进入或跳过后记录 `lishui-entrance-seen-v1`；后续回访直接进入。
- 图片失败演示：<http://127.0.0.1:15199/?entrancePreview=1&photoError=1>，纯色封面仍可立即进入。
- 重启预览：在项目目录运行 `npm run dev:web -- --host 127.0.0.1 --port 15199 --strictPort`。

正式启用代码包含在生产构建中，本轮未发布。带参数、带锚点、地点或对话直达链接不展示封面；从其他页面内部返回首页也不重新开门。

## 验证

| 命令或检查 | 结果 |
| --- | --- |
| `node --test scripts/entrance.test.mjs` | 13/13 通过。 |
| `node --test scripts/*.test.mjs` | 576/576 通过，原 563 项回归仍通过。 |
| `npm run build` | prebuild 简介 29/29 检查通过，Vite 生产构建通过。 |
| `git diff --check`（本批修改的既有文件） | 无空白错误。 |
| 与 `20261011-agent-improvement-cf913a4508` 快照比对 | 42 项服务端、语料、账号、行程及页面相关文件哈希一致，详见 `entrance-guards-2026-10-11.json`。 |
| 360、390、768、1440px 封面 | 无横向溢出；进入按钮 52–54px，跳过按钮 44px。 |
| 键盘 | 初始焦点在进入按钮，Tab 到跳过，Esc 跳过；进入后焦点落到 `home-title`。 |
| 首次与回访 | 首次正常首页开门，进入后刷新不再出现。 |
| 失败与直达 | 图片失败仍能跳过；地点详情直达不被封面阻挡。 |
| 生产构建本地预览 | 封面与当前首页正常接合，全站新版根类不存在。 |

生产封面 JS 约 2.72KB、CSS 约 3.54KB（gzip 合计约 2.61KB），字体 3.76KB；照片复用现有响应式湖畔素材。没有新依赖，也没有新构建步骤。

字体原始来源：[Google Fonts Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc)，原字体 SHA256 `050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9`；最终八字子集 SHA256 `2a2e9bbf0e83ec6114e85cc666e488fc56c1714a6671947e256614f9b500c06d`。

## 截图与边界

- `reports/entrance-2026-10-11/cover-1440.jpg`：桌面封面。
- `reports/entrance-2026-10-11/cover-768.jpg`：平板封面。
- `reports/entrance-2026-10-11/cover-390.jpg`、`cover-360.jpg`：手机封面。
- `reports/entrance-2026-10-11/current-home-after-entry-1440.jpg`：进入后的原有首页。

减少动态效果与存储禁用已由资格策略测试覆盖，尚未在真实手机系统设置下逐机验证。浏览器不支持原生 dialog 时直接进入首页；禁用存储时不能跨刷新记住访问，仍可跳过。无需等待照片下载，不依赖外部接口。

本轮未修改服务器、Nginx、Cloudflare、Supabase 或其他站点；全站改版与进一步视觉研究停止推进。
