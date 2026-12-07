import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ambiguityScenarios, runAmbiguity } from './eval-ambiguity.mjs';

const snapshot = JSON.parse(await readFile(new URL('./eval-ambiguity.snapshot.json', import.meta.url), 'utf8'));

test('模糊问题黄金集：落点与基线快照一致', async () => {
  const actual = await runAmbiguity();
  for (const [id, expected] of Object.entries(snapshot)) {
    assert.deepEqual(actual[id], expected, `${id} ${expected.question}`);
  }
});

test('模糊问题黄金集：不该追问的场景必须零追问', async () => {
  const actual = await runAmbiguity();
  for (const scenario of ambiguityScenarios().filter(item => item.category === 'no-followup')) {
    assert.equal(actual[scenario.id].ask, 0, scenario.question);
  }
});

test('模糊问题黄金集：宽泛评价类必须有资料落点与出处', async () => {
  const actual = await runAmbiguity();
  for (const scenario of ambiguityScenarios().filter(item => item.category === 'broad-evaluative')) {
    assert.equal(actual[scenario.id].kind, 'rag', scenario.question);
    assert.equal(actual[scenario.id].sources, true, scenario.question);
    assert.equal(actual[scenario.id].ask, 0, scenario.question);
  }
});

test('模糊问题黄金集：缺条件时主问题只问一项', async () => {
  const actual = await runAmbiguity();
  for (const scenario of ambiguityScenarios().filter(item => item.category === 'missing-required')) {
    assert.ok(actual[scenario.id].primaryAsk <= 1, `${scenario.question} 主问题 ${actual[scenario.id].primaryAsk} 组`);
  }
  // 「想找住的地方」必须落到住宿任务，而不是闲聊或知识检索。
  assert.deepEqual(actual.B5.tasks, ['stay']);
  assert.ok(actual.B5.asks.includes('stay-date'));
});

test('模糊问题黄金集：单数代词指代多处时先问是哪一处', async () => {
  const actual = await runAmbiguity();
  for (const id of ['C1', 'C2', 'C4', 'C5']) {
    assert.equal(actual[id].kind, 'needs_input', id);
    assert.deepEqual(actual[id].asks, ['reference-place'], id);
    assert.equal(actual[id].primaryAsk, 1, id);
  }
});
