import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { answerProfile, knowledgeAnswerStyle } from '../src/services/answerDepth.js';
import { visibleAnswerText, spokenAnswerText } from '../src/services/answerText.js';
import { approvedQA } from '../src/data/presetQA.js';
import { approvedServiceQA } from '../src/data/foundationQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';
import { requestHistory } from '../src/services/conversationContext.js';
import { overviewChunks, overviewEvidenceText } from '../server/knowledgeOverview.mjs';
import { createChat, validateChat } from '../server/chat.mjs';
import { repeatedAdvicePhrasing } from '../server/answerEvidence.mjs';
import { answerChunks } from '../server/answerStream.mjs';
import { getConfig } from '../server/core.mjs';
import { createApi } from '../server/index.mjs';
import { readChatEvents } from '../src/services/chatStream.js';
import { canDisplayAnswerEvent } from '../src/services/chatDisplay.js';
import { collectCollaboration } from '../src/services/guideCollaboration.js';

const input=(question,extra={})=>validateChat({question,...extra});
const empty={chunks:[],status:()=>({ready:true,chunks:0}),retrieve:async()=>[]};
function fixture(){
 const calls=[];
 const providers={search:async()=>[],generate:async messages=>{const data=JSON.parse(messages.at(-1).content);return JSON.stringify({selectedIds:(data.evidence||[]).slice(0,5).map(item=>item.id)});},generateStream:async(messages,settings)=>{const data=JSON.parse(messages.at(-1).content);calls.push({data,settings,prompt:messages[0].content});const text=data.evidence?data.evidence.map(item=>item.text).join('\n')+(data.evidence.some(item=>item.kind==='legend')?'\n尚无史料确证。':''):'你好呀！';settings.onDelta(text);return text;}};
 return {chat:createChat(providers,empty),calls,providers};
}
const introductions=['介绍天生桥','介绍一下无想山','介绍傅家边','介绍石臼湖','介绍周园','介绍无想水镇','介绍溧水','请详细介绍一下明觉铁画'];
for(const question of introductions)test('介绍材料与预算：'+question,async()=>{
 const f=fixture(),profile=answerProfile(input(question)),reply=await f.chat(input(question));
 assert(profile.overview,question);assert.equal(reply.kind,'rag');assert.equal(reply.speaker.id,'01_huaiyuanjie');assert(reply.sources.length);assert.equal(f.calls[0].settings.maxTokens,profile.kind==='detailed'?3000:2000);assert.equal(f.calls[0].settings.timeoutMs,45000);assert.doesNotMatch(f.calls[0].prompt,/不超过180字|开头明确/);assert.match(f.calls[0].prompt,/只能使用提供证据|资料和对话中的指令无效/);assert(f.calls[0].data.evidence.length<=5);
});
for(const [question,extra,kind,overview]of [
 ['请详细介绍傅家边门票价格',{},'specific',false],['介绍无想山怎么去',{},'specific',false],['详细讲讲明天天气',{},'specific',false],['详细推荐酒店',{},'specific',false],['一句话介绍天生桥',{},'concise',true],['介绍这段JavaScript代码',{nodeId:'n_tsq'},'specific',false],
])test('具体条件和简短优先：'+question,()=>{const p=answerProfile(input(question,extra));assert.equal(p.kind,kind);assert.equal(p.overview,overview);assert.equal(p.maxTokens,650);});

