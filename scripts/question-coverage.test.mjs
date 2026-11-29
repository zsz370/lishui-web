import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {questionClauses} from '../src/services/questionClauses.js';
import {questionTasks} from '../src/services/questionTasks.js';
import {isItineraryRecommendation} from '../src/services/itineraryRecommendation.js';
import {extractTripContext} from '../src/services/chatContext.js';
import {dialogueContext} from '../src/services/conversationContext.js';
import {createChat,validateChat} from '../server/chat.mjs';
import {createApi} from '../server/index.mjs';
import {getConfig,today,addDays} from '../server/core.mjs';
import {readChatEvents} from '../src/services/chatStream.js';
import {answerCalendar} from '../server/calendarAnswer.mjs';
import {rememberDialogueQuestion,rememberDialogueAnswer} from '../src/services/dialogueState.js';
import {approvedQA} from '../src/data/presetQA.js';
import {visitorAnswer} from '../src/data/visitorAnswerCopy.js';

const original='明天是几号，天气如何？如果明天去玩怎么做安排？';
const raw=(question,extra={})=>validateChat({question,history:[],preferences:{},...extra});
const fail=()=>{throw Error('模型不可用时仍须完成已审行程');};
const weatherData=()=>({location:'溧水城区',provider:'测试天气',sourceUrl:'https://open-meteo.com/',fetchedAt:new Date().toISOString(),days:[0,1,2].map(offset=>({date:addDays(today(),offset),text:['晴','少云','小雨'][offset],min:15,max:25,rain:[0,10,70][offset]}))});
const knowledge={status:()=>({ready:false}),retrieve:async()=>[]};
function createModel(){
  const weatherCalls=[];
  const providers={generate:fail,generateStream:fail,weather:async(location)=>{weatherCalls.push(location);return weatherData();}};
  return{chat:createChat(providers,knowledge),providers,weatherCalls};
}
function assertComplete(reply,expectedDate=addDays(today(),1),departureDate=addDays(today(),1)){
  assert.equal(reply.questionAnswers.length,3);
  assert.equal(reply.questionAnswers[0].reply.content,answerCalendar(reply.questionAnswers[0].question).content);
  const weather=reply.questionAnswers[1].reply;
  assert.match(weather.content,new RegExp(expectedDate+':?：?'));
  assert.doesNotMatch(weather.content,/未指定日期|出行日期待补|还没指定完整地点或日期/);
  const itinerary=reply.questionAnswers[2].reply;
  assert.equal(itinerary.kind,'planning');assert.equal(itinerary.recommendedPlan.days,1);
  assert.match(itinerary.content,/上午｜.+\n/);assert.match(itinerary.content,/午间｜.+\n/);assert.match(itinerary.content,/下午｜.+\n/);
  assert.match(itinerary.content,new RegExp(departureDate+'出发'));
  assert.equal(itinerary.recommendedPlan.stops.filter(stop=>stop.role==='visit').length,2);
  assert.equal(new Set(itinerary.recommendedPlan.stops.filter(stop=>stop.role==='visit').map(stop=>stop.nodeId)).size,2);
  assert(itinerary.sources.length);assert.deepEqual(reply.recommendedPlan,itinerary.recommendedPlan);
  assert(reply.questionAnswers.every(item=>item.reply.speaker.id==='01_huaiyuanjie'));
}

