import { normalizeDialogueState } from './dialogueState.js';
import { host } from '../data/personas.js';

export const conversationKey=owner=>'lishui.conversation.v1.'+(owner||'guest');
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
// Completed messages retain their structured reply. Partial streams never become model history.
export function normalizeJournal(raw) {
  if(raw?.version!==1)return{version:1,messages:[],state:normalizeDialogueState(),conversationId:null,pending:null};
  const messages=(Array.isArray(raw.messages)?raw.messages:[]).slice(-100).filter(item=>item&&['user','expert','host'].includes(item.role)&&typeof item.content==='string'&&item.content.length<=20000).map(item=>({...item,...item.role==='expert'?{speaker:host}:{},isDraft:false}));
  const pending=raw.pending&&typeof raw.pending.question==='string'&&raw.pending.question.length<=4000?raw.pending:null;
  return{version:1,messages,state:normalizeDialogueState(raw.state),conversationId:uuid.test(raw.conversationId||'')?raw.conversationId:null,pending,newConversation:raw.newConversation===true};
}
export function readConversation(storage,owner) {
  try{const value=storage?.getItem(conversationKey(owner));if(!value||value.length>1800000)return normalizeJournal();return normalizeJournal(JSON.parse(value));}catch{return normalizeJournal();}
}
export function saveConversation(storage,owner,raw) {
  try{const value=normalizeJournal(raw);let json=JSON.stringify(value);
    while(json.length>1500000&&value.messages.length>2){value.messages.splice(0,2);json=JSON.stringify(value);}
    if(json.length>1800000)return false;storage?.setItem(conversationKey(owner),json);return Boolean(storage);
  }catch{return false;}
}
export function messagesFromTurns(turns) {
  return turns.flatMap(turn=>[{role:'user',content:turn.input.question,turnId:turn.id},...(turn.status==='complete'&&turn.reply?[{role:'expert',...turn.reply,speaker:host,turnId:turn.id}]:turn.status==='pending'?[]:[{role:'host',content:turn.status==='cancelled'?'这次查询已停止，可以调整问题后继续。':'这次查询未完成，可以重试。',turnId:turn.id,incomplete:true}])]);
}