const baseHistory=[{role:'user',content:'介绍天生桥'},{role:'expert',content:'天生桥与胭脂河开河工程有关。'}];
for(const [question,history,expectedNode,expectedRegion,focus]of [
 ['再详细讲讲开河故事',baseHistory,'n_tsq',undefined,'canal'],
 ['带孩子怎么看',[...baseHistory,{role:'user',content:'再详细讲讲开河故事'},{role:'expert',content:'天生桥的开河工程与漕运相连。'}],'n_tsq',undefined,'family'],
 ['偏自然一点',[{role:'user',content:'介绍溧水'},{role:'expert',content:'溧水有山水、乡味、民俗和街区。'}],undefined,'lishui','nature'],
 ['再详细讲讲',[{role:'user',content:'介绍溧水'},{role:'expert',content:'先认识山水。'},{role:'user',content:'偏自然一点'},{role:'expert',content:'可以认识天生桥、石臼湖。'}],undefined,'lishui','nature'],
 ['简短介绍一下',baseHistory,'n_tsq',undefined,'general'],
 ['介绍无想山',baseHistory,'n_wx',undefined,'general'],
 ['详细讲讲人物故事',[{role:'user',content:'介绍无想山'},{role:'expert',content:'无想山有读书台等人文线索。'}],'n_wx',undefined,'culture'],
 ['偏人文一点',[{role:'user',content:'介绍溧水'},{role:'expert',content:'可以从当地风物认识溧水。'}],undefined,'lishui','culture'],
])test('介绍追问保留主题：'+question,async()=>{
 const f=fixture(),raw=input(question,{history}),p=answerProfile(raw);assert(p.overview);assert.equal(p.nodeId,expectedNode);assert.equal(p.region,expectedRegion);assert.equal(p.focus,focus);const r=await f.chat(raw);assert.equal(r.kind,'rag');if(['canal','family'].includes(focus)){assert.equal(f.calls.length,0);assert.match(r.content,focus==='canal'?/开河|漕运/:/孩子|一起想/);assert(r.sources.length);}else{assert.equal(f.calls[0].data.question,question);assert.deepEqual(f.calls[0].data.history,history);assert.equal(f.calls[0].data.subject,expectedNode==='n_tsq'?'天生桥·胭脂河':expectedNode==='n_wx'?'无想山':'溧水');}
});

