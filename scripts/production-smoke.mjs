import { chromium } from '@playwright/test';

const base = process.env.PROD_BASE_URL || 'https://lsguide.cn';
const channel = process.env.PLAYWRIGHT_CHANNEL || undefined;
const browser = await chromium.launch({ channel, headless: true });
const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 900 } });
const consoleErrors = [];
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('pageerror', error => consoleErrors.push('pageerror: ' + error.message));
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
}
try {
  await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  const skip = page.getByRole('button', { name: '跳过开场' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.waitForTimeout(800);
  check('首页 title', (await page.title()).includes('遇见美溧'), await page.title());
  check('首页 h1', await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 30000 }).then(() => true).catch(() => false));

  await page.goto(base + '/about', { waitUntil: 'domcontentloaded', timeout: 60000 });
  let aboutOk = true;
  try { await page.getByRole('heading', { name: '提问、对话与账号怎样保存' }).waitFor({ state: 'visible', timeout: 30000 }); } catch { aboutOk = false; }
  check('关于页隐私标题', aboutOk);
  check('旧隐私文案已移除', (await page.getByText('本站后端不建立对话数据库').count()) === 0);

  await page.goto(base + '/guide', { waitUntil: 'domcontentloaded', timeout: 60000 });
  const input = page.getByLabel('向淮源姐提问');
  await input.fill('天生桥是天然的还是人工的？');
  await page.getByRole('button', { name: '发送问题' }).click();
  await page.waitForFunction(
    // eslint-disable-next-line no-undef
    () => document.body.innerText.includes('天生') && document.body.innerText.includes('人工'),
    null,
    { timeout: 60000 },
  );
  check('生产站 SSE 问答渲染', true);

  await page.goto(base + '/itinerary', { waitUntil: 'domcontentloaded', timeout: 60000 });
  check('行程页 h1', await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 30000 }).then(() => true).catch(() => false));

  await page.goto(base + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
  check('登录页 h1', await page.getByRole('heading', { name: '登录遇见美溧' }).waitFor({ state: 'visible', timeout: 30000 }).then(() => true).catch(() => false));
} catch (error) {
  check('browser flow', false, error.message);
} finally {
  await page.screenshot({ path: 'reports/production-smoke-2026-11-29.png', fullPage: false }).catch(() => {});
  await browser.close();
}
const failed = checks.filter(item => !item.ok);
console.log('CONSOLE_ERRORS', JSON.stringify(consoleErrors.slice(0, 10)));
console.log('RESULT', failed.length ? 'FAIL' : 'PASS', checks.length, 'checks');
process.exit(failed.length ? 1 : 0);
