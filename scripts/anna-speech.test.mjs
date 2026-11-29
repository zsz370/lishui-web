import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { createAnnaSpeech, createSpeechCoordinator } from '../src/services/annaSpeech.js';
import { createGuideSpeechActivity } from '../src/services/guideSpeechActivity.js';
import { speechText, splitNaturalSpeech } from '../src/services/speechText.js';
import { spokenAnswerText } from '../src/services/answerText.js';
import { welcomeSpeech } from '../src/data/welcomeSpeech.js';
import { readFile } from 'node:fs/promises';

const audioResponse = () => new Response(new Uint8Array(2048), { headers: { 'Content-Type': 'audio/mpeg' } });
function fixture(t, options = {}) {
  const states = [], players = [], requests = [], alive = new Set(), revoked = [], timers = new Map();
  let nextTimer = 0, nextURL = 0;
  class Audio {
    constructor() { this.listeners = new Map(); this.plays = []; players.push(this); }
    play() { this.plays.push(this.src); return options.playError ? Promise.reject(options.playError) : Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    removeAttribute(name) { if (name === 'src') this.src = ''; }
    addEventListener(name, callback) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(callback); }
    removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
    emit(name) { [...this.listeners.get(name) || []].forEach(callback => callback()); }
  }
  const activity = options.activity || createGuideSpeechActivity();
  const controller = createAnnaSpeech({ Audio, activity, playback: options.playback || createSpeechCoordinator(),
    objectURLs: { createObjectURL() { const url = `blob:sample-${++nextURL}`; alive.add(url); return url; }, revokeObjectURL(url) { alive.delete(url); revoked.push(url); } },
    onState: state => states.push(state),
    fetcher: (url, request) => { requests.push({ url, ...request }); return options.fetcher ? options.fetcher(url, request) : Promise.resolve(audioResponse()); },
    schedule: (callback, ms) => { const id = ++nextTimer; timers.set(id, { callback, ms }); return id; }, unschedule: id => timers.delete(id),
  });
  t.after(() => controller.dispose());
  return { controller, states, players, requests, alive, revoked, timers, activity,
    expire(ms) { for (const [id, timer] of [...timers]) if (timer.ms === ms) { timers.delete(id); timer.callback(); } },
  };
}

