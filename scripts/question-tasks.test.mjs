import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {questionTasks} from '../src/services/questionTasks.js';
import {questionClauses} from '../src/services/questionClauses.js';
import {answerQuestionTasks} from '../server/questionTasks.mjs';
import {createChat,validateChat} from '../server/chat.mjs';
import {createApi} from '../server/index.mjs';
import {getConfig} from '../server/core.mjs';
import {readChatEvents} from '../src/services/chatStream.js';
import {answerCalendar} from '../server/calendarAnswer.mjs';
import {approvedQA} from '../src/data/presetQA.js';
import {visitorAnswer} from '../src/data/visitorAnswerCopy.js';
import {rememberGuideInput} from '../src/data/guideMemory.js';
import {host} from '../src/data/personas.js';
import {boundedAgentTools} from '../server/agentTools.mjs';
import {rememberDialogueQuestion,rememberDialogueAnswer} from '../src/services/dialogueState.js';
const fail=()=>{throw Error('不应调用模型或检索');},chat=createChat({generate:fail,generateStream:fail},{retrieve:fail});
const raw=q=>validateChat({question:q,history:[],preferences:{}});

for(const [q,count] of [
 ['明天是几号，今天星期几',2],['明天是几号，溧水有哪些美食',2],['介绍天生桥，推荐酒店，明天入住，后天退房，每晚500以内',2],
 ['溧水有什么好玩的，有什么美食推荐',2],['天生桥是天然的还是人工的，无想山名字有什么故事',2],['介绍天生桥；介绍无想山',2],
 ['介绍天生桥\n推荐住宿',2],['为什么海水是咸的，怎么煮一碗面',2],
 ['先介绍天生桥，再介绍无想山',2],
 ['溧水美食有哪些，酒店推荐哪家',2],['天生桥什么时候开放，附近有什么美食',2],
 ])test('逗号分隔多个真实问题，不忽略后半句：'+q,()=>{assert.equal(questionTasks(q)?.length,count);});
