# 手机端体验修复 · 2026-10-10

本批只处理透明数字人、行程页/导出卡排版与聊天滚动。保留色板、首页5秒渐变轮播和自动站立/讲话切换。服务端、已审QA、账号存储及行程计算均未改动。

## 改动文件

| 文件 | 改动与目的 |
|---|---|
| src/components/GuideMedia.jsx | 以透明循环动画图片显示人物，移除可见视频及原视频播放器生命周期代码，避开视频接管/下载/画中画覆盖。加载失败仍显示原人物海报。 |
| src/services/guideAnimation.js | 按现有站立/讲话素材选择配套WebP动画，不添加其他角色。 |
| public/assets/personas/transparent/01_huaiyuanjie-idle.webp | 原站立视频的透明动画版本，40帧、320×480、约459KB。 |
| public/assets/personas/transparent/01_huaiyuanjie-speaking.webp | 原讲话视频的透明动画版本，73帧、320×480、约842KB。 |
| src/styles/Experience.css | 动画图片沿用原人物尺寸，透明背景，禁止拖拽和指针接管。 |
| src/components/ChatPanel.jsx | 手机使用文档滚动，发问定位、查看最新内容跟随页面；增量输出不抢阅读位置，保留桌面内层滚动。 |
| src/services/chatViewport.js | 增加手机滚动模式及扣除输入栏后的最新消息判断。 |
| src/styles/WholeSiteDesign.css | 手机取消聊天固定高度/内层overflow；紧凑欢迎区，隐藏键盘快捷键说明；键盘时仅固定输入栏。缩小行程标题，按钮两列，整理站点操作。 |
| src/pages/Itinerary.jsx | 导出与复制并列，账号保存同组，文字/清空移入更多操作；使用简短说明。 |
| src/pages/Itinerary.css | 行程操作区与更多操作菜单样式。 |
| src/components/ItineraryExport.jsx | 清楚的卡片标题、页码、站点层级和页脚，按内容计算图片高度。 |
| src/components/ItineraryExport.css | 窄屏下载/选择并列、按钮目标48px，标题避开固定页头。 |
| src/data/itineraryExport.js | 仅新增图片高度计算；原换行、分页、数据内容与行程计算保持不变。 |
| scripts/mobile-usability.test.mjs | 6项媒体帧/透明/循环、姿态选择、滚动边界、图片高度与完整分页回归。 |
| scripts/single-guide.test.mjs | 素材断言从旧4文件调整为明确6文件白名单，仍只允许淮源姐素材。 |

## 验证

- 基线：Node全量427/427通过。
- npm run build：含prebuild简介检查通过。
- 相关测试：46/46通过；之后新增导出高度用例随全量验证。
- node --test --test-concurrency=1 scripts/*.test.mjs：433/433通过。
- 媒体：两个动画均无限循环；每帧Alpha极值0/255且四角全透明。未删除原素材。
- 手机390×844：消息区overflow:visible，滑动聊天区域时文档移动422px、内部scrollTop仍为0；长答复结束位置在输入框上方，查看最新内容后提示消失。
- 手机360×800：无横向溢出；短行程卡750×828，按钮48px。
- 桌面：1265px实际内容宽，消息区仍overflow:auto，输入栏仍static，无横向溢出。
- 朗读开始已观察讲话动画切换；停止/离开欢迎语后回到站立，自动结束控制器既有speech测试通过。
- 选用草案后刷新保留地点；复制、生成、更多操作和账号入口仍沿用原业务逻辑。
- server/全部文件、审核语料、首页组件、接口协议、安全规则不变（mobile-guards记录）。

## 兼容性依据与遗留

动画WebP支持透明通道和循环动画，采用原素材转码。格式资料：https://developers.google.com/speed/webp/faq
源素材的极低Alpha编码噪声（≤3/255）在转码时清零；人物与半透明轮廓保留，不生成或替换人物。

当前走查是Chromium的手机尺寸验证，尚未在截图所用厂商安卓浏览器及iOS软键盘实机验证。动画首次下载合计约1.27MiB；原视频保留便于回滚。旧安卓不支持动画WebP时仍可能只显示海报，需要按具体机型再确认。

部署到lsguide.cn，保留上一版与备份。Node20测试及部署回执见mobile-node20-tests与mobile-deployment文件；不更改Nginx、Cloudflare或cyberemotionlab.cn。

## 发布结果

- 版本：20261010-mobile-ed335239cb。
- 服务器Node20.20.2：433/433通过。
- 源站15条页面/资源返回200，91个静态文件校验通过。
- 回滚备份：/var/backups/lishui-guide/20261010-mobile-ed335239cb；上一API发布目录保留。
- 源站手机走查：人物动画已加载，无video元素；已审原题返回原文；聊天区滑动整页422px，内部scrollTop=0，无横向溢出。
- 键盘缩小模拟：可视高度420px，输入栏334-406.52px，底栏隐藏，消息仍文档滚动。
- 服务端、知识索引、密钥配置不变；Nginx与cyber站532文件、进程及3000端口校验不变。
- 新动画是同人物原素材转码，合计1.27MiB。没有删除其他素材，没有引入运行时依赖。
