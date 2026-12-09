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

test('对话页顶部有风景头图，标题压在图上', async ({ page }) => {
  await page.goto('/guide');
  await expect(page.locator('.page-hero .section-bg')).toBeVisible();
  await expect(page.locator('.page-hero h1')).toHaveText('这一程，和淮源姐聊聊。');
});

test('减少动态时数字人使用静态海报', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/guide');
  const portrait = page.locator('.guide-presence .guide-portrait img').first();
  await expect(portrait).toHaveAttribute('src', /poster\.webp/);
});

test('默认展示站立动图，暂停后回到静态海报', async ({ page }) => {
  await page.goto('/guide');
  const portrait = page.locator('.guide-presence .guide-portrait img').first();
  await expect(portrait).toHaveAttribute('src', /idle\.webp/);
  await page.getByRole('button', { name: '暂停动态形象' }).click();
  await expect(portrait).toHaveAttribute('src', /poster\.webp/);
});

test('访客可以通过 SSE 完成一轮问答', async ({ page }) => {
  await page.goto('/guide');
  await page.getByLabel('向淮源姐提问').fill('你好');
  await page.getByRole('button', { name: '发送问题' }).click();
  await expect(page.getByText('你好，我是淮源姐。想聊什么都可以。').first()).toBeVisible();
});

test('只有真的压缩更早对话时才显示压缩提示', async ({ page }) => {
  await page.route('**/api/chat/stream', route => {
    const dropped = /压缩/.test(route.request().postDataJSON()?.question || '') ? 2 : 0;
    const result = {
      kind: 'guide', speaker: { id: '01_huaiyuanjie', name: '淮源姐' },
      content: '这是答复正文。', sources: [], links: [],
      diagnostics: { contextCompressed: { droppedTurns: dropped, droppedMessages: dropped * 2, since: 3 } },
    };
    const body = [['ready', { requestId: 'compress', startedAt: new Date().toISOString() }], ['result', result]]
      .map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join('');
    route.fulfill({ status: 200, contentType: 'text/event-stream', body });
  });
  await page.goto('/guide');
  await page.getByLabel('向淮源姐提问').fill('第一个问题');
  await page.getByRole('button', { name: '发送问题' }).click();
  await expect(page.getByText('这是答复正文。').first()).toBeVisible();
  await expect(page.locator('.guide-compressed-note')).toHaveCount(0);
  await page.getByLabel('向淮源姐提问').fill('压缩');
  await page.getByRole('button', { name: '发送问题' }).click();
  await expect(page.getByText('已压缩更早的 2 轮对话')).toBeVisible();
});
test('登录页使用画报式双栏布局', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('.account-auth-layout')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText('登录遇见美溧');
  await expect(page.locator('.account-auth-card .account-form')).toBeVisible();
});

test('图鉴可在画册翻阅与全览网格之间切换', async ({ page }) => {
  await page.goto('/atlas');
  await expect(page.locator('.atlas-book').first()).toBeVisible();
  await page.getByRole('button', { name: '全览网格' }).click();
  await expect(page).toHaveURL(/view=all/);
  await expect(page.locator('.atlas-category-grid').first()).toBeVisible();
  await page.getByRole('button', { name: '画册翻阅' }).click();
  await expect(page.locator('.atlas-book').first()).toBeVisible();
});

