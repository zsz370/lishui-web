// 工具调用审计：按天写 JSONL，只记录可回放的元数据，不记录问题原文、答复原文与网页正文。
// 写盘失败只告警，绝不影响响应。
import { appendFile, mkdir, readdir, rename, stat, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { workflowStageIds } from '../config/workflow.plan.js';

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
const DEFAULT_KEEP_DAYS = 14;
const ALLOWED = ['ts', 'requestId', 'conversation', 'turnId', 'taskId', 'agentId', 'phase', 'tools', 'status', 'durationMs', 'resultSummary', 'approval', 'route'];

// 只保留白名单字段，并对会话编号做哈希，避免把原文写进审计。
export function sanitizeAuditRecord(record = {}, now = () => new Date()) {
  const clean = { ts: now().toISOString() };
  for (const key of ALLOWED) if (key !== 'ts' && record[key] !== undefined && record[key] !== null) clean[key] = record[key];
  if (clean.conversation) clean.conversation = createHash('sha256').update(String(clean.conversation)).digest('hex').slice(0, 12);
  if (Array.isArray(clean.tools)) clean.tools = clean.tools.map(String).slice(0, 8);
  // 路径只存阶段 id，未知 id 直接丢弃，绝不写入问题或答复原文。
  if (Array.isArray(clean.route)) clean.route = clean.route.map(String).filter((id) => workflowStageIds.has(id)).slice(0, 12);
  if (clean.resultSummary && typeof clean.resultSummary === 'object') clean.resultSummary = summarizeResult(clean.resultSummary);
  return clean;
}

// 结果摘要只留计数与类型，不留任何正文。
export function summarizeResult(result) {
  if (!result || typeof result !== 'object') return undefined;
  const summary = { kind: typeof result.kind === 'string' ? result.kind : undefined };
  if (result.serviceId) summary.serviceId = String(result.serviceId);
  const count = (value) => (Array.isArray(value) ? value.length : 0);
  summary.sourcesCount = count(result.sources) + count(result.evidenceGroups);
  summary.linksCount = count(result.links);
  summary.choicesCount = count(result.choiceGroups);
  if (result.stayData) summary.hasStayData = true;
  if (result.collaboration) summary.collaborationGroups = count(result.collaboration.groups);
  return summary;
}

export function createAgentAudit({ dir = process.env.AGENT_AUDIT_DIR || join(process.cwd(), 'runtime.local', 'audit'), now = () => new Date(), maxBytes = DEFAULT_MAX_BYTES, keepDays = DEFAULT_KEEP_DAYS, warn = () => {} } = {}) {
  let queue = [];
  let chain = Promise.resolve();
  const fileFor = (date, suffix = '') => join(dir, `agent-audit-${date.toISOString().slice(0, 10).replace(/-/g, '')}${suffix}.jsonl`);

  async function rotate(file) {
    const info = await stat(file);
    if (info.size <= maxBytes) return;
    await rename(file, file.replace(/\.jsonl$/, `-${Date.now()}.jsonl`));
  }

  async function prune() {
    const cutoff = now().getTime() - keepDays * 24 * 60 * 60 * 1000;
    for (const name of await readdir(dir)) {
      if (!name.startsWith('agent-audit-') || !name.endsWith('.jsonl')) continue;
      const target = join(dir, name);
      const info = await stat(target);
      if (info.mtimeMs < cutoff) await unlink(target);
    }
  }

  async function write(lines) {
    if (!lines.length) return;
    const file = fileFor(now());
    await mkdir(dirname(file), { recursive: true });
    await appendFile(file, `${lines.join('\n')}\n`, 'utf8');
    await rotate(file);
    await prune();
  }

  return {
    append(record) { queue.push(JSON.stringify(sanitizeAuditRecord(record, now))); },
    flush() {
      const lines = queue;
      queue = [];
      chain = chain.then(() => write(lines)).catch((error) => warn(`agent_audit_write_failed: ${error.code || error.message}`));
      return chain;
    },
    dir,
  };
}

// 默认单例：服务端主流程直接使用；测试通过 createAgentAudit 传入临时目录。
export const agentAudit = createAgentAudit({ warn: (message) => console.warn(message) });