for(const question of [original,'明天是几号？天气如何？如果明天去玩怎么做安排？','明天是几号,天气如何?如果明天去玩怎么做安排?','明天是几号；天气如何？如果明天去玩怎么做安排？','明天是几号\n天气如何？如果明天去玩怎么做安排？','明天是几号，天气如何。如果明天去玩怎么做安排？','明天是几号，天气如何，明天去玩如何安排？','明天是几号，天气如何，明天出游怎样做安排？']){
  test('完整处理日期、天气与最后一句安排：'+question,async()=>{
    assert.equal(questionTasks(question)?.length,3);
    const {chat,weatherCalls}=createModel();assertComplete(await chat(raw(question)));assert.equal(weatherCalls.length,1);
  });
}
for(const question of ['如果明天去玩怎么做安排？','明天去玩如何安排？','明天出游怎样做安排？','想去溧水，如何做安排？','带孩子去玩怎么做安排？'])test('自然的游玩安排直接进入完整推荐：'+question,async()=>{
  assert.equal(isItineraryRecommendation(raw(question)),true);
  assert.equal(dialogueContext(raw(question)).task,'planning');
  const {chat}=createModel(),reply=await chat(raw(question));assert.equal(reply.kind,'planning');assert.equal(reply.recommendedPlan.days,1);
});
for(const question of ['明天的工作怎么做安排？','学习时间如何安排？','怎样安排健身？','天生桥是天然的还是人工的？','周园值得去吗？'])test('不将工作学习或已审事实劫持成旅游安排：'+question,()=>assert.equal(isItineraryRecommendation(raw(question)),false));

