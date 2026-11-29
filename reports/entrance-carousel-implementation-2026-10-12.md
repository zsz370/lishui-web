# 开门页三景渐变与上线记录

已发布到 https://lsguide.cn/。版本：`20261012-entrance-df6a93a54a60`。本轮只发布前端，保留现有网页设计及所有业务功能。

## 改动文件

| 文件 | 行为影响 |
| --- | --- |
| `src/design/EntranceCover.jsx` | 复用湖畔暮色、无想山、天生桥三张实景；两侧同步切换，仅选两侧均加载成功的图片，跳过失败项；进入、关闭或页面隐藏时停止轮播。 |
| `src/design/EntranceCover.css` | 图片通过透明度渐变衔接，约 1.2 秒；保留 750ms 开门效果，减少动态效果时停用过渡，样式只作用于封面。 |
| `src/design/introPolicy.js` | 添加五秒轮播间隔、三景顺序、可用图片筛选与轮播资格；保留首次访问和直达判断。 |
| `scripts/entrance.test.mjs` | 从 13 项增至 18 项，增加循环顺序、双侧就绪、失败跳过、单图和后台停止验证。 |

同时首次发布上批已经确认的开门页接入：`Layout.jsx` 接入封面；`HomeHero.jsx` 在开门期间暂缓原有首页轮播；`designReview.jsx` 传递封面打开状态；`lishui-entrance-serif.woff2` 为封面八字标题字体子集，保留 `OFL-NotoSerifSC.txt` 许可证。没有新增景点图片、依赖或外部服务。

## 验证结果

| 验证 | 结果 |
| --- | --- |
| `node --test scripts/entrance.test.mjs` | 18/18 通过。 |
| `node --test scripts/*.test.mjs`（本地） | 581/581 通过。 |
| 服务器 Node 20.20.2，全量测试、单进程 | 581/581 通过。 |
| `npm run build` | prebuild 简介检查 29/29；生产构建通过。 |
| 发布包检查 | 355 个文件，19,746,851 字节；配置密钥内容扫描命中 0。 |
| 源站静态资源 | 99 个文件逐项校验 SHA256；首页、主要页面、字体和开门 JS/CSS 返回 200。 |
| Cloudflare 正式 HTTPS | 首页及开门 JS/CSS 返回 200；主脚本及开门资源与构建 SHA256 一致；首页脚本与样式引用均为新版本。 |
| HTML 差异 | Cloudflare 保留其统计脚本，公网 HTML 的整体哈希与本地不同；已单独核对本项目模块和样式引用及主脚本哈希。 |
| 服务保护 | Agent 服务 PID、工作目录、源代码未变；API ready，语音仍为 Anna；Nginx 配置未变。 |
| 其他站点 | cyberemotionlab.cn 的 532 个文件哈希、进程及 3000 端口保持一致。 |

本地浏览器实际看到三景循环，左右当前图片 ID 相同，六个图片实例均成功加载，过渡时长为 1.2s；390px 下无横向溢出，进入按钮 52px，点击后恢复原首页。桌面与手机截图位于 `reports/entrance-carousel-2026-10-12/`。

## 发布与回滚

- 发布方式：在现有 Nginx 静态目录准备新版，使用原子目录交换切换；无需重载 Nginx或重启 Agent。
- 完整旧版备份：`/var/backups/lishui-guide/20261012-entrance-df6a93a54a60-static-v2/site`。
- 保留此前 752 个散列 JS/CSS 资源，确保旧标签页仍可加载原页面模块。
- 首次发布检查误用了会跳转至公网 HTTPS 的源站 80 端口，触发检查失败并自动恢复旧版；改用原有的本机 18878 检查端口后重新发布成功，未改 HTTPS 或 Cloudflare 配置。
- 部署证据：`entrance-carousel-deployment-2026-10-12.json`；公网证据：`entrance-carousel-public-2026-10-12.json`、`entrance-carousel-public-html-2026-10-12.json`。

## 使用与遗留

仍仅首次直接访问无参数、无锚点的首页展示开门页。进入或跳过后记住访问；回访、地点和对话直达绕过。减少动态效果时直接进入。图片失败不阻挡按钮。

正式域名的自动浏览器读取及截图出现超时，因此未把公网浏览器视觉走查标为通过。发布验收采用源站检查、公网 HTTPS 与内容哈希核验；截图明确为本地同版本验证。真实手机不同浏览器的系统行为仍可继续补充验证。
