import { nodes, getNode } from '../data/nodes.js';
import { host } from '../data/personas.js';
import { createStop, validDate } from '../data/itinerary.js';
import { approvedQA } from '../data/presetQA.js';
import { queryServiceQA } from '../data/foundationQA.js';
import { dialogueContext, mentionedPlaces } from './conversationContext.js';
import { routingText } from './tripConditions.js';
import { extractTripContext } from './chatContext.js';
import { recommendationRevision } from './tripPlanningState.js';
import { placeComparisonIntent } from './placeComparison.js';

import { itineraryWords,planningDirective } from './itineraryIntent.js';
import { recommendationContext } from './recommendationContext.js';
import { planDetailQuestion, broadVisitQuestion } from './planDetailIntent.js';
export { recommendationContext } from './recommendationContext.js';
const revisions = /^(?:那|再|改|换|继续|不去|不想去|去掉|增加|加入|带|我们|想|我想|慢|轻松|少走|多看)/;
const externalFacts = /天气|气温|预报|房价|房态|订房|住宿|酒店|民宿|入住|退房|怎么去|怎么坐|换乘|班次|末班|门票|票价|开放时间|几点开|预约|演出|展演|灯会|大龙|庙会|马灯|翻译|英文|英语|急救|报警/;
const names = node => node.name.split(/[·／/]/).filter(name => name.length > 1);
const visitable = node => ['山水', '街区'].includes(node.cat);

// 推荐是游览编排，具体票务、表演档期、天气和预订仍交给原来的证据与工具流程。
export function isItineraryRecommendation(input) {
  const question = routingText(input.question);
  if (externalFacts.test(question) || /学习|工作|健身|编程|作文|写作|虚构|小说|翻译|注册|登录|账号|账户|行程卡|保存|导出|丢失|退出/.test(question)) return false;
  const normalize = text => text.replace(/[\s，。？?!！]/g, '');
  if (queryServiceQA(input.question) || approvedQA.some(qa => normalize(qa.q) === normalize(question)) || /前要准备|准备哪些|准备什么|能进入|可以进入/.test(question)) return false;
  const context = dialogueContext(input);
  // 上一份行程里的局部追问（三餐、某一站怎么玩）只答那一件事，不重排整份行程。
  if (planDetailQuestion(input)) return false;
  // 宽泛的「怎么玩／看什么」没有指代也没有行程锚点，同样不整份重排。
  if (broadVisitQuestion(input)) return false;
  if (placeComparisonIntent(question,context.mentioned.length ? context.mentioned : context.references)) return false;
  if (input.dialogueRoute === 'planning') return true;
  if(['conversation','weather'].includes(context.task))return false;
  const previous = context.previous;
  const trip = /溧水|旅游|游玩|去玩|出游|旅行|游览|一日游|两日游|只有一天|没有车|无车/.test(question) || nodes.some(node => names(node).some(name => question.includes(name))) || input.serviceId === 'planning';
  return (itineraryWords.test(question)||planningDirective.test(question)) && (trip || context.activeTask || planningDirective.test(question) || /行程|路线推荐|怎么安排/.test(question))
    || context.continuation && context.task === 'planning'
    || revisions.test(question) && itineraryWords.test(previous) && !externalFacts.test(previous)
    || /^(?:有没有推荐|有什么推荐|推荐一下|推荐几个|帮我推荐(?:一下)?|帮我安排(?:一下)?|安排一下|玩点(?:什么|啥))[？?。\s]*$/.test(question) && (!context.task || ['planning','knowledge'].includes(context.task));
}

