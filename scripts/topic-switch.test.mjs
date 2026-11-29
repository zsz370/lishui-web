import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, validateChat } from '../server/chat.mjs';
import { dialogueContext } from '../src/services/conversationContext.js';
import { rememberGuideInput } from '../src/data/guideMemory.js';
import { rememberDialogueQuestion, rememberDialogueAnswer, normalizeDialogueState } from '../src/services/dialogueState.js';
import { answerCalendar } from '../server/calendarAnswer.mjs';
import { calendarQuestion } from '../src/services/calendarQuestion.js';
import { requestHistory } from '../src/services/conversationContext.js';
import { extractTripContext } from '../src/services/chatContext.js';
import { recommendationContext } from '../src/services/itineraryRecommendation.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { today, addDays, getConfig } from '../server/core.mjs';
import { createApi } from '../server/index.mjs';
import { readChatEvents } from '../src/services/chatStream.js';
import { once } from 'node:events';
import { answerProfile } from '../src/services/answerDepth.js';
import { applyDialogueState } from '../src/services/dialogueState.js';
const history=[{role:'user',content:'溧水三天两夜，一个人自驾，想去天生桥，不去周园'}];
const unavailable={retrieve:async()=>{throw Error('独立问答不应检索之前的景点');}};
const providers={generateStream:async(messages,{onDelta})=>{const answer='当前问题：'+messages.at(-1).content;onDelta(answer);return answer;}};
for(const question of ['明天是几号','今天星期几','现在几点','为什么海水是咸的','怎么煮一碗面','100加200等于多少','自然选择是什么意思'])test('规划后独立问题不重放旧行程：'+question,async()=>{
  const input={question,history,nodeId:'n_tsq',serviceId:'planning'};
  const context=dialogueContext(input);assert.equal(context.task,'conversation');assert.equal(context.continuation,false);
  const result=await createChat(providers,unavailable)(validateChat(input));assert.equal(result.kind,'casual');assert.equal(result.recommendedPlan,undefined);assert.doesNotMatch(result.content,/第1天|三天两夜|午间｜/);
});
test('问明天几号不能变更出发、住宿或预算',()=>{
  const preferences={weatherDate:'2026-10-17',checkInDate:'2026-10-17',checkOutDate:'2026-10-19',budget:'500',companions:'1人',mode:'driving'};
  const memory=rememberGuideInput(preferences,'明天是几号',undefined,'2026-10-13',history);assert.deepEqual(memory.preferences,preferences);assert.deepEqual(memory.planPatch,{});
});
test('日期题外话不清掉既有行程焦点、地点和条件，之后还能继续',()=>{
  let state=rememberDialogueQuestion(normalizeDialogueState(),{question:history[0].content},{today:'2026-10-13'});
  state=rememberDialogueAnswer(state,{kind:'planning',content:'天生桥、无想山',recommendedPlan:{days:3}},history[0].content);
  const next=rememberDialogueQuestion(state,{question:'明天是几号'},{today:'2026-10-13'});
  assert.deepEqual(next.acceptedIds,state.acceptedIds);assert.deepEqual(next.conditions,state.conditions);assert.deepEqual(next.preferences,state.preferences);assert.equal(next.task,state.task);
  const reply=rememberDialogueAnswer(next,{kind:'casual',content:'明天是2026年10月14日。'},'明天是几号');assert.deepEqual(reply.acceptedIds,state.acceptedIds);
  assert.equal(dialogueContext({question:'继续刚才的行程',dialogueState:reply}).task,'planning');
});
for(const question of ['明天是几号','那明天是几号？','请问今天的日期是几月几日','后天星期几','现在北京时间几点','今年是哪一年','2026/10/17星期几'])test('独立日期、星期和时间有明确解析：'+question,()=>{assert(calendarQuestion(question));});
for(const question of ['明天','明天出发','明天入住，后天退房','明天是几号，帮我改成明天出发','今天的门票是多少钱','几点开门','这周末天气怎么样'])test('日期条件或旅游事实不被日期问答抢走：'+question,()=>{assert.equal(calendarQuestion(question),null);});
for(const [question,instant,expected] of [
 ['明天是几号','2026-10-13T08:00:00Z','2026年10月14日'],
 ['明天是几号','2026-10-31T08:00:00Z','2026年11月1日'],
 ['明天是几号','2026-12-31T08:00:00Z','2027年1月1日'],
 ['今天是几号','2026-10-13T16:01:00Z','2026年10月14日'],
 ['昨天是几号','2026-01-01T08:00:00Z','2025年12月31日'],
 ['明天是几号','2028-02-28T08:00:00Z','2028年2月29日'],
 ['2026/10/17星期几','2026-10-13T08:00:00Z','星期六'],
 ['现在几点','2026-10-13T16:01:00Z','00:01'],
 ['2025/2/29星期几','2026-10-13T08:00:00Z','日期不存在'],
])test('日期计算处理时区、月末、年末与闰年：'+instant+question,()=>{assert(answerCalendar(question,new Date(instant)).content.includes(expected));});
for(const question of ['明天','明天出发','改成两天','三个人','2000以内','想自然一点','那怎么安排','第三个有哪些看点','它为什么叫这个名字'])test('正常短条件与指代仍保留上下文：'+question,()=>{const ctx=dialogueContext({question,history});assert.notEqual(ctx.task,'conversation',question);});
test('旅行中多个日期问答后，原行程日期和介绍指代仍然保留（无持久化状态）',()=>{
  const mixed=[{role:'user',content:'2026年10月17日出发，溧水三天两夜自驾游，想去天生桥'},...['明天是几号','今天星期几','现在几点'].flatMap(content=>[{role:'user',content},{role:'expert',content:'时间答复'}])];
  const ctx=extractTripContext({question:'继续刚才行程',history:mixed},{},{today:'2026-10-13'});assert.equal(ctx.departureDate,'2026-10-17');assert.equal(ctx.weatherDate,'2026-10-17');
  assert.equal(recommendationContext({question:'继续刚才行程',history:mixed}).days,3);
  const places=[{role:'user',content:'介绍天生桥和无想山'},{role:'expert',content:'天生桥和无想山分别值得观察。'},...mixed.slice(1)];
  const reference=dialogueContext({question:'第二个有哪些看点',history:places});assert.equal(reference.node?.id,'n_wx');
});
test('独立问题的模型请求不再携带旧行程正文，响应仍是真实流式',async()=>{
  let captured,events=[];const q='为什么海水是咸的';
  const reply=await createChat({generateStream:async(messages,{onDelta})=>{captured=messages;onDelta('这是新的话题。');return'这是新的话题。';}},unavailable)(validateChat({question:q,history:[...history,{role:'expert',content:'旧行程第1天：天生桥'}]}),{onAnswer:event=>events.push(event)});
  assert.equal(reply.kind,'casual');assert.deepEqual(captured.slice(1),[{role:'user',content:q}]);assert(events.some(x=>x.type==='delta'&&x.delta==='这是新的话题。'));
  assert.deepEqual(requestHistory(history,{question:q}),[]);
});
test('回复日期后，同一个保存状态能继续或修改原行程',async()=>{
  let state=rememberDialogueQuestion(null,{question:'溧水三天两夜，一个人自驾，想去天生桥，不去周园'},{today:'2026-10-13'});
  const result=await createChat({},unavailable)(validateChat({question:'明天是几号'}),{conversationState:state});assert(result.content.includes(addDays(today(),1).replace(/-(\d{2})-(\d{2})$/,(_,m,d)=>'年'+Number(m)+'月'+Number(d)+'日')));
  state=rememberDialogueQuestion(state,{question:'明天是几号'});state=rememberDialogueAnswer(state,result,'明天是几号');
  const next=await createChat({}, {retrieve:async()=>[]})(validateChat({question:'改成两天'}),{conversationState:state});assert.equal(next.kind,'planning');assert.equal(next.recommendedPlan.days,2);assert(next.recommendedPlan.stops.some(s=>s.nodeId==='n_tsq'));assert(!next.recommendedPlan.stops.some(s=>s.nodeId==='n_zy'));
});
test('全部已审原题仍优先，冲突的日期/行程上下文不劫持',async()=>{
  const chat=createChat({},unavailable);for(const qa of approvedQA){const reply=await chat(validateChat({question:qa.q,history}),{conversationState:{version:1,sequence:1,task:'planning'}});assert.equal(reply.kind,'preset',qa.q);assert.equal(reply.content,visitorAnswer(qa));assert.deepEqual(reply.sources,qa.sources);}
});
test('日期问答完整走原SSE协议，既不重排行程也不伪造逐字事件',async t=>{
  const server=createApi({config:{...getConfig({}),llm:{key:'test'}},providers:{},knowledge:{status:()=>({ready:false}),retrieve:unavailable.retrieve},log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'明天是几号',history})});assert.equal(response.status,200);
  const answers=[];const result=await readChatEvents(response,()=>{},event=>answers.push(event));assert.equal(result.kind,'casual');assert.equal(result.recommendedPlan,undefined);assert(!answers.some(x=>x.type==='delta'));
});
test('独立新话题的继续讲解不借旧景点，但明确返回行程仍保留选择',async()=>{
  const first=history[0].content,question='为什么海水是咸的';
  let state=rememberDialogueQuestion(null,{question:first});state=rememberDialogueAnswer(state,{kind:'planning',content:'天生桥、无想山'},first);
  const original=state.acceptedIds;state=rememberDialogueQuestion(state,{question});state=rememberDialogueAnswer(state,{kind:'casual',content:'海水话题说明。'},question);
  assert.equal(state.task,'conversation');assert.deepEqual(state.acceptedIds,original);
  const followUp=applyDialogueState({question:'再详细一点',nodeId:'n_tsq',history:[...history,{role:'expert',content:'旧行程第1天：天生桥'},{role:'user',content:question},{role:'expert',content:'海水话题说明。'}]},state);
  assert.equal(dialogueContext(followUp).node,undefined);assert.equal(answerProfile(followUp).overview,false);
  let messages;const result=await createChat({generateStream:async(value,{onDelta})=>{messages=value;onDelta('新的海水解释。');return'新的海水解释。';}},unavailable)(validateChat({...followUp,conversationState:undefined}),{conversationState:state});
  assert.equal(result.kind,'casual');assert(messages.some(x=>x.content===question));assert(!messages.some(x=>x.content.includes('旧行程第1天')));
  const trip=await createChat({}, {retrieve:async()=>[]})(validateChat({question:'继续刚才的行程，改成两天'}),{conversationState:state});assert.equal(trip.kind,'planning');assert.equal(trip.recommendedPlan.days,2);assert(trip.recommendedPlan.stops.some(s=>s.nodeId==='n_tsq'));assert(!trip.recommendedPlan.stops.some(s=>s.nodeId==='n_zy'));
});