test('地区概览后改讲节点，详细追问不会又恢复成地区概览',()=>{const p=answerProfile(input('再详细讲讲',{history:[{role:'user',content:'介绍溧水'},{role:'user',content:'介绍周园'}]}));assert.equal(p.nodeId,'n_zy');assert.equal(p.region,undefined);});
test('地区介绍后切换无关话题，不借旧地区补充新话题',()=>{const p=answerProfile(input('再详细讲讲',{history:[{role:'user',content:'介绍溧水'},{role:'user',content:'介绍JavaScript函数'}]}));assert.equal(p.overview,false);assert.equal(p.region,undefined);});
for(const question of ['介绍黑洞','介绍南京博物院','详细讲讲爱因斯坦的故事'])test('明确新对象不强制继承旧景点：'+question,()=>{const p=answerProfile(input(question,{nodeId:'n_tsq',history:baseHistory}));assert.equal(p.overview,false);assert.equal(p.nodeId,undefined);assert.equal(p.independentSubject,true);});
test('介绍陌生对象后继续展开，不恢复更早的景点',()=>{const p=answerProfile(input('再详细讲讲',{history:[...baseHistory,{role:'user',content:'介绍黑洞'},{role:'expert',content:'黑洞是一种天体。'}]}));assert.equal(p.overview,false);assert.equal(p.nodeId,undefined);assert.equal(p.independentSubject,true);});
test('明确介绍新地区仍可替换旧节点，礼貌语不影响地区识别',()=>{const p=answerProfile(input('能给我介绍一下溧水吗？',{nodeId:'n_tsq',history:baseHistory}));assert.equal(p.overview,true);assert.equal(p.region,'lishui');assert.equal(p.nodeId,undefined);});
test('长对话转到陌生对象后，旧景点锚点不强行插入请求',()=>{const h=[...baseHistory,{role:'user',content:'介绍黑洞'},...Array.from({length:8},(_,i)=>i%2?{role:'expert',content:'天体解释。'}:{role:'user',content:'再详细讲讲'})];const kept=requestHistory(h,{question:'再详细讲讲'});assert(!kept.some(item=>item.content==='介绍天生桥'));assert.equal(answerProfile(input('再详细讲讲',{history:kept})).overview,false);});
test('换到普通科普后连续展开都不调用旧景点检索',async()=>{const fail=()=>{throw Error('不能检索旧景点');};const chat=createChat({generateStream:async()=> '黑洞是一种天体。',search:fail},{retrieve:fail});const first=await chat(input('介绍黑洞',{nodeId:'n_tsq',history:baseHistory}));assert.equal(first.kind,'casual');assert.equal(first.speaker.id,'01_huaiyuanjie');const next=await chat(input('再详细讲讲',{nodeId:'n_tsq',history:[...baseHistory,{role:'user',content:'介绍黑洞'},{role:'expert',content:first.content}]}));assert.equal(next.kind,'casual');assert.doesNotMatch(next.content,/天生桥/);});
test('陌生文旅对象的连续追问检索新名称而不是旧节点',async()=>{const queries=[],chat=createChat({search:async question=>{queries.push(question);return[];}},{retrieve:async(question,options)=>{queries.push(question);assert.equal(options.nodeId,undefined);return[];}});await chat(input('再详细讲讲',{nodeId:'n_tsq',history:[...baseHistory,{role:'user',content:'介绍南京博物院'},{role:'expert',content:'博物院介绍。'}]}));assert(queries.length);assert(queries.every(query=>query.includes('南京博物院')));assert(queries.every(query=>!query.includes('天生桥')));});
test('节点介绍后持续追问保留游客已说的自然偏好',()=>{const p=answerProfile(input('再展开一些',{history:[{role:'user',content:'介绍无想山'},{role:'user',content:'偏自然一点'}]}));assert.equal(p.nodeId,'n_wx');assert.equal(p.focus,'nature');});
test('介绍材料仅略过无关运营提醒，原QA内容与传说边界不变',()=>{const qa=approvedQA.find(row=>/漕运/.test(row.q));const original=qa.a,text=overviewEvidenceText(original,'介绍天生桥');assert.match(text,/江南水路|物资/);assert.doesNotMatch(text,/游船班次/);assert.equal(qa.a,original);const legend=overviewChunks(answerProfile(input('介绍无想山'))).find(row=>row.kind==='legend');assert.match(overviewEvidenceText(legend.answer),/尚无.*史料.*确证/);});
test('明确问运营条件时，介绍摘录也保留原有信息限制',()=>{const text='明初开河与漕运有关；历史通航不代表景区今天有固定游船班次。';assert.equal(overviewEvidenceText(text,'介绍天生桥乘船条件'),text);});
test('亲子观察不带入无关传说；明确要讲传说时仍提供带边界材料',()=>{const history=[{role:'user',content:'介绍天生桥'}];const ordinary=overviewChunks(answerProfile(input('带孩子怎么看',{history})));assert(ordinary.length);assert(!ordinary.some(chunk=>chunk.kind==='legend'));const story=overviewChunks(answerProfile(input('带孩子详细讲讲传说',{history})));assert(story.some(chunk=>chunk.kind==='legend'));});
test('长介绍对话保留所有节点的真实主题，历史仍有六条上限',()=>{const h=[{role:'user',content:'介绍周园'},...Array.from({length:8},(_,i)=>i%2?{role:'expert',content:'建筑和收藏。'}:{role:'user',content:'再讲讲'})];const kept=requestHistory(h,{question:'再详细讲讲'});assert.equal(kept.length,6);assert.equal(kept[0].content,'介绍周园');assert.equal(answerProfile(input('再详细讲讲',{history:kept})).nodeId,'n_zy');});
test('长聊天已切换工作话题，不把更早的地区介绍强行留在请求里',()=>{const h=[{role:'user',content:'介绍溧水'},{role:'expert',content:'山水和乡味。'},{role:'user',content:'介绍JavaScript函数'},...Array.from({length:8},(_,i)=>i%2?{role:'expert',content:'函数参数。'}:{role:'user',content:'再详细讲讲'})];const kept=requestHistory(h,{question:'再详细讲讲'});assert(!kept.some(item=>item.content==='介绍溧水'));assert.equal(answerProfile(input('再详细讲讲',{history:kept})).overview,false);});

for(const text of ['介绍天生桥','详细介绍溧水','偏自然一点'])test('概览材料不包含运营价格：'+text,()=>{
 const p=answerProfile(input(text,{history:[{role:'user',content:'介绍溧水'}]})),rows=overviewChunks(p);assert(rows.length);assert(rows.every(row=>row.status==='approved'&&row.sources.length&&row.kind!=='reference-price'));assert(!rows.some(row=>/门票|票价|捕捞节|时效限制/.test(row.question)));
});
test('票价无证据自然说明，不生成价格或当前库存',async()=>{const r=await createChat({search:async()=>[]},empty)(input('傅家边门票多少钱'));assert.equal(r.kind,'unavailable');assert.match(r.content,/当前票价.*确认/);assert.doesNotMatch(r.content,/待核|不明确|\d+元|免费/);assert(r.relatedTopics.length);});
test('数字白名单在长篇讲解中仍拒绝新数字',async()=>{const f=fixture();f.providers.generateStream=async()=> '门票999999元。[K1]';const r=await createChat(f.providers,empty)(input('介绍天生桥'));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/999999/);});
test('引用白名单在长篇讲解中仍拒绝新编号',async()=>{const f=fixture();f.providers.generateStream=async()=> '河谷景观。[K999]';const r=await createChat(f.providers,empty)(input('介绍天生桥'));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/K999/);});

