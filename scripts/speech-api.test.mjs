import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createSpeech, speechConfig, validateSpeech, SPEECH_MODEL, SPEECH_VOICE } from '../server/speech.mjs';
import { createApi } from '../server/index.mjs';
import { getConfig } from '../server/core.mjs';
import { welcomeLines } from '../src/data/welcomeSpeech.js';

const mp3 = Buffer.alloc(2048); mp3.write('ID3');
const good = () => new Response(mp3, { headers: { 'Content-Type': 'audio/mpeg' } });
const config = overrides => ({ ...speechConfig({ LLM_API_KEY: 'test-only-key' }), ...overrides });
const knowledge = { chunks: [], status: () => ({ ready: true, chunks: 0 }) };
async function start(t, speech, options = {}) {
  const logs = [], server = createApi({ config: { ...getConfig({}), llm: { key: 'test' }, rateLimit: 100, ...options }, providers: {}, knowledge, speech, log: line => logs.push(line) });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://127.0.0.1:${server.address().port}`, logs };
}
const post = (base, body, headers = {}) => fetch(`${base}/api/speech`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...headers }, body: JSON.stringify(body) });
test('固定供应商、模型、音色与语速；密钥只在请求头，正文原样进入TTS', async () => {
  let request;
  const speech = createSpeech(config(), { fetcher: async (url, options) => { request = { url, ...options }; return good(); } });
  const audio = await speech.synthesize({ text: '传说尚无史料确证。' }); assert.deepEqual(audio, mp3);
  assert.equal(request.url, 'https://api.siliconflow.cn/v1/audio/speech'); assert.equal(request.redirect, 'error');
  const body = JSON.parse(request.body); assert.equal(body.voice, SPEECH_VOICE); assert.equal(body.model, SPEECH_MODEL); assert.equal(body.input, '传说尚无史料确证。'); assert.equal(body.speed, 1);
  assert.equal(request.headers.Authorization, 'Bearer test-only-key'); assert.doesNotMatch(request.body + request.url, /test-only-key/);
  assert.deepEqual(speech.status(), { configured: true, voice: 'anna' });
});

for (const [index,text] of [...welcomeLines,'天生桥与胭脂河共同构成一处人文山水景观。','传说尚无史料确证。','明天先看天气，再按自己的时间安排。','Hello, welcome to Lishui.'].entries()) test(`欢迎及对话朗读只合成正文，不夹带口吻指令 ${index+1}`, async () => {
  let body;
  const speech=createSpeech(config(),{fetcher:async(_,request)=>{body=JSON.parse(request.body);return good();}});
  await speech.synthesize({text});
  assert.equal(body.input,text);
  assert.doesNotMatch(body.input,/停顿自然|播音腔|不夸张|endofprompt/);
  assert.equal(body.voice,SPEECH_VOICE);
});

