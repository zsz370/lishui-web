import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApi } from '../server/index.mjs';
import { getConfig, AppError } from '../server/core.mjs';
import { createSupabaseAccounts } from '../server/supabase-accounts.mjs';
import { accountAvatars, validAvatarId } from '../src/data/accountAvatars.js';
import { access } from 'node:fs/promises';

const origin='https://lsguide.cn', uid='11111111-1111-4111-8111-111111111111';
async function setup(t) {
  const users={token_avatar_a:{id:uid,email:'private@example.invalid',user_metadata:{username:'游客甲',avatar_id:'lake'}},token_avatar_b:{id:'22222222-2222-4222-8222-222222222222',email:'second@example.invalid',user_metadata:{username:'游客乙'}}};
  const changes=[];
  const provider={configured:true,secure:true,user:async token=>{if(!users[token])throw new AppError('AUTH','expired',401);return users[token];},
    signup:async(_email,_password,_redirect,username,avatarId)=>{users.token_avatar_a.user_metadata={username,avatar_id:avatarId};return{access_token:'token_avatar_a',expires_in:3600};},
    updateAvatar:async(token,avatarId)=>{changes.push({token,avatarId});users[token].user_metadata.avatar_id=avatarId;return users[token];}};
  const server=createApi({config:{...getConfig({}),origins:[origin]},providers:{},knowledge:{status:()=>({ready:false})},accounts:provider,log:()=>{}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close();});
  const request=(path,body,token='token_avatar_a',extraHeaders={})=>fetch(`http://127.0.0.1:${server.address().port}/api/account/${path}`,{method:body?'POST':'GET',headers:{Cookie:'__Host-lishui_access='+token,...body?{'Content-Type':'application/json',Origin:origin}:{},...extraHeaders},...body?{body:JSON.stringify(body)}:{}});
  return{request,users,changes};
}
test('注册选择头像，公开用户只回传有效头像ID',async t=>{
  const {request}=await setup(t);const r=await request('signup',{username:'游客甲',password:'Travel123',avatarId:'bridge'});
  assert.equal(r.status,200);const data=await r.json();assert.equal(data.user.avatarId,'bridge');assert.equal(data.user.username,'游客甲');assert.doesNotMatch(JSON.stringify(data),/private@|token_avatar|user_metadata/);
});
test('头像更新随账号保留，第二账号隔离，名字头像可恢复',async t=>{
  const {request,users,changes}=await setup(t);
  assert.equal((await request('profile',{avatarId:'mountain'})).status,200);
  assert.equal((await(await request('session')).json()).user.avatarId,'mountain');
  assert.equal((await(await request('session',null,'token_avatar_b')).json()).user.avatarId,undefined);
  assert.equal((await request('profile',{avatarId:'initials'},'token_avatar_b')).status,200);
  assert.equal(users.token_avatar_a.user_metadata.avatar_id,'mountain');assert.equal(users.token_avatar_b.user_metadata.avatar_id,'initials');
  assert.deepEqual(changes.map(x=>x.token),['token_avatar_a','token_avatar_b']);
});
for(const avatarId of ['https://evil.example/avatar.png','../../secret','data:image/svg+xml,bad','<svg>','',null,{},'__proto__'])test('头像拒绝非白名单输入：'+String(avatarId),async t=>{
  const {request,changes}=await setup(t);assert.equal((await request('profile',{avatarId})).status,400);assert.equal(changes.length,0);
});
test('头像更新保持鉴权、Origin和字段限制，不能更改用户名或另一个用户',async t=>{
  const {request,changes}=await setup(t);
  assert.equal((await request('profile',{avatarId:'lake'},'expired_token')).status,401);
  assert.equal((await request('profile',{avatarId:'lake'},undefined,{Origin:'https://evil.example'})).status,403);
  for(const extra of [{user_id:uid},{username:'另一个人'},{password:'Travel123'},{data:{role:'admin'}}])assert.equal((await request('profile',{avatarId:'plum',...extra})).status,400);
  assert.equal((await request('signup',{username:'游客甲',password:'Travel123',avatarId:'remote'})).status,400);assert.equal(changes.length,0);
});
test('Supabase头像只向固定用户端点写单字段，凭据在请求头',async()=>{
  let call;const provider=createSupabaseAccounts({configured:true,url:'https://example.supabase.co',key:'test'},async(url,options)=>{call={url,options};return new Response(JSON.stringify({id:uid}));});
  await provider.updateAvatar('token_avatar_a','lake');assert.equal(call.url,'https://example.supabase.co/auth/v1/user');assert.equal(call.options.method,'PUT');assert.equal(call.options.headers.Authorization,'Bearer token_avatar_a');assert.deepEqual(JSON.parse(call.options.body),{data:{avatar_id:'lake'}});
});
test('所有风景头像引用存在的本地图，不增加媒体文件',async()=>{for(const avatar of accountAvatars){assert(validAvatarId(avatar.id));if(avatar.src)await access(new URL('../public'+avatar.src,import.meta.url));}});
