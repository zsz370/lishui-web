import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { workflowStages, workflowStageIds, workflowStage } from '../config/workflow.plan.js';
import { sanitizeAuditRecord } from '../server/agent-audit.mjs';

// 阶段清单与代码必须一一对应：代码里标记的阶段必须在清单里，清单里的阶段必须真的被标记。
const sources = ['server/chat.mjs', 'server/questionTasks.mjs', 'server/recommendation.mjs', 'server/conversation.mjs'];
const used = new Set();
for (const file of sources) {
  const text = await readFile(new URL('../' + file, import.meta.url), 'utf8');
  for (const [, id] of text.matchAll(/mark\('([a-z-]+)'\)/g)) used.add(id);
  for (const [, list] of text.matchAll(/route:\s*\[([^\]]*)\]/g)) for (const [, id] of list.matchAll(/'([a-z-]+)'/g)) used.add(id);
}

test('工作流阶段清单：字段完整且 id 唯一', () => {
  const ids = workflowStages.map((stage) => stage.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const stage of workflowStages) {
    assert.match(stage.id, /^[a-z-]+$/);
    assert.ok(['gate', 'router', 'task'].includes(stage.layer), stage.id);
    assert.ok(stage.name && stage.fallback, stage.id);
    assert.equal(typeof stage.traced, 'boolean', stage.id);
    assert.equal(workflowStage(stage.id), stage);
  }
  assert.equal(workflowStageIds.size, workflowStages.length);
});

test('工作流阶段清单：代码里标记的阶段都在清单内', () => {
  for (const id of used) assert.ok(workflowStageIds.has(id), `代码标记了清单外的阶段：${id}`);
});

test('工作流阶段清单：清单里的阶段都在代码里被标记', () => {
  for (const stage of workflowStages) assert.ok(used.has(stage.id), `清单里的阶段没有被代码标记：${stage.id}`);
});

test('审计只接受清单内的阶段 id，不写原文', () => {
  const record = sanitizeAuditRecord({ route: ['tasks', '未知阶段', 'conversation'], question: '明天天气怎么样' });
  assert.deepEqual(record.route, ['tasks', 'conversation']);
  assert.equal('question' in record, false);
});
