import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createConversationStore,conversationSigningKey } from '../server/conversation-store.mjs';
import { createApi } from '../server/index.mjs';
import { AppError,getConfig } from '../server/core.mjs';
import { validateChat } from '../server/chat.mjs';
import { readChatEvents } from '../src/services/chatStream.js';
import { approvedQA } from '../src/data/presetQA.js';
import { visitorAnswer } from '../src/data/visitorAnswerCopy.js';

const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',key='a'.repeat(64),origin='https://lsguide.cn';
const auth=id=>({token:id===a?'token_account_a':'token_account_b',user:{id,email:'test@example.invalid'}});
function fixture(){
 const conversations=[],turns=[];let version=0;
 const stamp=()=>new Date(++version*1000).toISOString(),copy=value=>structuredClone(value);
 const owner=token=>token==='token_account_a'?a:b;
 const provider={configured:true,secure:true,
  user:async token=>{if(!['token_account_a','token_account_b'].includes(token))throw new AppError('AUTH','expired',401);return auth(owner(token)).user;},
  getConversation:async(_token,id,conv)=>copy(conversations.filter(row=>row.id===conv&&row.user_id===id)),
  listConversations:async(_token,id,archive)=>copy(conversations.filter(row=>row.user_id===id&&Boolean(row.archived_at)===archive)),
  createConversation:async(_token,row)=>{const next={...row,created_at:stamp(),updated_at:stamp(),archived_at:null};conversations.push(next);return[copy(next)];},
  updateConversation:async(_token,id,conv,revision,patch)=>{const row=conversations.find(row=>row.id===conv&&row.user_id===id&&row.updated_at===revision);if(!row)return[];Object.assign(row,patch,{updated_at:stamp()});return[copy(row)];},
  conversationTurns:async(_token,id,conv)=>copy(turns.filter(row=>row.user_id===id&&row.conversation_id===conv)),
  beginConversationTurn:async(token,conv,id,input,claim)=>{
   const conversation=conversations.find(row=>row.id===conv&&row.user_id===owner(token)&&!row.archived_at);if(!conversation)throw new AppError('NOT_FOUND','missing',404);
   let row=turns.find(row=>row.id===id&&row.conversation_id===conv);
   if(row&&['pending','complete'].includes(row.status))return[copy(row)];
   if(row){if(turns.some(t=>t.conversation_id===conv&&t.sequence>row.sequence))throw new AppError('TURN_CONFLICT','conflict',409);Object.assign(row,{status:'pending',attempt:row.attempt+1,claim,updated_at:new Date().toISOString()});}
   else{if(turns.some(row=>row.conversation_id===conv&&row.status==='pending'))throw new AppError('TURN_CONFLICT','busy',409);row={id,user_id:owner(token),conversation_id:conv,input:copy(input),sequence:turns.filter(t=>t.conversation_id===conv).length+1,attempt:1,claim,status:'pending',updated_at:new Date().toISOString()};turns.push(row);}
   return[copy(row)];
  },
  finishConversationTurn:async(token,id,attempt,status,reply,state,signature)=>{const row=turns.find(row=>row.id===id&&row.user_id===owner(token)&&row.attempt===attempt&&row.status==='pending');if(!row||conversations.find(c=>c.id===row.conversation_id)?.archived_at)return[];Object.assign(row,{status,reply:copy(reply),state_after:copy(state),signature,updated_at:stamp()});return[copy(row)];},
 };
 const create=async id=>(await provider.createConversation(auth(id).token,{id:randomUUID(),user_id:id,title:'测试对话'}))[0];
 return{provider,conversations,turns,create,store:createConversationStore(provider,key)};
}
const question=q=>validateChat({question:q});

