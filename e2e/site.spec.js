import { test, expect } from '@playwright/test';
import { dismissEntrance, mockApi } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

const routes = ['/', '/guide', '/about', '/nodes', '/nodes/n_tsq', '/atlas', '/itinerary', '/login', '/services', '/culture/dragon'];

for (const path of routes) {
  test(`路由可直接打开并渲染：${path}`, async ({ page }) => {
    await page.goto(path);
    if (path === '/') await dismissEntrance(page);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.getByText('没有找到这一页')).toHaveCount(0);
  });
}

test('关于与隐私页可访问，票务来源不再跳到登录页', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { name: '提问、对话与账号怎样保存' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '门票参考与核对范围' })).toBeVisible();
  await expect(page.getByText('本站后端不建立对话数据库')).toHaveCount(0);
});

test('移动端页面没有横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/guide', '/about', '/atlas', '/itinerary']) {
    await page.goto(path);
    if (path === '/') await dismissEntrance(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(1);
  }
});

test('减少动态时数字人使用静态海报', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/guide');
  const portrait = page.locator('.guide-presence .guide-portrait img').first();
  await expect(portrait).toHaveAttribute('src', /poster\.webp/);
});

test('访客可以通过 SSE 完成一轮问答', async ({ page }) => {
  await page.goto('/guide');
  await page.getByLabel('向淮源姐提问').fill('你好');
  await page.getByRole('button', { name: '发送问题' }).click();
  await expect(page.getByText('你好，我是淮源姐。想聊什么都可以。').first()).toBeVisible();
});
