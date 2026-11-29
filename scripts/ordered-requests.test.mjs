import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {questionTasks} from '../src/services/questionTasks.js';
import {createChat,validateChat} from '../server/chat.mjs';
import {createApi} from '../server/index.mjs';
import {getConfig} from '../server/core.mjs';
import {readChatEvents} from '../src/services/chatStream.js';
import {beijingDate,shiftDate} from '../src/services/travelDates.js';
import {approvedQA} from '../src/data/presetQA.js';
import {visitorAnswer} from '../src/data/visitorAnswerCopy.js';

const original='帮我查一下接下来三天的天气，再搜索一下溧水有哪些好吃的，最后做一个游玩规划';
const clock=new Date('2026-10-14T06:00:00Z'),anchor=beijingDate(clock),range=Array.from({length:3},(_,i)=>shiftDate(anchor,i));
const fail=()=>{throw Error('受控模型不可用');};
function setup({weatherFails=false}={}){
  const calls={knowledge:0,weather:0};
  const providers={generate:fail,generateStream:fail,places:async()=>({pois:[],provider:'受控地图',checkedAt:clock.toISOString()}),route:fail,weather:async()=>{
    calls.weather++;if(weatherFails)throw Error('受控天气失败');
    return{location:'溧水城区',provider:'受控天气',sourceUrl:'https://open-meteo.com/',fetchedAt:clock.toISOString(),days:Array.from({length:7},(_,i)=>({date:shiftDate(anchor,i),text:'多云',min:15,max:25,rain:10}))};
  }};
  const knowledge={status:()=>({ready:false}),retrieve:async()=>{calls.knowledge++;throw Error('不应额外检索');}};
  const chat=createChat(providers,knowledge);
  return{providers,knowledge,calls,chat:(question,extra={})=>chat(validateChat({question,...extra}),{requestNow:clock,conversationState:extra.conversationState})};
}
function check(reply,dates=range){
  assert.equal(reply.questionAnswers.length,3);assert.equal(reply.kind,'planning');
  const [weather,food,planning]=reply.questionAnswers.map(item=>item.reply);
  assert.equal(weather.kind,'weather');assert(dates.every(date=>weather.content.includes(date)));assert.doesNotMatch(weather.content,/讲解没能完成|风物的介绍|没有完成/);
  assert.equal(food.kind,'guide');assert.match(food.content,/洪蓝手抓鸡/);assert(food.relatedTopics.every(item=>item.nodeId.startsWith('f_')));
  assert.equal(planning.kind,'planning');assert.equal(planning.recommendedPlan.days,3);assert.deepEqual(planning.recommendedPlan.dates,dates);
  assert.match(planning.content,/第3天 · 下午｜/);assert(planning.sources.length);assert.deepEqual(reply.recommendedPlan,planning.recommendedPlan);
  assert.equal(reply.contextState.task,'planning');assert.equal(reply.contextState.planning.days,3);
  for(const part of reply.questionAnswers)assert.equal(part.reply.speaker.id,'01_huaiyuanjie');
  assert.doesNotMatch(reply.content,/这次讲解没能完成|暂未找到足够相关|这次答复暂时未能完整核对/);
}
for(const last of ['最后做一个游玩规划','最后做一份旅行方案','最后制定一个旅游计划','最后生成一份行程','最后制作一个游玩规划','最后给我一个游玩方案','最终规划一下','然后帮我规划三天的行程'])test('顺序动作完整识别为三个任务：'+last,()=>{
  const tasks=questionTasks('先查接下来三天的天气，再搜索一下溧水有哪些美食，'+last);
  assert.equal(tasks.length,3);assert.equal(tasks[2].question,last);assert.deepEqual(tasks[0].conditions,[]);
});
for(const separator of ['，',',','；','。','\n'])test('原始三段请求不受分隔符影响：'+JSON.stringify(separator),async()=>{
  const fixture=setup(),reply=await fixture.chat(original.split('，').join(separator));check(reply);assert.equal(fixture.calls.knowledge,0);
});
test('查询到的天气范围供同一请求的最后规划使用，不继承旧两日行程',async()=>{
  const {chat}=setup();const reply=await chat(original,{conversationState:{version:1,sequence:2,task:'planning',planning:{days:2,nights:1,durationGiven:true,dates:['2026-10-20','2026-10-21']},conditions:{departureDate:{value:'2026-10-20',turn:2},returnDate:{value:'2026-10-21',turn:2}}}});
  check(reply);
});
test('从明天开始的三天天气，最后规划也从明天开始',async()=>{
  const {chat}=setup();check(await chat(original.replace('接下来三天','从明天起三天')),range.map(date=>shiftDate(date,1)));
});
test('明确的一日游要求优先，不被前一分句的三天天气覆盖',async()=>{
  const reply=await setup().chat(original.replace('最后做一个游玩规划','最后安排明天的一日游'));
  assert.equal(reply.questionAnswers.length,3);assert.equal(reply.recommendedPlan.days,1);assert.deepEqual(reply.recommendedPlan.dates,[shiftDate(anchor,1)]);
});
test('带共同条件的三项请求不把预算人数当成第四个任务',async()=>{
  const reply=await setup().chat(original+'，三个人，自驾，总预算2000以内');check(reply);assert.match(reply.questionAnswers[2].reply.content,/3人/);assert.match(reply.questionAnswers[2].reply.content,/自驾/);
});
test('保留原先行程天数时，独立三天天气不覆盖原来两天',async()=>{
  const fixture=setup(),previous=await fixture.chat('明天和后天去溧水怎么安排？');
  const reply=await fixture.chat(original.replace('最后做一个游玩规划','最后重新安排行程，保留原先天数不变'),{conversationState:{version:1,sequence:1,task:'planning',planning:{days:2,nights:1,durationGiven:true,dates:previous.recommendedPlan.dates},conditions:{departureDate:{value:shiftDate(anchor,1),turn:1}}}});
  assert.equal(reply.questionAnswers.length,3);assert.equal(reply.recommendedPlan.days,2);
});
test('天气失败也会独立答复美食并完成三天规划，不吞掉后续任务',async()=>{
  const reply=await setup({weatherFails:true}).chat(original);assert.equal(reply.questionAnswers.length,3);assert.equal(reply.questionAnswers[0].reply.kind,'unavailable');assert.match(reply.questionAnswers[1].reply.content,/洪蓝手抓鸡/);assert.equal(reply.recommendedPlan.days,3);assert.match(reply.questionAnswers[2].reply.content,/第3天/);
});
test('否定动作与表达限制仍是条件，不被最后这个连接词误拆',()=>{
  for(const text of ['查天气，最后不要安排行程','介绍天生桥，最后用短句回答','推荐美食，最后少走路','介绍无想山，最后不要提门票'])assert.equal(questionTasks(text),null,text);
});
test('已审原题不因新增规划动词改变分支、原文或来源',async()=>{
  const {chat}=setup();for(const qa of approvedQA){const reply=await chat(qa.q);assert.equal(reply.kind,'preset',qa.q);assert.equal(reply.content,visitorAnswer(qa));assert.deepEqual(reply.sources,qa.sources);}
});
test('HTTP SSE最终结果包含天气、美食、三天规划与一致的行程卡',async t=>{
  const now=new Date(),today=beijingDate(now),fixture=setup(),providers={...fixture.providers,weather:async()=>({location:'溧水城区',provider:'受控天气',sourceUrl:'https://open-meteo.com/',fetchedAt:now.toISOString(),days:Array.from({length:7},(_,i)=>({date:shiftDate(today,i),text:'多云',min:15,max:25,rain:10}))})};
  const server=createApi({config:getConfig({}),providers,knowledge:fixture.knowledge,log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const events=[],response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:original})});
  const reply=await readChatEvents(response,()=>{},event=>events.push(event));check(reply,Array.from({length:3},(_,i)=>shiftDate(today,i)));assert.equal(events.filter(event=>event.taskId==='conversation'&&event.type==='complete').at(-1).reply.content,reply.content);
});
