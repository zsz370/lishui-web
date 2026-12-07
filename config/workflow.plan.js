// 站内智能体的确定性工作流阶段清单：只描述阶段，不含提示词与事实。
// 阶段 id 会写进 operations.route 与审计记录（只存 id，不存问题或答复原文）。
// 顺序即 chat.mjs 的实际判定顺序；新增阶段必须同时改代码与 scripts/workflow-stages.test.mjs。
export const workflowStages = [
  { id: 'emergency', layer: 'gate', name: '紧急求助', traced: false, fallback: '直接返回求助指引，不调用工具' },
  { id: 'reviewed', layer: 'gate', name: '已审原题与服务问答', traced: false, fallback: '原文返回，不被模型或上下文改写' },
  { id: 'calendar', layer: 'gate', name: '日期问答', traced: false, fallback: '纯日期计算，不依赖外部服务' },
  { id: 'split', layer: 'router', name: '分项提问', traced: true, fallback: '超过 6 项改为提示分批提问' },
  { id: 'food-discovery', layer: 'gate', name: '乡味发现', traced: false, fallback: '无' },
  { id: 'reference-clarify', layer: 'gate', name: '指代歧义澄清', traced: false, fallback: '先问是哪一处，不替用户挑一个' },
  { id: 'food-preference', layer: 'gate', name: '口味偏好', traced: false, fallback: '无' },
  { id: 'plan-detail', layer: 'gate', name: '行程局部追问', traced: false, fallback: '读不到上一份行程时退回整份重排' },
  { id: 'dialogue-routing', layer: 'router', name: '对话路由澄清', traced: false, fallback: '序号越界或歧义时先让用户选' },
  { id: 'recommendation', layer: 'task', name: '行程推荐', traced: true, fallback: '模型选择失败时用已审候选补全' },
  { id: 'place-recommendation', layer: 'gate', name: '宽泛景点推荐', traced: false, fallback: '无' },
  { id: 'comparison', layer: 'task', name: '地点比较', traced: true, fallback: '无共同证据时如实说明' },
  { id: 'discovery', layer: 'gate', name: '主题发现', traced: false, fallback: '无' },
  { id: 'ticket', layer: 'gate', name: '票务参考', traced: false, fallback: '无当期票价时说明待确认' },
  { id: 'visitor-qa', layer: 'gate', name: '游客版已审问答', traced: false, fallback: '无' },
  { id: 'pending-qa', layer: 'gate', name: '待核问题', traced: false, fallback: '明说资料待核，不编造' },
  { id: 'conversation', layer: 'task', name: '开放对话', traced: true, fallback: '上游失败即报错，不伪造答复' },
  { id: 'planning-service', layer: 'gate', name: '行程服务入口', traced: false, fallback: '无' },
  { id: 'tasks', layer: 'task', name: '任务流水线', traced: true, fallback: '单个任务失败不影响其他任务' },
];

export const workflowStageIds = new Set(workflowStages.map((stage) => stage.id));
export const workflowStage = (id) => workflowStages.find((stage) => stage.id === id);
