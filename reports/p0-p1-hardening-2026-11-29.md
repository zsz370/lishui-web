# P0/P1 工程加固记录

日期：2026-11-29（北京时间）
范围：只处理审查中列出的 P0、P1 问题；未部署生产、未连接或修改线上 Supabase 数据。

## P0

### 1. 可复现版本与仓库内容

- 源码、服务端、脚本、测试、配置示例、Supabase 迁移和发布图片全部纳入版本控制范围；`.web_review/`、`runtime.local/`、`test-results/` 等大体积运行快照继续忽略。
- 新增 `.gitattributes` 统一文本换行与二进制识别；新增 `.nvmrc` 和 `package.json` 的 `engines`（Node >=20 <25）。
- 新增 `scripts/run-all-tests.mjs`，固定测试并发为 6，避免小机器上大量本地 HTTP 服务争抢端口。
- 新增 GitHub Actions `.github/workflows/ci.yml`：Node 20 上执行 lint、全部回归、构建和 Playwright。

### 2. /about 路由与票务死链

- `src/services/pageModules.js` 注册 `/about`，`src/App.jsx` 由重定向到登录页改为真实页面，页脚增加"关于与隐私"入口。
- `ticketReference.js` 的 `/about#ticket-reference` 现在可达；浏览器测试确认票务段落存在且不再跳登录页。

### 3. 隐私说明与实际行为一致

`src/pages/About.jsx` 和 `README.md` 已按当前实现重写：

- 游客对话、草稿与偏好在浏览器本地存储，不上传账号数据库；
- 登录后对话写入 Supabase，回收站二次确认后可永久删除；
- 行程仅在"保存到账号"时上传；
- 在线朗读使用服务端 CosyVoice2 anna，离线演示使用设备声音；
- 列出模型、搜索、天气、地图、住宿、翻译和语音服务，以及日志保留与删除方式。

新增浏览器断言：关于页必须出现"提问、对话与账号怎样保存"，且不得再出现"本站后端不建立对话数据库"。

### 4. 账号数据生命周期

- 新增迁移 `supabase/migrations/202611290001_account_data_purge.sql`：仅授予 `authenticated` 本人归属范围的 `DELETE`，删除策略按 `auth.uid() = user_id`。
- 新增 `POST /api/account/cards/:id/purge`、`POST /api/account/conversations/:id/purge`，都要求先读最新版本并带 `revision`，冲突返回 409。
- 新增 `POST /api/account/password`，复用新账号的 8-15 位大小写数字强度规则。
- 前端：对话回收站增加"永久删除"，行程回收站增加"永久删除"，账号页增加"修改密码"。
- `supabase/tests/data_api_permissions.sql` 更新为检查 DELETE 权限和所有者策略。

**部署前必须执行第三个迁移**；未执行时永久删除接口会返回数据库权限错误，不会伪装成功。

## P1

### 5. API 防滥用与就绪检查

- 生产环境默认要求浏览器 `Origin`（`API_REQUIRE_ORIGIN`，未配置时按 `NODE_ENV=production` 判定），直接 POST 无来源请求返回 403。
- 新增按 IP 并发上限（默认 2）、每日 IP 额度（默认 500）和每日全局额度（默认 5000）；额度用尽返回 429 `DAILY_LIMIT`。
- `/ready` 现在同时检查知识库、LLM、Supabase 账号配置和对话签名密钥；任一缺失返回 503。
- API 响应新增 `X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、`Cross-Origin-Resource-Policy`。
- 新增 `config/integrations.env.production.example` 与完整 `config/deployment/nginx-site.conf.example`，包含 SPA 深链回退、静态缓存、CSP/HSTS 和真实 IP 说明。

### 6. 自动化测试与无障碍

- 引入 ESLint 9、Playwright、`@axe-core/playwright`；新增 `npm run lint`、`npm run test:e2e`、`npm run test:a11y`、`npm run test:all`。
- 浏览器测试 17 项：10 条路由直接打开、`/about` 内容、移动端横向溢出、减少动态回退、SSE 一轮问答、3 个页面的 WCAG A/AA 严重级扫描。
- 修复 About 与行程空状态的对比度问题（`#9da68d` 等改为 `#5b6b4f`）。

### 7. 版本与依赖

- Vite 升到 6.4.6；`npm audit` 现为 0 漏洞（含开发依赖）。
- `sharp` 作为开发脚本依赖用于生成响应式图片，不进入浏览器包。

### 8. 首屏与图片

- Vite 输出拆出 `react-vendor`、`router-vendor`、`icons-vendor`；主入口由约 489 kB / gzip 173 kB 降到约 249 kB / gzip 94 kB。
- 新增 `npm run assets:responsive`，为 32 张节点/图鉴照片生成 360/720/1080 宽 WebP，并通过 `generatedPhotos` 接入 `Photo`，保留原图作为回退与最大宽度候选。
- 移除全局入口里无条件的 `DesignPreview.css`，仅开发对比工具加载。

