# 图鉴纠正与 GitHub Agent 项目调研

核查日期：2026-10-11。本批应用代码只修改三个界面文件，Agent 部分交付实际仓库调研与下一步实施顺序。

## 改动文件

| 文件 | 行为影响 |
| --- | --- |
| src/pages/Atlas.jsx | 默认显示山水、美食、民俗、街区四行，每类一个代表风物，图片下方介绍；右侧“查看更多”进入该类全部目录，支持返回概览；移除搜索框左侧默认说明；搜索显示全部匹配项，完整介绍和分类内翻页继续可用。 |
| src/pages/Atlas.css | 概览保持单列图片与下方正文，分类标题与更多链接左右排布；保留目录的响应式网格与现有色板字体，链接触控高度至少44px。 |
| src/components/HomeHero.jsx | 首页标题改为“山水之间 / 遇见美溧”，保留换行，去掉逗号和句号；轮播、数字人和语音逻辑不变。 |
| reports/atlas-overview-agent-examples-2026-10-11.md | 记录本批变更、GitHub 仓库源码证据、适配建议、验证与限制。 |

图鉴概览依现有排序展示天生桥·胭脂河、洪蓝玉带糕、骆山大龙、通济街。正文来自原有节点介绍，未修改任何已审素材。

## 选择哪些真实项目

本次直接检索 GitHub，核查仓库说明、部署文件和实现代码。选择有完整应用界面、部署入口和 Agent/工具执行实现的四个产品。社区关注量仅作筛选信号，不等同于质量或客户落地证明；这里的“落地”指已发布、可部署的产品，未独立审计它们的客户生产环境。

