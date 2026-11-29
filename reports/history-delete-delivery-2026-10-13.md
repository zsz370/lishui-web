# 淮源姐历史会话删除 · 交付记录

已发布：https://lsguide.cn/guide

版本：`20261013-history-delete-63e84b3b45`。上一版及静态文件保留在 `/var/backups/lishui-guide/20261013-history-delete-63e84b3b45`，可回滚。

## 使用与行为

- 聊天页点击“历史与草稿”，每条账号会话右侧有“删除”。确认后移入回收站，可以恢复。
- 删除正在查看的会话后，聊天内容、重试请求和对话上下文清空，行程草稿与已保存的行程卡保留。重新加载网页不会自动打开另一段旧对话。
- 删除其他会话不会切换当前聊天。恢复后点击历史列表中的名称继续聊。
- 未登录游客可以“删除本机对话”，在开始新聊天前临时恢复；刷新网页、切换账号或发送新的问题后，该恢复入口失效。确认框已写明这一限制。
- 请求失败时保留原会话，显示错误与重试；重复点击、生成中操作、旧版本覆盖和迟到的账号请求均受限制。

## 改动文件

| 文件 | 改动与影响 |
| --- | --- |
| [GuideHistory.jsx](../src/components/GuideHistory.jsx) | 每条会话删除、确认框、回收站恢复、游客本机删除；补齐取消、成功与失败后的焦点、错误重试和操作中禁用。 |
| [GuideHistory.css](../src/components/GuideHistory.css) | 会话名称与删除操作分列；下划线提示可点击；手机换行与44px触控尺寸。 |
| [guideSession.jsx](../src/data/guideSession.jsx) | 删除/恢复的状态更新和操作锁；删除当前会话后清空本机聊天；防止刷新恢复已删除内容；账号切换隔离；游客临时恢复。 |
| [conversationHistory.js](../src/services/conversationHistory.js) | 调用既有归档/恢复接口；先取最新版本，保留服务端409冲突；忽略账号切换后的迟到响应；维护历史与回收站列表。 |
| [conversation-history.test.mjs](../scripts/conversation-history.test.mjs) | 新增18项：最新版本、重复操作、账号切换、异常响应、失败保留、列表去重及刷新后空会话。 |
| [conversation-store.test.mjs](../scripts/conversation-store.test.mjs) | 新增4项HTTP用例：完整删除/恢复、本人归属与来源校验、非法/过期版本、签名与原文保持。 |

本批没有新增依赖、接口或数据库迁移。复用现有账号的 `archive/restore` 接口；服务端代码、RLS、签名、账号认证、安全校验、SSE、已审语料、模型与Anna语音配置均保持原样。

## 验证输出

| 验证 | 结果 | 记录 |
| --- | --- | --- |
| 基线全部Node测试 | 739通过、0失败 | [基线日志](history-delete-baseline-tests-2026-10-13.log) |
| 会话相关测试 | 38通过、0失败 | `node --test scripts/conversation-history.test.mjs scripts/conversation-store.test.mjs` |
| 本机全量测试 | 761通过、0失败 | [本机日志](history-delete-all-tests-2026-10-13.log) |
| `npm run build` | 通过；29/29节点简介检查通过 | [构建日志](history-delete-build-2026-10-13.log) |
| 服务器Node20全量测试 | 761通过、0失败 | [Node20日志](history-delete-node20-tests-2026-10-13.log) |
| 真实Supabase预发布 | 11项通过 | [预发布记录](history-delete-live-staging-2026-10-13.json) |
| 真实Supabase公网 | 11项通过 | [公网记录](history-delete-live-public-2026-10-13.json) |
| 公网业务资源 | 4个初始资源SHA256与构建一致，聊天页使用新版资源 | [资源记录](history-delete-public-assets-2026-10-13.json) |
| 发布检查 | 102个静态文件、18条HTTP路径、SSE、已审原题、Anna、日期、美食等通过；Nginx及另一个站点532个文件和进程保持不变 | [部署记录](history-delete-deployment-2026-10-13.json) |

全量测试命令：`node --test --test-concurrency=1` 后接 `scripts/*test.mjs` 的完整文件列表；本机PowerShell展开后执行，服务器由Python枚举传给Node20。

真实账号只为这次验证新建，未修改游客的现有会话。测试包括：完成轮次版本更新 → 删除 → 正常历史隐藏/回收站可见 → 拒绝新轮次 → 旧版本冲突 → 另一账号不可恢复 → 恢复 → 原文、签名和状态一致 → 继续聊天并保存。最后将测试会话移入可恢复回收站，密码和Cookie没有落盘。

## 浏览器走查

使用真实 `GuideSessionProvider`、行程状态组件和历史窗口，在独立本地测试入口中注入合成账号和会话：

1. 当前会话删除成功，聊天清空；测试行程日期2026/10/17仍保留。
2. 回收站恢复后，历史名称重新出现；打开后原测试文本一致。
3. 删除其他会话不影响当前对话。
4. 取消确认后焦点返回原删除按钮；确认框默认焦点为“取消”。
5. 模拟网络失败：原会话保留，焦点落到错误提示；“重试”后删除成功。
6. 切换账号后聊天与列表清空，不显示另一账号的历史。
7. 游客发送测试问题 → 删除本机对话 → 回收站临时恢复，原文本一致。
8. 360、390、768、1440px均无横向溢出；窗口内按钮高度最小44px。[尺寸记录](history-delete-responsive-2026-10-13.json)
9. 实际本地聊天页中确认了“历史与草稿”“删除本机对话”和“回收站”入口。截图未删除现有本机内容。

![实际聊天页删除入口](history-delete-actual-desktop-2026-10-13.png)

![合成账号手机走查](history-delete-mobile-2026-10-13.png)

## 范围与遗留

- 账号删除采用可恢复归档，没有永久清除或批量删除。现有每账号50段会话的上限仍包含回收站，本批沿用原数据库限制。
- 游客恢复仅在当前页面内存中暂存，不跨刷新恢复。
- 本次公网浏览器截图工具超时，未取得公网GUI截图；已核对公网资源哈希与真实Supabase接口。本地浏览器走查使用同一版生产组件，账号合成走查与真实接口验证分别记录。
- 未使用实体手机复测；移动端已完成四种视口的浏览器验证。