const periods = ['上午', '午间', '下午'];
const profiles = {
  scenery: [['n_tsq', 'f_szc', 'n_wx'], ['n_djs', 'f_nr', 'n_dp'], ['n_zy', 's_hl', 'n_sj']],
  city: [['s_tj', 's_hl', 's_wxsz'], ['n_zy', 'f_szc', 'n_dp']],
  family: [['n_djs', 'f_szc', 'n_dp'], ['n_zy', 's_hl', 's_wxsz']],
  culture: [['n_zy', 'f_szc', 'n_tsq'], ['n_dls', 's_tj', 's_wxsz']],
  lake: [['n_sj', 'f_nr', 's_wxsz'], ['n_djs', 's_hl', 'n_dp']],
};
const profileCopy = {
  scenery: '这几天以山水人文为主，一天最多两个主要景点，午饭就近吃。',
  city: '先逛城区街巷，再看文旅街区；多住几天就换着主题逛。',
  family: '围绕展品、建筑和湖景来玩，午饭和休息穿插着安排。',
  culture: '看园林收藏、开河遗迹和寺院建筑，每站挑一个主题细看。',
  lake: '以湖景为主，配一段街区或展馆，别整趟都在不同湖边来回跑。',
};
// 编辑游览动作取自各节点已审简介，不补项目、设施、具体时刻或收费。
export const activities = {
  n_tsq: '先看石桥，再看两侧岩壁和河谷，连起来就是开河通航的故事。',
  n_wx: '挑一段山林慢步，或者沿着遗址说明和石刻边走边看。',
  n_zy: '从门窗、梁柱和庭院布局看起，挑一两类雕刻或家具慢慢看。',
  n_dls: '放慢脚步看寺院建筑和山间环境，拍照遵守现场提示。',
  n_djs: '从展品了解国防知识，选一个感兴趣的主题参观。',
  s_wxsz: '沿街巷慢慢走，看看唐风建筑和沿水的那一段。',
  s_tj: '从街边店铺逛起，顺便看看本地人怎么生活。',
  s_hl: '想逛店、想补给就放在这一站，别把它当成一整天的重头戏。',
  n_sj: '湖面很开阔，远岸也好看；湖边走一走，或者坐S9从车窗看湖，挑一种就行。',
  n_dp: '在能到的岸边看湖，水面、远岸和光影都值得看。',
};

