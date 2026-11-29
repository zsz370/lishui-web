import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, validateChat } from '../server/chat.mjs';
import { AppError } from '../server/core.mjs';
import { regionalReference } from '../server/regionReferences.mjs';
import { combinedAnswerText } from '../server/chatPresentation.mjs';
import { answerProfile } from '../src/services/answerDepth.js';
import { focusKnowledgeQuestion, planChat } from '../src/data/chatRouting.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { reviewedChunks } from '../src/data/reviewedCorpus.js';

const empty={retrieve:async()=>[]};
const unavailable=()=>{throw new AppError('UPSTREAM_FAILED','model unavailable',502);};
const offline={generate:unavailable,generateStream:unavailable,search:async()=>[]};
const input=(question,extra={})=>validateChat({question,...extra});

for(const question of ['介绍一下溧水名字的由来','溧水名字是怎么来的？','溧水的名称来源','讲讲溧水地名来历'])test('地名解释不混入风物概览：'+question,()=>{
 const profile=answerProfile(input(question));assert.equal(profile.region,'lishui');assert(profile.nameOrigin);assert.equal(profile.overview,false);assert.equal(profile.kind,'specific');
 const reference=regionalReference(profile);assert(reference);assert.equal(reference.status,'reference');assert(reference.sources[0].url.startsWith('https://zhongguodiqing.cn/'));
});
for(const [question,expected] of [
 ['介绍一下天生桥和无想山',['介绍一下天生桥','介绍一下无想山']],
 ['介绍天生桥与无想山',['介绍天生桥','介绍无想山']],
 ['天生桥和玉带糕分别有什么文化线索？',['天生桥有什么文化线索？','玉带糕有什么文化线索？']],
])test('多地点拆题不留下连接残句：'+question,()=>{
 const plan=planChat(input(question));assert.deepEqual(plan.knowledgeTargets.map(target=>focusKnowledgeQuestion(question,target,plan.knowledgeTargets)),expected);
});
test('模型503时双景点仍给各自已审介绍，来源不丢失',async()=>{
 const r=await createChat(offline,empty)(input('介绍一下天生桥和无想山'));
 assert.equal(r.kind,'guide');assert.match(r.content,/天生桥·胭脂河\n/);assert.match(r.content,/无想山\n/);assert.match(r.content,/火烧水激/);assert.match(r.content,/韩熙载/);assert(r.content.indexOf('天生桥·胭脂河')<r.content.indexOf('\n无想山\n'));
 assert.doesNotMatch(r.content,/还没查到|未找到|最新公告/);assert(r.sources.length>=2);assert.equal(r.speaker.id,'01_huaiyuanjie');assert(r.operations.trace.every(row=>row.status==='completed'));
 assert.equal(r.operations.trace.length,2);assert(r.content.length>400);
});
test('模型503时地名参考可读，仍与已审知识明确分开',async()=>{
 const r=await createChat(offline,empty)(input('介绍一下溧水名字的由来'));
 assert.equal(r.kind,'rag');assert.match(r.content,/濑水|县名取自水名/);assert.doesNotMatch(r.content,/山水介绍|乡味|这次还没查到/);
 assert(r.sources.some(source=>source.url.includes('zhongguodiqing.cn')));assert.equal(r.retrieval.approvedChunks,0);assert.equal(r.evidenceGroups[0].id,'web');assert.equal(r.retrieval.recovery,'regional-reference');
 assert(!reviewedChunks.some(row=>row.id==='reference:lishui-name'));
});
test('旧无想山页面/酒店条件不劫持新的溧水地名提问',async()=>{
 const r=await createChat(offline,empty)(input('介绍一下溧水名字的由来',{nodeId:'n_wx',serviceId:'stay',history:[{role:'user',content:'介绍无想山'},{role:'expert',content:'无想山的介绍。'}]}));
 assert.equal(r.kind,'rag');assert.match(r.content,/濑水/);assert.doesNotMatch(r.content,/无想山|入住|预算/);assert.equal(r.operations.trace.length,1);
});
test('名称参考通过原编号选择，正文不被改写成当代河道游览',async()=>{
 const selected=[],providers={generate:async messages=>{const pool=JSON.parse(messages.at(-1).content).evidence;selected.push(pool);return JSON.stringify({selectedIds:[pool[0].id]});},generateStream:async()=>{throw Error('不应改写为溧水河游览建议');},search:async()=>[]};
 const r=await createChat(providers,empty)(input('介绍一下溧水名字的由来'));assert.equal(r.kind,'rag');assert.equal(selected[0][0].reviewed,false);assert.match(r.content,/濑水/);assert.equal(r.retrieval.recovery,undefined);
});
for(const mode of ['empty','unknown-id','malformed'])test('选择拒绝不借恢复路径放行：'+mode,async()=>{
 const generate=async()=>mode==='empty'?'{"selectedIds":[]}':mode==='unknown-id'?'{"selectedIds":["K999"]}':'not json';
 const r=await createChat({...offline,generate},empty)(input('介绍一下天生桥和无想山'));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/火烧水激/);assert.equal(r.content.split('这次还没查到').length-1,1);
});
for(const content of ['溧水门票999999元。[K1]','地名解释。[K999]'])test('有材料也不放行非法生成：'+content,async()=>{
 const r=await createChat({generate:async()=>'{"selectedIds":["K1"]}',generateStream:async()=>content,search:async()=>[]},empty)(input('介绍天生桥'));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/999999|K999/);
});
test('无材料、未知地点、动态票价均不能用景点介绍恢复',async()=>{
 for(const question of ['介绍溧水的紫荆博物馆','傅家边门票多少钱']){const r=await createChat(offline,empty)(input(question));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/火烧水激|县名取自水名/);}
});
test('已有检索材料但模型失败，不再误报为没有资料，也不直接释放无关命中',async()=>{
 const chunk=reviewedChunks.find(row=>row.nodeId==='n_tsq'&&row.kind==='fact');
 const r=await createChat(offline,{retrieve:async()=>[{...chunk,score:1}]})(input('天生桥桥身有多高？'));
 assert.equal(r.kind,'unavailable');assert.match(r.content,/讲解服务.*没连上|重试/);assert.doesNotMatch(r.content,/没查到|火烧水激/);
});
test('未审传说不进入恢复路径，已有传说仍保留边界',async()=>{
 const r=await createChat(offline,empty)(input('介绍无想山'));assert.match(r.content,/尚无.*(?:史料|历史).*确证/);
 const held=await createChat(offline,empty)(input('来首溧水童谣？',{nodeId:'c_syg'}));assert.equal(held.kind,'unavailable');
});
test('相同失败只说一次，不删除不同失败或正常重复正文',()=>{
 assert.equal(combinedAnswerText([{kind:'unavailable',content:'没有答案。'},{kind:'unavailable',content:'没有答案。'}]),'没有答案。');
 assert.equal(combinedAnswerText([{kind:'unavailable',content:'天气没查到。'},{kind:'unavailable',content:'住宿没查到。'}]),'天气没查到。\n\n住宿没查到。');
 assert.equal(combinedAnswerText([{kind:'rag',content:'原答。'},{kind:'rag',content:'原答。'}]),'原答。\n\n原答。');
});
test('已审原题不受介绍恢复、参考条目或模型故障影响',async()=>{
 const chat=createChat(offline,empty);for(const qa of approvedQA){const r=await chat(input(qa.q,{nodeId:qa.nodeId}));assert.equal(r.kind,'preset');assert.equal(r.content,qa.displayAnswer||visitorAnswer(qa));assert.deepEqual(r.sources,qa.sources);}
});