| 项目 | 产品与部署依据 | 重点借鉴 | 本项目适配判断 |
| --- | --- | --- | --- |
| [LibreChat](https://github.com/danny-avila/LibreChat) | 自托管聊天产品，仓库包含 Docker Compose，README 提供部署入口和 Agent、搜索、会话功能。 | 会话与持久记忆分开管理，历史恢复和长对话压缩。 | 最接近“像 GPT 网页端一样持续对话”的需求，作为会话体验的主要参考。 |
| [Vane，原 Perplexica](https://github.com/ItzCrazyKns/Vane) | 搜索问答产品，包含部署配置、API 和完整搜索 Agent。 | 根据历史重写追问，先判断是否搜索，再研究与写答。 | 最接近“问候直接聊，旅游问题检索或搜索”的分流问题，作为检索 Agent 的主要参考。 |
| [Dify](https://github.com/langgenius/dify) | 已提供云服务与自托管部署的应用平台，具备 Agent 执行器和对话存储。 | 有次数上限的工具执行循环、数据库历史、token 预算。 | 参考执行机制，现有原生 Node 服务可逐步实现相同约束，无需整站迁移。 |
| [Open WebUI](https://github.com/open-webui/open-webui) | 自托管 AI 应用，提供 Docker 部署，支持带工具和知识的 Agent。 | 用户范围的持久记忆，相关记忆注入及工具调用边界。 | 参考用户与会话的隔离，沿用现有 Supabase 账号，不向游客暴露内部实现。 |

GitHub API 核查快照：LibreChat `e1dfc10449ff713faffacd60273fddcfe2c0a698`（45,500 stars）、Vane `348feca3e378fb4157b217724ed508dc707f853f`（37,238）、Dify `2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2`（158,105）、Open WebUI `f8ae8a6c328946dc62cd0712961a0632574581bf`（154,239）。数字是核查时点值，后续可能变化。

## 实际源码看到了什么

### Vane：先理解追问，再决定是否搜索

[`classifier.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/classifier.ts) 把历史与当前问题交给结构化分类器，输出 `skipSearch` 和独立问题 `standaloneFollowUp`。[`researcher/index.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/researcher/index.ts) 使用改写后的问题和近期对话，有按模式限定的迭代次数。[`search/index.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/index.ts) 依分类跳过或执行搜索，将结果交给写答阶段，并把回复按块存储。

对淮源姐的建议：已审原题仍先精确匹配；对其余请求统一生成受限的意图、明确地点、追问改写与所需专家任务。用户说“第二个带孩子怎么看”时先还原地点，再检索。分类输出只能选择现有任务/节点，不能生成事实；问候不调用搜索。搜索补充最多少量轮次，不照搬深度研究的长循环。

### LibreChat：完整会话与持久偏好不是同一份数据

[`agents/client.js`](https://github.com/danny-avila/LibreChat/blob/e1dfc10449ff713faffacd60273fddcfe2c0a698/api/server/controllers/agents/client.js) 有数据库历史读取、消息构建、上下文压缩和继续执行路径。[`agents/memory.ts`](https://github.com/danny-avila/LibreChat/blob/e1dfc10449ff713faffacd60273fddcfe2c0a698/packages/api/src/agents/memory.ts) 独立处理持久记忆的范围与读写。

对淮源姐的建议：完整聊天可保存供游客回看，发给模型的上下文另做预算控制。长期偏好、当前行程条件、导游刚推荐的候选分别存储。只有游客明确接受的地点才进入偏好；“不是去无想山”需要更新对应字段，不能靠模型自己记住一段纠正文。会话恢复、断线续传需要会话ID/轮次ID和服务端存储，不能把客户端重新提交当作真正续传。

### Dify：工具结果回来后继续推进，且必须有执行上限

[`fc_agent_runner.py`](https://github.com/langgenius/dify/blob/2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2/api/core/agent/fc_agent_runner.py) 在有限循环中生成、执行工具和处理返回，最后一轮移除工具，避免无限调用。[`token_buffer_memory.py`](https://github.com/langgenius/dify/blob/2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2/api/core/memory/token_buffer_memory.py) 从会话消息构建历史并按 token 预算裁剪。

对淮源姐的建议：六位专家已有并行任务骨架，下一步补“观察结果后是否还缺关键信息”的有限二次派单。例如住宿仅在日期已明确时查报价；路线任务完成后再决定是否影响行程顺序。需要给总时长、调用次数和取消设置硬上限。现有数字、引用、证据白名单、SSRF及注入检查继续在输出边界生效。

### Open WebUI：记忆按用户隔离，按相关性注入

[`utils/memory.py`](https://github.com/open-webui/open-webui/blob/f8ae8a6c328946dc62cd0712961a0632574581bf/backend/open_webui/utils/memory.py) 包含记忆内容和路径校验、与查询相关的选择以及用户范围的上下文构建。[`utils/middleware.py`](https://github.com/open-webui/open-webui/blob/f8ae8a6c328946dc62cd0712961a0632574581bf/backend/open_webui/utils/middleware.py) 在聊天入口结合记忆、搜索和工具执行配置，并保留权限检查。

对淮源姐的建议：Supabase 存储按账号隔离。当前行程条件优先于旧偏好，当前明确地点优先于页面地点，拒绝或纠正覆盖旧条件。与本题不相干的旧信息不注入模型。持久记忆需要提供查看、修改和删除入口。

## 建议的实施顺序与验收

以下是结合源码与本项目现状得到的实施建议，本批没有声称已经完成这些架构改造。

1. **会话状态与追问解析。** 固定“当前地点、候选地点、已接受地点、拒绝地点、日期、同行、预算、当前任务”字段及来源；建立原题保护后的统一语义分流。验收：多地点介绍→第二处→问候→继续，地点不串；纠正地点后不恢复旧值；已审原题全部保持 `kind=preset`。
2. **完整会话保存与摘要。** Supabase 增加按用户隔离的会话/消息及状态快照；不改现有输入长度限制，用有限摘要和近期消息构建请求。验收：刷新与跨设备续聊、退出后隔离、长对话条件保留、敏感信息不写入公共日志。
3. **搜索与工具闭环。** 博查查询用还原后的问题，去重、选直接相关来源，失败允许少量改写重试；专家只执行可验证任务。验收：问候不搜索，票价只取当期有证据结果，不存在的活动不写成观看承诺，工具失败保留可用的知识建议。
4. **流式恢复与结果展示。** 保存轮次ID和最终状态，阶段进度只展示任务摘要；在现有SSE规则内恢复已校验内容。验收：断线不会重复消息、取消确实停止、重试不重复计入行程，引用和数字未通过验证的内容不展示。
5. **连续客户任务评测。** 加多轮场景和工具故障场景，记录正确路由、条件保留、答非所问、重复追问、来源合规与耗时。机器测试通过之后仍需真实模型和游客走查。

当前已经有六消息上下文、锚点保留、纠正机制、专家 trace 和有预算的暂时失败重试；这些机制继续保留。优先补齐统一状态与会话持久化，再扩展工具闭环。保持淮源姐唯一对外发言、现有模型、已审正文与安全校验。

## 验证记录

- 基线与受影响测试：`node --test scripts/atlas-content.test.mjs scripts/atlas-agent.test.mjs`，33/33通过。
- 全量：`node --test scripts/*.test.mjs`，514/514通过。
- `npm run build`：通过，含29项介绍 prebuild 检查。
- `git diff --check`：通过；工作区已有LF/CRLF提示，未改变其余源文件。
- 源码范围对比：与上一已部署版本相比，仅上述3个界面文件变化，0文件删除；全部服务端、语料、安全、语音与数字人实现不变。
- 浏览器：桌面1440×1000、手机393×852，四类概览每类1项、图片下方介绍、更多链接44px且无横向溢出；四个更多入口各显示9/7/10/3项；空格包围的“陆家大龙”仍返回3项相关条目，目标条目排第一；分类内打开及收起完整介绍仍保留分类，读者标题获得焦点。
- 发布版本：`20261011-atlas-overview-68682b8bb6`，仅发布到lsguide.cn，备份位于`/var/backups/lishui-guide/20261011-atlas-overview-68682b8bb6`；上一版本保留。
- 服务器Node20测试514/514；95项静态文件校验、17条页面/媒体源站请求HTTP200；账号、anna语音、已审原题、双景点歧义追问、SSE事件冒烟检查通过。
- 源站浏览器确认加载`/assets/index-DNPb9lSB.js`，图鉴四类各1项、民俗更多10项；首页标题“山水之间\n遇见美溧”保留一个换行且无逗号句号。
- Nginx、cyberemotionlab.cn的532项文件、进程与3000端口保持不变；全部私密配置不变，发布包密钥匹配0；模型、语料索引hash、anna语音和数字人动效保持不变。
- 浏览器与部署的最终实测记录见同目录 `atlas-overview-browser-2026-10-11.json`、`atlas-overview-deployment-2026-10-11.json`、`atlas-overview-node20-tests-2026-10-11.log`。

限制：GitHub调研不等于在本机完整部署四个外部产品；实际源码已经阅读并固定提交版本。手机检查采用浏览器窄屏，不能代替全部真机与内置浏览器兼容性测试。
