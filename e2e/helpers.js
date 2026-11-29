export const speaker = { id: '01_huaiyuanjie', name: '淮源姐' };

export async function mockApi(page) {
  await page.route('**/api/account/session', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ configured: true, user: null }),
  }));
  await page.route('**/api/weather', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'UPSTREAM_FAILED', message: '端到端测试未连接天气服务' } }) }));
  await page.route('**/api/chat/stream', route => {
    const result = {
      kind: 'casual', speaker,
      content: '你好，我是淮源姐。想聊什么都可以。',
      source: '开放对话 · AI生成', sources: [], links: [],
      operations: { trace: [{ taskId: 'conversation', status: 'completed' }] },
    };
    const events = [
      ['ready', { requestId: 'e2e', startedAt: new Date().toISOString() }],
      ['progress', { taskId: 'conversation', status: 'running', label: '正在回答' }],
      ['answer', { type: 'delta', taskId: 'conversation', delta: '你好，我是淮源姐。' }],
      ['answer', { type: 'complete', taskId: 'conversation', reply: result }],
      ['result', result],
    ];
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`).join('') });
  });
}

export async function dismissEntrance(page) {
  const skip = page.getByRole('button', { name: '跳过开场' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
}
