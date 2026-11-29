import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../server/index.mjs';
import { getConfig } from '../server/core.mjs';

async function listen(t, options) {
  const server = createApi({
    config: { ...getConfig({}), requireOrigin: false, rateLimit: 100, ...options.config },
    providers: options.providers || { translate: async () => ({ content: 'ok' }) },
    knowledge: options.knowledge || { status: () => ({ ready: true }), retrieve: async () => [] },
    accounts: options.accounts,
    conversationKey: options.conversationKey,
    speech: options.speech,
    log: () => {},
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

const post = (base, path, body) => fetch(base + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('生产配置默认要求浏览器 Origin，本地测试可显式关闭', () => {
  assert.equal(getConfig({ NODE_ENV: 'production' }).requireOrigin, true);
  assert.equal(getConfig({ NODE_ENV: 'production', API_REQUIRE_ORIGIN: 'false' }).requireOrigin, false);
  assert.equal(getConfig({ NODE_ENV: 'development' }).requireOrigin, false);
});

test('要求 Origin 时拒绝没有来源的 POST', async t => {
  const base = await listen(t, { config: { requireOrigin: true } });
  const response = await post(base, '/api/translate', { q: '你好', to: 'en', from: 'zh' });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'ORIGIN_DENIED');
});

test('每日全局额度耗尽后返回 429，而不是继续调用供应商', async t => {
  const base = await listen(t, { config: { dailyGlobalLimit: 1, dailyIpLimit: 100 } });
  const first = await post(base, '/api/translate', { q: '你好', to: 'en', from: 'zh' });
  assert.equal(first.status, 200);
  const second = await post(base, '/api/translate', { q: '再见', to: 'en', from: 'zh' });
  assert.equal(second.status, 429);
  assert.equal((await second.json()).error.code, 'DAILY_LIMIT');
});

test('就绪接口报告账号和对话能力，缺少依赖时返回 503', async t => {
  const base = await listen(t, { config: { llm: { key: 'test', model: 'test', base: 'https://api.siliconflow.cn/v1' } } });
  const response = await fetch(base + '/ready');
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.ready, false);
  assert.equal(body.accounts.configured, false);
  assert.equal(body.conversations.configured, false);
});

test('账号与对话签名齐全时就绪接口返回 200', async t => {
  const base = await listen(t, {
    config: { llm: { key: 'test', model: 'test', base: 'https://api.siliconflow.cn/v1' } },
    accounts: { configured: true, secure: true },
    conversationKey: 'a'.repeat(64),
  });
  const response = await fetch(base + '/ready');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ready, true);
  assert.equal(body.accounts.configured, true);
  assert.equal(body.conversations.configured, true);
});