export function prepareRecommendation(input) {
  const context = recommendationContext(input);
  const revision = recommendationRevision(input, mentionedPlaces(input.question));
  // 季节体验只有用户明确选中才进入候选，不从“十月”等月份推断花期或采摘。
  const candidates = nodes.filter(node => !context.excluded.includes(node.id) && (visitable(node) && (!['n_fjb', 'n_gx'].includes(node.id) || context.preferred.includes(node.id)) || ['f_szc', 'f_nr', 'f_xc', 'f_ydg'].includes(node.id))).map(node => ({
    nodeId: node.id, evidenceId: 'N:' + node.id, name: node.name, cat: node.cat,
    fact: node.introduction[0].split('。')[0] + '。', sources: node.introductionSources,
  }));
  const byId = new Map(candidates.map(candidate => [candidate.nodeId, candidate]));
  const profile = profiles[context.profile];
  const wanted = context.preferred.filter(id => !revision.assignments.some(item=>item.nodeId===id));
  const slots = [], plannedVisits = new Set();
  for (let day = 1; day <= context.days; day++) {
    const route = profile[(day - 1) % profile.length];
    for (let index = 0; index < periods.length; index++) {
      const assigned = revision.assignments.find(item=>item.day===day&&item.period===periods[index]);
      const retained = revision.preserve && revision.previous.find(item=>item.day===day&&item.period===periods[index]&&!context.excluded.includes(item.nodeId)&&!revision.assignments.some(assignment=>assignment.nodeId===item.nodeId&&(assignment.day!==day||assignment.period!==periods[index])));
      const preferred = index !== 1 && (assigned?.nodeId || retained?.nodeId || wanted.shift());
      const meal = index === 1;
      const eligible = candidates.filter(candidate => meal ? ['美食', '街区'].includes(candidate.cat) : visitable(candidate) && !revision.assignments.some(assignment=>assignment.nodeId===candidate.nodeId&&(assignment.day!==day||assignment.period!==periods[index])) && (context.pace !== 'light' || preferred || !['n_wx','n_dls'].includes(candidate.nodeId)));
      const available = eligible.filter(candidate => meal || !plannedVisits.has(candidate.nodeId));
      const fallback = [preferred, route[index], ...route, ...available.map(candidate => candidate.nodeId)].map(id => byId.get(id)).find(candidate => candidate && available.includes(candidate));
      if (!fallback) continue;
      // 同一天的模型候选围绕默认主题；指定目的地优先，不在任意景点间拼凑。
      const routeIds = route.filter(id => byId.has(id));
      const previousDays = slots.filter(slot => slot.day < day && slot.role === 'visit').map(slot => slot.nodeId);
      const allowedIds = preferred ? [fallback.nodeId] : meal ? eligible.map(candidate => candidate.nodeId) : [...new Set([fallback.nodeId, ...routeIds.filter(id => !previousDays.includes(id) && eligible.some(candidate => candidate.nodeId === id && visitable(candidate)))])];
      slots.push({ day, period: periods[index], role: meal ? 'meal' : 'visit', nodeId: fallback.nodeId, evidenceId: fallback.evidenceId, allowedIds });
      if (!meal) plannedVisits.add(fallback.nodeId);
    }
  }
  const eveningAssignment=revision.assignments.find(item=>item.day===1&&item.period==='晚间');
  const eveningId=eveningAssignment?.nodeId || 's_wxsz';
  const overnightNode = context.nights && !plannedVisits.has(eveningId) && byId.has(eveningId) ? byId.get(eveningId) : null;
  // 留给晚餐后的短逛，不再在后面的白天时段重复排同一街区。
  if (overnightNode) for (const slot of slots.filter(slot => slot.role === 'visit')) slot.allowedIds = slot.allowedIds.filter(id => id !== overnightNode.nodeId);
  const durationTitle = context.days === 1 ? '一日游' : context.nights ? `${context.days}天${context.nights}夜` : `${context.days}日游`;
  const title = `${context.holiday || context.month}溧水${durationTitle}${context.party && !['general','family','seniors'].includes(context.party) ? ' · '+context.party : ''}`;
  const trip=extractTripContext(input),given=[trip.departureDate&&`${trip.departureDate}出发${trip.returnDate&&trip.returnDate!==trip.departureDate?'，'+trip.returnDate+'返程':''}`,context.party&&!['general','family','seniors'].includes(context.party)&&`同行${context.party}`,trip.tripBudget!=null&&`这趟总预算${trip.tripBudget}元`].filter(Boolean);
  const follow=(input.history||[]).some(item=>item.role==='user'&&itineraryWords.test(item.content));
  const header = title + '\n' + (follow?'按你刚补充的条件重新排。\n':'') + (given.length?`${given.join('，')}。\n`:'') + (context.durationGiven ? '' : '你还没说天数，我先按一天排。') + profileCopy[context.profile] + (context.pace === 'light' ? '少走路版：每处只走一段，走累了就歇，不追求全打卡。' : '') + '\n';
  return { context, candidates, slots, title, header, overnightNode, revision, companions:trip.companions,travelDates:trip.travelDates,departureDate:trip.departureDate,returnDate:trip.returnDate };
}

// 地点与证据仍严格校验；同一景点或商圈不能反复充作新的游览站。
export function recommendationCanUse(slot, candidate, selected) {
  return Boolean(candidate && slot.allowedIds.includes(candidate.nodeId) && (slot.role === 'meal'
    ? candidate.cat !== '美食' || !selected.some(item => item.nodeId === candidate.nodeId)
    : !selected.some(item => item.role === 'visit' && item.nodeId === candidate.nodeId)));
}

