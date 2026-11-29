import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDialogueState,rememberDialogueQuestion,rememberDialogueAnswer,applyDialogueState } from '../src/services/dialogueState.js';
import { dialogueContext } from '../src/services/conversationContext.js';
import { recommendationContext,prepareRecommendation } from '../src/services/itineraryRecommendation.js';
import { extractTripContext } from '../src/services/chatContext.js';
import { answerProfile } from '../src/services/answerDepth.js';
import { createChat,validateChat } from '../server/chat.mjs';
import { readConversation,saveConversation,normalizeJournal,messagesFromTurns } from '../src/services/conversationJournal.js';
import { boundedChatRequest } from '../src/services/chatPayload.js';
import { visibleAnswerText } from '../src/services/answerText.js';
import { boundedAgentTools,knowledgeSearchQueries,selectSearchPages } from '../server/agentTools.mjs';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { reviewedAnswer } from '../src/services/reviewedAnswer.js';
import { getNode } from '../src/data/nodes.js';
const input=question=>validateChat({question});
const turn=(state,question,reply={kind:'guide',content:'好的，我接着安排。'})=>rememberDialogueAnswer(rememberDialogueQuestion(state,input(question),{today:'2026-10-11'}),reply,question);
const pair=()=>turn(null,'介绍天生桥和无想山',{kind:'guide',content:'天生桥·胭脂河\n开河故事。\n\n无想山\n人文山水。'});
const storage=()=>{const data=new Map();return{getItem:key=>data.get(key),setItem:(key,val)=>data.set(key,val)};};

