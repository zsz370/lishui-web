import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createChat,validateChat} from '../server/chat.mjs';
import {createApi} from '../server/index.mjs';
import {getConfig} from '../server/core.mjs';
import {readChatEvents} from '../src/services/chatStream.js';
import {createConversationStore} from '../server/conversation-store.mjs';
import {rememberGuideInput,snapshotGuideRequest} from '../src/data/guideMemory.js';
import {beijingDate,shiftDate} from '../src/services/travelDates.js';
import {extractTripContext} from '../src/services/chatContext.js';
import {dialogueContext} from '../src/services/conversationContext.js';
import {rememberDialogueQuestion,rememberDialogueAnswer,applyDialogueState} from '../src/services/dialogueState.js';
import {approvedQA} from '../src/data/presetQA.js';
import {visitorAnswer} from '../src/data/visitorAnswerCopy.js';

const clock=new Date('2026-10-14T04:00:00Z'),today=beijingDate(clock),first=shiftDate(today,1),second=shiftDate(today,2);
const knowledge={status:()=>({ready:false}),retrieve:async()=>[]};
const raw=(question,extra={})=>validateChat({question,...extra});
const fail=()=>{throw Error('受控模型失败');};
function setup(now=clock,{partial=false}={}){
  const locations=[],stays=[];
  const providers={generate:fail,generateStream:fail,weather:async location=>{
    locations.push(location);
    return{location:location==='nanjing'?'南京城区':'溧水城区',provider:'受控天气',sourceUrl:'https://open-meteo.com/',fetchedAt:now.toISOString(),days:Array.from({length:partial?2:7},(_,i)=>({date:shiftDate(beijingDate(now),i),text:i===2?'小雨':'多云',min:15+i,max:25+i,rain:i===2?80:10}))};
  },stays:async conditions=>{stays.push(conditions);return{provider:'受控住宿',checkedAt:now.toISOString(),hotels:[]};}};
  const chat=createChat(providers,knowledge);let state;
  return{providers,locations,stays,get state(){return state;},set state(value){state=value;},ask:async(question,extra={})=>{
    const input={...raw(question,extra),requestDate:beijingDate(now)},answer=await chat(input,{requestNow:now,conversationState:state});
    state=rememberDialogueAnswer(rememberDialogueQuestion(state,input,{today:beijingDate(now)}),answer,question);
    return answer;
  }};
}
const dates=answer=>[...new Set([...answer.content.matchAll(/(20\d{2}-\d{2}-\d{2})(?:：|:)/g)].map(match=>match[1]))];
const span=(start,count)=>Array.from({length:count},(_,i)=>shiftDate(start,i));
async function seed(session){await session.ask('明天和后天去溧水怎么安排？也看看这两天的天气');assert.equal(session.state.planning.days,2);}

