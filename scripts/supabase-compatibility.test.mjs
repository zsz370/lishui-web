import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSupabaseAccounts } from '../server/supabase-accounts.mjs';
import { createApi } from '../server/index.mjs';
import { getConfig } from '../server/core.mjs';
import { emptyPlan } from '../src/data/itinerary.js';

const origin='https://lsguide.cn',userId='11111111-1111-4111-8111-111111111111';
const config={configured:true,secure:true,url:'https://example.supabase.co',key:'publishable-test'};
const denied=status=>new Response(JSON.stringify({code:'42501',message:'permission denied for table private_table',hint:'GRANT private grant details'}),{status});

for(const status of [401,403])for(const operation of ['cards','conversations','rpc'])test(`Data API权限不足不会冒充登录失效：${status} ${operation}`,async()=>{
  const client=createSupabaseAccounts(config,async()=>denied(status));
  const call=operation==='cards'?()=>client.list('token_account_a',userId,false):operation==='conversations'?()=>client.listConversations('token_account_a',userId,false):()=>client.beginConversationTurn('token_account_a',userId,userId,{},userId);
  await assert.rejects(call,error=>error.status===503&&error.code==='ACCOUNT_DATA_PERMISSION'&&!/grant|private_table|登录已过期/i.test(error.message));
});

for(const [path,status,data] of [
  ['password',400,{code:'invalid_credentials'}],
  ['user',401,{code:'bad_jwt'}],
  ['user',403,{code:'42501'}],
  ['password',403,{code:'email_not_confirmed'}],
])test(`真实认证错误仍保留原语义：${path} ${data.code}`,async()=>{
  const client=createSupabaseAccounts(config,async()=>new Response(JSON.stringify(data),{status}));
  await assert.rejects(path==='user'?()=>client.user('invalid_token'):()=>client.login('test@example.invalid','Travel123'),error=>error.code===(data.code==='email_not_confirmed'?'EMAIL_UNCONFIRMED':'ACCOUNT_UNAUTHORIZED')&&error.status===(data.code==='email_not_confirmed'?403:401));
});

test('上游暂停或不可用返回503，不泄露响应内容',async()=>{
  const client=createSupabaseAccounts(config,async()=>new Response('<html>private project paused</html>',{status:503}));
  await assert.rejects(()=>client.user('token_account_a'),error=>error.status===503&&error.code==='ACCOUNT_UPSTREAM'&&!/private|html/.test(error.message));
});

test('数据表权限失败保留有效账号会话，读取与保存均不触发退出',async t=>{
  let restStatus=403;
  const provider=createSupabaseAccounts(config,async url=>url.endsWith('/auth/v1/user')?new Response(JSON.stringify({id:userId,email:'test@example.invalid',user_metadata:{username:'游客001'}})):denied(restStatus));
  const server=createApi({config:{...getConfig({}),origins:[origin]},providers:{},knowledge:{status:()=>({ready:false})},accounts:provider,conversationKey:'a'.repeat(64),log:()=>{}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const base=`http://127.0.0.1:${server.address().port}/api/account/`;
  const headers={Cookie:'__Host-lishui_access=token_account_a',Origin:origin,'Content-Type':'application/json'};
  for(const status of [401,403]){
    restStatus=status;
    for(const [path,body] of [['cards'],['conversations'],['cards',{title:'临时测试',plan:emptyPlan()}]]){
      const response=await fetch(base+path,{headers,method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{})});
      assert.equal(response.status,503);
      assert.deepEqual(response.headers.getSetCookie(),[]);
      const result=await response.json();assert.equal(result.error.code,'ACCOUNT_DATA_PERMISSION');assert.doesNotMatch(JSON.stringify(result),/private_table|GRANT|token_account|publishable-test/);
      const session=await fetch(base+'session',{headers});assert.equal(session.status,200);assert.equal((await session.json()).user.id,userId);
    }
  }
});
