import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {beijingDate,shiftDate,dateSelection} from '../src/services/travelDates.js';
import {tripDuration,relativeDate} from '../src/services/tripConditions.js';
import {extractTripContext} from '../src/services/chatContext.js';
import {createChat,validateChat} from '../server/chat.mjs';
import {createApi} from '../server/index.mjs';
import {getConfig} from '../server/core.mjs';
import {readChatEvents} from '../src/services/chatStream.js';
import {rememberDialogueQuestion,rememberDialogueAnswer,applyDialogueState} from '../src/services/dialogueState.js';
import {approvedQA} from '../src/data/presetQA.js';
import {visitorAnswer} from '../src/data/visitorAnswerCopy.js';
import {adoptRecommendation} from '../src/services/itineraryRecommendation.js';
import {emptyPlan} from '../src/data/itinerary.js';

const clock=new Date('2026-10-14T04:00:00Z'),anchor=beijingDate(clock),first=shiftDate(anchor,1),second=shiftDate(anchor,2);
const original='明天是几号，天气如何？如果明天和后天去玩怎么做安排？';
const raw=(question,extra={})=>validateChat({question,...extra});
const fail=()=>{throw Error('受控供应商失败');};
const knowledge={status:()=>({ready:false}),retrieve:async()=>[]};
function setup(now=clock,{weatherFails=false,stay=false}={}){
  const calls={weather:0,stays:[]};
  const providers={generate:fail,generateStream:fail,weather:async()=>{calls.weather++;if(weatherFails)throw Error('天气不可用');return{location:'溧水城区',provider:'受控天气',sourceUrl:'https://open-meteo.com/',fetchedAt:now.toISOString(),days:Array.from({length:7},(_,offset)=>({date:shiftDate(beijingDate(now),offset),text:offset===2?'小雨':'多云',min:15,max:25,rain:offset===2?80:10}))};},...stay?{stays:async conditions=>{calls.stays.push(conditions);return{hotels:[],provider:'受控住宿',checkedAt:now.toISOString()};}}:{}};
  const chat=createChat(providers,knowledge);
  return{providers,calls,chat:(question,options={})=>chat(raw(question),{requestNow:now,...options})};
}
function twoDays(reply,start=first,end=second){
  assert.equal(reply.questionAnswers.length,3);
  const [year,month,day]=start.split('-');
  assert(reply.questionAnswers[0].reply.content.includes(`明天是${year}年${Number(month)}月${Number(day)}日`));
  const forecast=reply.questionAnswers[1].reply.content;
  assert(forecast.includes(start)&&forecast.includes(end));assert.doesNotMatch(forecast,/未指定日期|出行日期待补/);
  const plan=reply.questionAnswers[2].reply;assert.equal(plan.kind,'planning');assert.equal(plan.recommendedPlan.days,2);
  assert.deepEqual(plan.recommendedPlan.dates,[start,end]);assert.equal(plan.recommendedPlan.date,start);assert.equal(plan.recommendedPlan.returnDate,end);
  assert.equal(plan.recommendedPlan.stops.filter(stop=>stop.period==='上午').length,2);
  assert.match(plan.content,/第1天 · 上午｜/);assert.match(plan.content,/第2天 · 下午｜/);assert.doesNotMatch(plan.content,/先按一天安排|溧水一日游/);
  assert(plan.content.includes(start+'出发')&&plan.content.includes(end+'返程'));assert(plan.sources.length);
  assert.equal(reply.contextState.task,'planning');assert.equal(reply.contextState.sequence,1);
  assert.equal(reply.contextState.conditions.departureDate.value,start);assert.equal(reply.contextState.conditions.returnDate.value,end);
}

