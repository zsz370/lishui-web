import test from 'node:test';
import assert from 'node:assert/strict';
import { changeConversationArchive, purgeConversation, updateConversationLists, missingCurrentConversation } from '../src/services/conversationHistory.js';
import { readConversation, saveConversation } from '../src/services/conversationJournal.js';

const id='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
const revision='2026-10-13T00:00:03.000Z';
const conversation={id,title:'溧水两日游',updated_at:revision,archived_at:null};
for(const archived of [true,false])test(`删除/恢复读取最新版本，不复用旧列表版本：${archived}`,async()=>{
  const calls=[];
  const result=await changeConversationArchive(async(path,options)=>{
    calls.push({path,options});
    return {conversation:options?{...conversation,archived_at:archived?revision:null}:{...conversation,archived_at:archived?null:revision}};
  },id,archived);
  assert.equal(calls.length,2);assert.equal(calls[0].path,'conversations/'+id);
  assert.equal(calls[1].path,`conversations/${id}/${archived?'archive':'restore'}`);
  assert.deepEqual(calls[1].options.body,{revision});assert.equal(Boolean(result.archived_at),archived);
});
for(const archived of [true,false])test(`另一设备已完成同一操作时不重复变更：${archived}`,async()=>{
  let calls=0;const result=await changeConversationArchive(async()=>{calls++;return{conversation:{...conversation,archived_at:archived?revision:null}};},id,archived);
  assert.equal(calls,1);assert.equal(Boolean(result.archived_at),archived);
});
test('读取阶段切换账号或卸载：不发删除请求',async()=>{
  let active=true,calls=0;const result=await changeConversationArchive(async()=>{calls++;active=false;return{conversation};},id,true,()=>active);
  assert.equal(result,null);assert.equal(calls,1);
});
test('删除阶段切换账号：丢弃旧账号结果',async()=>{
  let active=true;const result=await changeConversationArchive(async(_path,options)=>{if(options)active=false;return{conversation:{...conversation,archived_at:options?revision:null}};},id,true,()=>active);
  assert.equal(result,null);
});
test('未确认成功时不从列表移除或清空当前对话',async()=>{
  const calls=[];
  await assert.rejects(changeConversationArchive(async(path,options)=>{calls.push(path);if(options)throw Error('网络失败');return{conversation};},id,true),/网络失败/);
  assert.equal(calls.length,2);
});
test('版本冲突原样传播，不能强制覆盖新轮次',async()=>{
  const error=Object.assign(Error('已在其他页面更新'),{status:409});
  await assert.rejects(changeConversationArchive(async(_path,options)=>{if(options)throw error;return{conversation};},id,true),error);
});
for(const bad of ['', '../other/archive','not-a-uuid'])test('非法会话路径在发请求前拒绝：'+bad,async()=>{
  let calls=0;await assert.rejects(changeConversationArchive(async()=>{calls++;},bad,true),/编号/);assert.equal(calls,0);
});
for(const bad of [{}, {conversation:{...conversation,id:other}}, {conversation:{id}}])test('不完整或错位的会话响应不能触发删除：'+JSON.stringify(bad),async()=>{
  let calls=0;await assert.rejects(changeConversationArchive(async()=>{calls++;return bad;},id,true),/未读取完整/);assert.equal(calls,1);
});
test('变更响应缺失或删除未生效时显示失败，不伪造成功',async()=>{
  await assert.rejects(changeConversationArchive(async(_path,options)=>({conversation}),id,true),/未得到确认/);
});
test('删除移到回收站，恢复移回历史；原列表不变且无重复项',()=>{
  const old={conversations:[conversation,{...conversation,id:other,updated_at:'2026-10-12'}],deletedConversations:[]},copy=structuredClone(old);
  const archived={...conversation,archived_at:revision};
  const deleted=updateConversationLists(old,archived);assert.deepEqual(old,copy);assert.equal(deleted.conversations.length,1);assert.equal(deleted.deletedConversations[0].id,id);
  const repeated=updateConversationLists(deleted,archived);assert.equal(repeated.deletedConversations.length,1);
  const restored=updateConversationLists(repeated,conversation);assert.equal(restored.deletedConversations.length,0);assert.equal(restored.conversations[0].id,id);
});
test('刷新时检测已被另一设备删除的当前会话，不重放旧本机内容',()=>{
  assert.equal(missingCurrentConversation({conversationId:id},[{...conversation,id:other}]),true);
  assert.equal(missingCurrentConversation({conversationId:id},[conversation]),false);
  assert.equal(missingCurrentConversation({conversationId:null},[]),false);
});
test('清空当前会话后持久化空聊天；刷新不会自动恢复另一条历史',()=>{
  const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  saveConversation(storage,'owner',{version:1,messages:[{role:'user',content:'旧内容'}],conversationId:id});
  saveConversation(storage,'owner',{version:1,messages:[],state:{},conversationId:null,pending:null,newConversation:true});
  const next=readConversation(storage,'owner');assert.deepEqual(next.messages,[]);assert.equal(next.conversationId,null);assert.equal(next.newConversation,true);
});

test('永久删除先读取最新版本，确认 deleted 后成功',async()=>{
  const calls=[];
  const result=await purgeConversation(async(path,options)=>{calls.push({path,options});return options?{deleted:true}:{conversation};},id);
  assert.equal(result,true);assert.deepEqual(calls.map(call=>call.path),[`conversations/${id}`,`conversations/${id}/purge`]);assert.deepEqual(calls[1].options.body,{revision});
});
test('永久删除未得到确认时不报成功',async()=>{
  await assert.rejects(purgeConversation(async(_path,options)=>options?{deleted:false}:{conversation},id),/未得到确认/);
});
test('永久删除读取后切换账号则不再发删除请求',async()=>{
  let active=true,calls=0;const result=await purgeConversation(async()=>{calls++;active=false;return{conversation};},id,()=>active);
  assert.equal(result,false);assert.equal(calls,1);
});