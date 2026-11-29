# 入口动画、装饰箭头与日期格式交付

已于 2026-10-12 发布到 https://lsguide.cn/，2026-10-13 完成公网复核。保留原有网站视觉设计、内容、淮源姐动态形象与 Anna 语音。

## 本批行为变化

- 入口不再拆成两扇门。点击“进入溧水”后，整个封面在 500ms 内淡出，标题轻微上移，再回到首页标题焦点。
- 三张山水照片继续每五秒渐变轮换；图片失败、跳过、首次访问标记、直达链接和减少动态效果策略继续有效。两项备案链接与公安备案图标保留。
- 清理 65 个代码位置上的装饰箭头（包含动态复用的卡片），并移除首页路线卡片之间的箭头与行程中多余的转折符号。发送、返回、图鉴翻页、站点排序、刷新和折叠控件保留功能图标。
- 出行、返程及站点日期统一显示 `yyyy/mm/dd`；手机数字键盘输入如 `20261018` 会自动显示为 `2026/10/18`。日期存储和接口继续使用 ISO 格式 `2026-10-18`，兼容已保存的行程。
- 窄屏日期框各占一行，完整显示年月日；返程不能早于出行日期，非法日期不会写入行程，日历选择与文字框双向同步。

## 改动文件清单

| 文件 | 说明 |
| --- | --- |
| `src/design/EntranceCover.jsx` | 改为单幅背景层，去掉两侧门扇及进入按钮的装饰箭头。 |
| `src/design/EntranceCover.css` | 用整页淡出与标题轻微位移替代开门动画，保留照片渐变和响应式布局。 |
| `src/design/introPolicy.js` | 入场过渡调整为 500ms，照片准备状态改为完整图片加载状态。 |
| `scripts/entrance.test.mjs` | 更新图片加载、失败跳过与动画时长相关用例，继续验证访问和轮播策略。 |
| `src/pages/Home.jsx` | 去掉章节、地点卡片与操作链接旁的装饰箭头。 |
| `src/pages/Home.css` | 移除主题路线卡片之间的横向和竖向箭头。 |
| `src/components/HomeHero.jsx` | 移除首屏示例问题链接的箭头及无用导入。 |
| `src/components/PageGuide.jsx` | 移除公共导游入口旁的装饰箭头。 |
| `src/components/ServiceShortcuts.jsx` | 移除服务快捷链接旁的装饰箭头。 |
| `src/styles/Services.css` | 清理已移除尾部箭头对应的样式，保持服务图标与文字排列。 |
| `src/pages/Atlas.jsx` | 去掉风物标题、资料与完整图鉴链接的装饰箭头，保留翻页方向按钮。 |
| `src/pages/Nodes.jsx` | 去掉栏目、搜索结果、地点列表和导游入口的装饰箭头。 |
| `src/pages/NodeDetail.jsx` | 去掉详情标题相关操作、参考资料与关联地点的装饰箭头。 |
| `src/pages/Services.jsx` | 去掉服务入口和资料链接的装饰箭头。 |
| `src/pages/DragonExperience.jsx` | 去掉文化体验操作与资料链接的装饰箭头，保留重试图标。 |
| `src/pages/About.jsx` | 清理旧说明页组件里的装饰箭头。 |
| `src/pages/Itinerary.jsx` | 清理无用箭头，并将日期字段接入统一日期显示组件。 |
| `src/components/DateField.jsx` | 提供固定日期显示、手动输入、原生日历、错误提示与输入同步。 |
| `src/components/DateField.css` | 为日期按钮保留 44px 触控区域，窄屏日期字段占整行。 |
| `src/services/dateInput.js` | 集中处理斜杠显示、数字输入格式化、真实日历和日期区间校验。 |
| `scripts/date-input.test.mjs` | 验证数字键盘、ISO 兼容、闰年、无效日期与行程日期区间。 |

## 验证记录

| 验证 | 结果 |
| --- | --- |
| 修改前：`node --test scripts/entrance.test.mjs scripts/itinerary.test.mjs` | 28/28 通过。 |
| 专项：`node --test scripts/entrance.test.mjs scripts/date-input.test.mjs scripts/itinerary.test.mjs` | 32/32 通过。 |
| `npm run build`（含 prebuild） | 通过；简介检查 29/29；主包 469.49kB。 |
| `node --test --test-concurrency=1 scripts/*.test.mjs`（PowerShell 用文件列表展开） | 本地 630/630 通过。 |
| 服务器 Node 20.20.2 全套测试 | 630/630 通过。 |
| 源站发布检查 | 100 个静态文件校验通过；关键页面及资源 HTTP 200。 |
| 公网复核 | 首页引用当前构建，12 个关键资源 HTTP 200，SHA-256 与本地产物一致。 |
| 受保护内容 | 本批修改前后 60 个服务端与数据文件哈希一致，发布时也与运行中 API 源码及已审语料比对通过。 |
| 发布保护 | API 进程、Anna 语音、Nginx、cyber 站点 532 个文件及其进程均保持不变。 |

浏览器走查包括：390px 入口无横向溢出；三张照片加载及自动切到无想山；鼠标/键盘进入后对话层移除、页面滚动恢复、焦点回到 `home-title`；图鉴下一页进入无想山、上一页返回；翻页触控区域高度 44px；360px 日期文字完整显示；手动数字输入、返程区间提示、原生日历输入同步；768px 首页无横向溢出。

记录文件：`reports/entrance-arrows-focused-2026-10-12.log`、`reports/entrance-arrows-full-tests-2026-10-12.log`、`reports/entrance-arrows-build-2026-10-12.log`、`reports/entrance-motion-arrows-node20-tests-2026-10-12.log`、`reports/entrance-motion-arrows-deployment-2026-10-12.json`、`reports/entrance-arrows-public-2026-10-13.json`。

最终版本：`20261012-entrance-motion-arrows-cc4c29c4afca`。静态站点原子替换，保留上一版用于回滚。本批前的站点备份位于 `/var/backups/lishui-guide/20261012-entrance-motion-arrows-2a5f80084b8f-static-v2/site`。

## 效果截图

![入口画面，三景渐变背景完整保留](E:/数媒/lishui-web/reports/entrance-after-desktop-2026-10-12.png)

![手机日期格式与日历入口](E:/数媒/lishui-web/reports/date-format-mobile-2026-10-12.png)

## 遗留与下一步

本批没有已知阻塞问题。日期输入框的格式由网页统一控制，原生日历弹窗的外观仍由手机系统提供；建议在用户实际使用的手机浏览器补一次日历弹窗真机走查。入口仍按首次直接访问首页展示，回访不会重复弹出；本地 `?entrancePreview=1` 可重播。
