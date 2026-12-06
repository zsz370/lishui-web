import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, writeFile, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createAgentAudit, sanitizeAuditRecord, summarizeResult } from '../server/agent-audit.mjs';

const temp = () => mkdtemp(join(tmpdir(), 'agent-audit-'));
const readLines = async (dir) => {
  const name = (await readdir(dir)).find((file) => file.startsWith('agent-audit-') && file.endsWith('.jsonl'));
  return (await readFile(join(dir, name), 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
};

test('审计只写白名单字段，问题与答复原文不落盘', async () => {
  const dir = await temp();
  const audit = createAgentAudit({ dir });
  audit.append({ requestId: 'r1', taskId: 'weather', question: '明天天气怎么样', answer: '晴天', content: '网页正文', tools: ['weather_forecast'], status: 'completed' });
  await audit.flush();
  const [record] = await readLines(dir);
  assert.equal(record.requestId, 'r1');
  assert.equal(record.taskId, 'weather');
  assert.deepEqual(record.tools, ['weather_forecast']);
  for (const forbidden of ['question', 'answer', 'content']) assert.equal(forbidden in record, false);
  assert.equal(JSON.stringify(record).includes('明天天气怎么样'), false);
});

test('会话编号只存哈希，结果摘要只留计数', () => {
  const record = sanitizeAuditRecord({ conversation: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', resultSummary: { kind: 'agent', sources: [1, 2], links: [{ url: 'https://example.com?token=secret' }], content: '正文' } });
  assert.match(record.conversation, /^[0-9a-f]{12}$/);
  assert.equal(record.conversation.includes('a1b2c3d4'), false);
  assert.deepEqual(record.resultSummary, { kind: 'agent', sourcesCount: 2, linksCount: 1, choicesCount: 0 });
  assert.equal(JSON.stringify(record).includes('secret'), false);
  assert.equal(summarizeResult(undefined), undefined);
});

test('写盘失败只告警，不抛错', async () => {
  const dir = await temp();
  await writeFile(join(dir, 'blocker'), 'x');
  const warnings = [];
  const audit = createAgentAudit({ dir: join(dir, 'blocker', 'audit'), warn: (message) => warnings.push(message) });
  audit.append({ requestId: 'r2', taskId: 'request' });
  await audit.flush();
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /agent_audit_write_failed/);
});

test('超过体积上限会轮转，过期文件会被清理', async () => {
  const dir = await temp();
  const now = () => new Date('2026-12-06T00:00:00Z');
  const audit = createAgentAudit({ dir, now, maxBytes: 10, keepDays: 1 });
  audit.append({ requestId: 'r3', taskId: 'a' });
  await audit.flush();
  audit.append({ requestId: 'r3', taskId: 'b' });
  await audit.flush();
  const names = (await readdir(dir)).filter((file) => file.endsWith('.jsonl'));
  assert(names.length >= 2, '应当出现轮转后的新文件');
  const stale = join(dir, 'agent-audit-20200101.jsonl');
  await writeFile(stale, '{}\n');
  const old = new Date('2020-01-01T00:00:00Z');
  await utimes(stale, old, old);
  audit.append({ requestId: 'r4', taskId: 'c' });
  await audit.flush();
  assert.equal((await readdir(dir)).includes('agent-audit-20200101.jsonl'), false);
});
