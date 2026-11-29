import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AppError } from './core.mjs';
import { normalizeDialogueState, rememberDialogueQuestion, rememberDialogueAnswer } from '../src/services/dialogueState.js';
import { visibleAnswerText } from '../src/services/answerText.js';
import { requestHistory } from '../src/services/conversationContext.js';

export const conversationUUID=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const canonical=value=>JSON.stringify(value===undefined?null:sort(value));
function sort(value){if(Array.isArray(value))return value.map(sort);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).filter(key=>value[key]!==undefined).sort().map(key=>[key,sort(value[key])]));return value;}
export function conversationSigningKey(env=process.env) {
  let key=env.CONVERSATION_SIGNING_KEY;
  if(!key){try{key=readFileSync(new URL('../config/conversations.env.local',import.meta.url),'utf8').match(/^CONVERSATION_SIGNING_KEY=([a-f0-9]{64})$/m)?.[1];}catch{}}
  return /^[a-f0-9]{64}$/.test(key||'')?key:null;
}
export function createConversationStore(provider,key) {
  const sign=turn=>createHmac('sha256',key).update(canonical({id:turn.id,conversation_id:turn.conversation_id,user_id:turn.user_id,sequence:turn.sequence,attempt:turn.attempt,status:turn.status,input:turn.input,reply:turn.reply,state_after:turn.state_after})).digest('hex');
  const verified=turn=>Boolean(key&&['complete','failed','cancelled'].includes(turn?.status)&&/^[a-f0-9]{64}$/.test(turn.signature||'')&&timingSafeEqual(Buffer.from(sign(turn),'hex'),Buffer.from(turn.signature,'hex')));
  async function load(auth,id){
    const conversation=(await provider.getConversation(auth.token,auth.user.id,id))?.[0];
    if(!conversation)throw new AppError('NOT_FOUND','未找到这段对话。',404);
    const turns=await provider.conversationTurns(auth.token,auth.user.id,id);
    // Direct database writes never become trusted cached model output or state.
    return{conversation,turns:turns.map(turn=>turn.status!=='pending'&&!verified(turn)?{...turn,status:'failed',reply:null,state_after:null,signature:null}:turn)};
  }
  async function begin(auth,id,turnId,input){
    if(!key)throw new AppError('CONVERSATION_NOT_CONFIGURED','对话保存暂未准备好，请稍后重试。',503);
    const saved=await load(auth,id);
    const existing=saved.turns.find(turn=>turn.id===turnId);
    if(!existing&&saved.turns.length>=200)throw new AppError('CONVERSATION_FULL','这段对话已有200轮，请开启新对话继续。',400);
    if(existing&&canonical(existing.input)!==canonical(input))throw new AppError('TURN_CONFLICT','重试的内容已变化，请作为新问题发送。',409);
    if(existing?.status==='complete')return{cached:existing.reply,state:normalizeDialogueState(existing.state_after)};
    if(existing?.status==='pending'&&Date.now()-Date.parse(existing.updated_at)<110000)throw new AppError('TURN_PENDING','这次查询仍在进行，稍后恢复结果即可。',409);
    const claim=randomUUID(),turn=(await provider.beginConversationTurn(auth.token,id,turnId,input,claim))?.[0];
    if(!turn||turn.status!=='pending'||turn.claim!==claim)throw new AppError('TURN_PENDING','这段对话正在更新，请稍后恢复结果。',409);
    const sealed=saved.turns.filter(row=>row.sequence<turn.sequence&&verified(row)).sort((a,b)=>a.sequence-b.sequence);
    const complete=sealed.filter(turn=>turn.status==='complete');
    const state=normalizeDialogueState(sealed.at(-1)?.state_after);
    const history=requestHistory(complete.flatMap(row=>[{role:'user',content:row.input.question},{role:'assistant',content:visibleAnswerText(row.reply).slice(0,4000)}]),{...input,dialogueState:state});
    return{turn,state,input:{...input,history:history.length?history:input.history}};
  }
  async function finish(auth,work,input,reply,status='complete'){
    if(work.cached)return work.state;
    const asked=rememberDialogueQuestion(work.state,input),state=status==='complete'?rememberDialogueAnswer(asked,reply,input.question):asked;
    const turn={...work.turn,status,reply:status==='complete'?reply:null,state_after:state};
    const rows=await provider.finishConversationTurn(auth.token,turn.id,turn.attempt,status,turn.reply,state,sign(turn));
    if(!rows?.length)throw new AppError('TURN_CONFLICT','这段对话已在其他页面更新，请重新载入。',409);
    return state;
  }
  return{configured:Boolean(key),load,begin,finish,verified};
}
