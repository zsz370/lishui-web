# Supabase 邮件核查与兼容性复验

核查日期：2026/10/20（北京时间）。范围：用户提供的邮件截图、官方公告、本地账号适配器与迁移、线上只读接口。

## 两封邮件的影响

1. **低活跃暂停通知**：Free 项目在连续7天低活跃时可能被暂停。这是平台可用性规则，访问网站首页或向本地 Agent 提问不能保证数据库满足活跃要求。项目暂停后应从控制台恢复；如需确保不因低活跃暂停，应由所有者评估 Pro。本次没有升级套餐、设置定时保活或修改线上数据库。
2. **10月30日 Data API 授权变更**：既有表保留当前权限，新建或重建的 `public` 表需显式授权。项目两个建表迁移已经显式向 `authenticated` 授予 `SELECT / INSERT / UPDATE`，三个业务表都启用强制 RLS；会话 RPC 使用调用者权限并单独授予执行权限。后台只使用 publishable key 配合用户 JWT，无需照抄示例给匿名用户开放账号表，也无需给全部表或 service_role 增加权限。

官方依据：

- [Data API 授权变更公告](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)
- [生产可用性说明](https://supabase.com/docs/guides/deployment/going-into-prod#availability)

## 当前只读探测

- 本地私有配置指向邮件中的项目 `fxqkollpvywpnxtjnfqh`，未输出密钥。
- Supabase `/auth/v1/settings` 返回200。
- 三张业务表分别以匿名身份请求 `select=id&limit=0`，均返回401、PostgreSQL代码42501，符合禁止匿名访问的要求，没有读取用户记录。
- `https://lsguide.cn/` 返回200，`/api/account/session` 返回200、已配置、游客未登录。

以上检查没有发现暂停错误，不等于承诺未来不会暂停，也未验证真实账号的线上读写或控制台套餐状态。

## 修复与文件

- `server/supabase-accounts.mjs`：Data API 的42501权限错误改为503 `ACCOUNT_DATA_PERMISSION`，不会误报用户名密码错误或登录过期。真正的认证错误仍保留401，内部SQL提示、表名和凭据不传给游客。
- `scripts/supabase-compatibility.test.mjs`：新增12项用例，覆盖401/403权限错误、行程/会话/RPC、有效登录保留、真实认证失败、上游不可用和错误信息隔离。
- `supabase/tests/data_api_permissions.sql`：新增只读权限核查，不修改权限、不读取业务记录，检查三张表、匿名隔离、强制RLS与会话RPC。
- `README.md`：补齐迁移顺序、权限与平台暂停说明，校正会话保存说明。
- `scripts/answer-alignment.test.mjs`、`scripts/latest-conditions.test.mjs`、`scripts/question-tasks.test.mjs`：4条既有住宿用例的固定日期已过期，为这些测试固定Date时钟。未修改业务日期校验、查询逻辑或断言。

建表迁移、已审内容、账号隔离策略未更改。本批改动保存在本地，尚未发布；参赛压缩包没有更新。

## 验证

| 检查 | 结果 |
| --- | --- |
| 修改前账号/头像/会话基线 | 66通过，0失败 |
| 权限错误复现 | 新增用例确认原代码把数据权限错误误报为401 |
| 修复后账号与会话回归 | 78通过，0失败 |
| 固定日期用例复验 | 123通过，0失败 |
| 全量 `node --test scripts/*test.mjs` | 1006通过，0失败，0跳过 |
| `npm run build` | 通过 |
| `node --check server/supabase-accounts.mjs` | 通过 |
| 临时 PostgreSQL 无默认表授权环境 | 两个迁移成功，权限核查通过 |
| 真实 PostgreSQL 行程 RLS 测试 | 本人读写、回收恢复成功，跨账号、匿名和永久删除被阻止 |
| 真实 PostgreSQL 会话 RPC 测试 | 本人轮次保存成功，跨账号读取、修改和RPC调用被阻止 |

临时数据库只使用合成数据，已停止，未连接或写入线上数据库。SQL与测试输出位于本目录 `supabase-email-*.log`、`supabase-postgres-2026-10-20.log`。这些检查不能替代真实游客账号的线上端到端验证。