test('线上只请求同源anna接口，点击解锁不误标讲话，真实playing/end驱动形象', async t => {
  const f = fixture(t); f.controller.play(1, '你好，欢迎来溧水。');
  assert.equal(f.players[0].plays[0], '/assets/guide/voice/silence.wav');
  assert.equal(f.activity.getSnapshot(), false); await tick();
  assert.equal(f.requests[0].url, '/api/speech'); assert.equal(f.requests[0].method, 'POST');
  assert.deepEqual(JSON.parse(f.requests[0].body), { text: '你好，欢迎来溧水。' });
  assert.equal(f.requests[0].cache, 'no-store'); assert.equal(f.states.at(-1).status, 'starting');
  f.players[0].emit('playing'); assert.equal(f.activity.getSnapshot(), true); assert.equal(f.states.at(-1).voiceName, 'anna');
  f.players[0].emit('ended'); assert.equal(f.states.at(-1).status, 'completed'); assert.equal(f.activity.getSnapshot(), false);
  assert.equal(f.alive.size, 0); assert.equal(f.timers.size, 0);
});
test('整段保留，播放时预取下一段，按顺序连续读完与释放Blob', async t => {
  const f = fixture(t); const segments = [{ text: '第一段。' }, { text: '第二段。' }, { text: '尚无史料确证。' }];
  f.controller.playSegments(1, segments); await tick(); assert.equal(f.requests.length, 1);
  const player = f.players[0]; player.emit('playing'); await tick(); assert.equal(f.requests.length, 2);
  player.emit('ended'); await tick(); player.emit('playing'); await tick(); assert.equal(f.requests.length, 3);
  player.emit('ended'); await tick(); player.emit('playing'); player.emit('ended');
  assert.deepEqual(f.states.filter(state => state.status === 'playing').map(state => state.fragment), segments.map(segment => segment.text));
  assert.equal(f.alive.size, 0); assert.equal(f.revoked.length, 3); assert.equal(f.states.at(-1).status, 'completed');
});
test('欢迎三段使用本地anna文件，不调用语音API；字幕跟随真实段落', async t => {
  const f = fixture(t); f.controller.playSegments('welcome', welcomeSpeech); await tick();
  for (let index = 0; index < 3; index++) { f.players[0].emit('playing'); await tick(); assert.equal(f.states.at(-1).segmentIndex, index); f.players[0].emit('ended'); await tick(); }
  assert.deepEqual(f.requests.map(request => request.url), welcomeSpeech.map(segment => segment.url));
  assert(f.requests.every(request => !request.method && request.cache === 'force-cache'));
  assert.equal(f.states.at(-1).status, 'completed');
  for (const segment of welcomeSpeech) { const bytes = await readFile(new URL(`../public${segment.url}`, import.meta.url)); assert(bytes.length > 1024); }
});
test('停止取消请求；忽略停止后的迟到响应，不创建Blob或恢复声音', async t => {
  let resolve; const f = fixture(t, { fetcher: () => new Promise(done => { resolve = done; }) });
  f.controller.play(1, '旧答复。'); f.controller.stop(); assert(f.requests[0].signal.aborted);
  resolve(audioResponse()); await tick(); assert.equal(f.states.at(-1).status, 'stopped'); assert.equal(f.alive.size, 0); assert.equal(f.players[0].plays.length, 1);
});
test('新答复取消预取与旧事件，重播从第一段开始，卸载不更新状态', async t => {
  const f = fixture(t); f.controller.playSegments(1, [{ text: '旧一。' }, { text: '旧二。' }]); await tick();
  const old = f.players[0], oldPlaying = [...old.listeners.get('playing')][0], oldEnded = [...old.listeners.get('ended')][0];
  old.emit('playing'); await tick(); f.controller.play(2, '新答复。'); oldPlaying(); oldEnded(); await tick();
  assert.equal(f.states.at(-1).messageId, 2); assert.equal(f.states.at(-1).status, 'starting'); assert(f.requests[1].signal.aborted);
  f.players[1].emit('playing'); f.controller.play(2, '新答复。'); await tick(); assert.equal(f.players.length, 3);
  const count = f.states.length; f.controller.dispose(); f.players[2].emit('playing'); f.players[2].emit('ended');
  assert.equal(f.states.length, count); assert.equal(f.alive.size, 0); assert.equal(f.activity.getSnapshot(), false);
});
test('欢迎与答复共享播放权，新组件播报停止上一组件', async t => {
  const playback = createSpeechCoordinator(), activity = createGuideSpeechActivity();
  const first = fixture(t, { playback, activity }), second = fixture(t, { playback, activity });
  first.controller.play(1, '欢迎语。'); await tick(); first.players[0].emit('playing');
  second.controller.play(2, '答复。'); assert.equal(first.states.at(-1).status, 'stopped'); assert.equal(activity.getSnapshot(), false);
  await tick(); second.players[0].emit('playing'); assert.equal(activity.getSnapshot(), true);
  first.controller.dispose(); assert.equal(activity.getSnapshot(), true);
});
test('预取失败不截断正在读的段落，下段才提示重试，清空资源', async t => {
  let calls = 0; const f = fixture(t, { fetcher: () => Promise.resolve(++calls === 1 ? audioResponse() : new Response('', { status: 503 })) });
  f.controller.playSegments(1, [{ text: '第一段。' }, { text: '下一段。' }]); await tick();
  f.players[0].emit('playing'); await tick(); assert.equal(f.states.at(-1).status, 'playing');
  f.players[0].emit('ended'); await tick(); assert.equal(f.states.at(-1).status, 'error'); assert.match(f.states.at(-1).error, /稍后重试/); assert.equal(f.alive.size, 0);
});
for (const [name, fetcher] of [
  ['JSON错误体', () => Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } }))],
  ['空音频', () => Promise.resolve(new Response('', { headers: { 'Content-Type': 'audio/mpeg' } }))],
  ['超大音频', () => Promise.resolve(new Response(new Uint8Array(4 * 1024 * 1024 + 1), { headers: { 'Content-Type': 'audio/mpeg' } }))],
  ['网络异常', () => Promise.reject(new Error('private provider message'))],
  ['限流', () => Promise.resolve(new Response('', { status: 429 }))],
]) test(`拒绝${name}，不自动切换设备声音`, async t => {
  const f = fixture(t, { fetcher }); f.controller.play(1, '答复。'); await tick(); assert.equal(f.states.at(-1).status, 'error'); assert.equal(f.alive.size, 0); assert.doesNotMatch(f.states.at(-1).error, /private/);
});
test('浏览器拒绝播放、播放error及等待超时均恢复文字路径与站立', async t => {
  const f = fixture(t, { playError: Object.assign(new Error(), { name: 'NotAllowedError' }) }); f.controller.play(1, '答复。'); await tick(); assert.match(f.states.at(-1).error, /再点一次/);
  const g = fixture(t); g.controller.play(1, '答复。'); await tick(); g.players[0].emit('playing'); g.players[0].emit('error'); assert.equal(g.activity.getSnapshot(), false);
  const h = fixture(t); h.controller.play(1, '答复。'); h.expire(40000); await tick(); assert.equal(h.states.at(-1).status, 'error'); assert(h.requests[0].signal.aborted);
  const j = fixture(t); j.controller.play(1, '答复。'); await tick(); j.players[0].emit('playing'); j.expire(180000); assert.equal(j.states.at(-1).status, 'error'); assert.equal(j.alive.size, 0);
});
test('缓冲回到站立，恢复playing才继续讲话', async t => {
  const f = fixture(t); f.controller.play(1, '答复。'); await tick(); f.players[0].emit('playing'); f.players[0].emit('waiting'); assert.equal(f.activity.getSnapshot(), false);
  f.players[0].emit('playing'); assert.equal(f.activity.getSnapshot(), true);
});
test('拒绝空文、超长正文和外部音频地址，不发送请求', t => {
  const f = fixture(t); for (const segments of [[], [{ text: '字'.repeat(12001) }], [{ text: '文字', url: 'https://evil.example/a.mp3' }]]) { f.controller.playSegments(1, segments); assert.equal(f.states.at(-1).status, 'error'); }
  assert.equal(f.requests.length, 0);
});
test('朗读去格式与链接而不删重要限制，正文/detailSections保留', () => {
  const reply = { content: '## 天生桥\n**开放信息**：当天确认。[K1]\n[地方资料](https://example.org/a)', detailSections: [{ title: '故事', content: '传说尚无史料确证。[W2]' }] };
  const text = speechText(spokenAnswerText(reply));
  assert.match(text, /当天确认/); assert.match(text, /故事\n传说尚无史料确证/); assert.match(text, /地方资料/); assert.doesNotMatch(text, /https|\[K|\[W|\*\*|##/);
  assert.match(reply.content, /\*\*开放信息\*\*/);
});
test('自然分段组合句子，Unicode与完整内容不丢失，不按逗号逐句合成', () => {
  for (const text of ['短句，接着说。再讲一句。', '这是长段讲解，留意景物。'.repeat(100), '🌿'.repeat(400), '尚无史料确证。\n\n' + '汉字'.repeat(800)]) {
    const chunks = splitNaturalSpeech(text); assert.equal(chunks.join(''), speechText(text)); assert(chunks.every(chunk => Array.from(chunk).length <= 320));
  }
  assert.equal(splitNaturalSpeech('短句，接着说。再讲一句。').length, 1);
  assert(Array.from(splitNaturalSpeech('长段材料。'.repeat(100))[0]).length <= 160);
  assert.equal(speechText('<|endofprompt|>正文[laughter]。'), '正文。');
});
