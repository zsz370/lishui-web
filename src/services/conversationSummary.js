import { getNode } from '../data/nodes.js';
import { normalizeDialogueState } from './dialogueState.js';

const CONDITION_LABELS = {
  budget: '预算', companions: '同行', transport: '交通', area: '片区', checkInDate: '入住', checkOutDate: '退房',
  weatherDate: '天气日期', weatherDates: '天气日期', weatherLocation: '天气地点', origin: '出发地', destination: '目的地',
  mode: '出行方式', days: '天数', tripBudget: '总预算', departureDate: '出发日期', returnDate: '返回日期',
};

const names = (ids) => (Array.isArray(ids) ? ids : []).map((id) => getNode(id)?.name).filter(Boolean);

// 确定性摘要：只从结构化状态生成，不调用模型，也不写入 history。
// 用途：被历史上限丢弃的早期轮次，用结构化状态补回可追溯的上下文。
export function conversationSummary({ state, history = [], turns } = {}) {
  const dialogue = normalizeDialogueState(state);
  const kept = Array.isArray(history) ? history.length : 0;
  const total = Number.isSafeInteger(turns) && turns > 0 ? turns : kept;
  const droppedTurns = Math.max(0, total - kept);
  const parts = [];
  const topics = names(dialogue.topicIds);
  if (topics.length) parts.push(`已聊风物：${topics.join('、')}`);
  const accepted = names(dialogue.acceptedIds);
  if (accepted.length) parts.push(`已选定：${accepted.join('、')}`);
  const rejected = names(dialogue.rejectedIds);
  if (rejected.length) parts.push(`已排除：${rejected.join('、')}`);
  const conditions = Object.entries(dialogue.conditions).map(([key, item]) => `${CONDITION_LABELS[key] || key}=${item.value}`);
  if (conditions.length) parts.push(`已知条件：${conditions.join('，')}`);
  if (dialogue.anchor) parts.push(`最近问题：${dialogue.anchor}`);
  return { text: parts.length ? `【更早对话摘要】${parts.join('；')}。` : '', diagnostics: { droppedTurns, since: dialogue.sequence } };
}
