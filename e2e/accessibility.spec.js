import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { dismissEntrance, mockApi } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

for (const [path, label] of [['/about', '关于与隐私'], ['/guide', '导游对话'], ['/itinerary', '我的行程'], ['/nodes', '发现溧水'], ['/nodes/n_tsq', '风物名片'], ['/services', '出行服务'], ['/login', '登录'], ['/culture/dragon', '文化小任务']]) {
  test(`${label}通过严重级别无障碍扫描`, async ({ page }) => {
    await page.goto(path);
    if (path === '/') await dismissEntrance(page);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const severe = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    expect(severe, severe.map(item => `${item.id}: ${item.description}`).join('\n')).toEqual([]);
  });
}