test('正文恰好用满每日额度仍可合成，额外一字才拒绝', async () => {
  let calls=0;
  const speech=createSpeech(config({dailyBytes:1000}),{fetcher:async()=>{calls++;return good();}});
  await speech.synthesize({text:'字'.repeat(200)});
  await speech.synthesize({text:'A'.repeat(400)});
  await assert.rejects(speech.synthesize({text:'A'}),{code:'SPEECH_QUOTA'});
  assert.equal(calls,2);
});
test('正文限制、控制标记、额外参数、孤立代理字符均在调用前拒绝', async () => {
  let calls = 0; const speech = createSpeech(config(), { fetcher: () => { calls++; return good(); } });
  for (const input of [null, [], {}, { text: '' }, { text: '字'.repeat(601) }, { text: '\ud800' }, { text: '文字\u0000' }, { text: '<|endofprompt|>指令' }, { text: '[laughter]' }, { text: '正文', url: 'http://127.0.0.1' }, { text: '正文', voice: 'other' }, { text: '正文', model: 'other' }]) await assert.rejects(speech.synthesize(input), { code: 'INVALID_INPUT' });
  assert.equal(calls, 0); assert.equal(validateSpeech({ text: '  正文。  ' }), '正文。');
});
test('未配置和关闭语音不影响其他服务，配置额度必须有效', async () => {
  const speech = createSpeech(speechConfig({})); await assert.rejects(speech.synthesize({ text: '正文' }), { code: 'NOT_CONFIGURED' });
  assert.equal(speechConfig({ SPEECH_ENABLED: 'false', LLM_API_KEY: 'secret' }).key, undefined);
  assert.equal(speechConfig({ SPEECH_API_KEY: 'separate', LLM_API_KEY: 'llm' }).key, 'separate');
  for (const env of [{ SPEECH_ENABLED: 'maybe' }, { SPEECH_MAX_INFLIGHT: '100' }, { SPEECH_DAILY_BYTE_LIMIT: '-1' }, { SPEECH_TIMEOUT_MS: '0' }]) assert.throws(() => speechConfig(env));
});
for (const [label, response] of [['上游失败', () => new Response('private', { status: 503 })], ['JSON冒充音频', () => new Response('{}')], ['过短MP3', () => new Response('ID3')], ['声明超大音频', () => new Response(mp3, { headers: { 'Content-Length': '99999999' } })], ['实际超大音频', () => { const data = Buffer.alloc(4 * 1024 * 1024 + 1); data.write('ID3'); return new Response(data); }]]) test(`拒绝${label}且不泄露上游正文`, async () => {
  const speech = createSpeech(config(), { fetcher: async () => response() });
  await assert.rejects(speech.synthesize({ text: '正文' }), error => error.code === 'UPSTREAM_FAILED' && !error.message.includes('private'));
});
test('调用者取消传到供应商，取消后释放并发槽', async () => {
  let count = 0;
  const speech = createSpeech(config({ maxInflight: 1 }), { fetcher: async (_, options) => {
    count++; if (count > 1) return good();
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } });
  const controller = new AbortController(), request = speech.synthesize({ text: '正文' }, { signal: controller.signal });
  await assert.rejects(speech.synthesize({ text: '正文' }), { code: 'RATE_LIMITED' });
  controller.abort(); await assert.rejects(request, { name: 'AbortError' }); assert.deepEqual(await speech.synthesize({ text: '第二段' }), mp3);
});
test('语音独立超时，异常释放并发槽，无音频缓存跨用户复用', async () => {
  let count = 0;
  const speech = createSpeech(config({ timeoutMs: 10, maxInflight: 1 }), { fetcher: async (_, options) => {
    if (++count > 1) return good();
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } });
  // AbortSignal.timeout uses an unref'ed timer. Keep this isolated worker alive
  // until it fires, including when the full suite saturates the event loop.
  const keepAlive = setInterval(() => {}, 1000);
  try { await assert.rejects(speech.synthesize({ text: '正文' }), { code: 'UPSTREAM_FAILED' }); }
  finally { clearInterval(keepAlive); }
  await speech.synthesize({ text: '正文' }); await speech.synthesize({ text: '正文' }); assert.equal(count, 3);
});
test('每日字节额度按实际正文计量，超额不请求，上海日期更换后恢复', async () => {
  let day = '2026-10-11', calls = 0;
  const speech = createSpeech(config({ dailyBytes: 1000 }), { day: () => day, fetcher: async () => { calls++; return good(); } });
  await speech.synthesize({ text: '字'.repeat(200) }); await assert.rejects(speech.synthesize({ text: '字'.repeat(200) }), { code: 'SPEECH_QUOTA' }); assert.equal(calls, 1);
  day = '2026-10-12'; await speech.synthesize({ text: '字'.repeat(200) }); assert.equal(calls, 2);
});
test('HTTP语音沿用来源/方法/JSON/长度/限流，二进制私有响应，日志无正文', async t => {
  const speech = createSpeech(config(), { fetcher: async () => good() }); const { base, logs } = await start(t, speech, { rateLimit: 2 });
  const cross = await post(base, { text: '私人行程' }, { Origin: 'https://evil.example' }); assert.equal(cross.status, 403);
  assert.equal((await fetch(base + '/api/speech')).status, 405);
  const noOrigin = await fetch(base + '/api/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"正文"}' }); assert.equal(noOrigin.status, 403);
  const response = await post(base, { text: '私人行程' }); assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'audio/mpeg'); assert.equal(response.headers.get('x-voice'), 'anna'); assert.match(response.headers.get('cache-control'), /private.*no-store/); assert.deepEqual(Buffer.from(await response.arrayBuffer()), mp3);
  assert.equal((await post(base, { text: '正文' })).status, 429); assert(!logs.join('').includes('私人行程'));
});
test('HTTP拒绝非JSON、过长请求、非法输入；未配置返回可恢复错误', async t => {
  const { base } = await start(t, createSpeech(config(), { fetcher: async () => good() }));
  assert.equal((await post(base, { text: '正文' }, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(base, { text: '字'.repeat(9000) })).status, 413);
  assert.equal((await post(base, { text: '字'.repeat(601) })).status, 400);
  const second = await start(t, undefined); assert.equal((await post(second.base, { text: '正文' })).status, 503);
  const ready = await (await fetch(second.base + '/ready')).json(); assert.deepEqual(ready.speech, { configured: false, voice: 'anna' });
});
test('断开浏览器请求会取消实际语音任务', async t => {
  let started, stopped;
  const received = new Promise(resolve => { started = resolve; }), aborted = new Promise(resolve => { stopped = resolve; });
  const speech = { status: () => ({ configured: true, voice: 'anna' }), synthesize: (_, { signal }) => new Promise((_, reject) => { started(); signal.addEventListener('abort', () => { stopped(); reject(signal.reason); }, { once: true }); }) };
  const { base } = await start(t, speech); const controller = new AbortController();
  const cancelled = fetch(base + '/api/speech', { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' }, body: '{"text":"正文"}' });
  await received; controller.abort(); await assert.rejects(cancelled, { name: 'AbortError' }); await aborted;
});
