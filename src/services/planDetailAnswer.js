import { getNode } from '../data/nodes.js';
import { host } from '../data/personas.js';
import { activities } from './itineraryRecommendation.js';
import { reviewedEvidence } from './guideCollaboration.js';
import { planDetailQuestion } from './planDetailIntent.js';

// 只答子问题：不重算、不重出整份行程；事实仍只来自节点已审介绍。
function reply(content, nodesUsed, suggest) {
  const sources = [...new Map(nodesUsed.flatMap(node => node.introductionSources || []).map(source => [source.url, source])).values()];
  return {
    kind: 'guide', speaker: host, content, source: '已审介绍与上一份行程', sources,
    evidenceGroups: reviewedEvidence(sources),
    links: nodesUsed.map(node => ({ label: node.name, url: '/nodes/' + node.id })),
    suggest,
  };
}

function pickSlot(previous, { day, period, station, nodeId }) {
  const visits = previous.filter(item => item.role === 'visit');
  // 点名行程内地点时按地点取站；该地点只在午间餐位时取不到，交给其它路径回答。
  if (nodeId) return visits.find(item => item.nodeId === nodeId);
  if (station) return visits[station - 1];
  if (day || period) return visits.find(item => (!day || item.day === day) && (!period || item.period === period)) || visits.find(item => !day || item.day === day);
  return visits[0];
}

export function planDetailAnswer(input) {
  const detail = planDetailQuestion(input);
  if (!detail) return null;
  const { previous, dimension } = detail;
  if (dimension === 'meal') {
    const meals = previous.filter(item => item.role === 'meal').map(item => ({ ...item, node: getNode(item.nodeId) })).filter(item => item.node);
    if (!meals.length) return null;
    const lines = meals.map(item => `第${item.day}天午餐：${item.node.name}，就在那一站附近吃。`);
    // 早餐与晚餐没有已审资料，必须如实说明，不编菜名、店家与价位。
    const content = ['行程不用动，三餐按这份安排说：', ...lines,
      '这些菜我这边有出处，菜单上碰到可以尝尝；具体店家、价位和营业时间我没有可靠资料，出发前再查。',
      '早餐和晚餐我这边没有可核的本地资料：早餐先看住的地方含不含早，晚餐就在落脚点附近解决。'].join('\n');
    return reply(content, meals.map(item => item.node), ['按刚才条件找住宿', '改成两天一夜']);
  }
  const node = getNode(pickSlot(previous, detail)?.nodeId);
  if (!node) return null;
  return reply(`行程不用动。${node.name}：${activities[node.id] || '选一个感兴趣的看点细看，把余下时间留给休息。'}`, [node], ['按刚才条件找住宿', '保留天数，想轻松一点']);
}
