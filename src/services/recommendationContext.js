import { getNode } from '../data/nodes.js';
import { dialogueContext, mentionedPlaces, pluralPlaceReference, isStandaloneQuestion } from './conversationContext.js';
import { transportMode, destinationStatement, partyDescription, tripDuration, explicitDates } from './tripConditions.js';
import { itineraryWords } from './itineraryIntent.js';
import {beijingDate,shiftDate} from './travelDates.js';
import {extractTripContext} from './chatContext.js';
const visitable = node => Boolean(node&&['山水','街区'].includes(node.cat));

export function recommendationContext(input) {
  const messages = [...(input.dialogueState?.sequence?[]:input.history || []).filter(message => message.role === 'user').map(message => message.content), input.question];
  // 保存的交通默认值不是“只逛城区”的指令；兴趣、节奏与交通分别记录。
  let days = 1, nights = 0, durationGiven = false, month = '', holiday = '', party = input.preferences?.companions || '', pace = input.preferences?.companions === 'seniors' ? 'light' : 'normal', mode = input.preferences?.mode || '', profile = input.preferences?.companions === 'family' ? 'family' : input.preferences?.companions === 'seniors' ? 'city' : 'scenery';
  const preferred = new Set(), excluded = new Set();
  if(input.dialogueState?.sequence){
    const saved=input.dialogueState.planning;
    if(saved)({days,nights,durationGiven,month,holiday,pace,profile}=saved);
    for(const id of input.dialogueState.acceptedIds||[])if(visitable(getNode(id)))preferred.add(id);
    for(const id of input.dialogueState.rejectedIds||[])excluded.add(id);
  }
  // A plural reference is an explicit request to use the previous answer's places.
  // Ordinary assistant suggestions still never become the user's preference.
  if(pluralPlaceReference(input.question))for(const node of dialogueContext(input).references)if(visitable(node))preferred.add(node.id);
  for (const [index,message] of messages.entries()) {
    if(isStandaloneQuestion(message))continue;
    const task=dialogueContext({question:message,history:messages.slice(0,index).map(content=>({role:'user',content}))}).task;
    const duration = task==='weather'?undefined:tripDuration(message,{today:input.requestDate||beijingDate(),addDays:shiftDate});
    if (duration) { days = duration.days; nights = duration.nights; durationGiven = true; }
    if (/国庆/.test(message)) holiday = '国庆';
    else if (explicitDates(message).length || /改(?:成|为).*月/.test(message)) holiday = '';
    party = partyDescription(message) || party;
    const monthMatch = [...message.matchAll(/(十[一二]?|[一二三四五六七八九]|1[0-2]|[1-9])月(?:份)?/g)].at(-1)?.[0];
    if (monthMatch) month = monthMatch.replace('份', '');
    const positive=message.replace(/(?:不喜欢|不想|不要|不带|不看|不用|不考虑)[^，。；]{0,3}(?:孩子|老人|长辈|带娃|亲子|研学|人文|历史|收藏|建筑|湖景|看湖|湖畔)/g,'');
    if(positive!==message)profile='scenery';
    if (/亲子|孩子|带娃|研学/.test(positive)) profile = 'family';
    // 同行人影响节奏；明确山水兴趣优先，不能因为带孩子就换成商场主题。
    if(/自然|山水|风景/.test(positive))profile='scenery';
    if (/人文|历史|收藏|建筑/.test(positive)) profile = 'culture';
    if (/湖景|看湖|湖畔/.test(positive)) profile = 'lake';
    if (/少走|轻松|不爬山|老人|长辈/.test(positive)) pace = 'light';
    if (/正常节奏|可以爬山|多走一点/.test(positive)) pace = 'normal';
    if ((['transit','walking'].includes(transportMode(message)) || /老人|长辈/.test(positive)) && profile === 'scenery') profile = 'city';
    else if (transportMode(message)==='driving' && profile === 'city') profile = 'scenery';
    mode = transportMode(message) || mode;
    const mentions = mentionedPlaces(message);
    for (const node of mentions.negative.filter(visitable)) { excluded.add(node.id); preferred.delete(node.id); }
    if(destinationStatement(message,task))for (const node of mentions.positive.filter(visitable)) { preferred.add(node.id); excluded.delete(node.id); }
  }
  const question = String(input.question || '');
  const dialogue=dialogueContext(input);
  if(itineraryWords.test(question))for(const node of dialogue.references.filter(visitable))preferred.add(node.id);
  for(const id of dialogue.excluded){excluded.add(id);preferred.delete(id);}
  // 景点页发起的编排沿用当前地点；首页默认选中状态不替代用户明确的目的地。
  if (!preferred.size && !excluded.has(input.nodeId) && getNode(input.nodeId) && /这里|这个地方|围绕|如何安排行程/.test(question)) preferred.add(input.nodeId);
  // 少走路保留亲子或人文兴趣，降低山路比重，而不是抹掉原有主题。
  if (pace === 'light' && profile === 'scenery') profile = 'city';
  return { days, nights, durationGiven, month, holiday, party, pace, mode, profile, preferred: [...preferred], excluded: [...excluded],dates:extractTripContext(input).travelDates||[] };
}