test('对话内嵌住宿、地图与行程卡，且不重复时段前缀', async ({ page }) => {
  const result = {
    kind: 'planning',
    speaker: { id: '01_huaiyuanjie', name: '淮源姐' },
    content: '可以先看天生桥的河谷，再到无想山慢慢走。',
    source: '知识库行程推荐', sources: [], links: [],
    stayData: { provider: '飞猪 FlyAI', checkedAt: new Date().toISOString(), query: { checkInDate: '2026-12-05', checkOutDate: '2026-12-06' }, ratingUnavailable: false, hotels: [
      { name: '全季南京溧水酒店', price: '¥268', score: 4.8, hotelType: '舒适型', address: '溧水区永阳街道', url: 'https://example.com/hotel' }
    ] },
    mapData: { provider: '高德地图', places: [{ name: '天生桥景区', address: '溧水区洪蓝街道', region: '南京 · 溧水', url: 'https://example.com/map' }] },
    recommendedPlan: { title: '溧水两天一夜慢游', days: 2, nights: 1, date: '2026-12-05', stops: [
      { nodeId: 'n_tsq', day: 1, period: '上午', role: 'visit', note: '上午：看桥与河谷' },
      { nodeId: 'n_wx', day: 2, period: '上午', role: 'visit', note: '上午：人文山水' }
    ] }
  };
  await page.route('**/api/chat/stream', route => {
    const events = [
      ['ready', { requestId: 'rich', startedAt: new Date().toISOString() }],
      ['answer', { type: 'complete', taskId: 'planning_summary', reply: result }],
      ['result', result]
    ];
    const body = events.map(item => 'event: ' + item[0] + '\ndata: ' + JSON.stringify(item[1]) + '\n\n').join('');
    route.fulfill({ status: 200, contentType: 'text/event-stream', body });
  });
  await page.goto('/guide');
  await page.getByLabel('向淮源姐提问').fill('帮我安排两天，顺便看看住宿');
  await page.getByRole('button', { name: '发送问题' }).click();
  await expect(page.getByText('住宿候选')).toBeVisible();
  await expect(page.getByText('全季南京溧水酒店')).toBeVisible();
  await expect(page.getByText('地图定位')).toBeVisible();
  await expect(page.getByText('天生桥景区')).toBeVisible();
  await expect(page.getByText('溧水两天一夜慢游')).toBeVisible();
  await expect(page.getByText('上午：看桥与河谷')).toHaveCount(1);
  await expect(page.getByText('上午：上午：看桥与河谷')).toHaveCount(0);
});

test('我的行程采用目录行按需编辑，右侧总览不与淮源姐遮挡，可弹窗导出长图', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/itinerary');
  await page.locator('.itinerary-more-drafts summary').click();
  await page.locator('.itinerary-theme-list li').filter({ hasText: '秦淮源头的人文一日' }).getByRole('button', { name: '载入草案' }).click();
  await expect(page.locator('.itinerary-stop')).toHaveCount(4);
  await expect(page.locator('#date-n_tsq')).toHaveCount(0);

  await page.locator('.itinerary-layout').scrollIntoViewIfNeeded();
  const overlaps = await page.evaluate(() => {
    const dock = document.querySelector('.guide-dock').getBoundingClientRect();
    const preview = document.querySelector('.itinerary-preview').getBoundingClientRect();
    return !(dock.right <= preview.left || dock.left >= preview.right || dock.bottom <= preview.top || dock.top >= preview.bottom);
  });
  expect(overlaps).toBe(false);

  const smallControl = await page.evaluate(() => [...document.querySelectorAll('.itinerary-stop-controls button')]
    .some((button) => { const r = button.getBoundingClientRect(); return r.width < 44 || r.height < 44; }));
  expect(smallControl).toBe(false);

  await page.locator('.itinerary-stop-controls button', { hasText: '编辑' }).first().click();
  await expect(page.locator('#date-n_tsq')).toBeVisible();
  await page.locator('.itinerary-stop-controls button', { hasText: '收起' }).first().click();
  await expect(page.locator('#date-n_tsq')).toHaveCount(0);

  await page.getByRole('button', { name: '预览与导出随身长图' }).click();
  await expect(page.getByRole('heading', { name: '随身行程卡' })).toBeVisible();
  await expect(page.locator('.itinerary-export-figure img')).toHaveAttribute('src', /^data:image\/png/);
  await page.getByRole('button', { name: '关闭窗口' }).click();
  await expect(page.locator('.itinerary-export-figure')).toHaveCount(0);
});
