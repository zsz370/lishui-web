import { getDepartment } from '../../config/agent-system.plan.js';
import { taskLabel } from '../data/chatRouting.js';

const statusLabels = {running:'正在处理',completed:'已完成',needs_input:'待补条件',failed:'未完成',cancelled:'已停止'};
const activities = {conversation:'正在回答',weather:'正在查天气',stay:'正在查住宿',transport:'正在规划路线',knowledge:'正在查资料',etiquette:'正在翻译',planning_summary:'正在整理行程'};
export function taskPresentation(task) {
  const expert = getDepartment(task?.agentId);
  const taskId = typeof task?.taskId === 'string' ? task.taskId : '';
  const base = taskId.split(':')[0];
  return {name:expert?.name || '淮源姐',label:task?.status === 'running' ? activities[base] || taskLabel(taskId) : statusLabels[task?.status] || '处理中'};
}

const list = value => Array.isArray(value) ? value.filter(Boolean) : [];

// 只收集实际使用的证据及实际返回的工具来源；搜索到但未选中的网页不能算答案来源。
export function collectCollaboration(results, trace = []) {
  const groups = new Map();
  for (const result of list(results)) for (const group of list(result?.evidenceGroups)) {
    if (!group.id) continue;
    if (!groups.has(group.id)) groups.set(group.id,{...group,sources:[],notes:[]});
    const target = groups.get(group.id);
    target.sources.push(...list(group.sources));
    if (typeof group.note === 'string' && group.note) target.notes.push(group.note);
  }
  for(const result of list(results)){
    const sources=list(result?.detailSections).flatMap(section=>list(section?.sources));
    if(sources.length){if(!groups.has('reviewed'))groups.set('reviewed',{...reviewedEvidence(sources)[0],sources:[],notes:[]});groups.get('reviewed').sources.push(...sources);}
  }
  return {experts:list(trace).filter(task=>getDepartment(task.agentId)).map(({taskId,agentId,status,tools,dependsOn})=>({taskId,agentId,status,tools,dependsOn})),groups:[...groups.values()].map(group=>({...group,sources:[...new Map(group.sources.filter(source=>typeof source?.url==='string').map(source=>[source.url,source])).values()],notes:[...new Set(group.notes)]}))};
}

export const reviewedEvidence = sources => [{id:'reviewed',title:'已审知识检索',sources,note:''}];
export const liveEvidence = (sources,note) => [{id:'realtime',title:'实时工具',sources,note}];
