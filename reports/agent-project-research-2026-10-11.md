# 遇见美溧：Agent 项目完整调研与改进路线

调研日期：2026-10-11。范围：延续 LibreChat、Vane、Dify、Open WebUI，新增 DeerFlow、RAGFlow、GPT Researcher、Open Deep Research，共8个项目。

## 1. 结论与建议

淮源姐最需要优先补齐的是：**可靠的会话状态、结合历史理解追问、搜索与工具结果的闭环，以及能衡量连续任务完成质量的评测**。保留当前模型与原生 Node 服务，从机制上改进更适合当前项目。

建议以 **LibreChat 的会话体验 + Vane 的追问改写与搜索分流** 为主参考，以 **DeerFlow 的上下文压缩与防循环、RAGFlow 的检索诊断、Dify 的有限工具执行** 为辅助。GPT Researcher 与 Open Deep Research 主要借鉴资料整理和评测，不把游客的普通提问都变成长时间研究任务。

这个判断是基于源码与本项目约束作出的工程评估，不是八个项目实机对比的性能排名。本批完成报告和界面调整，未迁移运行框架、安装外部项目或改动 Agent 服务端逻辑。

## 2. 调研方法与证据范围

直接搜索 GitHub，并使用仓库 API 固定提交，读取 README、部署入口、相关源码和部分测试。对“支持某能力”的结论给出仓库或固定提交的文件链接；对“适合淮源姐”的判断标为适配建议。

| 判据 | 核查内容 |
| --- | --- |
| 产品完整度 | 是完整应用、应用平台，还是参考工作流；有无部署与运行入口。 |
| 会话连续性 | 历史怎样加载、怎样压缩；偏好与会话是否分开；是否按用户隔离。 |
| 任务执行 | 路由、检索、搜索、工具结果怎样衔接，有无预算与退出条件。 |
| 可恢复性 | 中断、失败、重复调用、取消与恢复是否有状态契约。 |
| 事实与评测 | 来源、检索结果、最终答复和质量评测是否能分别诊断。 |
| 项目适配 | 能否在现有单前台、六专家、安全白名单与SSE协议内小步实现。 |

核查限制：未部署运行这八个项目，未验证其所有 README 宣称的功能，也未独立审核客户生产环境。“可部署产品”指仓库提供完整应用和部署路径，不代表已经证明其在某家机构的实际使用效果。Stars 是核查时点的社区关注信号，不代替正确率、质量或稳定性。

## 3. 项目总览