test('签名配置不接受短key；不会把缺配置当作已保存',async()=>{
 assert.equal(conversationSigningKey({CONVERSATION_SIGNING_KEY:'short'}),null);assert.equal(conversationSigningKey({CONVERSATION_SIGNING_KEY:key}),key);
 const f=fixture(),conv=await f.create(a);await assert.rejects(createConversationStore(f.provider,null).begin(auth(a),conv.id,randomUUID(),question('你好')),{code:'CONVERSATION_NOT_CONFIGURED'});
});
test('完成轮次存真实完整答复，重复请求直接恢复且不再次执行模型',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('介绍无想山'),reply={kind:'rag',content:'无想山的人文山水。',sources:[{label:'参考资料',url:'https://www.njls.gov.cn/'}]};
 const work=await f.store.begin(auth(a),conv.id,id,q);await f.store.finish(auth(a),work,q,reply);
 const retry=await f.store.begin(auth(a),conv.id,id,q);assert.deepEqual(retry.cached,reply);assert.equal(f.turns.length,1);assert(f.store.verified(f.turns[0]));
});
test('JSONB改变字段顺序不破坏校验，改变正文会被拒绝',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('你好');await f.store.finish(auth(a),await f.store.begin(auth(a),conv.id,id,q),q,{kind:'casual',content:'你好呀。'});
 f.turns[0].reply={content:'你好呀。',kind:'casual'};assert(f.store.verified(f.turns[0]));f.turns[0].reply.content='虚构999元。';assert(!f.store.verified(f.turns[0]));const loaded=await f.store.load(auth(a),conv.id);assert.equal(loaded.turns[0].reply,null);assert.equal(loaded.turns[0].status,'failed');
});
test('直接数据库写入的未签名完成答复不能变成缓存或状态',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('你好');f.turns.push({id,user_id:a,conversation_id:conv.id,sequence:1,attempt:1,status:'complete',input:q,reply:{content:'伪造已审答复'},state_after:{version:1,task:'stay'},signature:'f'.repeat(64)});
 const loaded=await f.store.load(auth(a),conv.id);assert.equal(loaded.turns[0].reply,null);assert.equal(loaded.turns[0].state_after,null);await assert.rejects(f.store.begin(auth(a),conv.id,id,q));
});
test('同一轮内容变更拒绝，不可用旧轮次ID覆盖原问题',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('你好');await f.store.finish(auth(a),await f.store.begin(auth(a),conv.id,id,q),q,{kind:'casual',content:'你好。'});await assert.rejects(f.store.begin(auth(a),conv.id,id,question('改成别的问题')),{code:'TURN_CONFLICT'});
});
test('两个并行提交由数据库claim选出唯一执行者',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('你好');const settled=await Promise.allSettled([f.store.begin(auth(a),conv.id,id,q),f.store.begin(auth(a),conv.id,id,q)]);assert.equal(settled.filter(x=>x.status==='fulfilled').length,1);assert.equal(settled.filter(x=>x.status==='rejected').length,1);assert.equal(f.turns.length,1);
});
for(const status of ['failed','cancelled'])test('中断轮次可以重试，显式条件保留，部分输出不保存：'+status,async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('溧水两天自驾，总预算2000以内');const work=await f.store.begin(auth(a),conv.id,id,q);await f.store.finish(auth(a),work,q,{content:'半条流'},status);assert.equal(f.turns[0].reply,null);assert.equal(f.turns[0].state_after.conditions.tripBudget.value,'2000');assert(f.store.verified(f.turns[0]));
 const retry=await f.store.begin(auth(a),conv.id,id,q);assert.equal(retry.turn.attempt,2);assert(!retry.cached);
});
test('有下一轮后拒绝覆盖旧失败轮次，迟到完成也不能覆盖新attempt',async()=>{
 const f=fixture(),conv=await f.create(a),id=randomUUID(),q=question('你好'),old=await f.store.begin(auth(a),conv.id,id,q);await f.store.finish(auth(a),old,q,null,'failed');const retry=await f.store.begin(auth(a),conv.id,id,q);await assert.rejects(f.store.finish(auth(a),old,q,{content:'迟到结果'}),{code:'TURN_CONFLICT'});await f.store.finish(auth(a),retry,q,null,'failed');await f.store.begin(auth(a),conv.id,randomUUID(),question('新一轮'));await assert.rejects(f.store.begin(auth(a),conv.id,id,q),{code:'TURN_CONFLICT'});
});
test('另一个设备从服务端已验证历史和状态续聊，忽略客户端伪造状态',async()=>{
 const f=fixture(),conv=await f.create(a),q=question('介绍天生桥和无想山');await f.store.finish(auth(a),await f.store.begin(auth(a),conv.id,randomUUID(),q),q,{kind:'guide',content:'天生桥·胭脂河\n开河故事。\n\n无想山\n人文山水。'});
 const work=await f.store.begin(auth(a),conv.id,randomUUID(),question('第二处带孩子怎么看'));assert.deepEqual(work.state.topicIds,['n_tsq','n_wx']);assert(work.input.history.some(row=>row.content===q.question));assert(work.input.history.length<=6);
});
test('归属过滤阻止读写另一个账号，归档阻止继续写入，恢复可逆',async()=>{
 const f=fixture(),conv=await f.create(a);await assert.rejects(f.store.load(auth(b),conv.id),{code:'NOT_FOUND'});const work=await f.store.begin(auth(a),conv.id,randomUUID(),question('你好'));f.conversations[0].archived_at='2026-10-11T00:00:00Z';await assert.rejects(f.store.finish(auth(a),work,question('你好'),{content:'迟到'}),{code:'TURN_CONFLICT'});f.conversations[0].archived_at=null;await f.store.finish(auth(a),work,question('你好'),{kind:'casual',content:'恢复。'});assert.equal((await f.store.load(auth(a),conv.id)).turns[0].reply.content,'恢复。');
});

