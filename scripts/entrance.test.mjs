import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRANCE_DURATION, shouldShowEntrance } from '../src/design/introPolicy.js';
import { ENTRANCE_SCENES, ENTRANCE_SCENE_INTERVAL, readyEntranceScenes, nextEntranceScene, shouldRotateEntrance } from '../src/design/introPolicy.js';

test('每次直接打开无参数首页展示入口，直达链接继续放行', () => {
  assert.equal(ENTRANCE_DURATION, 500);
  assert(shouldShowEntrance({ enabled: true }));
  for (const patch of [{ search: '?q=天生桥' }, { hash: '#home-routes' }, { enabled: false }]) {
    assert.equal(shouldShowEntrance({ enabled: true, ...patch }), false);
  }
});

for (const pathname of ['/guide', '/nodes', '/nodes/n_tsq', '/atlas', '/itinerary', '/services', '/culture/dragon', '/login', '/design-preview']) {
  test('直达页面不被开门页阻挡：' + pathname, () => assert.equal(shouldShowEntrance({ enabled: true, pathname }), false));
}

test('刷新和新开首页总能展示，不再读取首次访问标记', () => {
  for (let visit=0; visit<3; visit++) assert(shouldShowEntrance({ enabled:true, seen:true }));
});

test('本地预览可独立重播，减少动态效果时保留静态入口', () => {
  assert(shouldShowEntrance({ enabled:true, preview:true, replay:true, search:'?entrancePreview=1' }));
  assert.equal(shouldShowEntrance({ enabled:true, preview:true }),false);
  assert(shouldShowEntrance({ enabled:true, reduced:true }));
});

test('入口展示不依赖浏览器存储可用性', () => {
  assert(shouldShowEntrance({ enabled:true }));
});

test('三张实景依次循环，每五秒切换一次', () => {
  assert.deepEqual(ENTRANCE_SCENES, ['lakeside', 'wuxiang', 'bridge']);
  assert.equal(ENTRANCE_SCENE_INTERVAL, 5000);
  let current = 'lakeside';
  const sequence = [];
  for (let step = 0; step < 6; step++) {
    current = nextEntranceScene(current, ENTRANCE_SCENES);
    sequence.push(current);
  }
  assert.deepEqual(sequence, ['wuxiang', 'bridge', 'lakeside', 'wuxiang', 'bridge', 'lakeside']);
});

test('背景只显示加载完成的整张照片', () => {
  assert.deepEqual(readyEntranceScenes([], []), []);
  assert.deepEqual(readyEntranceScenes(['lakeside', 'wuxiang'], []), ['lakeside', 'wuxiang']);
});

test('照片加载失败时跳过，剩余照片继续循环', () => {
  const loaded = [...ENTRANCE_SCENES];
  const ready = readyEntranceScenes(loaded, ['wuxiang']);
  assert.deepEqual(ready, ['lakeside', 'bridge']);
  assert.equal(nextEntranceScene('lakeside', ready), 'bridge');
  assert.equal(nextEntranceScene('bridge', ready), 'lakeside');
});

test('仅一图或全部失败时不轮播，不影响进入按钮', () => {
  const state = { open: true, leaving: false, visible: true, reduced: false };
  assert.equal(shouldRotateEntrance({ ...state, ready: [] }), false);
  assert.equal(shouldRotateEntrance({ ...state, ready: ['bridge'] }), false);
  assert.equal(nextEntranceScene('lakeside', []), 'lakeside');
  assert.equal(nextEntranceScene('lakeside', ['bridge']), 'bridge');
});

test('离开封面、关闭、后台和减少动态效果均停止轮播', () => {
  const state = { open: true, leaving: false, visible: true, reduced: false, ready: [...ENTRANCE_SCENES] };
  assert.equal(shouldRotateEntrance(state), true);
  for (const patch of [{ open: false }, { leaving: true }, { visible: false }, { reduced: true }]) {
    assert.equal(shouldRotateEntrance({ ...state, ...patch }), false);
  }
});
