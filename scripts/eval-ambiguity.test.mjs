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