test('结构化状态只保留合法节点、任务、来源轮次和现有条件',()=>{
 const state=normalizeDialogueState({version:1,sequence:3,task:'admin',topicIds:['n_tsq','fake','n_tsq'],candidateIds:['n_wx'],conditions:{budget:{value:'500',turn:2},phone:{value:'999',turn:1},days:{value:'2',turn:9}},preferences:{token:'private',mode:'fly'},facts:'arbitrary'});
 assert.equal(state.task,undefined);assert.deepEqual(state.topicIds,['n_tsq']);assert.deepEqual(state.conditions,{budget:{value:'500',turn:2}});assert.deepEqual(state.preferences,{});assert(!('facts'in state));
});
for(const q of ['你好','谢谢','今天好吗','再见'])test('问候不抹掉当前话题：'+q,()=>{
 const before=pair(),after=turn(before,q,{kind:'casual',content:'你好呀。'});assert.deepEqual(after.topicIds,before.topicIds);assert.equal(after.task,'knowledge');assert.equal(after.anchor,before.anchor);
});
for(const [q,id] of [['第二处带孩子怎么看','n_wx'],['第一个详细讲讲','n_tsq'],['第二处再展开一些','n_wx']])test('刷新后没有原消息仍恢复正确指代：'+q,()=>{
 let state=pair();for(let n=0;n<15;n++)state=turn(state,'你好',{kind:'casual',content:'你好。'});
 const restored=applyDialogueState(input(q),JSON.parse(JSON.stringify(state)));assert.equal(dialogueContext(restored).node?.id,id);assert.equal(answerProfile(restored).nodeId,id);assert(restored.history.length<=6);
});
test('复数与歧义指代保留多处，不静默选最后一个',async()=>{
 const state=pair(),chat=createChat({}, {retrieve:async()=>[]});
 const result=await chat(input('详细讲讲它'),{conversationState:state});assert.equal(result.kind,'needs_input');assert.equal(result.choiceGroups[0].choices.length,2);
 assert.deepEqual(dialogueContext(applyDialogueState(input('分别介绍这两处'),state)).references.map(n=>n.id),['n_tsq','n_wx']);
});
for(const q of ['再详细讲讲第二处','再展开一些','它有哪些看点'])test('聚焦第二处后问候再追问，保持原序号和当前焦点：'+q,()=>{
 let state=turn(pair(),'第二处带孩子怎么看',{kind:'rag',content:'无想山，可以观察山林与石刻。'});state=turn(state,'你好',{kind:'casual',content:'你好。'});
 assert.equal(dialogueContext(applyDialogueState(input(q),state)).node?.id,'n_wx');assert.deepEqual(state.topicIds,['n_tsq','n_wx']);
});
test('普通酒店推荐不将讲解或导游提案当成游客目的地',()=>{
 const state=pair(),scoped=applyDialogueState(input('有没有酒店推荐'),state),next=rememberDialogueQuestion(state,scoped);
 assert.equal(extractTripContext(scoped).destination,undefined);assert.deepEqual(next.acceptedIds,[]);assert.equal(next.task,'stay');
});
test('只有明确接受提案才加入选定地点',()=>{
 const state=rememberDialogueQuestion(pair(),applyDialogueState(input('把这两处安排一天'),pair()));assert.deepEqual(state.acceptedIds,['n_tsq','n_wx']);
});
test('长期规划保留天数、亲子、节奏、交通、总预算和各条件来源',()=>{
 let state=turn(null,'国庆溧水两天一夜三人自驾旅游方案');state=turn(state,'改成亲子三日游');state=turn(state,'想轻松一点，少走路');state=turn(state,'总预算2000以内');
 for(let n=0;n<16;n++)state=turn(state,'你好',{kind:'casual',content:'你好。'});
 const scoped=applyDialogueState(input('接着安排行程'),state),planned=prepareRecommendation(scoped);
 assert.equal(planned.context.days,3);assert.equal(planned.context.profile,'family');assert.equal(planned.context.pace,'light');assert.equal(planned.context.mode,'driving');assert.equal(extractTripContext(scoped).tripBudget,2000);assert.equal(state.conditions.tripBudget.turn,4);
 assert.equal(state.preferences.budget,undefined);assert(planned.slots.some(slot=>slot.day===3));assert(scoped.history.length<=6);
});
test('不去/替换不会被旧历史重新采纳，新地点覆盖旧地点',()=>{
 let state=turn(null,'想去无想山安排一天');state=turn(state,'不去无想山，换成周园');
 const scoped=applyDialogueState({...input('再推荐一下'),history:[{role:'user',content:'想去无想山安排一天'}]},state);
 assert(dialogueContext(scoped).excluded.includes('n_wx'));assert(!recommendationContext(scoped).preferred.includes('n_wx'));
});
test('住宿条件二次修改不会重复使用旧预算、日期和片区',()=>{
 let state=turn(null,'想住天生桥附近的酒店，2026-10-15入住，2026-10-16退房，每晚500以内');state=turn(state,'每晚800以内');state=turn(state,'不住这个区域');
 const context=extractTripContext(applyDialogueState(input('继续找酒店'),state));assert.equal(context.maxPrice,800);assert.equal(context.checkInDate,'2026-10-15');assert.equal(context.checkOutDate,'2026-10-16');assert.equal(context.destination,undefined);
});
test('切换普通新话题清空当前地点，但不把它当旅游检索',()=>{
 const state=turn(pair(),'介绍JavaScript闭包');assert.equal(state.task,'conversation');assert.deepEqual(state.topicIds,[]);assert.deepEqual(state.acceptedIds,[]);
});
test('长住宿会话保留品牌评分筛选，换一批排除上次真实结果',()=>{
 let state=turn(null,'想住华住旗下酒店，评分4.5分以上');state=turn(state,'2026-10-15入住，2026-10-16退房，每晚800以内',{kind:'stay',content:'1. 全季测试酒店：¥500',stayData:{hotels:[{name:'全季测试酒店'}]}});
 for(let n=0;n<15;n++)state=turn(state,'你好',{kind:'casual',content:'你好。'});
 const context=extractTripContext(applyDialogueState(input('换一批'),state));assert.equal(context.hotelPreference.keyword,'华住');assert.equal(context.hotelPreference.minScore,4.5);assert.deepEqual(context.hotelPreference.excludeNames,['全季测试酒店']);assert.equal(context.maxPrice,800);
});
test('所有已审原题在状态冲突时仍原文返回，模型和检索不执行',async()=>{
 const fail=()=>{throw Error('preset must not call providers');};const chat=createChat({generate:fail,search:fail},{retrieve:fail});
 for(const qa of approvedQA){const result=await chat(input(qa.q),{conversationState:{...pair(),task:'stay',preferences:{budget:'800'}}});assert.equal(result.kind,'preset');assert.equal(result.content,visitorAnswer(qa));assert.deepEqual(result.sources,reviewedAnswer(qa).sources);}
});
test('完整正文、独立补充、来源、状态与重试快照刷新后恢复',()=>{
 const s=storage(),reply={role:'expert',kind:'preset',content:'原文。',detailSections:[{title:'补充',content:'相关讲解。',entryIds:['approved']}],sources:[{label:'参考资料',url:'https://www.njls.gov.cn/'}]},raw={version:1,messages:[{role:'user',content:'问题'},reply],state:pair(),pending:{question:'重试',history:[]}};
 assert(saveConversation(s,null,raw));const result=readConversation(s,null);assert.equal(visibleAnswerText(result.messages[1]),visibleAnswerText(reply));assert.deepEqual(result.state.topicIds,['n_tsq','n_wx']);assert.equal(result.pending.question,'重试');
});
test('访客和两个账号的完整对话严格隔离',()=>{
 const s=storage();for(const [owner,q]of [[null,'访客'],['a','账号A'],['b','账号B']])saveConversation(s,owner,{version:1,messages:[{role:'user',content:q}],state:pair()});
 assert.equal(readConversation(s,null).messages[0].content,'访客');assert.equal(readConversation(s,'a').messages[0].content,'账号A');assert.equal(readConversation(s,'b').messages[0].content,'账号B');
});
test('禁用或损坏存储不阻塞对话，未知版本清空',()=>{
 assert.equal(saveConversation({setItem:()=>{throw Error('quota');}},null,{version:1}),false);assert.equal(readConversation({getItem:()=>'{bad'},null).messages.length,0);assert.equal(normalizeJournal({version:9,messages:[{role:'user',content:'x'}]}).messages.length,0);
});
test('半条流保持 incomplete，恢复消息不能冒充完成',()=>{
 const messages=messagesFromTurns([{id:'1',status:'pending',input:{question:'查询'}},{id:'2',status:'cancelled',input:{question:'停止'}}]);assert.equal(messages.length,3);assert(messages.at(-1).incomplete);assert(!messages.some(item=>item.role==='expert'));
});
test('长会话落盘有限，状态仍保留；发送预算和六条历史限制仍有效',()=>{
 const s=storage(),state=pair(),raw={version:1,messages:Array.from({length:100},()=>({role:'expert',content:'讲'.repeat(18000)})),state};saveConversation(s,null,raw);const restored=readConversation(s,null);assert(restored.messages.length<100);assert.deepEqual(restored.state.topicIds,state.topicIds);
 const request=boundedChatRequest({...applyDialogueState(input('再详细讲讲第二处'),state),conversationState:state});assert(Buffer.byteLength(JSON.stringify(request))<=23500);assert(request.history.length<=6);assert.doesNotThrow(()=>validateChat(request));
});
test('相同工具参数共用在途结果，返回副本防止跨专家修改',async()=>{
 let count=0;const metrics=[],providers=boundedAgentTools({places:async()=>{count++;return{places:[{name:'天生桥'}]};}},{onMetric:metric=>metrics.push(metric)});
 const [a,b]=await Promise.all([providers.places('天生桥','320117'),providers.places('天生桥','320117')]);a.places[0].name='changed';assert.equal(b.places[0].name,'天生桥');assert.equal(count,1);assert(metrics.some(metric=>metric.status==='reused'));
});
test('预算是每次请求独立的硬上限，失败不缓存且无自动工具重试',async()=>{
 let count=0;const p=boundedAgentTools({search:async()=>{count++;throw Error('temporary');}},{maxCalls:2});await assert.rejects(p.search('a'));await assert.rejects(p.search('a'));await assert.rejects(p.search('b'),{code:'TOOL_BUDGET'});assert.equal(count,2);
 const second=boundedAgentTools({search:async()=>[]},{maxCalls:1});assert.deepEqual(await second.search('a'),[]);
});
test('取消后工具不得再发起或返回迟到成功',async()=>{
 const c=new AbortController();let count=0;const p=boundedAgentTools({weather:async()=>{count++;c.abort();return{};}},{signal:c.signal});await assert.rejects(p.weather('lishui'));await assert.rejects(p.weather('nanjing'));assert.equal(count,1);
});
test('搜索查询改写最多两次且不同，不触发模型自由写查询',()=>{
 for(const [question,node]of [['天生桥的开河历史',getNode('n_tsq')],['溧水地区有什么农业展览',null]]){const queries=knowledgeSearchQueries(question,node);assert.equal(queries.length,2);assert.notEqual(queries[0],queries[1]);assert(queries.every(q=>q.includes('溧水')));}
});
test('搜索按正式来源优先、去重、拒绝危险链接与明确其他节点',()=>{
 const pages=selectSearchPages([{label:'天生桥',excerpt:'天生桥介绍',url:'https://example.org/a#1'},{label:'天生桥',excerpt:'重复',url:'https://example.org/a?utm_source=test'},{label:'天生桥官方',excerpt:'天生桥开河工程',url:'https://www.njls.gov.cn/a/'},{label:'无想山',excerpt:'无想山介绍',url:'https://example.org/other'},{label:'危险',excerpt:'天生桥',url:'javascript:alert(1)'}],getNode('n_tsq'));
 assert.equal(pages.length,2);assert.equal(pages[0].label,'天生桥官方');assert(!pages.some(p=>p.label==='无想山'));
});
test('第一次搜索为空才补查一次，取得证据后停止，诊断无原问题与密钥',async()=>{
 let count=0;const metrics=[];const chat=createChat({search:async()=>++count===1?[]:[{label:'溧水展览',excerpt:'展览围绕农具与乡村生活展开。',url:'https://www.njls.gov.cn/a/'}],generate:async()=>'{"selectedIds":["W1"]}',generateStream:async()=> '展览围绕农具与乡村生活展开。[W1]'}, {retrieve:async()=>[]});
 const result=await chat(input('溧水的农业展览介绍什么？'),{onMetric:m=>metrics.push(m)});assert.equal(count,2);assert.equal(result.kind,'rag');assert(metrics.some(m=>m.operation==='knowledge_search'&&m.attempt===2));assert.doesNotMatch(JSON.stringify(metrics),/农业展览|secret|question|excerpt/);
});
test('搜索与工具故障仍不允许非法数字、证据编号或半条流通过',async()=>{
 for(const text of ['展览门票999元。[W1]','农具与乡村生活。[W999]']){const result=await createChat({search:async()=>[{label:'溧水展览',excerpt:'展览围绕农具与乡村生活展开。',url:'https://www.njls.gov.cn/a/'}],generate:async()=>'{"selectedIds":["W1"]}',generateStream:async()=>text},{retrieve:async()=>[]})(input('溧水的农业展览介绍什么？'));assert.equal(result.kind,'unavailable');assert.doesNotMatch(result.content,/999/);}
});
test('连续亲子深入追问提供不同观察问题，只释放已选材料，不自由补地方事实',async()=>{
 let state=turn(pair(),'第二处带孩子怎么看',{kind:'rag',content:'无想山\n带孩子可以把讲解变成“先看，再猜，再说理由”。'});let generated=0;
 const reply=await createChat({generate:async()=>'{"selectedIds":["K1"]}',generateStream:async()=>{generated++;return'未获审的999元项目与树荫故事';}}, {retrieve:async()=>[]})({...input('再详细讲讲第二处'),history:[{role:'assistant',content:'无想山\n带孩子可以把讲解变成“先看，再猜，再说理由”。'}]},{conversationState:state});
 assert.equal(generated,0);assert.equal(reply.kind,'rag');assert.doesNotMatch(reply.content,/带孩子可以把讲解变成|999|树荫故事/);assert.match(reply.content,/无想山/);assert.match(reply.content,/这一段里，你最想再看一眼什么/);
});