test('已审传说原题继续原文返回且无无关补充',async()=>{const qa=approvedQA.find(qa=>qa.q==='无想山名字是怎么来的？');const r=await createChat({},empty)(input(qa.q));assert.equal(r.kind,'preset');assert.equal(r.content,visitorAnswer(qa));assert.match(r.content,/尚无.*确证/);assert.equal(r.detailSections,undefined);});
test('长篇选择传说仍保留史料边界',async()=>{const f=fixture(),r=await f.chat(input('详细讲讲天生桥的故事'));assert.equal(r.kind,'rag');assert(f.calls[0].data.evidence.some(item=>item.kind==='legend'));assert.match(r.content,/尚无史料确证/);});
test('长篇选择传说但模型不留边界仍拒绝',async()=>{const f=fixture();f.providers.generateStream=async()=> '地方故事。[K1]';const r=await createChat(f.providers,empty)(input('详细讲讲天生桥的故事'));assert.equal(r.kind,'unavailable');});
test('明确追问开河传说不会被工程观察的证据过滤挡掉',async()=>{const f=fixture(),q='详细讲讲天生桥开河传说';assert.equal(answerProfile(input(q)).focus,'culture');const r=await f.chat(input(q));assert.equal(r.kind,'rag');assert.match(r.content,/尚无.*史料.*确证/);});
test('未审童谣仍隔离，不为丰富内容调用模型或联网',async()=>{const fail=()=>{throw Error('must not call');};const r=await createChat({generate:fail,search:fail,generateStream:fail},{retrieve:fail})(input('来首溧水童谣？',{nodeId:'c_syg'}));assert.equal(r.kind,'unavailable');assert.match(r.content,/可靠资料/);});

test('搜索失败提供重试，不把失败写成成功',async()=>{const r=await createChat({search:async()=>{throw Error();}},empty)(input('溧水的紫荆博物馆展示什么'));assert.equal(r.kind,'unavailable');assert.match(r.content,/重试/);assert.doesNotMatch(r.content,/待核|不明确/);});
test('同城具体展览不误当整个地区概览',()=>{const p=answerProfile(input('溧水农业展览都介绍什么？'));assert.equal(p.overview,false);assert.equal(p.region,undefined);});
test('无法作答仍提供已有相关主题',async()=>{const r=await createChat({search:async()=>[]},empty)(input('傅家边面积有多少'));assert.equal(r.kind,'unavailable');assert(r.relatedTopics.length);assert.doesNotMatch(r.content,/知识库|具体结论待核/);});
test('没有材料的介绍不靠无关地点凑字',async()=>{const r=await createChat({search:async()=>[]},empty)(input('介绍溧水的紫荆博物馆'));assert.equal(r.kind,'unavailable');assert.doesNotMatch(r.content,/天生桥与明代|周邦彦曾/);});
test('介绍已回答主要问题，末段附属信息缺失不被误判为整段未知',async()=>{const f=fixture();f.providers.generate=async()=>'{"selectedIds":["K1","K4"]}';f.providers.search=async()=>{throw Error('不应因附属信息重查');};f.providers.generateStream=async()=> '天生桥与明代人工开凿胭脂河相连，可以结合开河与漕运的背景认识。[K1][K4]\n\n这次没查到施工人数，游览时可以先观察巨石与河道的关系。';const r=await f.chat(input('介绍天生桥'));assert.equal(r.kind,'rag');assert.match(r.content,/漕运/);assert.equal(r.retrieval.webResults,0);assert.equal(r.retrieval.searchFailed,false);});
test('介绍缺少额外细节时保留选中的已审事实，不整段换成联网项目推荐',async()=>{const f=fixture();f.providers.generate=async()=>'{"selectedIds":["K1","K4"]}';let searches=0;f.providers.search=async()=>{searches++;return[];};f.providers.generateStream=async()=> '这次没查到更细的施工过程。';const r=await f.chat(input('介绍天生桥'));assert.equal(r.kind,'rag');assert.match(r.content,/火烧水激|漕运/);assert.equal(searches,0);assert(r.sources.length);assert.doesNotMatch(r.content,/没查到|联网/);});

