import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../server/core.mjs';
import { resilientAgentProviders, agentFailureCode } from '../server/agentExecution.mjs';
import { createChat, validateChat } from '../server/chat.mjs';
import { dialogueContext, requestHistory, referencePlaces } from '../src/services/conversationContext.js';
import { answerProfile } from '../src/services/answerDepth.js';
import { planChat } from '../src/data/chatRouting.js';
import { atlasSections, atlasEntries } from '../src/data/atlas.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';

const failure = () => new AppError('UPSTREAM_FAILED', 'mock upstream', 502);
const empty = { retrieve: async () => [] };
const user = content => ({ role:'user', content });
const assistant = content => ({ role:'assistant', content });
const pair = [user('介绍天生桥和无想山'), assistant('天生桥·胭脂河\n开河故事。\n\n无想山\n人文山水。')];
const input = (question, history = pair, extra = {}) => validateChat({ question, history, ...extra });
const unavailable = { generate:async () => { throw failure(); }, generateStream:async () => { throw failure(); }, search:async () => [] };

test('失败诊断区分上游、格式与事实拒绝，不暴露原异常文本',()=>{
  for(const [error,reason] of [[failure(),'upstream_failed'],[new SyntaxError('private provider body'),'invalid_json'],[Error('Unsupported number'),'unsupported_number'],[Error('Unknown citation'),'unknown_citation'],[Error('Missing legend boundary'),'missing_legend_boundary'],[Error('private token'),'invalid_response'],[Error('__proto__'),'invalid_response']])assert.equal(agentFailureCode(error),reason);
});

test('四类纵向目录覆盖全部29项，条目和原分类不变，没有“全部”分组', () => {
  const sections=atlasSections();
  assert.deepEqual(sections.map(group=>group.category), ['山水','美食','民俗','街区']);
  assert.deepEqual(sections.map(group=>group.entries.length), [9,7,10,3]);
  assert.equal(new Set(sections.flatMap(group=>group.entries.map(entry=>entry.id))).size, atlasEntries.length);
  assert(sections.every(group=>group.entries.every(entry=>entry.cat===group.category)));
});
for(const [query,ids] of [['陆家大龙',['c_ljd','c_ldl','c_hl']],[' 天生桥\n ',['n_tsq']],['无想',['n_wx','s_wxsz','n_dls','c_qh']],['打五件',[]]]) test('图鉴检索保留跨分类与撤下条目边界：'+query,()=>{
  assert.deepEqual(new Set(atlasSections(query).flatMap(group=>group.entries.map(entry=>entry.id))),new Set(ids));
});

