import { AppError } from './core.mjs';
export function createSupabaseAccounts(config,fetcher=fetch) {
  async function request(path,{token,body,method='GET',prefer}={}) {
    if(!config.configured)throw new AppError('ACCOUNT_NOT_CONFIGURED','账号服务尚未完成配置，请稍后再试。',503);
    let response;
    try{response=await fetcher(config.url+path,{method,redirect:'error',signal:AbortSignal.timeout(12000),headers:{apikey:config.key,...token?{Authorization:`Bearer ${token}`}:{},...body?{'Content-Type':'application/json'}:{},...prefer?{Prefer:prefer}:{}},...body?{body:JSON.stringify(body)}:{}});}
    catch{throw new AppError('ACCOUNT_UPSTREAM','账号服务暂时无法连接，请稍后重试。',503);}
    const data=await response.json().catch(()=>null);
    if(!response.ok){
      if(response.status===429)throw new AppError('ACCOUNT_RATE_LIMIT','操作较频繁，请稍后重试。',429);
      if(data?.error_code==='user_already_exists'||data?.code==='user_already_exists')throw new AppError('ACCOUNT_EXISTS','这个用户名已经注册，请直接登录。',400);
      if(data?.code==='23514'&&/account card limit reached/.test(data?.message||''))throw new AppError('CARD_LIMIT','账号最多保留50张行程卡，可以载入已有卡片继续编辑和更新。',400);
      if(data?.code==='23514'&&/conversation busy|turn .*conflict/.test(data?.message||''))throw new AppError('TURN_CONFLICT','这段对话正在其他页面更新，请重新载入后再试。',409);
      if(data?.code==='23514'&&/conversation limit reached/.test(data?.message||''))throw new AppError('CONVERSATION_LIMIT','账号最多保留50段对话，请继续已有对话。',400);
      if(data?.code==='P0002')throw new AppError('NOT_FOUND','未找到这段对话。',404);
      if(data?.error_code==='email_not_confirmed'||data?.code==='email_not_confirmed')throw new AppError('EMAIL_UNCONFIRMED','请先到邮箱完成注册确认，再登录。',403);
      // PostgREST uses 42501 for table/RPC privilege or RLS failures, even with a valid login.
      if(path.startsWith('/rest/v1/')&&data?.code==='42501')throw new AppError('ACCOUNT_DATA_PERMISSION','账号数据暂时无法读取或保存，请稍后重试。本机行程仍然保留。',503);
      if(response.status===401||response.status===403||data?.error_code==='invalid_credentials'||data?.code==='invalid_credentials')throw new AppError('ACCOUNT_UNAUTHORIZED','用户名或密码不正确，或登录已过期。',401);
      if(response.status===400||response.status===422)throw new AppError('ACCOUNT_INVALID',path.startsWith('/rest/')?'行程未能保存，请检查卡片名称和行程内容。':'暂时无法完成操作，请检查用户名和密码。',400);
      throw new AppError('ACCOUNT_UPSTREAM','账号或行程保存服务暂时未准备好，请稍后重试。',503);
    }
    return data;
  }
  const cardQuery=(userId,id,extra='')=>`/rest/v1/itinerary_cards?user_id=eq.${userId}${id?'&id=eq.'+id:''}${extra}`;
  const conversationQuery=(userId,id,extra='')=>`/rest/v1/guide_conversations?user_id=eq.${userId}${id?'&id=eq.'+id:''}${extra}`;
  return {
    configured:config.configured,secure:config.secure,
    signup:(email,password,redirect,username,avatarId)=>request('/auth/v1/signup?redirect_to='+encodeURIComponent(redirect),{method:'POST',body:{email,password,...username?{data:{username,...avatarId?{avatar_id:avatarId}:{}}}:{}}}),
    login:(email,password)=>request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),
    user:token=>request('/auth/v1/user',{token}),
    updateAvatar:(token,avatarId)=>request('/auth/v1/user',{token,method:'PUT',body:{data:{avatar_id:avatarId}}}),
    updatePassword:(token,password)=>request('/auth/v1/user',{token,method:'PUT',body:{password}}),
    logout:token=>request('/auth/v1/logout?scope=local',{token,method:'POST'}),
    list:(token,userId,trash)=>request(cardQuery(userId,null,`&deleted_at=${trash?'not.is.null':'is.null'}&select=id,title,created_at,updated_at,deleted_at&order=updated_at.desc&limit=50`),{token}),
    get:(token,userId,id)=>request(cardQuery(userId,id,'&select=id,title,plan,created_at,updated_at,deleted_at'),{token}),
    create:(token,card)=>request('/rest/v1/itinerary_cards',{method:'POST',token,body:card,prefer:'return=representation'}),
    update:(token,userId,id,revision,patch)=>request(cardQuery(userId,id,'&updated_at=eq.'+encodeURIComponent(revision)),{method:'PATCH',token,body:patch,prefer:'return=representation'}),
    purgeCard:(token,userId,id,revision)=>request(cardQuery(userId,id,'&updated_at=eq.'+encodeURIComponent(revision)),{method:'DELETE',token,prefer:'return=representation'}),
    listConversations:(token,userId,archive)=>request(conversationQuery(userId,null,`&archived_at=${archive?'not.is.null':'is.null'}&order=updated_at.desc&limit=50`),{token}),
    getConversation:(token,userId,id)=>request(conversationQuery(userId,id),{token}),
    createConversation:(token,conversation)=>request('/rest/v1/guide_conversations',{method:'POST',token,body:conversation,prefer:'return=representation'}),
    updateConversation:(token,userId,id,revision,patch)=>request(conversationQuery(userId,id,'&updated_at=eq.'+encodeURIComponent(revision)),{method:'PATCH',token,body:patch,prefer:'return=representation'}),
    purgeConversation:(token,userId,id,revision)=>request(conversationQuery(userId,id,'&updated_at=eq.'+encodeURIComponent(revision)),{method:'DELETE',token,prefer:'return=representation'}),
    conversationTurns:(token,userId,id)=>request(`/rest/v1/guide_turns?user_id=eq.${userId}&conversation_id=eq.${id}&order=sequence.asc&limit=200`,{token}),
    beginConversationTurn:(token,id,turnId,input,claim)=>request('/rest/v1/rpc/begin_guide_turn',{method:'POST',token,body:{p_conversation:id,p_turn:turnId,p_input:input,p_claim:claim}}),
    finishConversationTurn:(token,turnId,attempt,status,reply,state,signature)=>request('/rest/v1/rpc/finish_guide_turn',{method:'POST',token,body:{p_turn:turnId,p_attempt:attempt,p_status:status,p_reply:reply,p_state:state,p_signature:signature}}),
  };
}