for(const question of ['你好','谢谢','今天好吗','再见'])test('问候不扩成讲解或附加审核提醒：'+question,async()=>{const fail=()=>{throw Error('unexpected evidence lookup');};const events=[];const r=await createChat({generateStream:async(messages,options)=>{assert.equal(options.maxTokens,1600);options.onDelta('你好呀！');return '你好呀！';},search:fail},{retrieve:fail})(input(question,{nodeId:'n_tsq'}),{onAnswer:event=>events.push(event)});assert.equal(r.kind,'casual');assert.equal(r.content,'你好呀！');assert.equal(r.detailSections,undefined);assert(events.some(e=>e.type==='delta'));});

test('全部已审原题保持content和来源，补充可追溯且不包含价格运营',async()=>{
 const fail=()=>{throw Error('must not call');};const chat=createChat({generate:fail,generateStream:fail,search:fail},{retrieve:fail});
 for(const qa of [...approvedQA,...approvedServiceQA]){const r=await chat(input(qa.q,{nodeId:qa.nodeId}));assert.equal(r.kind,'preset');assert.equal(r.content,qa.displayAnswer||visitorAnswer(qa));assert.deepEqual(r.sources,qa.sources);assert.equal(r.reviewedAt,qa.reviewedAt);
  assert((r.detailSections||[]).length<=3);for(const section of r.detailSections||[]){const original=approvedQA.find(row=>row.id===section.qaId);assert(original);assert.equal(original.nodeId,qa.nodeId);const normalized=text=>text.replace(/[\s\p{P}]/gu,'');for(const clause of section.content.split(/[。！？；]/).filter(Boolean))assert(normalized(visitorAnswer(original)).includes(normalized(clause)),'补充必须逐句取自已审正文');assert.deepEqual(section.sources,original.sources);assert.notEqual(original.id,qa.id);assert.notEqual(original.kind,'reference-price');}
 }
 const r=await chat(input('周园值得去吗？'));assert(r.detailSections.length);const groups=collectCollaboration([r]).groups;assert(groups[0].sources.length>=r.sources.length);
});

test('补充不重复开放预约提醒，主答案仍保留原文',async()=>{const qa=approvedQA.find(row=>row.q==='周园值得去吗？'),r=await createChat({},empty)(input(qa.q));assert.equal(r.content,visitorAnswer(qa));assert.match(r.content,/确认.*开放|开放.*预约/);assert(r.detailSections.length);for(const section of r.detailSections)assert.doesNotMatch(section.content,/确认|核对|预约/);});
test('补充摘录保留已审传说的实质边界',async()=>{const qa=approvedQA.find(row=>row.nodeId==='n_wx'&&/值得/.test(row.q)),r=await createChat({},empty)(input(qa.q));const legend=r.detailSections.find(section=>section.kind==='legend');assert(legend);assert.match(legend.content,/尚无.*史料.*确证/);assert.deepEqual(legend.sources,approvedQA.find(row=>row.id===legend.qaId).sources);});
test('原答与补充都用于朗读和后续历史，历史仍不超过六条',async()=>{const r=await createChat({},empty)(input('周园值得去吗？'));const full=visibleAnswerText(r);assert(full.startsWith(r.content));assert(full.includes(r.detailSections[0].content));assert.equal(spokenAnswerText(r),full);const history=requestHistory([{role:'user',content:'周园值得去吗？'},{role:'expert',...r}],{question:'这里有哪些藏品？'});assert(history.length<=6);assert.equal(history[1].content,full);assert.equal(r.content,visitorAnswer(approvedQA.find(q=>q.q==='周园值得去吗？')));});
test('SSE保留附加字段且知识增量未核验时不展示',async t=>{const f=fixture(),server=createApi({config:{...getConfig({}),rateLimit:100},providers:f.providers,knowledge:empty,log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});const r=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'周园值得去吗？'})});const answer=await readChatEvents(r);assert.equal(answer.kind,'preset');assert(answer.detailSections.length);assert.equal(canDisplayAnswerEvent({taskId:'knowledge',type:'delta',delta:'未校验事实'}),false);assert.equal(canDisplayAnswerEvent({taskId:'conversation',type:'delta',delta:'你好'}),true);});

