// 按请求编号回放工具调用审计：node scripts/replay-audit.mjs [requestId] [--dir=目录]
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const args = process.argv.slice(2);
const dirFlag = args.find((arg) => arg.startsWith('--dir='));
const dir = dirFlag ? dirFlag.slice(6) : process.env.AGENT_AUDIT_DIR || join(process.cwd(), 'runtime.local', 'audit');
const requestId = args.find((arg) => !arg.startsWith('--'));

const files = (await readdir(dir)).filter((name) => name.startsWith('agent-audit-') && name.endsWith('.jsonl')).sort();
const events = [];
for (const name of files) {
  for (const line of (await readFile(join(dir, name), 'utf8')).split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch { /* 跳过损坏行 */ }
  }
}
events.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
const groups = new Map();
for (const event of events) {
  if (requestId && event.requestId !== requestId) continue;
  if (!groups.has(event.requestId)) groups.set(event.requestId, []);
  groups.get(event.requestId).push(event);
}
for (const [id, list] of groups) {
  console.log(`\n请求 ${id}（${list.length} 条）`);
  for (const event of list) {
    const detail = [event.taskId, event.phase, event.status, event.durationMs !== undefined ? `${event.durationMs}ms` : ''].filter(Boolean).join(' · ');
    console.log(`  ${event.ts} ${detail}${event.tools?.length ? ` tools=${event.tools.join(',')}` : ''}${event.resultSummary ? ` summary=${JSON.stringify(event.resultSummary)}` : ''}`);
  }
}
if (!groups.size) console.log(requestId ? `没有找到请求 ${requestId} 的审计记录` : '审计目录里还没有记录');