export function recommendationParagraph(slot, candidate, prepared) {
  const { context } = prepared;
  const prefix = context.days > 1 ? `第${slot.day}天 · ` : '';
  if (slot.role === 'rest') return `\n${prefix}${slot.period}｜休息与自由活动\n这一段不再加景点，留给休息、整理行李或返程。\n`;
  const meal = slot.period === '午间';
  const title = meal && candidate.cat === '美食' ? '就近午餐 · ' + candidate.name : candidate.name;
  const advice = meal ? candidate.cat === '美食' ? `午饭就在附近吃，不用为这一顿再跑一趟。菜单上有${candidate.name}可以尝尝，饭后歇一会儿。` : '这一段就用来吃饭、歇脚，补给也顺手在这儿买。' : activities[candidate.nodeId] || '选一个感兴趣的看点细看，把余下时间留给休息。';
  const focus = !meal && prepared.companions === 'family' ? candidate.nodeId === 'n_zy' ? '和孩子挑一个门窗纹样或雕刻细节，一起找找它在哪里出现。' : candidate.nodeId === 'n_djs' ? '和孩子选一个展品聊聊，不把整段变成赶项目。' : '让孩子选一个喜欢的景物，边看边聊，按体力决定何时结束。' : '';
  const light = !meal && context.pace === 'light' ? '只走自己体力能承受的一段，不安排登顶或长距离徒步。' : '';
  const night = context.nights && slot.day === 1 && slot.period === '下午' ? recommendationOvernight(prepared) : '';
  const calendar=context.days>1&&slot.period==='上午'&&prepared.travelDates?.[slot.day-1]?prepared.travelDates[slot.day-1]+'\n':'';
  return `\n${prefix}${slot.period}｜${title}\n${calendar}${advice}${focus}${light}\n${night}`;
}

export function recommendationOvernight({ context, overnightNode, companions }) {
  const room = /3(?:人|位)|三人/.test(context.party) ? '三人先看核定可入住三人的家庭房；没有合适的就订两间房，别默认双床房能住三人。' : companions === 'family' ? '选房时一起比较床型、儿童入住要求和早餐，按实际同行人数订。' : '按同行人数比较房型、早餐与取消条款。';
  const evening = overnightNode ? `\n第1天 · 晚间｜${overnightNode.name}\n晚餐后留一段短逛。${activities[overnightNode.nodeId] || '选一个感兴趣的看点。'}当天开放允许再去，累了就回酒店休息。` : '\n第1天 · 晚间｜晚餐与休息\n晚餐放在住宿落脚点周边，晚上不再加远处的景点。';
  return `${evening}\n住宿建议｜溧水城区${context.nights > 1 ? '连住' + context.nights + '晚' : '住一晚'}\n建议住城区，晚餐和补给都方便。${room}具体酒店和报价，按入住日期再查。\n`;
}

