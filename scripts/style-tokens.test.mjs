// 颜色字面量棘轮：只允许减少，不允许新增或增加。
// 收敛颜色时同步执行 node scripts/style-colors.mjs --write 收紧基线。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASELINE_FILE, collectColorCounts } from './style-colors.mjs';

const baseline = JSON.parse(readFileSync(resolve(BASELINE_FILE), 'utf8'));

test('颜色字面量不得新增或超过基线', () => {
  const problems = [];
  for (const [value, count] of collectColorCounts()) {
    const allowed = baseline[value];
    if (allowed === undefined) problems.push(`新增颜色字面量 ${value} ×${count}`);
    else if (count > allowed) problems.push(`${value} 出现 ${count} 次，基线 ${allowed} 次`);
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('基线中已消失的颜色必须从基线移除', () => {
  const actual = collectColorCounts();
  const stale = Object.keys(baseline).filter(value => !actual.has(value));
  assert.deepEqual(stale, [], '运行 node scripts/style-colors.mjs --write 收紧基线');
});