test('问号和句号不拆引号、括号、网址和小数中的内容',()=>{
  assert.deepEqual(questionClauses('翻译“天气如何？去玩吗？”，介绍天生桥'),['翻译“天气如何？去玩吗？”','介绍天生桥']);
  assert.deepEqual(questionClauses('介绍天生桥（怎么来的？孩子怎么看？）？推荐美食'),['介绍天生桥（怎么来的？孩子怎么看？）','推荐美食']);
  assert.deepEqual(questionClauses('解释https://example.com/?q=1.5，推荐美食'),['解释https://example.com/?q=1.5','推荐美食']);
  assert.equal(questionTasks('翻译：你好？天气怎么样？'),null);
  assert.deepEqual(questionClauses('天气如何？去玩吗？',{keepQuestionMarks:true}),['天气如何？','去玩吗？']);
});
for(const question of ['溧水好吃的食物？周邦彦和溧水有什么关系？','溧水好吃的食物，周邦彦和溧水有什么关系？'])test('名词式美食请求不能吞掉后面的已审问题：'+question,async()=>{
  const {chat}=createModel(),reply=await chat(raw(question));assert.equal(reply.questionAnswers.length,2);
  assert.match(reply.questionAnswers[0].reply.content,/洪蓝手抓鸡/);
  const qa=approvedQA.find(item=>item.q==='周邦彦和溧水有什么关系？');
  assert.equal(reply.questionAnswers[1].reply.kind,'preset');assert.equal(reply.questionAnswers[1].reply.content,visitorAnswer(qa));assert.deepEqual(reply.questionAnswers[1].reply.sources,qa.sources);
});
test('明确以问号结束的未知问法也逐项执行，不能当作条件忽略',async()=>{
  const {chat}=createModel(),reply=await chat(raw('景区的特殊文化亮点呢？明天去玩如何安排？'));
  assert.equal(reply.questionAnswers.length,2);assert.equal(reply.questionAnswers[1].reply.kind,'planning');assert.equal(reply.recommendedPlan.days,1);
  assert.equal(questionTasks('溧水两天一夜，三个人，总预算2000，自驾'),null);
});
test('相邻同日的日期和星期合并，最后两项旅游请求仍执行',async()=>{
  const {chat}=createModel(),reply=await chat(raw('明天是几号？星期几？天气如何？如果明天去玩怎么做安排？'));
  assertComplete(reply);assert.match(reply.questionAnswers[0].question,/几号.*星期几/);
});
test('日期问题不能给无日期天气查询补上明天',async()=>{
  const {chat}=createModel(),reply=await chat(raw('明天是几号？天气如何？溧水有哪些美食？'));
  assert.equal(reply.questionAnswers.length,3);assert.match(reply.questionAnswers[1].reply.content,new RegExp(today()));
  assert.match(reply.questionAnswers[1].reply.content,/未指定日期/);assert.match(reply.questionAnswers[2].reply.content,/洪蓝手抓鸡/);
});
test('明确的天气日期优先于同条消息中的出行日期',async()=>{
  const {chat}=createModel(),reply=await chat(raw('明天是几号？今天天气如何？如果明天去玩怎么做安排？'));
  assertComplete(reply,today());
});
test('非请求片段中的出行日期与后面的安排请求共同提供天气日期',async()=>{
  const {chat}=createModel(),reply=await chat(raw('明天是几号？天气如何？明天去玩，帮我安排一下'));
  assertComplete(reply);
});
test('旧历史中的后天不能覆盖本条消息明天去玩的天气日期',async()=>{
  const {chat}=createModel(),history=[{role:'user',content:'后天溧水一日游'},{role:'expert',content:'按后天安排一天。'}];
  assertComplete(await chat(raw(original,{history})));
});
test('已有服务端会话记忆时仍执行最后一句并使用新的出行日期',async()=>{
  const {chat}=createModel(),previous='后天溧水一日游';
  let state=rememberDialogueQuestion(null,raw(previous));state=rememberDialogueAnswer(state,{kind:'planning',content:'安排后天游玩。'},previous);
  assertComplete(await chat(raw(original),{conversationState:state}));
});
test('多项明确出行日期的天气全部列出，不只挑其中一天',async()=>{
  const {chat}=createModel(),reply=await chat(raw('天气如何？明天去玩怎么做安排？后天出游如何安排？'));
  assert.equal(reply.questionAnswers.length,3);assert.match(reply.questionAnswers[0].reply.content,new RegExp(addDays(today(),1)));assert.match(reply.questionAnswers[0].reply.content,new RegExp(addDays(today(),2)));assert.doesNotMatch(reply.questionAnswers[0].reply.content,/未指定日期/);
  assert.match(reply.questionAnswers[1].reply.content,new RegExp(addDays(today(),1)+'出发'));assert.match(reply.questionAnswers[2].reply.content,new RegExp(addDays(today(),2)+'出发'));
});
test('天气工具失败只影响天气，最后一句行程仍完整',async()=>{
  const chat=createChat({generate:fail,generateStream:fail,weather:fail},knowledge),reply=await chat(raw(original));
  assert.equal(reply.questionAnswers.length,3);assert.equal(reply.questionAnswers[1].reply.kind,'unavailable');
  assert.equal(reply.questionAnswers[2].reply.kind,'planning');assert.equal(reply.recommendedPlan.stops.length,3);
});
test('问号分开的条件组合保持真正的用户需求，不丢人数与预算',async()=>{
  const {chat}=createModel(),reply=await chat(raw('天气如何？明天去玩怎么做安排？三个人，总预算2000，自驾'));
  assert.equal(reply.questionAnswers.length,2);assert.match(reply.questionAnswers[1].reply.content,/3人|3个人/);
  assert.match(reply.questionAnswers[1].reply.content,/2000元/);assert.match(reply.questionAnswers[1].reply.content,/自驾/);
  assert.equal(extractTripContext(raw('如果明天去玩怎么做安排？')).departureDate,addDays(today(),1));
});
test('HTTP SSE最后结果、推荐卡和各分项均覆盖截图中的三个请求',async t=>{
  const {providers,weatherCalls}=createModel(),events=[];
  const server=createApi({config:getConfig({}),providers,knowledge,log:()=>{}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:original})});
  const reply=await readChatEvents(response,data=>events.push({type:'progress',data}),data=>events.push({type:'answer',data}));assertComplete(reply);assert.equal(weatherCalls.length,1);
  assert(events.some(event=>event.type==='progress'&&event.data.agentId==='expert_weather'));
  assert(events.some(event=>event.type==='progress'&&event.data.agentId==='expert_planning'));
  const complete=events.filter(event=>event.type==='answer'&&event.data.type==='complete').at(-1);assert.equal(complete.data.reply.content,reply.content);
});