export function recommendationReply(prepared, slots = prepared.slots) {
  const selected = slots.map(slot => ({ slot, candidate: prepared.candidates.find(candidate => candidate.nodeId === slot.nodeId) }));
  const sources = [...new Map([...selected.flatMap(({ candidate }) => candidate.sources), ...(prepared.overnightNode?.sources || []), ...(prepared.context.nights ? getNode('s_tj').introductionSources : [])].map(source => [source.url, source])).values()];
  const dayRoutes = Array.from({length:prepared.context.days}, (_,index) => { const visits=selected.filter(({slot})=>slot.day===index+1&&slot.role==='visit').map(({candidate})=>candidate.name);if(index===0&&prepared.overnightNode)visits.push(prepared.overnightNode.name+'（晚餐后可选）');return `第${index+1}天：${visits.length ? visits.join(' → ') : '休息与自由活动'}`; });
  const transport = prepared.context.mode === 'driving' ? '自驾就把路上交给导航，午饭就近吃，别为打卡来回折返；停车按景区指引。' : prepared.context.mode === 'transit' || prepared.context.mode === 'walking' ? '街巷挑一段慢慢走；换片区就坐公交、地铁或打车，班次出发前再查。' : '你还没说怎么去，这份先给游玩顺序；自驾按导航走，没车就把跨片区的接驳单独查好。';
  const linkedLake = selected.some(({slot,candidate})=>candidate.nodeId==='n_djs'&&selected.some(other=>other.slot.day===slot.day&&other.candidate.nodeId==='n_dp')) ? '\n大金山国防园毗邻东屏湖，我放在同一天，少跑一段。' : '';
  const ending = `\n路线串联\n${dayRoutes.join('\n')}${linkedLake}\n${transport}${prepared.context.pace === 'light' ? `${prepared.context.days > 1 ? '最后一天' : ''}下午可以早点结束，把返程和休息放在游览前面。` : '最后一天下午看你的返程时间，别再往里加点了。'}${prepared.context.holiday ? '\n国庆出行，建议先把入园和住宿定下来；还没公布的节庆表演别当成必看。' : ''}`;
  const content = prepared.header + selected.map(({ slot, candidate }) => recommendationParagraph(slot, candidate, prepared)).join('') + ending;
  const planStops = selected.filter(({slot})=>slot.role!=='rest').map(({ slot, candidate }) => ({ nodeId: slot.nodeId, day: slot.day, period: slot.period, role: slot.role, note: `${slot.period}：${activities[candidate.nodeId] || candidate.fact}` }));
  if(prepared.overnightNode)planStops.splice(planStops.findLastIndex(stop=>stop.day===1)+1,0,{nodeId:prepared.overnightNode.nodeId,day:1,period:'晚间',role:'visit',note:`晚餐后可选：${activities[prepared.overnightNode.nodeId] || '按兴趣短逛。'}按当天开放与体力选择。`});
  return { kind: 'planning', serviceId: 'planning', speaker: host, content, source: '知识库行程推荐', sources,
    evidenceGroups: [{ id: 'reviewed', title: '知识库依据', sources, note: '地点看点取自项目已审介绍；游览顺序与停留节奏是本次推荐。' }],
    recommendedPlan: { title: prepared.title, days: prepared.context.days, nights: prepared.context.nights, stops: planStops,...prepared.travelDates?{date:prepared.departureDate,returnDate:prepared.returnDate,dates:prepared.travelDates}:{} },
    links: [...new Map([...selected.map(({ candidate }) => candidate), ...(prepared.overnightNode ? [prepared.overnightNode] : [])].map(candidate => [candidate.nodeId, { label: candidate.name, url: '/nodes/' + candidate.nodeId }])).values()],
    suggest: [prepared.context.profile === 'family' ? '保留亲子主题，少走路' : '保留天数，改成亲子游', prepared.context.pace === 'light' ? '保持轻松，改成自驾' : '保留天数，想轻松一点', prepared.context.nights ? '按刚才条件找住宿' : '改成两天一夜'],
  };
}

// 采用推荐只替换站点，保留游客已填的日期、人数和预算；不虚构地点坐标、耗时与费用。
export function adoptRecommendation(recommended, previous) {
  const unique = new Map();
  const base=validDate(previous.date)?previous.date:validDate(recommended.date)?recommended.date:'';
  const visitDate=day=>validDate(base)?new Date(Date.parse(base+'T12:00:00Z')+(validDate(recommended.dates?.[day-1])&&validDate(recommended.date)?Math.round((Date.parse(recommended.dates[day-1])-Date.parse(recommended.date))/86400000):day-1)*86400000).toISOString().slice(0,10):'';
  for (const item of recommended.stops) {
    if (!getNode(item.nodeId)) continue;
    const note = `第${item.day}天 · ${item.note}`;
    if (unique.has(item.nodeId)) { unique.get(item.nodeId).note += `；${note}`; continue; }
    const date = visitDate(item.day);
    unique.set(item.nodeId, { ...createStop(item.nodeId), date, note });
  }
  const returnDate = validDate(base) ? visitDate(recommended.days) : previous.returnDate;
  return { ...previous, date:base||previous.date,goal: recommended.title, stops: [...unique.values()], routes: {}, returnDate };
}