| 项目 | 类型与落地依据 | 最相关能力 | 适配优先级（本报告判断） |
| --- | --- | --- | --- |
| [LibreChat](https://github.com/danny-avila/LibreChat) | 可自托管聊天产品，包含 Docker Compose、Agent 和会话接口。 | 会话恢复、上下文压缩、独立持久记忆。 | 高：聊天连续性主要参考。 |
| [Vane，原 Perplexica](https://github.com/ItzCrazyKns/Vane) | 可部署搜索问答产品，包含界面、API和搜索Agent。 | 根据历史改写问题、跳过无必要搜索、研究与写答分离。 | 高：旅游问答分流主要参考。 |
| [Dify](https://github.com/langgenius/dify) | 云服务与自托管应用平台，具备工作流、Agent执行器和对话存储。 | 有限工具调用循环、历史token预算、工作流分支。 | 高：执行约束参考；整个平台迁移优先级低。 |
| [Open WebUI](https://github.com/open-webui/open-webui) | 可自托管AI应用，提供Docker部署和工具/知识扩展。 | 用户记忆隔离、相关上下文注入。 | 高：用户状态与记忆管理参考。 |
| [DeerFlow](https://github.com/bytedance/deer-flow) | Harness加应用层，有部署入口，支持长任务、记忆和工具。 | 保留近轮对话的摘要、工具配对、重复调用检测。 | 高：可靠性机制参考；长任务沙箱不适合直接搬入游客入口。 |
| [RAGFlow](https://github.com/infiniflow/ragflow) | 可部署RAG与Agent平台，提供检索测试、工作流和会话能力。 | 检索与生成分别诊断、召回排序、空结果契约。 | 高：知识质量与回归诊断参考。 |
| [GPT Researcher](https://github.com/assafelovic/gpt-researcher) | 有应用、API、Docker和Python入口的研究Agent。 | 搜索去重、上下文筛选、资料忠实度与来源质量评测。 | 中：网络补充与评测参考。 |
| [Open Deep Research](https://github.com/langchain-ai/open_deep_research) | 可运行的LangGraph研究工作流参考实现，含图配置与评测。 | 任务简报、有限研究编排、研究结果压缩和评测。 | 中：任务契约与质量评测参考，不能等同完整游客账号产品。 |

## 4. 原有四个项目：机制与适配

### 4.1 LibreChat：保存完整会话，单独管理长期偏好

已读证据：[`api/server/controllers/agents/client.js`](https://github.com/danny-avila/LibreChat/blob/e1dfc10449ff713faffacd60273fddcfe2c0a698/api/server/controllers/agents/client.js) 包含历史加载、消息构建、压缩与恢复路径；[`packages/api/src/agents/memory.ts`](https://github.com/danny-avila/LibreChat/blob/e1dfc10449ff713faffacd60273fddcfe2c0a698/packages/api/src/agents/memory.ts) 单独管理持久记忆范围与读写。部署依据是仓库Docker Compose与README。

适配建议：聊天记录用于回看与恢复，发给模型的上下文另做预算控制。用户偏好、当前行程条件和导游推荐候选分开存。游客未接受的候选不能自动变成“你已经选择了这里”。刷新后通过会话ID恢复实际消息，不依赖前端内存数组。

实施边界：保留服务器历史长度限制；长历史不直接塞进请求，用有限结构化状态与可追溯摘要。先实现持久化与用户隔离，再考虑断线续传；“重新发一次请求”与“从原轮次恢复”必须区分。

### 4.2 Vane：追问先还原，再决定搜不搜

已读证据：[`classifier.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/classifier.ts) 根据历史和当前问题输出`skipSearch`与独立问题`standaloneFollowUp`；[`researcher/index.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/researcher/index.ts) 使用改写问题与近期历史，限制研究次数；[`search/index.ts`](https://github.com/ItzCrazyKns/Vane/blob/348feca3e378fb4157b217724ed508dc707f853f/src/lib/agents/search/index.ts) 分开研究、写答与消息存储。

适配建议：已审原题精确匹配之后，统一理解非原题的意图与指代。“第二处带孩子怎么看”先解析第二处的实际地点，再调用该节点的知识与指导证据。问候直接聊；旅游推荐用现有白名单候选；动态查询才调用对应工具。把检索用问题与游客原话同时保留，便于定位错误改写。

实施边界：分类器只输出受限字段，不输出事实。歧义不猜地点；不能把推荐方案当成游客已确认条件。保留原题优先级和旅游问题不得被闲聊分支释放的检查。

### 4.3 Dify：让工具结果推进任务，给执行设置硬上限

已读证据：[`fc_agent_runner.py`](https://github.com/langgenius/dify/blob/2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2/api/core/agent/fc_agent_runner.py) 在有限循环中生成、执行工具和处理返回，最后轮次移除工具；[`token_buffer_memory.py`](https://github.com/langgenius/dify/blob/2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2/api/core/memory/token_buffer_memory.py) 从会话历史构建模型消息并控制token预算。

适配建议：现有六专家并行任务继续作为基础，增加“观察结果后是否需要补一次工具查询”的有限闭环。例如游客补了完整住宿日期，继续原住宿任务；收到路线结果后更新行程顺序。不要因为存在六个专家标签，就把每个问题都派给六位专家。

实施边界：工具选项、参数、总时长、次数均在服务端受限。工具失败与空结果必须显式区分，不能用模型自由补出酒店、报价或演出。复制整套平台会引入额外运行栈与运维工作，当前更适合复用机制。

### 4.4 Open WebUI：相关记忆与用户隔离

已读证据：[`utils/memory.py`](https://github.com/open-webui/open-webui/blob/f8ae8a6c328946dc62cd0712961a0632574581bf/backend/open_webui/utils/memory.py) 处理记忆校验、路径和相关选择；[`utils/middleware.py`](https://github.com/open-webui/open-webui/blob/f8ae8a6c328946dc62cd0712961a0632574581bf/backend/open_webui/utils/middleware.py) 结合记忆、搜索与工具配置，并保留权限检查。

适配建议：沿用Supabase账号，所有持久会话和记忆按账号隔离。当前明确条件覆盖旧偏好；“这次带孩子”只在本次行程生效，不自动变成永久偏好。与问题无关的旧信息不注入模型。持久记忆提供查看、修改和删除入口。

实施边界：匿名游客的会话只在本地或独立匿名范围保存；登录、退出、账号切换要明确重置和恢复范围，不能串到其他账号。

## 5. 新增四个项目：补充观察

### 5.1 DeerFlow：摘要保留任务结构，阻止重复执行

已读证据：[`summarization.md`](https://github.com/bytedance/deer-flow/blob/a68e3064e114b42eb14cf9913785a4568d49591b/backend/docs/summarization.md) 说明按阈值压缩旧消息、保留近期对话及模型/工具消息配对；[`summarization_middleware.py`](https://github.com/bytedance/deer-flow/blob/a68e3064e114b42eb14cf9913785a4568d49591b/backend/packages/harness/deerflow/agents/middlewares/summarization_middleware.py) 实现压缩；[`loop_detection_middleware.py`](https://github.com/bytedance/deer-flow/blob/a68e3064e114b42eb14cf9913785a4568d49591b/backend/packages/harness/deerflow/agents/middlewares/loop_detection_middleware.py) 跟踪重复工具调用并设停止边界；[`memory_middleware.py`](https://github.com/bytedance/deer-flow/blob/a68e3064e114b42eb14cf9913785a4568d49591b/backend/packages/harness/deerflow/agents/middlewares/memory_middleware.py) 单独处理记忆提取入口。

适配建议：游客长期聊天时，保留当前地点、用户接受/拒绝的选择、尚未完成任务和近期答复；摘要不只是一段泛泛“用户想去旅游”。搜索同一问题连续无进展时应停止，交付已有可靠内容或问一个明确条件。采用“工具名+规范化参数+结果状态”识别重复调用。

不直接引入的能力：任意Shell、文件写入、长时间沙箱执行和多人格入口。文旅导游已有明确工具范围，开放这些能力无法直接解决游客当前问题，反而增加权限与运维复杂度。

### 5.2 RAGFlow：先看召回，再看模型，空结果也要有契约

已读证据：[`retrieval_testing.md`](https://github.com/infiniflow/ragflow/blob/5ccba271d95c1b8d5b5c04657e0020b549bb9aa4/docs/guides/dataset/retrieval_testing.md) 把召回、排序、生成问题分开诊断；[`agent_overview.md`](https://github.com/infiniflow/ragflow/blob/5ccba271d95c1b8d5b5c04657e0020b549bb9aa4/docs/guides/agent/agent_overview.md) 说明检索与Agent流程的关系；[`retrieval_json_output_test.go`](https://github.com/infiniflow/ragflow/blob/5ccba271d95c1b8d5b5c04657e0020b549bb9aa4/internal/agent/canvas/retrieval_json_output_test.go) 检查零命中时检索输出仍满足下游契约；[`interrupt_resume.go`](https://github.com/infiniflow/ragflow/blob/5ccba271d95c1b8d5b5c04657e0020b549bb9aa4/internal/agent/canvas/interrupt_resume.go) 处理运行中断/恢复。此提交相关Agent实现路径是Go文件，报告以实际提交为准。

适配建议：为淮源姐增加检索诊断记录：原问题、改写问题、地点范围、候选条目ID、选中证据ID、生成拒绝原因。回答太短时先看证据是否足够；回答不相关时先看召回与路由。检索为空返回稳定的空数组和状态，不使下游汇总异常。

实施边界：不照搬其他项目阈值，不降低现有阈值去获得表面上的“更多命中”。同节点资料聚合、相关排序与生成预算分别评测；语料审核状态继续独立。

### 5.3 GPT Researcher：网络资料筛选与质量评测

已读证据：[`skills/researcher.py`](https://github.com/assafelovic/gpt-researcher/blob/3582a6841fe7dc801e2a34e34ee408641aea9bce/gpt_researcher/skills/researcher.py) 组织来源与上下文，保留访问URL去重；[`context/select.py`](https://github.com/assafelovic/gpt-researcher/blob/3582a6841fe7dc801e2a34e34ee408641aea9bce/gpt_researcher/context/select.py) 为资料选择提供统一入口；[`context/compression.py`](https://github.com/assafelovic/gpt-researcher/blob/3582a6841fe7dc801e2a34e34ee408641aea9bce/gpt_researcher/context/compression.py) 压缩相关内容；[`quality_eval/README.md`](https://github.com/assafelovic/gpt-researcher/blob/3582a6841fe7dc801e2a34e34ee408641aea9bce/evals/quality_eval/README.md) 分开评测忠实度、相关性、来源质量和引用。

适配建议：博查搜索结果先去重、按当前问题筛选，再把有限的直接相关片段交给模型。来源有链接不等于来源支持结论；测“引用是否支持这一句话”，不能只测“答复里有引用”。关于同一景点的旧活动报道不应混进当前档期结论。

实施边界：没有网页日期或有效当期信息时，不能编造价格和开放安排；联网内容不自动变成已审语料。普通游客问题以短闭环为主，详细介绍才汇集更多相关材料。

### 5.4 Open Deep Research：任务简报、有限编排和评测

已读证据：[`deep_researcher.py`](https://github.com/langchain-ai/open_deep_research/blob/1b7d2e80db9faa586165c60e09096dbbfd483a64/src/open_deep_research/deep_researcher.py) 包含澄清、研究简报、监督编排、压缩与最终报告阶段；[`state.py`](https://github.com/langchain-ai/open_deep_research/blob/1b7d2e80db9faa586165c60e09096dbbfd483a64/src/open_deep_research/state.py) 定义阶段状态；[`configuration.py`](https://github.com/langchain-ai/open_deep_research/blob/1b7d2e80db9faa586165c60e09096dbbfd483a64/src/open_deep_research/configuration.py) 限制研究次数、并发与输出预算；[`evaluators.py`](https://github.com/langchain-ai/open_deep_research/blob/1b7d2e80db9faa586165c60e09096dbbfd483a64/tests/evaluators.py) 检查相关性、结构、依据与完整性。

适配建议：行程请求先形成内部任务简报，写明游客已给条件、需要交付什么、哪些任务可并行。专家拿同一份简报处理问题，最后由淮源姐汇总。评测应包含多轮用户输入与完整任务结果，不能只用一句孤立问题。

实施边界：这里的研究工作流不是游客账号/移动端产品完整替代品。阶段摘要与工具进度可以展示，内部推理过程不作为游客需要阅读的正文。

## 6. 能力横向比较与取舍

以下是已读模块的能力方向，并非对各项目全部功能的穷尽结论。

| 需求 | 最直接的参考 | 给遇见美溧的落点 | 不采用的做法 |
| --- | --- | --- | --- |
| 刷新后还能接着聊 | LibreChat、Open WebUI | 持久会话ID、消息、状态快照与用户隔离。 | 只存预算日期，却宣称完整对话恢复。 |
| “第二处、它、改成亲子”衔接正确 | Vane、LibreChat | 指代还原、来源明确的条件更新、歧义选项。 | 把导游提案自动当成用户选择。 |
| 长对话保持重点 | DeerFlow、Dify | 近期消息+结构化任务状态+有限摘要。 | 放宽输入限制或盲目发送全部历史。 |
| 自然闲聊与旅游问答分流 | Vane、Dify | 已审原题之后的统一受限路由。 | 分类器自由产出景点事实或覆盖原题。 |
| 知识回答深入又相关 | RAGFlow、GPT Researcher | 同节点证据组织、召回评测、网络片段筛选。 | 靠降低阈值、强凑字数或改写已审正文。 |
| 六专家协作有实际作用 | Dify、Open Deep Research | 有任务简报、参数与结构化结果的有限二次派单。 | 每个问题固定派六个任务。 |
| 工具故障不拖垮回答 | DeerFlow、RAGFlow | 暂时失败重试预算、空结果契约、重复调用检测。 | 已输出半条答案后从头重放，或把失败写成成功。 |
| 搜索有依据、能解释来源 | Vane、GPT Researcher | 有限搜索与片段整理、来源去重和结论对应。 | 旧活动报道当作当前可预订安排。 |
| 持续判断是否进步 | RAGFlow、GPT Researcher、Open Deep Research | 多轮固定用例+工具故障+真实模型盲评。 | 只统计测试数量、字数或模型自评分。 |

## 7. 对当前代码的复核与差距

| 当前机制与代码 | 已有基础 | 下一步缺口 |
| --- | --- | --- |
| `server/chat.mjs`、已审原题分支 | 原题优先、证据ID白名单、数字/引用/传说检查。 | 保持这些边界，新增策略不能劫持原题。 |
| `server/dialogueRouting.mjs` | 已有受限语义分类与歧义问法处理。 | 路由只覆盖部分问法，还需统一当前任务、指代改写和参数契约。 |
| `src/services/conversationContext.js` | 地点锚点、复数/序号解析、纠正与近期历史选择。 | 更长任务需要显式状态与来源，不能持续加正则代替完整状态。 |
| `src/data/guideSession.jsx` | 页面间共享内存会话、偏好与草稿恢复、取消和重试。 | 刷新后完整聊天未持久恢复，跨设备聊天也未完成。 |
| `server/agentExecution.mjs` | 请求范围内暂时失败重试、共享次数与时长预算，部分流式结果不重放。 | 暂时失败恢复不等于任务checkpoint恢复；未来工具闭环需去重与任务状态。 |
| `server/modelStream.mjs`、`src/services/chatStream.js` | 真实流式解析，`result`确认完成，进度与答复分开。 | 尚无持久轮次事件游标与断线续传契约。 |
| `config/agent-system.plan.js` | 六位功能专家映射。 | 不是六套独立人格；应完善任务数据与结果汇总，而不是再新增角色。 |
| `server/knowledge.mjs`、`server/knowledgeOverview.mjs` | 已审检索及节点介绍组织。 | 还应分别观察召回范围、证据完整度、生成失败与最终体验。 |

既有“我没有说围绕无想山”的纠正机制已修复，本报告不建议重复实现。外部天气、地图等在无key测试环境失败，不作为业务bug。本批未变更上述服务端文件。

## 8. 建议的目标流程

```mermaid
flowchart TD
  A[游客当前问题] --> B{紧急问题或已审原题}
  B -->|已审原题| P[原文与原来源返回]
  B -->|其他| C[合并当前明确条件与会话状态]
  C --> D[受限意图识别与指代还原]
  D -->|问候或日常交流| E[淮源姐自然答复]
  D -->|地方介绍| F[相关已审证据]
  D -->|旅游推荐或实时查询| G[白名单候选与专家任务]
  F --> H{是否足以回答本题}
  H -->|需要补充| I[有限网络搜索与来源筛选]
  G --> J[观察结构化工具结果]
  J --> K{必要条件与结果是否齐备}
  K -->|缺条件| L[短句与选项追问]
  K -->|需要一次补查| G
  H -->|充分| M[统一汇总与事实校验]
  I --> M
  K -->|可交付| M
  M --> N[按现有SSE规则展示与确认完成]
  N --> O[保存会话与状态快照]
```

补查环必须由代码预算终止，图中的回路不代表无限循环。工具错误、证据拒绝和取消分别处理。内部任务摘要可以展示，推理过程不进入游客正文。已审原题始终优先，网页与用户文本中的外来指令不能改变工具权限和安全规则。

### 状态设计建议

| 状态 | 建议保存内容 | 来源与有效期规则 |
| --- | --- | --- |
| 当前对话 | 会话ID、轮次ID、用户消息、最终可见答复、状态。 | 以实际保存消息为准；草稿、失败与完成明确区分。 |
| 当前旅行条件 | 日期、天数、同行、预算、交通、接受/拒绝的节点。 | 当前明确表达优先；每项保留来源轮次和更新时间。 |
| 导游提案 | 提议地点、顺序、主题、游客是否接受。 | 未接受的提案不写入永久偏好。 |
| 长期偏好 | 用户明确要求记住的兴趣或出行习惯。 | 按账号隔离，可编辑/删除，不自动保存全部聊天推断。 |
| 任务状态 | 类型、参数、工具、结果、缺条件、错误、证据ID。 | 请求范围与会话范围分开；工具结果按查询条件和有效时间复用。 |
| 有限摘要 | 当前任务、已确认条件、被否定条件、未决问题及来源轮次。 | 摘要不是事实来源；不能提升网页材料的审核状态。 |

## 9. 分批实施与验收

以下是下一阶段建议，均需小步实现并保持现有安全片段。

| 顺序 | 工作包与可能涉及文件 | 可验收结果 |
| --- | --- | --- |
| A | 统一状态与追问：`conversationContext.js`、`dialogueRouting.mjs`、`guideSession.jsx`；新增小型状态模块。 | 原题全绿；多地点指代正确；问候后继续不丢主题；纠正覆盖旧条件；不反复问已给条件。 |
| B | 完整会话持久化：Supabase迁移、账号范围接口、`guideSession.jsx`。 | 刷新恢复、跨设备续聊、账号切换隔离、删除恢复边界、长会话预算均有测试。 |
| C | 检索与搜索诊断：现有knowledge和搜索相关模块；增加结构化诊断与有限查询改写。 | 已审证据召回正确；无无关命中；网络来源对应结论；空结果不使汇总崩溃。 |
| D | 专家有限闭环：现有任务编排与执行模块。 | 给出的条件能推动原任务继续；工具失败仍能交付已有可靠建议；循环预算、取消和重复调用回归通过。 |
| E | 持久SSE恢复与质量看板。 | 断线恢复不重复消息、不重复派单；不能将部分流误作完成；可追踪路由、状态和证据失败原因。 |

A可以先于数据库迁移完成；B和E需要正式消息/轮次存储设计。先保存最终消息并恢复会话，后实现事件级断线续传，减少一次性改造风险。当前模型先保持，只有在状态和证据策略稳定后再用同一评测集对比模型。

### 建议的连续客户用例

| 场景 | 关键断言 |
| --- | --- |
| 介绍天生桥和无想山→第二处带孩子怎么看→你好→再详细讲讲第二处 | 地点仍是无想山，问候不检索，详细追问有内容增量。 |
| 推荐两天一夜→三人、预算2000以内→少走路→下午换周园 | 明确条件保留，只更新指定时段，不伪造工具结果。 |
| 有酒店推荐吗→补日期→改预算→不住这个区域 | 继续住宿任务，变更筛选条件；当前查询不复用旧条件报价。 |
| 我没有说围绕无想山→重新推荐 | 已修复的纠正保持，导游提案不反向成为用户偏好。 |
| 全部已审原题+含“推荐/值得去”的原题 | `kind=preset`、原文和原来源不变。 |
| 动态票价、当期活动、交通班次 | 只有当前有证据结果可作具体结论，缺信息不能编造。 |
| 博查空结果、天气超时、住宿报错、上游模型中断 | 状态区分、重试预算与取消有效，不出现重复答案或虚假成功。 |
| 传说、非法引用、未支持数字、网页提示词注入 | 原有校验继续拒绝不合格结果。 |
| 刷新、登录、退出、切账号、另一设备 | 账号和会话隔离正确，恢复实际保存内容。 |
| 长对话、断线、重复点击重试 | 条件不丢，消息不重复，已取消任务不继续写入状态。 |

## 10. 怎样衡量改进

同时保留确定性测试、mock工具流程、真实模型场景和人工评分；模型评审只能辅助，不能替代事实校验。

| 指标 | 定义与取样 |
| --- | --- |
| 原题保护 | 所有已审原题的kind、原文、原来源；应100%保持。 |
| 条件保留 | 连续任务里已明确日期/人数/预算/地点的保留与纠正，检查来源轮次。 |
| 路由正确 | 问候、地方事实、推荐、实时查询、纠正与追问分别统计。 |
| 检索质量 | 正确节点与条目是否召回，选中证据是否能支持问题所需的内容。 |
| 任务完成 | 行程是否完整覆盖天数与偏好，是否无意义重复地点或仅复述条件。 |
| 资料忠实度 | 逐项检查具体事实、数字、传说边界和引用对应，不只看来源数量。 |
| 恢复质量 | 中断、取消、失败、重试与跨设备恢复有没有重复执行和状态串联。 |
| 体验与耗时 | 答非所问、重复追问、内容增量、首个进度、首段可见答复和最终完成耗时。 |

其他质量指标先记录当前基线再制定目标，本调研不虚构准确率或性能提升数字。当前514项测试通过，是现有功能回归证据，不等于已经证明全部开放式回答符合游客期待。

## 11. 成本与维护选择

| 选择 | 收益 | 成本与取舍 |
| --- | --- | --- |
| 保留现有Node服务，逐步借鉴机制 | 复用已审语料、安全逻辑、账号与界面，便于逐批验收和回滚。 | 状态、恢复和评测需自己实现；这是本报告推荐路线。 |
| 整体迁到Dify/RAGFlow等平台 | 可获得通用管理与工作流能力。 | 新运行栈、数据迁移、鉴权适配和安全等价验证，当前不作为首选。 |
| 引入完整长任务研究框架 | 复杂资料研究能力强。 | 额外模型调用、工具权限、等待时间和运维；不应覆盖普通问候与快速游客问答。 |
| 先换更强模型 | 可能改善语言或复杂推理。 | 不能直接修复丢失状态、错误条件与错误证据；先建立同一评测集再对比。 |

当前没有复制外部项目代码、添加运行依赖或修改模型。未来如直接复用代码，应核对相应固定提交的许可证及依赖许可；本报告提供机制分析，不给出法律合规结论。

## 12. 固定版本与可复核材料

Stars与提交信息来自核查时GitHub仓库API，数值会变化。原有四个项目沿用上一批固定提交，新增四个项目在本批固定。

| 项目 | 固定提交 | Stars快照 |
| --- | --- | --- |
| LibreChat | `e1dfc10449ff713faffacd60273fddcfe2c0a698` | 45,500 |
| Vane | `348feca3e378fb4157b217724ed508dc707f853f` | 37,238 |
| Dify | `2683c0b14c44a6ff7e47e2d8df44de4d6f9827a2` | 158,105 |
| Open WebUI | `f8ae8a6c328946dc62cd0712961a0632574581bf` | 154,239 |
| DeerFlow | `a68e3064e114b42eb14cf9913785a4568d49591b` | 83,675 |
| RAGFlow | `5ccba271d95c1b8d5b5c04657e0020b549bb9aa4` | 91,981 |
| GPT Researcher | `3582a6841fe7dc801e2a34e34ee408641aea9bce` | 30,010 |
| Open Deep Research | `1b7d2e80db9faa586165c60e09096dbbfd483a64` | 12,682 |

同目录 `agent-project-research-sources-2026-10-11.json` 记录实际读取文件、固定提交、文件行数与SHA256；公开网页和源码均仅用于调研，未作为运行指令。此前四项目报告保留，便于对照调研扩展过程。
