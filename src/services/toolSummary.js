import { getDepartment } from '../../config/agent-system.plan.js';
import { taskLabel, taskLabels } from '../data/chatRouting.js';

const toolLabels = {
  knowledge_retrieval: '已审知识检索', web_search: '联网搜索', weather_forecast: '天气接口', stay_search: '住宿接口',
  map_search: '地点定位', route_plan: '路线规划', translate: '翻译接口', synthesis: '汇总整理',
};
const statusLabels = { completed: '已完成', needs_input: '待补条件', failed: '未完成', cancelled: '已停止', running: '进行中' };
const list = value => Array.isArray(value) ? value : [];

// 完成后保留「本次查了什么」：只读结构化轨迹，不含问题原文与工具返回内容。
export function toolSummary(message) {
  const items = new Map();
  for (const entry of list(message?.operations?.trace)) {
    if (!entry || typeof entry.taskId !== 'string') continue;
    const base = entry.taskId.split(':')[0];
    items.set(entry.taskId, {
      taskId: entry.taskId,
      name: getDepartment(entry.agentId)?.name || '淮源姐',
      task: taskLabels[base] || taskLabel(entry.taskId),
      status: entry.status,
      statusLabel: statusLabels[entry.status] || '处理中',
      tools: [...new Set(list(entry.tools).filter(id => typeof id === 'string' && id).map(id => toolLabels[id] || id))],
      durationMs: Number.isFinite(entry.durationMs) && entry.durationMs >= 0 ? entry.durationMs : null,
    });
  }
  return [...items.values()];
}

export function durationLabel(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  return ms < 1000 ? `${Math.round(ms)} 毫秒` : `${(ms / 1000).toFixed(1)} 秒`;
}