### 9. 减少动态与数字人

- `GuideMedia` 检测 `prefers-reduced-motion`，命中时使用静态海报。
- 对话页增加"暂停动态形象/恢复动态形象"开关。
- 新增单元测试和 Playwright 断言。

### 10. SEO 与分享

- `index.html` 增加 canonical、Open Graph、Twitter Card 和 theme-color。
- 新增 `public/sitemap.xml`，`robots.txt` 指向 sitemap。

## 验证结果

| 检查 | 结果 |
| --- | --- |
| `npm run lint` | 0 errors，39 warnings（未使用变量与 Hook 依赖提示，未阻断） |
| `node scripts/run-all-tests.mjs` | 1017 通过，0 失败 |
| `npm run build` | 通过 |
| `npx playwright test`（Edge） | 17 通过 |
| `npm audit` | 0 漏洞 |
| `npm audit --omit=dev` | 0 漏洞 |

## 仍需人工/线上完成

1. 在 Supabase 按顺序执行第三个迁移，并运行 `supabase/tests/data_api_permissions.sql` 只读核查。
2. 用真实账号验证修改密码、对话永久删除、行程永久删除与跨设备恢复。
3. 按生产环境示例配置 Nginx、真实 IP 和 `API_ALLOWED_ORIGINS`；Cloudflare 前置时配置可信 real-IP。
4. 部署后检查 `/ready` 为 200，并复验根域/www、备案与新设备。
5. 提交当前源码与文档到远程仓库；本记录只完成本地修改与验证，未推送。

## 已知限制

- 账号仍不支持自助注销和邮箱找回密码；本次只补充了修改密码和数据逐项永久删除，注销需要额外的服务端删除流程与平台策略。
- 浏览器测试使用本机 Edge，CI 使用 Chromium；Safari 与真实低端手机仍需人工验收。
- 39 条 lint warning 主要是历史代码的未使用变量和 Hook 依赖，未在本次集中重构，避免扩大改动面。

## 2026-11-29 生产部署结果

- 发布版本：`20261129-p0p1-hardening-cc50c7b4f5`
- 上一版本：`20261014-atlas-speech-9c75858eb6`
- API 工作目录：`/home/zhangpanhh/apps/lishui-web/releases/20261129-p0p1-hardening-cc50c7b4f5`
- 回滚备份：`/var/backups/lishui-guide/20261129-p0p1-hardening-cc50c7b4f5`
- 发布包：510 个文件，tar SHA256 `1ecd328a13aaedc1b11894a3fb1057e494821fa3af3a0eadb1600a3330f8869d`
- 静态站：`/var/www/lsguide`，入口资源 `/assets/index-C4ZYh67m.js`
- 首次部署在 smoke test 阶段因 root 无法覆盖 `/tmp` 下属于其他用户的旧临时文件而失败，脚本已自动回滚；改为 `mktemp` 临时目录后第二次部署成功。

### 生产复核

| 检查 | 结果 |
| --- | --- |
| `systemctl is-active lishui-guide-api` | active |
| 服务 WorkingDirectory | 新版本目录 |
| `/health` | 200 |
| `/ready` | 200；知识库、LLM、账号、对话签名均 configured |
| 无 Origin 的 `POST /api/chat` | 403 `ORIGIN_DENIED` |
| 带 `Origin: https://lsguide.cn` 的 `POST /api/chat` | 200，返回已审 preset |
| 公网 `/`、`/about`、`/guide`、`/atlas`、`/itinerary`、`/login` | 200 |
| 公网入口资源与 `/sitemap.xml` | 200 |
| 公网 `/api/account/session` | 200，configured true |
| 公网 `POST /api/chat` | 200，已审 preset |
| 公网 `POST /api/chat/stream` | 200，ready + result SSE |
| 新账号接口未登录访问 | `password`、`cards/:id/purge`、`conversations/:id/purge` 均 401 |
| Nginx 站点配置 mtime | 2026-10-06，本次未修改 |
| cyberemotionlab 配置 mtime | 2026-10-22，本次未修改 |
| 3000 端口原站点 | 仍在监听 |
| 生产浏览器 smoke | 7/7 通过，控制台无错误 |

生产浏览器 smoke 覆盖：首页、关于页隐私标题、旧隐私文案移除、导游页真实 SSE 问答、行程页、登录页。脚本为 `scripts/production-smoke.mjs`。

### 仍需真实账号验证

以下项目需要登录真实账号，未使用生产测试账号，避免留下无法自助注销的测试用户：

1. 修改密码，退出后用新密码重新登录；
2. 保存一张行程卡，移入回收站后永久删除；
3. 创建一段登录态对话，移入回收站后永久删除；
4. 另一浏览器登录，确认删除前可见、删除后不可见。

如果永久删除返回 503 `ACCOUNT_DATA_PERMISSION`，说明 Supabase 第三个迁移尚未执行或权限未生效；数据不会被误删。