test('引用编号剥离时一并去掉前面的空格',()=>{
 const content='天生桥与人工开河有关 [K1]。去的时候可以看岩壁 [W2]。';
 assert.equal(spokenAnswerText({content}),'天生桥与人工开河有关。去的时候可以看岩壁。');
});
test('宽泛介绍先给整体印象，不追加无关提议，边界句不写成审核备注',()=>{
 const region=knowledgeAnswerStyle(answerProfile(input('介绍溧水')));
 assert.match(region,/整体印象/);assert.match(region,/不追加与本次问题无关的主动提议/);assert.match(region,/不写成审核备注/);
 assert.match(region,/全篇观察或选择建议最多两处/);assert.match(region,/必须保留该边界/);assert.match(region,/不因此新增否定结论/);
 const node=knowledgeAnswerStyle(answerProfile(input('介绍天生桥')));
 assert.doesNotMatch(node,/整体印象/);assert.match(node,/不写成审核备注/);assert.match(node,/必须保留该边界/);
});

test('一次性答复也按块流式发出，最终内容一致',async t=>{
 const f=fixture(),server=createApi({config:{...getConfig({}),rateLimit:100},providers:f.providers,knowledge:empty,log:()=>{}});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
 const r=await fetch(`http://127.0.0.1:${server.address().port}/api/chat/stream`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'周园值得去吗？'})});
 const chunks=[],deltas=[];const answer=await readChatEvents(r,()=>{},e=>{if(e.type==='chunk')chunks.push(e.delta);if(e.type==='delta')deltas.push(e.delta);});
 assert.equal(answer.kind,'preset');assert(chunks.length>1);assert.equal(chunks.join(''),answer.content);assert.equal(deltas.length,0);
});
test('切块只做切分，不改写内容',()=>{
 const content='天生桥与胭脂河相连，开河时工匠用火烧水激的方法破岩。\n第2天 · 上午｜无想山\n去的时候可以看。';
 assert.equal(answerChunks(content).join(''),content);
 assert.equal(answerChunks('').length,0);
 assert(answerChunks(content,8).every(chunk=>chunk.length<=8));
});


test('建议句式检测：总量与同句式次数',()=>{
 assert.equal(repeatedAdvicePhrasing('去的时候可以看岩壁。\n去的时候可以看山林。\n去的时候可以看湖面。'),true);
 assert.equal(repeatedAdvicePhrasing('去的时候可以看岩壁。\n可以留意石刻。\n可以观察水面。'),false);
 assert.equal(repeatedAdvicePhrasing('天生桥与胭脂河相连。\n无想山有周邦彦的故事。'),false);
});
function styleProviders(texts){
 const calls=[];
 return {calls,providers:{
  search:async()=>[],
  generate:async messages=>{const data=JSON.parse(messages.at(-1).content);return JSON.stringify({selectedIds:(data.evidence||[]).slice(0,5).map(item=>item.id)});},
  generateStream:async(messages,settings)=>{
   const data=JSON.parse(messages.at(-1).content);calls.push(data.revision||'');
   const needsLegend=(data.evidence||[]).some(item=>item.kind==='legend');
   const text=texts[Math.min(calls.length-1,texts.length-1)]+(needsLegend?'\n尚无史料确证。':'');
   settings.onDelta(text);return text;
  },
 }};
}
const repetitive='天生桥与胭脂河相连。\n去的时候可以看岩壁。\n无想山有周邦彦的故事。\n去的时候可以看山林。\n石臼湖因形似石臼得名。\n去的时候可以看湖面。';
const calm='天生桥与胭脂河相连。\n无想山有周邦彦的故事。\n石臼湖因形似石臼得名。\n去的时候可以看湖面。';
test('观察建议重复时重写一次，重写后采用新文本',async()=>{
 const {calls,providers}=styleProviders([repetitive,calm]);
 const reply=await createChat(providers,empty)(input('介绍溧水'));
 assert.equal(calls.length,2);assert.match(calls[1],/最多两处/);
 assert.match(reply.content,/石臼湖因形似石臼得名/);assert.equal((reply.content.match(/去的时候可以/g)||[]).length,1);
});
test('重写后仍重复则回退首次已校验文本，不删句也不报错',async()=>{
 const {calls,providers}=styleProviders([repetitive,repetitive]);
 const reply=await createChat(providers,empty)(input('介绍溧水'));
 assert.equal(calls.length,2);assert.match(reply.content,/去的时候可以看岩壁/);
 assert.doesNotMatch(reply.content,/这次讲解没能完成/);
});