for(const q of ['明天是几号，星期几.','你好，怎么样','溧水，自然，2000以内，明天出发','溧水两天一夜，三个人，预算2000，自驾','想找酒店，明天入住，后天退房，预算500以内','介绍天生桥，短一点','介绍无想山，带孩子，少走路','帮我写一段介绍，100字以内，用亲切的口吻','翻译：你好，溧水有什么美食'])test('条件与写作限制、翻译正文不拆成多个任务：'+q,()=>{assert.equal(questionTasks(q),null);});
test('引号、括号和千分位内的逗号不是任务分隔符',()=>{
 assert.deepEqual(questionClauses('翻译“你好，溧水”，推荐美食'),['翻译“你好，溧水”','推荐美食']);
 assert.deepEqual(questionClauses('查天气（明天，溧水），推荐酒店，预算1,000以内'),['查天气（明天，溧水）','推荐酒店','预算1,000以内']);
});
test('不同日期的两个日历问题均计算，不交给模型',async()=>{
 const reply=await chat(raw('明天是几号，今天星期几'));assert.equal(reply.questionAnswers.length,2);
 assert(reply.content.includes(answerCalendar('明天是几号').content));assert(reply.content.includes(answerCalendar('今天星期几').content));
});
test('日期与美食两种意图均回答，日期不变成入住条件',async()=>{
 const q='明天是几号，溧水有哪些美食',reply=await chat(raw(q));
 assert.equal(reply.questionAnswers.length,2);assert(reply.content.includes(answerCalendar('明天是几号').content));assert.match(reply.content,/洪蓝手抓鸡/);
 const preferences={checkInDate:'2026-10-17',checkOutDate:'2026-10-18',budget:'500'};
 assert.deepEqual(rememberGuideInput(preferences,q,undefined,'2026-10-12').preferences,preferences);
});
test('无条件的住宿问题不会因前面的明天几号而默认入住明天',async()=>{
 const reply=await chat(raw('明天是几号，推荐酒店'));assert.equal(reply.questionAnswers.length,2);
 assert.equal(reply.questionAnswers[1].reply.kind,'needs_input');assert.match(reply.content,/入住日期|哪天入住/);assert.equal(reply.questionAnswers[1].reply.stayData,undefined);
});
test('两个已审问题逐项保留原文与原来源；单个已审原题不被截获',async()=>{
 const qa=approvedQA.filter(item=>!/，|,|；|;/.test(item.q)).slice(0,2);assert.equal(qa.length,2);
 const reply=await chat(raw(qa.map(item=>item.q).join('，')));assert.equal(reply.questionAnswers.length,2);
 for(let i=0;i<2;i++){assert.equal(reply.questionAnswers[i].reply.kind,'preset');assert.equal(reply.questionAnswers[i].reply.content,visitorAnswer(qa[i]));assert.deepEqual(reply.questionAnswers[i].reply.sources,qa[i].sources);}
 for(const item of approvedQA){const answer=await chat(raw(item.q));assert.equal(answer.kind,'preset',item.q);assert.equal(answer.content,visitorAnswer(item));assert.deepEqual(answer.sources,item.sources);}
});
test('共同日期与预算只供出行任务，不污染日历问答；景点介绍不重复查酒店',async()=>{
 const input=raw('明天是几号，介绍天生桥，推荐酒店，明天入住，后天退房，每晚500以内'),seen=[];
 const reply=await answerQuestionTasks(input,questionTasks(input.question),async(part)=>{seen.push(part);return{kind:'guide',speaker:host,content:'已处理'+part.question,sources:[],links:[]};});
 assert.equal(seen[0].question,'明天是几号');assert.equal(seen[1].question,'介绍天生桥');
 assert.match(seen[2].question,/明天入住.*后天退房.*500以内/);assert.equal(seen[2].preferences.budget,'500');assert(seen[2].preferences.checkInDate);assert(seen[2].preferences.checkOutDate);assert.equal(reply.questionAnswers.length,3);
});
test('后一句省略的地点只能承接本条消息中游客实际提到的地点',async()=>{
 const input=raw('介绍天生桥，门票多少钱'),seen=[];
 await answerQuestionTasks(input,questionTasks(input.question),async(part)=>{seen.push(part);return{kind:'guide',speaker:host,content:'已处理',sources:[],links:[]};});assert.equal(seen[1].nodeId,'n_tsq');
});
test('部分失败仍保留其他问题的答案并提供失败项重试，不泄漏内部错误',async()=>{
 const input=raw('介绍天生桥，推荐住宿'),events=[];
 const reply=await answerQuestionTasks(input,questionTasks(input.question),async(part)=>{if(part.question.includes('住宿'))throw Error('secret private_token');return{kind:'guide',speaker:host,content:'天生桥的讲解',sources:[],links:[]};},{onProgress:event=>events.push(event)});
 assert.match(reply.content,/天生桥的讲解/);assert.match(reply.content,/没有完成/);assert.doesNotMatch(reply.content,/secret|private_token/);assert.equal(reply.kind,'unavailable');assert(reply.suggest.includes('推荐住宿'));assert(events.some(event=>event.status==='failed'));
});
test('取消后停止后续子问题，继续沿用同一个AbortSignal',async()=>{
 const controller=new AbortController(),input=raw('介绍天生桥，介绍无想山');let calls=0;
 await assert.rejects(answerQuestionTasks(input,questionTasks(input.question),async()=>{calls++;controller.abort();return{kind:'guide',speaker:host,content:'已处理'};},{signal:controller.signal}));assert.equal(calls,1);
});
test('多问题流式只传递真实模型token，最终答案同时包含两问',async t=>{
 const seen=[],tokens=[];const providers={generateStream:async(messages,{onDelta})=>{seen.push(messages.at(-1).content);const text='回答：'+messages.at(-1).content;tokens.push(text);onDelta(text);return text;}};
 const server=createApi({config:getConfig({}),providers,knowledge:{status:()=>({ready:false}),retrieve:fail},log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
 const response=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'为什么海水是咸的，怎么煮一碗面'})});
 const events=[],reply=await readChatEvents(response,()=>{},event=>events.push(event));assert.deepEqual(seen,['为什么海水是咸的','怎么煮一碗面']);assert.match(reply.content,/海水/);assert.match(reply.content,/一碗面/);
 assert.deepEqual(events.filter(event=>event.type==='delta').map(event=>event.delta),tokens);
});
test('过多任务明确要求分批，不悄悄丢掉后面的提问',async()=>{
 const tasks=Array.from({length:7},(_,i)=>({question:'介绍地点'+i,label:'介绍地点'+i}));let calls=0;
 const reply=await answerQuestionTasks(raw('介绍多个地点'),tasks,async()=>{calls++;});assert.equal(reply.kind,'needs_input');assert.match(reply.content,/7项.*6项/);assert.equal(calls,0);assert(reply.suggest[1].includes('地点6'));
});
test('第一个问题没有资料时，后面的美食推荐仍执行',async()=>{
 const reply=await chat(raw('介绍未收录景区的历史，溧水有哪些美食'));
 assert.equal(reply.questionAnswers.length,2);assert.equal(reply.questionAnswers[0].reply.kind,'unavailable');assert.match(reply.questionAnswers[1].reply.content,/洪蓝手抓鸡/);assert.match(reply.content,/洪蓝手抓鸡/);
});
test('所有子问题使用同一工具预算，不能重置预算绕过上限',async()=>{
 let calls=0;const providers=boundedAgentTools({search:async()=>{calls++;return[];},generate:fail,generateStream:fail},{maxCalls:1});
 const limited=createChat({}, {retrieve:async()=>[]}, {sharedProviders:providers});
 const reply=await limited(raw('未知景区甲门票多少钱，未知景区乙门票多少钱'));
 assert.equal(reply.questionAnswers.length,2);assert.equal(calls,1);assert(reply.questionAnswers.every(item=>item.reply.kind==='unavailable'));
});
test('本条先介绍两处地点，后问门票时澄清指代，不偷用旧页面地点',async()=>{
 const reply=await chat(validateChat({question:'介绍天生桥和无想山，门票多少钱',nodeId:'n_dp',history:[]}));
 assert.equal(reply.questionAnswers.length,2);const second=reply.questionAnswers[1].reply;
 assert.equal(second.kind,'needs_input');const labels=second.choiceGroups.flatMap(group=>group.choices.map(choice=>choice.label));assert(labels.includes('天生桥·胭脂河'));assert(labels.includes('无想山'));assert(!labels.includes('东屏湖'));
});
test('同条消息插问日历，再查住宿，继续使用既有日期和预算',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-10-13T04:00:00Z')});
 const earlier='2026年10月17日入住，2026年10月18日退房，每晚500以内，想找酒店';
 let state=rememberDialogueQuestion(null,{question:earlier},{today:'2026-10-13'});state=rememberDialogueAnswer(state,{kind:'needs_input',content:'已经记下住宿条件。'},earlier);
 let seen;const model=createChat({generate:fail,generateStream:fail,stays:async conditions=>{seen=conditions;return{hotels:[],provider:'测试住宿',checkedAt:new Date().toISOString()};}},{retrieve:fail});
 const reply=await model(raw('明天是几号，帮我查酒店报价'),{conversationState:state});
 assert.equal(reply.questionAnswers.length,2);assert.equal(seen.checkInDate,'2026-10-17');assert.equal(seen.checkOutDate,'2026-10-18');assert.equal(seen.maxPrice,500);
});