for(const phrase of ['我要的是接下来三天的天气','未来三天天气如何','接下来的3天天气','往后三天的天气怎么样','今后三天预报','最近三天的天气'])test('显式新天气范围覆盖上轮两天：'+phrase,async()=>{
  const session=setup();await seed(session);const plan=structuredClone(session.state.planning),before=session.locations.length;
  const answer=await session.ask(phrase);assert.deepEqual(dates(answer),span(today,3));assert.equal(session.locations.length,before+1);
  assert.deepEqual(session.state.planning,plan);assert.equal(session.state.conditions.days.value,'2');assert.equal(session.state.conditions.departureDate.value,first);
  assert.equal(session.state.conditions.weatherDates.value,span(today,3).join(','));assert.equal(session.state.preferences.weatherDate,today);
});
for(const [phrase,start,count] of [['从明天起三天的天气',first,3],['从后天开始3天的天气',second,3],['2026/10/16起三天的天气',second,3],['未来一天的天气',today,1],['未来七天的天气',today,7],['未来两日的天气',today,2]])test('新起点与新范围同时生效：'+phrase,async()=>{
  const session=setup();await seed(session);assert.deepEqual(dates(await session.ask(phrase)),span(start,count));
});
for(const [phrase,expected] of [['10月15日和16日的天气',[first,second]],['2026年10月16日的天气',[second]],['15日的天气',[first]],['未来3日的天气',span(today,3)],['从明天起3日的天气',span(first,3)]])test('日历日期和天气日数不混淆：'+phrase,async()=>{
  assert.deepEqual(dates(await setup().ask(phrase)),expected);
});
test('天气连续两天、三天、一天，普通追问也使用最新范围',async()=>{
  const session=setup();await session.ask('明天和后天的天气');assert.deepEqual(dates(await session.ask('改成三天，其他不变')),span(first,3));
  assert.equal(session.state.task,'weather');assert.equal(session.state.planning.durationGiven,false);
  assert.deepEqual(dates(await session.ask('改成一天')),span(first,1));assert.deepEqual(dates(await session.ask('天气怎么样')),span(first,1));
});
test('先改三天行程，再明确接下来三天，两个范围各自保存',async()=>{
  const session=setup();await seed(session);await session.ask('改成三天，其他不变');assert.deepEqual(session.state.planning.dates,span(first,3));
  assert.deepEqual(dates(await session.ask('我要的是接下来三天的天气')),span(today,3));assert.deepEqual(session.state.planning.dates,span(first,3));
  assert.deepEqual(dates(await session.ask('这趟行程的天气')),span(first,3));
});
test('明确查询三天行程的天气覆盖之前独立的一天天气',async()=>{
  const session=setup();await session.ask('明天出发，三天两夜的溧水旅游行程');await session.ask('今天的天气');
  assert.deepEqual(dates(await session.ask('按刚才行程看看天气')),span(first,3));assert.equal(session.state.planning.days,3);
});
test('天气问题不能改写入住退房或行程日期',async()=>{
  const session=setup();await session.ask('明天入住，后天退房，每晚600元以内，找酒店');
  const before=structuredClone(session.state.preferences),calls=session.stays.length;await session.ask('从后天开始三天的天气');
  assert.equal(session.state.preferences.checkInDate,before.checkInDate);assert.equal(session.state.preferences.checkOutDate,before.checkOutDate);assert.equal(session.stays.length,calls);
});
test('新的单日、明确日期、表单日期依次替换旧多日天气',async()=>{
  const session=setup();await session.ask('未来三天天气');assert.deepEqual(dates(await session.ask('只查后天的天气')),[second]);
  assert.deepEqual(dates(await session.ask('改查2026/10/18的天气')),['2026-10-18']);
  assert.deepEqual(dates(await session.ask('查天气',{preferences:{weatherDate:'2026-10-19'}})),['2026-10-19']);
});
test('地点溧水改南京、再改溧水，不被旧偏好或否定词覆盖',async()=>{
  const session=setup();await session.ask('溧水未来三天天气');await session.ask('换成南京城区，其他不变');assert.equal(session.locations.at(-1),'nanjing');
  assert.match((await session.ask('天气怎么样')).content,/南京城区/);assert.equal(session.locations.at(-1),'nanjing');
  await session.ask('不是南京，是溧水的天气');assert.equal(session.locations.at(-1),'lishui');
  await session.ask('不是溧水，是南京的天气');assert.equal(session.locations.at(-1),'nanjing');assert.equal(session.state.conditions.weatherLocation.value,'nanjing');
});
test('独立查南京天气后继续溧水规划，行程天气回到溧水并更新三天',async()=>{
  const session=setup();await seed(session);await session.ask('换成南京城区的天气');assert.equal(session.locations.at(-1),'nanjing');
  const answer=await session.ask('行程改成三天，其他不变');assert.deepEqual(answer.recommendedPlan.dates,span(first,3));assert.equal(session.locations.at(-1),'lishui');
  assert.deepEqual(dates(await session.ask('天气怎么样')),span(first,3));assert.equal(session.locations.at(-1),'lishui');
});
test('同一条消息的新天气范围不被另一分句的两日行程覆盖',async()=>{
  const session=setup();await seed(session);const answer=await session.ask('未来三天的天气如何？明天和后天去玩怎么安排？');
  const weather=answer.questionAnswers.find(item=>item.question.includes('天气')).reply;assert.deepEqual(dates(weather),span(today,3));
  assert.deepEqual(answer.recommendedPlan.dates,[first,second]);
});
test('天气缺第三天只报告缺项，不伪造或把三天悄悄变两天',async()=>{
  const answer=await setup(clock,{partial:true}).ask('未来三天的天气');assert.deepEqual(dates(answer),[today,first]);assert.match(answer.content,new RegExp(second+'的预报暂未覆盖'));
});
test('超过七天的天气范围直接提示可查询范围，不能沿用旧两天',async()=>{
  const session=setup();await seed(session);const before=session.locations.length,answer=await session.ask('未来十天的天气');
  assert.equal(answer.kind,'needs_input');assert.match(answer.content,/7天/);assert.deepEqual(dates(answer),[]);assert.equal(session.locations.length,before);
});
test('中文十一天不被错误解释成一天',async()=>{
  const answer=await setup().ask('未来十一天的天气');assert.equal(answer.kind,'needs_input');assert.match(answer.content,/7天/);assert.deepEqual(dates(answer),[]);
});
test('住宿连续改日期和预算仍使用最后一次条件，天气修改不污染它',async t=>{
  t.mock.timers.enable({apis:['Date'],now:clock});
  const session=setup();await session.ask('明天入住，后天退房，每晚600元以内，找酒店');await session.ask('改成后天入住，大后天退房，每晚800元以内');
  assert.equal(session.stays.at(-1).checkInDate,second);assert.equal(session.stays.at(-1).checkOutDate,shiftDate(today,3));assert.equal(session.stays.at(-1).maxPrice,800);
  await session.ask('未来三天的天气');await session.ask('按之前条件找酒店');assert.equal(session.stays.at(-1).checkInDate,second);assert.equal(session.stays.at(-1).checkOutDate,shiftDate(today,3));assert.equal(session.stays.at(-1).maxPrice,800);
});
test('未来三天的明确旅游需求从今天开始，不保留旧两天出发日',async()=>{
  const session=setup();await seed(session);const answer=await session.ask('未来三天去溧水怎么玩？');assert.deepEqual(answer.recommendedPlan.dates,span(today,3));
});
test('没有结构化记忆时，旧天气追问的天数也不能变成新行程天数',async()=>{
  const session=setup(),answer=await session.ask('溧水怎么玩？',{history:[{role:'user',content:'明天和后天的天气'},{role:'user',content:'改成三天'}]});
  assert.equal(answer.recommendedPlan.days,1);
});
for(const instant of ['2026-10-31T12:00:00Z','2026-12-31T12:00:00Z','2028-02-28T16:01:00Z'])test('新天气范围跨月、跨年、闰日按北京时间展开：'+instant,async()=>{
  const now=new Date(instant);assert.deepEqual(dates(await setup(now).ask('未来三天的天气')),span(beijingDate(now),3));
});
test('旧版仅有两天天气条件的会话恢复后仍服从最新三天要求',async()=>{
  const session=setup();session.state={version:1,sequence:3,task:'weather',preferences:{weatherDate:first},conditions:{weatherDates:{value:[first,second].join(','),turn:3}},planning:{days:3,nights:2,durationGiven:true,dates:span(first,3)}};
  assert.deepEqual(dates(await session.ask('我要的是接下来三天的天气')),span(today,3));assert.equal(session.state.planning.days,3);
});
test('历史轮次不足以覆盖当前明确条件，不读取助手建议作为新要求',()=>{
  const input={question:'未来三天的天气',history:[{role:'user',content:'明天和后天的天气'},{role:'assistant',content:'推荐下周五只查一天。'}]};
  assert.deepEqual(extractTripContext(input,undefined,{today}).weatherDates,span(today,3));
});
test('已审原题不受天气历史和新范围干扰',async()=>{
  const session=setup();await seed(session);await session.ask('未来三天的天气');
  for(const qa of approvedQA){const answer=await session.ask(qa.q);assert.equal(answer.kind,'preset');assert.equal(answer.content,visitorAnswer(qa));assert.deepEqual(answer.sources,qa.sources);}
});
test('前端与服务器共享天气改天数的上下文判定',()=>{
  const state=rememberDialogueQuestion(null,raw('明天和后天的天气'),{today});
  const input=applyDialogueState(raw('改成三天，其他不变'),state);assert.equal(dialogueContext(input).task,'weather');
  assert.deepEqual(extractTripContext(input,undefined,{today}).weatherDates,span(first,3));
});
for(const phrase of ['再改成三天吧','我要的是三天','接下来三天'])test('省略天气二字的自然追问继续更新天气：'+phrase,async()=>{
  const session=setup();await session.ask('明天和后天的天气');const answer=await session.ask(phrase);
  assert.equal(answer.recommendedPlan,undefined);assert.deepEqual(dates(answer),span(phrase.includes('接下来')?today:first,3));
});
test('当前句子纠正旧范围，未来三天不读取被取消的明后两天',async()=>{
  const answer=await setup().ask('明天到后天不查了，换成未来三天的天气');assert.deepEqual(dates(answer),span(today,3));
});
test('新范围同时指定从明天开始时保留明确的新起点',async()=>{
  const answer=await setup().ask('查未来三天天气，从明天开始');assert.deepEqual(dates(answer),span(first,3));
});
test('SSE连续提问的最终结果更新为三天，不复用上一轮两天答案',async t=>{
  const session=setup(new Date());await seed(session);const server=createApi({config:getConfig({}),providers:session.providers,knowledge,log:()=>{}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const events=[],response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'我要的是接下来三天的天气',conversationState:session.state})});
  const answer=await readChatEvents(response,()=>{},event=>events.push(event));assert.deepEqual(dates(answer),span(beijingDate(),3));assert(!events.some(event=>event.type==='error'));
});
test('登录账号恢复会话后，新轮次重新查询最新范围，旧轮次重试仍安全恢复原结果',async()=>{
  const rows=[],id=randomUUID(),auth={token:'test',user:{id:randomUUID()}},clone=value=>structuredClone(value);
  const provider={getConversation:async()=>[{id,user_id:auth.user.id}],conversationTurns:async()=>clone(rows),
    beginConversationTurn:async(_token,conversation_id,turnId,input,claim)=>{
      const row={id:turnId,conversation_id,user_id:auth.user.id,input:clone(input),claim,sequence:rows.length+1,attempt:1,status:'pending',updated_at:new Date().toISOString()};rows.push(row);return[clone(row)];
    },finishConversationTurn:async(_token,turnId,attempt,status,reply,state_after,signature)=>{
      const row=rows.find(row=>row.id===turnId&&row.attempt===attempt);Object.assign(row,{status,reply:clone(reply),state_after:clone(state_after),signature});return[clone(row)];
    }};
  const store=createConversationStore(provider,'b'.repeat(64)),session=setup(new Date()),chat=createChat(session.providers,knowledge);let originalTurn,originalInput;
  for(const [index,question] of ['明天和后天的天气','改成三天','天气怎么样','改成一天','天气怎么样'].entries()){
    const input=raw(question),turnId=randomUUID(),work=await store.begin(auth,id,turnId,input),answer=await chat(work.input,{conversationState:work.state});
    await store.finish(auth,work,input,answer);assert.deepEqual(dates(answer),span(shiftDate(beijingDate(),1),[2,3,3,1,1][index]));
    if(index===0){originalTurn=turnId;originalInput=input;}
  }
  assert.equal(session.locations.length,5);assert.equal((await store.load(auth,id)).turns.every(row=>store.verified(row)),true);
  const retry=await store.begin(auth,id,originalTurn,originalInput);assert.deepEqual(dates(retry.cached),span(shiftDate(beijingDate(),1),2));assert.equal(session.locations.length,5);
});
test('按页面发送流程携带偏好与历史，天气和规划来回切换后连续追问不被旧表单日期覆盖',async()=>{
  const providers=setup().providers,chat=createChat(providers,knowledge);let state,preferences={},history=[];
  const ask=async question=>{
    const scoped=applyDialogueState(raw(question,{preferences,history}),state),remembered=rememberGuideInput(scoped.preferences,question,undefined,today,scoped.history);
    const attempt=snapshotGuideRequest({...scoped,preferences:remembered.preferences,conversationState:state});
    const asked=rememberDialogueQuestion(state,attempt,{today}),answer=await chat(validateChat(attempt),{requestNow:clock,conversationState:state});
    state=rememberDialogueAnswer(asked,answer,question);preferences={...state.preferences};history=[...history,{role:'user',content:question},{role:'assistant',content:answer.content}];return answer;
  };
  await ask('明天和后天去溧水怎么安排？也看看天气');await ask('未来三天的天气');await ask('改成一天');await ask('行程改成三天，其他不变');
  for(let i=0;i<3;i++)assert.deepEqual(dates(await ask('天气怎么样')),span(first,3));
  assert.equal(preferences.weatherDate,first);assert.equal(state.planning.days,3);
});