for(const question of ['分别详细讲讲这两处','这两个都介绍一下','两者都讲讲','这俩再展开一些']) test('多轮复数介绍不只留下最后一处：'+question,async()=>{
  const i=input(question);assert.deepEqual(referencePlaces(i).map(node=>node.id),['n_tsq','n_wx']);assert(answerProfile(i).overview);
  assert.deepEqual(planChat(i).knowledgeTargets.map(target=>target.node.id),['n_tsq','n_wx']);
  const reply=await createChat(unavailable,empty)(i);
  assert.equal(reply.kind,'guide');assert.match(reply.content,/天生桥·胭脂河\n/);assert.match(reply.content,/无想山\n/);
  assert.equal(reply.operations.trace.length,2);assert.equal(reply.speaker.id,'01_huaiyuanjie');
});
for(const [question,id] of [['第一个详细讲讲','n_tsq'],['第二处再介绍一下','n_wx'],['第三个讲讲',undefined]]) test('序号以最近完整答复的地点顺序为准：'+question,()=>{
  const i=input(question);assert.equal(referencePlaces(i)[0]?.id,id);
  if(id)assert.equal(answerProfile(i).nodeId,id);
});
test('多地点后单数指代不静默猜最后一处，用两个选项补清',async()=>{
  const i=input('详细讲讲它');assert.equal(dialogueContext(i).node,undefined);
  const reply=await createChat(unavailable,empty)(i);assert.equal(reply.kind,'needs_input');
  assert.deepEqual(reply.choiceGroups[0].choices.map(choice=>choice.label),['天生桥·胭脂河','无想山']);
});
test('第二处带孩子怎么看沿用景点观察，不被无障碍通用模板劫持',async()=>{
  const i=input('第二处带孩子怎么看');const profile=answerProfile(i);
  assert(profile.overview);assert.equal(profile.focus,'family');assert.equal(profile.nodeId,'n_wx');
  const reply=await createChat(unavailable,empty)(i);assert.equal(reply.kind,'rag');assert(reply.sources.length);assert.match(reply.content,/无想|山林|韩熙载/);
  assert(reply.operations.trace.every(task=>task.taskId==='knowledge'));
});
test('明确的新地点优先于旧地点与页面地点，问候不触发景点查询',async()=>{
  assert.equal(answerProfile(input('介绍周园',pair,{nodeId:'n_wx'})).nodeId,'n_zy');
  const reply=await createChat({generateStream:async()=>'你好，很高兴见到你。'}, {retrieve:async()=>{throw Error('问候不查资料');}})(input('你好'));
  assert.doesNotMatch(reply.content,/火烧水激|韩熙载/);assert.equal(reply.speaker.id,'01_huaiyuanjie');
});
test('明确把上次两处安排行程才采纳提案，独立推荐不沿用导游提案',async()=>{
  const h=[user('介绍周园和东屏湖'),assistant('周园\n园林收藏。\n\n东屏湖\n湖边观景。')];
  const reply=await createChat({},empty)(input('把这两处安排一天',h));
  const ids=reply.recommendedPlan.stops.filter(stop=>stop.role==='visit').map(stop=>stop.nodeId);
  assert(ids.includes('n_zy')&&ids.includes('n_dp'));
  const fresh=await createChat({},empty)(input('溧水一日游推荐',h));
  assert.equal(fresh.recommendedPlan.stops.filter(stop=>stop.role==='visit')[0].nodeId,'n_tsq');
});
test('六条历史压缩保留多地点原问和最近真实答复，不制造新偏好',()=>{
  const history=[...pair];for(let n=0;n<5;n++)history.push(user('你好'),assistant('你好。'));
  const selected=requestHistory(history,{question:'分别详细讲讲这两处'});
  assert(selected.length<=6);assert(selected.some(turn=>turn.content===pair[0].content));assert(selected.some(turn=>turn.content===pair[1].content));
});

