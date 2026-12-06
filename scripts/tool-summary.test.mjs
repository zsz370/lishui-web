import test from 'node:test';
import assert from 'node:assert/strict';
import { durationLabel, toolSummary } from '../src/services/toolSummary.js';

test('轨迹按任务去重并保留最终状态，工具与专家转成中文', () => {
  const items = toolSummary({ operations: { trace: [
    { taskId: 'knowledge:01', agentId: 'expert_culture', status: 'running', tools: ['knowledge_retrieval', 'web_search'] },
    { taskId: 'knowledge:01', agentId: 'expert_culture', status: 'completed', tools: ['knowledge_retrieval', 'web_search'], durationMs: 1240 },
    { taskId: 'weather', agentId: 'expert_weather', status: 'failed', tools: ['weather_forecast'], durationMs: 320 },
    { taskId: 'shopping', agentId: 'expert_stay', status: 'completed', tools: [] },
  ] } });
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], { taskId: 'knowledge:01', name: '文化学者', task: '查阅地方资料', status: 'completed', statusLabel: '已完成', tools: ['已审知识检索', '联网搜索'], durationMs: 1240 });
  assert.equal(items[1].statusLabel, '未完成');
  assert.equal(items[2].tools.length, 0);
});

test('没有轨迹或轨迹损坏时返回空数组', () => {
  assert.deepEqual(toolSummary({}), []);
  assert.deepEqual(toolSummary({ operations: { trace: 'none' } }), []);
  assert.deepEqual(toolSummary({ operations: { trace: [null, { agentId: 'expert_weather' }] } }), []);
});

test('小结只含结构字段，不带问题原文与工具返回内容', () => {
  const [item] = toolSummary({ question: '无想山怎么逛', content: '无想山可以这样逛', operations: { trace: [{ taskId: 'knowledge', agentId: 'expert_culture', status: 'completed', tools: ['knowledge_retrieval'], resultPreview: '内部片段' }] } });
  assert.deepEqual(Object.keys(item).sort(), ['durationMs', 'name', 'status', 'statusLabel', 'task', 'taskId', 'tools']);
  assert.equal(JSON.stringify(item).includes('无想山'), false);
  assert.equal(JSON.stringify(item).includes('内部片段'), false);
});

test('用时按毫秒与秒格式化，非法值不显示', () => {
  assert.equal(durationLabel(320), '320 毫秒');
  assert.equal(durationLabel(1240), '1.2 秒');
  assert.equal(durationLabel(null), '');
  assert.equal(durationLabel(-1), '');
});
