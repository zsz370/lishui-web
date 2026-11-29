import { randomUUID } from 'node:crypto';
import { AppError, textField } from './core.mjs';
import { conversationUUID } from './conversation-store.mjs';

export async function handleConversations({provider,store,auth,url,req,input,time,send}) {
  if(!url.pathname.startsWith('/api/account/conversations'))return false;
  if(!store?.configured)throw new AppError('CONVERSATION_NOT_CONFIGURED','对话保存暂未准备好，请稍后重试。',503);
  if(url.pathname==='/api/account/conversations'){
    if(req.method==='GET')return send(200,{conversations:await provider.listConversations(auth.token,auth.user.id,url.searchParams.get('archive')==='true')});
    const rows=await provider.createConversation(auth.token,{id:randomUUID(),user_id:auth.user.id,title:textField(input.title,'对话名称',80)});
    if(!rows?.[0])throw new AppError('ACCOUNT_UPSTREAM','对话保存未得到确认，请重试。',503);
    return send(201,{conversation:rows[0]});
  }
  const match=url.pathname.match(/^\/api\/account\/conversations\/([^/]+)(?:\/(archive|restore|purge))?$/);
  if(!match||!conversationUUID(match[1]))throw new AppError('INVALID_INPUT','对话编号格式不正确');
  const saved=await store.load(auth,match[1]);
  if(req.method==='GET'&&!match[2])return send(200,saved);
  if(req.method!=='POST'||!match[2])throw new AppError('METHOD_NOT_ALLOWED','对话操作不受支持',405);
  const revision=textField(input.revision,'对话版本',40);
  if(!Number.isFinite(Date.parse(revision)))throw new AppError('INVALID_INPUT','对话版本格式不正确');
  if(match[2]==='purge'){
    const rows=await provider.purgeConversation(auth.token,auth.user.id,match[1],revision);
    if(!rows?.length)throw new AppError('TURN_CONFLICT','对话已在其他页面更新，请重新载入。',409);
    return send(200,{deleted:true,conversation:rows[0]});
  }
  const rows=await provider.updateConversation(auth.token,auth.user.id,match[1],revision,{archived_at:match[2]==='archive'?new Date(time).toISOString():null});
  if(!rows?.[0])throw new AppError('TURN_CONFLICT','对话已在其他页面更新，请重新载入。',409);
  return send(200,{conversation:rows[0]});
}