test('模型调用首轮上游失败后自动恢复，指标不含文本或密钥',async()=>{
  let calls=0;const metrics=[];
  const p=resilientAgentProviders({generate:async()=>{if(++calls===1)throw failure();return '{"selectedIds":["K1"]}';}},{onMetric:entry=>metrics.push(entry)});
  assert.equal(await p.generate([], {structured:true}),'{"selectedIds":["K1"]}');assert.equal(calls,2);
  assert.deepEqual(metrics,[{operation:'agent_recovery',method:'generate',status:'retrying',attempt:1}]);
});
test('证据选择的空值、非法JSON和编号拒绝不被恢复器修补',async()=>{
  for(const result of ['{"selectedIds":[]}','bad json','{"selectedIds":["K999"]}']){
    let calls=0;const r=await createChat({...unavailable,generate:async()=>{calls++;return result;}},empty)(input('介绍天生桥',[]));
    assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/火烧水激/);assert(calls<=2);
  }
});
test('生成器首段前失败可恢复，原增量只发一次，仍由工作流核对',async()=>{
  let calls=0;const deltas=[];
  const p=resilientAgentProviders({generateStream:async(_,o)=>{if(++calls===1)throw failure();o.onDelta('讲解。');return '讲解。';}});
  assert.equal(await p.generateStream([],{onDelta:d=>deltas.push(d)}),'讲解。');assert.equal(calls,2);assert.deepEqual(deltas,['讲解。']);
});
test('已有流式首段后失败不重放，不把半句话当成完成',async()=>{
  let calls=0;const deltas=[];
  const p=resilientAgentProviders({generateStream:async(_,o)=>{calls++;o.onDelta('半句话');throw failure();}});
  await assert.rejects(p.generateStream([],{onDelta:d=>deltas.push(d)}),{code:'UPSTREAM_FAILED'});assert.equal(calls,1);assert.deepEqual(deltas,['半句话']);
});
test('同一调用至多重试一次，整轮所有专家共享两次重试额度',async()=>{
  let calls=0;const p=resilientAgentProviders({generate:async()=>{calls++;throw failure();}});
  for(let n=0;n<4;n++)await assert.rejects(p.generate([]),{code:'UPSTREAM_FAILED'});
  assert.equal(calls,6);
});
test('请求之间恢复额度独立，工具与预订不自动重试',async()=>{
  let calls=0;const stays=async()=>{throw failure();};const base={generate:async()=>{calls++;throw failure();},stays};
  for(let n=0;n<2;n++){const p=resilientAgentProviders(base);assert.equal(p.stays,stays);await assert.rejects(p.generate([]));}
  assert.equal(calls,4);
});
test('剩余预算不足不重试，恢复调用只用剩余超时',async()=>{
  let clock=0,calls=0;const timeouts=[];
  const p=resilientAgentProviders({generate:async(_,o)=>{timeouts.push(o.timeoutMs);if(++calls===1){clock=6000;throw failure();}return 'ok';}},{now:()=>clock,budgetMs:10000});
  assert.equal(await p.generate([],{timeoutMs:8000}),'ok');assert.deepEqual(timeouts,[8000,4000]);
  calls=0;clock=0;const exhausted=resilientAgentProviders({generate:async()=>{calls++;clock=9000;throw failure();}},{now:()=>clock,budgetMs:10000});
  await assert.rejects(exhausted.generate([]));assert.equal(calls,1);
});
test('取消立即停止恢复；普通异常不会变成无限循环',async()=>{
  const c=new AbortController();let calls=0;
  const p=resilientAgentProviders({generate:async()=>{calls++;c.abort();throw failure();}},{signal:c.signal});await assert.rejects(p.generate([]));assert.equal(calls,1);
  const ordinary=resilientAgentProviders({generate:async()=>{calls++;throw Error('invalid selection');}});await assert.rejects(ordinary.generate([]),/invalid selection/);assert.equal(calls,2);
});
test('恢复等待期间仍可停止，不会再发出模型请求',async()=>{
  const c=new AbortController();let calls=0;
  const p=resilientAgentProviders({generate:async()=>{calls++;throw failure();}},{signal:c.signal,onMetric:()=>c.abort()});
  await assert.rejects(p.generate([]));assert.equal(calls,1);
});
test('恢复成功仍拒绝非法数字、引用与缺失传说边界',async()=>{
  for(const content of ['票价999999元。[K1]','景点介绍。[K999]','只讲传说，没有边界。[K1]']){
    let attempts=0;
    const generate=async messages=>{if(++attempts===1)throw failure();const pool=JSON.parse(messages.at(-1).content).evidence;const item=content.includes('传说')?pool.find(item=>item.kind==='legend'):pool[0];return JSON.stringify({selectedIds:[item.id]});};
    const r=await createChat({...unavailable,generate,generateStream:async()=>content},empty)(input('介绍天生桥',[]));
    assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/999999|K999|只讲传说/);
  }
});
test('全部已审原题在多地点历史中仍原文返回，不调用模型',async()=>{
  const never=async()=>{throw Error('原题不得进入模型');};const chat=createChat({generate:never,generateStream:never,search:never},empty);
  for(const qa of approvedQA){const r=await chat(input(qa.q));assert.equal(r.kind,'preset');assert.equal(r.content,qa.displayAnswer||visitorAnswer(qa));assert.deepEqual(r.sources,qa.sources);}
});