for(const question of [original,'明天是几号?天气如何?如果明天和后天去玩怎么做安排?','明天是几号？天气如何？明后天去玩如何安排？','明天是几号，天气如何，明后两天去玩怎样安排？','明天是几号，天气如何？从明天到后天去玩怎么安排？','明天是几号，天气如何？后天和明天去玩怎么安排？',`明天是几号，天气如何？${first}和${second}去玩怎么安排？`,`明天是几号，天气如何？${first}到${second}去玩怎么安排？`])test('截图及变体同时对齐日期、两天天气、两天方案：'+question,async()=>{
  const {chat,calls}=setup();twoDays(await chat(question));assert.equal(calls.weather,1);
});
for(const [instant,start,end] of [['2026-10-13T15:59:59Z','2026-10-14','2026-10-15'],['2026-10-13T16:00:00Z','2026-10-15','2026-10-16'],['2026-10-31T12:00:00Z','2026-11-01','2026-11-02'],['2026-12-31T12:00:00Z','2027-01-01','2027-01-02'],['2028-02-28T12:00:00Z','2028-02-29','2028-03-01']])test('同一轮请求在北京时间零点、跨月、跨年和闰日保持同一日期基准：'+instant,async()=>{
  twoDays(await setup(new Date(instant)).chat(original),start,end);
});
for(const [text,start,end,days] of [['明天和后天',first,second,2],['今天、明天、后天',anchor,second,3],['明天到大后天',first,shiftDate(anchor,3),3],['明后两天',first,second,2],['今明两天',anchor,first,2],['10月15日和10月16日',first,second,2],['下周六和下周日','2026-10-24','2026-10-25',2]])test('日期列表和区间完整解析：'+text,()=>{
  const period=dateSelection(text,anchor);assert.equal(period.start,start);assert.equal(period.end,end);assert.equal(period.days,days);
  assert.equal(relativeDate(text,anchor,shiftDate),start);assert.equal(tripDuration(text+'去玩',{today:anchor}).days,days);
});
test('不连续的两次出游保留真正日期，不自动填一天或增加中间住宿',async()=>{
  const {chat}=setup(),reply=await chat('今天和后天两次去溧水游玩怎么安排？'),plan=reply.recommendedPlan;
  assert.equal(plan.days,2);assert.equal(plan.nights,0);assert.deepEqual(plan.dates,[anchor,second]);
  const saved=adoptRecommendation(plan,emptyPlan());assert.equal(saved.date,anchor);assert.equal(saved.returnDate,second);
  assert.deepEqual([...new Set(saved.stops.map(stop=>stop.date))],[anchor,second]);
});
for(const [text,start,end] of [['10月15日到16日',first,second],['2026年12月31日到1日','2026-12-31','2027-01-01'],['2028年2月29日和1日','2028-02-29','2028-03-01']])test('省略月份的后一个日期仍按完整日期理解：'+text,()=>{
  const period=dateSelection(text,anchor);assert.equal(period.start,start);assert.equal(period.end,end);assert.equal(period.days,2);
});
test('明确当天往返时两天仍有两天安排，禁止自动查询住宿',async()=>{
  const {chat,calls}=setup(clock,{stay:true}),reply=await chat('明天和后天每天往返，不住酒店，去玩怎么做安排？');
  assert.equal(reply.recommendedPlan.days,2);assert.equal(reply.recommendedPlan.nights,0);assert.equal(calls.stays.length,0);assert.doesNotMatch(reply.content,/住宿建议|连住|住宿候选/);
});
test('天气自身给出的日期优先，行程仍用两个出游日期',async()=>{
  const {chat}=setup(),reply=await chat('明天是几号？今天天气如何？明天和后天去玩怎么安排？');
  const forecast=reply.questionAnswers[1].reply.content;assert(forecast.includes(anchor));assert(!forecast.includes(second+'：'));
  assert.deepEqual(reply.recommendedPlan.dates,[first,second]);
});
for(const question of ['明天和后天去玩怎么安排，也想知道天气','想知道天气，明天和后天怎么安排','明天和后天怎么安排？再看看天气'])test('天气请求前后换位或不用问号，仍同时安排两天并记住规划任务：'+question,async()=>{
  const {chat}=setup(),reply=await chat(question);assert.equal(reply.questionAnswers.length,2);assert.equal(reply.recommendedPlan.days,2);
  const forecast=reply.questionAnswers.find(item=>item.question.includes('天气')).reply.content;assert(forecast.includes(first)&&forecast.includes(second));assert.equal(reply.contextState.task,'planning');
  const next=await chat('少走路，其他不变',{conversationState:reply.contextState});assert.equal(next.recommendedPlan.days,2);assert.deepEqual(next.recommendedPlan.dates,[first,second]);
});
test('住宿查询和行程使用同一对入住退房日期，不沿用旧卡日期',async t=>{
  t.mock.timers.enable({apis:['Date'],now:clock});
  const {chat,calls}=setup(clock,{stay:true});
  let state=rememberDialogueQuestion(null,raw('2026-10-20出发，三天两夜，每晚600元以内，四个人自驾'),{today:anchor});
  state=rememberDialogueAnswer(state,{kind:'planning',content:'旧行程安排。'},'旧安排');
  const reply=await chat(original,{conversationState:state});assert.deepEqual(reply.recommendedPlan.dates,[first,second]);
  assert.equal(calls.stays.length,0);
  await chat('按刚才条件找酒店',{conversationState:reply.contextState});
  assert(calls.stays.length);assert(calls.stays.every(conditions=>conditions.checkInDate===first&&conditions.checkOutDate===second));
  assert.match(reply.content,/4人/);assert.match(reply.content,/自驾/);
});
test('同一条消息先改出游日期再推荐酒店，不把旧住宿偏好重新覆盖回来',async t=>{
  t.mock.timers.enable({apis:['Date'],now:clock});
  const {chat,calls}=setup(clock,{stay:true});
  const state=rememberDialogueQuestion(null,raw('2026-10-20出发，三天两夜，每晚600元以内，四个人自驾'),{today:anchor});
  const reply=await chat(original+'推荐酒店',{conversationState:state});
  assert.equal(reply.questionAnswers.length,4);assert.equal(reply.recommendedPlan.days,2);assert(calls.stays.length);
  assert(calls.stays.every(conditions=>conditions.checkInDate===first&&conditions.checkOutDate===second&&conditions.maxPrice===600));
});
test('聚合回答保存规划主任务，刷新记忆后改一天不会丢掉日期',async()=>{
  const {chat}=setup(),reply=await chat(original);
  let state=rememberDialogueAnswer(rememberDialogueQuestion(null,raw(original),{today:anchor}),reply,original);
  assert.equal(state.task,'planning');assert.equal(state.planning.days,2);assert.equal(state.sequence,1);
  const revised=await chat('改成一天，其他不变',{conversationState:state});assert.equal(revised.recommendedPlan.days,1);assert.deepEqual(revised.recommendedPlan.dates,[first]);
  state=rememberDialogueAnswer(rememberDialogueQuestion(state,raw('改成一天，其他不变'),{today:anchor}),revised,'改成一天，其他不变');
  const ctx=extractTripContext(applyDialogueState(raw('天气如何'),state));assert.deepEqual(ctx.weatherDates,[first]);assert.equal(ctx.returnDate,first);
});
test('跨日继续聊天沿用已确认的绝对日期，新的明天条件才改变它',async()=>{
  const firstReply=await setup().chat(original),state=firstReply.contextState,nextClock=new Date('2026-10-15T04:00:00Z');
  const {chat}=setup(nextClock),keep=await chat('少走路，其他不变',{conversationState:state});assert.deepEqual(keep.recommendedPlan.dates,[first,second]);
  const moved=await chat('明天出发，其他不变',{conversationState:state});assert.deepEqual(moved.recommendedPlan.dates,[second,shiftDate(anchor,3)]);
});
test('不相关的新日期问题不触发行程，已审问答不会被旅行历史改写',async()=>{
  const state=(await setup().chat(original)).contextState,{chat}=setup();
  const calendar=await chat('明天是几号，星期几？',{conversationState:state});assert.equal(calendar.kind,'casual');assert.equal(calendar.recommendedPlan,undefined);assert(calendar.content.includes('2026年10月15日'));
  for(const qa of approvedQA){const answer=await chat(qa.q,{conversationState:state});assert.equal(answer.kind,'preset');assert.equal(answer.content,visitorAnswer(qa));assert.deepEqual(answer.sources,qa.sources);}
});
for(const question of ['明天还是后天去溧水怎么玩？','明天或者后天去溧水怎么安排？','明天到后天玩三天怎么安排？','明天出发两天五夜怎么安排？','2026-10-15到2026-11-15去玩怎么安排？'])test('备选日期、冲突天数和过长区间不能悄悄变成一天：'+question,async()=>{
  const reply=await setup().chat(question);assert.equal(reply.kind,'needs_input');assert.equal(reply.recommendedPlan,undefined);assert(reply.choiceGroups?.length||reply.suggest?.length);
});
test('模型选择失败仍完成两个有证据的游览日，天气失败不吞第二天',async()=>{
  const reply=await setup(clock,{weatherFails:true}).chat(original);assert.equal(reply.questionAnswers[1].reply.kind,'unavailable');
  assert.equal(reply.recommendedPlan.days,2);assert.deepEqual(reply.recommendedPlan.dates,[first,second]);assert.match(reply.questionAnswers[2].reply.content,/第2天 · 下午｜/);
});
test('未覆盖的远期天气只说明该项，保持已审两日游安排',async()=>{
  const {chat}=setup(),reply=await chat('天气如何？2026-11-15和2026-11-16去玩怎么安排？');
  assert.equal(reply.questionAnswers[0].reply.kind,'needs_input');assert(reply.questionAnswers[0].reply.content.includes('2026-11-15'));
  assert.equal(reply.recommendedPlan.days,2);assert.deepEqual(reply.recommendedPlan.dates,['2026-11-15','2026-11-16']);
});
test('HTTP SSE的最终答案、推荐卡及记忆都覆盖日期天气和两个游览日',async t=>{
  const {providers}=setup(new Date()),events=[];const server=createApi({config:getConfig({}),providers,knowledge,log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:original,requestDate:'1999-01-01'})});
  const reply=await readChatEvents(response,()=>{},event=>events.push(event));const date=beijingDate();twoDays(reply,shiftDate(date,1),shiftDate(date,2));
  assert.equal(events.filter(event=>event.taskId==='conversation'&&event.type==='complete').at(-1).reply.content,reply.content);
});
