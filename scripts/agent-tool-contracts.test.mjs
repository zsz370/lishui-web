import test from 'node:test';
import assert from 'node:assert/strict';
import { agentToolContracts, boundedToolMethods, boundedAgentTools } from '../server/agentTools.mjs';
import { agentFailureCode } from '../server/agentExecution.mjs';
import { createChat, validateChat } from '../server/chat.mjs';
import { AppError, today, addDays } from '../server/core.mjs';

const failureSamples = {
  cancelled: Object.assign(new Error('aborted'), { name: 'AbortError' }),
  timeout: Object.assign(new Error('timeout'), { name: 'TimeoutError' }),
  upstream_failed: Object.assign(new Error('upstream'), { code: 'UPSTREAM_FAILED' }),
  tool_budget: Object.assign(new Error('budget'), { code: 'TOOL_BUDGET' }),
  invalid_response: new Error('unexpected'),
};

test('工具契约：包装名单与契约一一对应', () => {
  assert.deepEqual(agentToolContracts.map((contract) => contract.method).sort(), [...boundedToolMethods].sort());
  for (const contract of agentToolContracts) {
    assert.ok(contract.input && contract.output, contract.method);
    assert.ok(contract.errors.length, contract.method);
  }
});

test('工具契约：声明的失败码都能被 agentFailureCode 映射', () => {
  for (const contract of agentToolContracts) {
    for (const code of contract.errors) {
      assert.ok(failureSamples[code], `${contract.method} 声明了未知失败码 ${code}`);
      assert.equal(agentFailureCode(failureSamples[code]), code, `${contract.method}:${code}`);
    }
  }
});

test('工具失败写入 tool_call 指标，预算上限仍抛 TOOL_BUDGET 且不缓存失败', async () => {
  const metrics = [];
  const tools = boundedAgentTools({ search: async () => { throw new AppError('UPSTREAM_FAILED', '上游失败', 502); } }, { maxCalls: 1, onMetric: (entry) => metrics.push(entry) });
  await assert.rejects(() => tools.search('a'), { code: 'UPSTREAM_FAILED' });
  assert.deepEqual(metrics.filter((entry) => entry.operation === 'tool_call'), [{ operation: 'tool_call', method: 'search', status: 'failed', reason: 'upstream_failed' }]);
  await assert.rejects(() => tools.search('b'), { code: 'TOOL_BUDGET' });
});

test('住宿答复正文与来源只列前 3 家，stayData 保留全量候选', async () => {
  const start = addDays(today(), 1), end = addDays(today(), 2);
  const hotels = Array.from({ length: 5 }, (_, index) => ({ name: `测试酒店${index + 1}`, address: '测试地址', price: `¥${200 + index}`, url: `https://example.org/hotel-${index + 1}` }));
  const reply = await createChat({ stays: async () => ({ provider: '测试', checkedAt: '测试时间', hotels }) }, { retrieve: async () => [] })(validateChat({ question: `${start}入住，${end}退房，想住酒店` }));
  assert.equal(reply.stayData.hotels.length, 5);
  assert.equal(reply.links.length, 3);
  assert.equal(reply.evidenceGroups[0].sources.length, 3);
  assert.match(reply.content, /测试酒店3/);
  assert.doesNotMatch(reply.content, /测试酒店4/);
  assert.match(reply.content, /本次共返回5家，正文只列前3家/);
});

test('工具预算耗尽时任务降级为待补条件，并显示准确提示', async () => {
  const start = addDays(today(), 1), end = addDays(today(), 2);
  const reply = await createChat({ stays: async () => { throw new AppError('TOOL_BUDGET', '这轮查询次数已到上限，请分开问题继续查询。', 503); } }, { retrieve: async () => [] })(validateChat({ question: `${start}入住，${end}退房，想住酒店` }));
  assert.equal(reply.kind, 'needs_input');
  assert.match(reply.content, /查询次数已到上限/);
  assert.equal(reply.operations.trace.find((entry) => entry.taskId === 'stay').failureCode, 'tool_budget');
});
