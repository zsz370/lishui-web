import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, validateChat } from '../server/chat.mjs';
import { extractTripContext } from '../src/services/chatContext.js';
import { foodPreferenceAdvice } from '../src/services/discoveryAdvice.js';
import { conversationIntent } from '../src/services/casualConversation.js';
import { isItineraryRecommendation, prepareRecommendation, recommendationParagraph } from '../src/services/itineraryRecommendation.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { normalizeDialogueState, rememberDialogueQuestion, rememberDialogueAnswer } from '../src/services/dialogueState.js';
const user=content=>({role:'user',content});
const noModel=async()=>{throw Error('受控模型不可用');};
const chat=createChat({generate:noModel,generateStream:noModel,search:noModel},{retrieve:async()=>[]});
for(const question of ['天生桥和无想山哪个适合带老人轻松逛？','周园和天生桥比较一下，带娃少走路','天生桥和无想山怎么选，想慢慢玩','天生桥和周园哪处适合亲子游？'])test('比较意图先于行程编排：'+question,async()=>{
  assert.equal(isItineraryRecommendation({question,dialogueRoute:'planning'}),false);
  const reply=await chat(validateChat({question}));assert.equal(reply.kind,'guide');assert.match(reply.content,/天生桥/);assert.match(reply.content,/无想山|周园/);assert(reply.sources.length);assert.equal(reply.recommendedPlan,undefined);
});
for(const [question,origin,destination] of [
  ['从南京南站坐公共交通去天生桥怎么走？','南京南站','天生桥'],
  ['从南京南站乘坐地铁去无想山怎么去呢？','南京南站','无想山'],
  ['从南京南站搭乘公交车到天生桥怎么坐？','南京南站','天生桥'],
  ['从溧水站自驾去周园路线？','溧水站','周园'],
  ['从南京南站去天生桥？','南京南站','天生桥'],
])test('地图查询清理语气与交通词：'+question,()=>{
  const ctx=extractTripContext({question});assert.equal(ctx.origin,origin);assert.equal(ctx.destination,destination);
});
test('清理后的地点送给地图工具，路线输入仍为供应商坐标',async()=>{
  const queries=[];let route;
  const reply=await createChat({places:async q=>{queries.push(q);return{places:[{id:q,name:q,location:q==='天生桥'?'118.90,31.62':'118.80,31.96',adcode:q==='天生桥'?'320117':'320114'}]};},route:async(...args)=>{route=args;return{paths:[{distance:30000,duration:3600,steps:['受控测试路线']}],sourceUrl:'https://uri.amap.com/'};}},{retrieve:async()=>[]})(validateChat({question:'从南京南站坐公共交通去天生桥怎么走？'}));
  assert.deepEqual(queries.sort(),['南京南站','天生桥']);assert.deepEqual(route.slice(0,3),['118.80,31.96','118.90,31.62','transit']);assert.notEqual(reply.kind,'unavailable');
});
const foodHistory=[user('溧水有什么好吃的？')];
for(const question of ['我不吃牛肉，有适合带走的点心吗？','推荐点糕点带回家','有没有点心适合送朋友？'])test('饮食追问依照已审糕点材料，不由闲聊编造：'+question,async()=>{
  const reply=await chat(validateChat({question,history:foodHistory}));assert.equal(reply.kind,'guide');assert.match(reply.content,/玉带糕/);assert(reply.sources.length);assert(reply.relatedTopics.every(x=>x.nodeId.startsWith('f_')));assert.doesNotMatch(reply.content,/定山糕|不粘牙|松软|牛肉\n|天生桥/);
});
test('刷新状态还能接住糕点追问，不依赖全部历史',async()=>{
  const q='溧水有什么好吃的？',first=await chat(validateChat({question:q}));
  const state=rememberDialogueAnswer(rememberDialogueQuestion(normalizeDialogueState(),{question:q}),first,q);
  const reply=await chat(validateChat({question:'推荐点糕点带回家'}),{conversationState:state});assert.equal(reply.kind,'guide');assert.match(reply.content,/玉带糕/);
});
for(const question of ['北京有什么糕点推荐','帮我写糕点广告文案','点心怎么做','点心有降糖功效吗','点心多少钱','对花生过敏能吃什么糕点'])test('糕点推荐不承诺配料、功效、价格或外地材料：'+question,()=>{assert.equal(foodPreferenceAdvice({question,history:foodHistory}),null);});
test('饮食事实追问不会被闲聊接管，新日常问题仍能自由对话',()=>{
  assert.equal(conversationIntent('我对花生过敏，糕点有什么配料？',foodHistory),null);
  assert.equal(conversationIntent('今天好吗？',foodHistory),'general');
});
test('所有美食已审原题在饮食上下文中仍保留原文与来源',async()=>{
  for(const qa of approvedQA.filter(x=>x.nodeId.startsWith('f_'))){const reply=await chat(validateChat({question:qa.q,history:foodHistory}));assert.equal(reply.kind,'preset');assert.equal(reply.content,visitorAnswer(qa));assert.deepEqual(reply.sources,qa.sources);}
});
test('带孩子且明确喜欢山水，保留自然主题与亲子看点',()=>{
  const prepared=prepareRecommendation({question:'溧水两天一夜，带孩子自驾，喜欢山水，不去周园'});
  assert.equal(prepared.context.profile,'scenery');assert.equal(prepared.companions,'family');assert(prepared.slots.some(x=>x.nodeId==='n_wx'));
  const first=prepared.slots[0],candidate=prepared.candidates.find(x=>x.nodeId===first.nodeId);
  assert.match(recommendationParagraph(first,candidate,prepared),/孩子/);
});
test('两天改一天，返程与天气范围不继续沿用第二天',()=>{
  const ctx=extractTripContext({question:'改成一天，其他条件不变',history:[user('这周末两天一夜行程')],preferences:{weatherDate:'2026-10-17'}},{},{today:'2026-10-13'});
  assert.equal(ctx.departureDate,'2026-10-17');assert.equal(ctx.returnDate,'2026-10-17');
});