async function apiFixture(t,providers={generateStream:async()=> '你好呀。'}){
 const f=fixture(),server=createApi({config:{...getConfig({}),origins:[origin]},providers,knowledge:{status:()=>({ready:false}),retrieve:async()=>[]},accounts:f.provider,conversationKey:key,log:()=>{}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
 const call=(path,{body,cookie='__Host-lishui_access=token_account_a',headers={}}={})=>fetch(`http://127.0.0.1:${server.address().port}/api/${path}`,{method:body?'POST':'GET',headers:{Origin:origin,...body?{'Content-Type':'application/json'}:{},...cookie?{Cookie:cookie}:{},...headers},...body?{body:JSON.stringify(body)}:{}});
 return{...f,call};
}
test('HTTP创建对话、SSE完成、刷新恢复与重复提交全过程',async t=>{
 let calls=0;const f=await apiFixture(t,{generateStream:async()=>{calls++;return'你好呀。';}});const c=await(await f.call('account/conversations',{body:{title:'测试对话',user_id:b}})).json();assert.equal(c.conversation.user_id,a);
 const request={question:'你好',conversationId:c.conversation.id,turnId:randomUUID()};const events=[],result=await readChatEvents(await f.call('chat/stream',{body:request}),e=>events.push(e));assert.equal(result.conversation.saved,true);assert.equal(result.content,'你好呀。');
 const repeated=await readChatEvents(await f.call('chat/stream',{body:request}));assert(repeated.conversation.recovered);assert.equal(calls,1);assert.equal(f.turns.length,1);
 const restored=await(await f.call('account/conversations/'+c.conversation.id)).json();assert.equal(restored.turns[0].reply.content,result.content);assert.equal(restored.turns[0].status,'complete');
});
test('已审原题在保存与恢复后仍原文返回，外部服务零调用',async t=>{
 const fail=()=>{throw Error('must not call');},f=await apiFixture(t,{generate:fail,generateStream:fail,search:fail}),conv=await f.create(a),qa=approvedQA[0];const request={question:qa.q,conversationId:conv.id,turnId:randomUUID(),conversationState:{version:1,task:'stay',preferences:{budget:'800'}}};
 const result=await(await f.call('chat',{body:request})).json();assert.equal(result.kind,'preset');assert.equal(result.content,visitorAnswer(qa));assert(result.conversation.saved);assert.equal(f.turns[0].reply.content,result.content);
});
test('保存对话需要有效登录、本站来源、合法ID和原输入校验',async t=>{
 const f=await apiFixture(t),conv=await f.create(a),valid={question:'你好',conversationId:conv.id,turnId:randomUUID()};
 for(const [body,cookie,headers,status]of [[valid,'',{},401],[valid,'__Host-lishui_access=expired_token',{},401],[valid,undefined,{Origin:''},403],[valid,undefined,{Origin:'https://evil.example'},403],[{...valid,conversationId:'bad'},undefined,{},400],[{...valid,history:[{role:'user',content:'x'.repeat(4001)}]},undefined,{},400]])assert.equal((await f.call('chat',{body,cookie,headers})).status,status);
 assert.equal((await f.call('account/conversations/'+conv.id,{cookie:'__Host-lishui_access=token_account_b'})).status,404);assert.equal(f.turns.length,0);
});
test('版本冲突、归档和恢复返回清晰状态，旧版本不能覆盖',async t=>{
 const f=await apiFixture(t),conv=await f.create(a);const archived=await(await f.call('account/conversations/'+conv.id+'/archive',{body:{revision:conv.updated_at}})).json();assert(archived.conversation.archived_at);assert.equal((await f.call('account/conversations/'+conv.id+'/restore',{body:{revision:conv.updated_at}})).status,409);assert.equal((await f.call('account/conversations/'+conv.id+'/restore',{body:{revision:archived.conversation.updated_at}})).status,200);
});
test('数据库保存失败仍交付真实答复，明确未确认保存',async t=>{
 const f=await apiFixture(t),conv=await f.create(a);f.provider.finishConversationTurn=async()=>{throw Error('private token');};const result=await(await f.call('chat',{body:{question:'你好',conversationId:conv.id,turnId:randomUUID()}})).json();assert.equal(result.content,'你好呀。');assert.equal(result.conversation.saved,false);assert.doesNotMatch(JSON.stringify(result),/private token/);
});

test('HTTP删除当前会话、刷新历史、回收站恢复：已签名正文与状态不变',async t=>{
 const f=await apiFixture(t),conv=await f.create(a),q=question('你好'),turnId=randomUUID();
 await f.store.finish(auth(a),await f.store.begin(auth(a),conv.id,turnId,q),q,{kind:'casual',content:'你好呀。'});
 const original=structuredClone((await f.store.load(auth(a),conv.id)).turns);
 const archived=await(await f.call('account/conversations/'+conv.id+'/archive',{body:{revision:conv.updated_at}})).json();
 assert.equal((await(await f.call('account/conversations')).json()).conversations.length,0);
 const trash=await(await f.call('account/conversations?archive=true')).json();assert.equal(trash.conversations[0].id,conv.id);
 assert.deepEqual((await f.store.load(auth(a),conv.id)).turns,original);
 await assert.rejects(f.store.begin(auth(a),conv.id,randomUUID(),question('继续聊')),{code:'NOT_FOUND'});
 assert.equal((await f.call('account/conversations/'+conv.id+'/restore',{body:{revision:archived.conversation.updated_at}})).status,200);
 assert.equal((await(await f.call('account/conversations')).json()).conversations[0].id,conv.id);
 assert.equal((await(await f.call('account/conversations?archive=true')).json()).conversations.length,0);
 assert.deepEqual((await f.store.load(auth(a),conv.id)).turns,original);assert(f.store.verified(f.turns[0]));
});
for(const action of ['archive','restore'])test('删除与恢复必须归本人账号、有效登录与本站来源：'+action,async t=>{
 const f=await apiFixture(t),conv=await f.create(a),path='account/conversations/'+conv.id+'/'+action,body={revision:conv.updated_at,user_id:a};
 assert.equal((await f.call(path,{body,cookie:'__Host-lishui_access=token_account_b'})).status,404);
 assert.equal((await f.call(path,{body,cookie:''})).status,401);
 assert.equal((await f.call(path,{body,headers:{Origin:'https://evil.example'}})).status,403);
 assert.equal(f.conversations[0].archived_at,null);
});
test('删除版本缺失、非法和过期时拒绝；当前历史不会消失',async t=>{
 const f=await apiFixture(t),conv=await f.create(a),path='account/conversations/'+conv.id+'/archive';
 for(const body of [{},{revision:'bad'},{revision:'2026-10-13T00:00:00Z'}])assert([400,409].includes((await f.call(path,{body})).status));
 assert.equal((await(await f.call('account/conversations')).json()).conversations.length,1);
});
