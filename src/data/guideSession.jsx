import { useEffect, useRef, useState } from 'react';
import { askDeferred as ask } from '../services/deferredChat.js';
import { host } from './personas.js';
import { dialogueContext, requestHistory } from '../services/conversationContext.js';
import { normalizeDialogueState, applyDialogueState, rememberDialogueQuestion, rememberDialogueAnswer } from '../services/dialogueState.js';
import { readConversation, saveConversation, messagesFromTurns } from '../services/conversationJournal.js';
import { changeConversationArchive, purgeConversation as purgeSavedConversation, updateConversationLists, missingCurrentConversation } from '../services/conversationHistory.js';
import { GuideSessionContext as Context } from './guideSessionContext.js';
import { useItinerary } from './store.jsx';
import { useAccount } from './account.jsx';
import { readGuideMemory, saveGuideMemory, hasGuideMemory, normalizeGuidePreferences, rememberGuideInput, snapshotGuideRequest, planPreferences } from './guideMemory.js';

const asList=value=>Array.isArray(value)?value:[];
export function GuideSessionProvider({children}) {
  const {plan,updatePlan,hadSavedPlan}=useItinerary(),account=useAccount();
  const accountOwner=useRef(undefined),request=useRef({id:0,controller:null}),draft=useRef({}),history=useRef([]),latest=useRef(null),state=useRef(normalizeDialogueState()),conversation=useRef(null);
  const scrollState=useRef({top:0,pinned:true});
  const historyOperation=useRef({version:0,busy:false}),lists=useRef({conversations:[],deletedConversations:[]});
  const [historyBusy,setHistoryBusy]=useState(false),[historyError,setHistoryError]=useState(''),[deletedConversations,setDeletedConversations]=useState([]),[deletedLocal,setDeletedLocal]=useState(null);
  const [initial]=useState(()=>readGuideMemory(null));
  const [memoryReady,setMemoryReady]=useState(false),[resumeAvailable,setResumeAvailable]=useState(false),[memorySaved,setMemorySaved]=useState(false),[saveNotice,setSaveNotice]=useState(''),[conversations,setConversations]=useState([]);
  const [messages,setMessages]=useState([]),[drafts,setDrafts]=useState([]),[pending,setPending]=useState(false),[tasks,setTasks]=useState([]),[question,setQuestion]=useState(initial.draft),[scope,setScopeState]=useState({preferences:initial.preferences}),[retry,setRetry]=useState(null);
  const setScope=value=>setScopeState(old=>{const next=typeof value==='function'?value(old):value;return {...next,preferences:normalizeGuidePreferences(next.preferences)};});
  const persist=()=>{try{saveConversation(localStorage,accountOwner.current,{version:1,messages:history.current,state:state.current,conversationId:conversation.current,pending:latest.current,newConversation:!conversation.current&&!history.current.length});}catch{}};
  const renderHistory=()=>{setMessages([...history.current]);persist();};
  useEffect(()=>{if(!memoryReady||account.status!=='ready'||accountOwner.current!==(account.user?.id||null))return;try{setMemorySaved(saveGuideMemory(localStorage,{version:1,preferences:scope.preferences,draft:question},accountOwner.current));}catch{setMemorySaved(false);}},[scope.preferences,question,memoryReady,account.status,account.user?.id]);
  const stoppedDrafts=()=>Object.values(draft.current).map(x=>({...x,isDraft:false,incomplete:true,turnId:latest.current?.turnId,links:[],sources:[],source:null}));
  const cancel=()=>{if(!request.current.controller)return;request.current.id++;request.current.controller.abort();request.current.controller=null;history.current=[...history.current,...stoppedDrafts(),{role:'host',content:'已停止这次查询，可以调整问题后继续。',turnId:latest.current?.turnId,incomplete:true}];renderHistory();draft.current={};setDrafts([]);setPending(false);setRetry(latest.current);setTasks(old=>old.map(t=>t.status==='running'?{...t,status:'cancelled'}:t));};
  const reset=()=>{cancel();history.current=[];state.current=normalizeDialogueState();conversation.current=null;latest.current=null;scrollState.current={top:0,pinned:true};setMessages([]);setDrafts([]);setTasks([]);setRetry(null);setScope({preferences:{}});setQuestion('');setResumeAvailable(false);setSaveNotice('');};
  const clear=()=>{reset();persist();};
  const setHistoryLists=next=>{lists.current={conversations:asList(next.conversations),deletedConversations:asList(next.deletedConversations)};setConversations(lists.current.conversations);setDeletedConversations(lists.current.deletedConversations);};
  async function historyAction(action) {
    if(pending||!memoryReady||historyOperation.current.busy)return false;
    const owner=accountOwner.current,version=++historyOperation.current.version;
    historyOperation.current.busy=true;setHistoryBusy(true);setHistoryError('');
    const active=()=>version===historyOperation.current.version&&owner===accountOwner.current;
    try{return await action(active);}
    catch(error){if(active())setHistoryError(error.message||'操作没有完成，请重试。');return false;}
    finally{if(active()){historyOperation.current.busy=false;setHistoryBusy(false);}}
  }
  const refreshConversations=()=>historyAction(async active=>{
    if(!account.user)return true;
    const [saved,deleted]=await Promise.all([account.request('conversations'),account.request('conversations?archive=true')]);
    if(!active())return false;
    const conversations=asList(saved?.conversations);
    setHistoryLists({conversations,deletedConversations:asList(deleted?.conversations)});
    if(missingCurrentConversation({conversationId:conversation.current},conversations)){clear();setSaveNotice('这段对话已被删除，可以开始新对话。');}
    return true;
  });
  const deleteConversation=id=>historyAction(async active=>{
    if(!id){
      if(conversation.current||!history.current.length)return false;
      const saved={messages:[...history.current],state:state.current,conversationId:null,pending:latest.current,question,scope};
      clear();setDeletedLocal(saved);setSaveNotice('本机对话已删除，可以在“历史与草稿”中恢复。');return true;
    }
    if(!account.user)return false;
    const changed=await changeConversationArchive(account.request,id,true,active);if(!changed)return false;
    setHistoryLists(updateConversationLists(lists.current,changed));
    if(conversation.current===id){clear();setDeletedLocal(null);}
    setSaveNotice('对话已删除，可在回收站恢复。');return true;
  });
  const purgeConversation=id=>historyAction(async active=>{
    if(!id||!account.user)return false;
    const deleted=await purgeSavedConversation(account.request,id,active);if(!deleted)return false;
    setHistoryLists({conversations:asList(lists.current.conversations).filter(item=>item?.id!==id),deletedConversations:asList(lists.current.deletedConversations).filter(item=>item?.id!==id)});
    if(conversation.current===id)clear();
    setDeletedLocal(null);setSaveNotice('对话已永久删除，无法恢复。');return true;
  });  const restoreConversation=id=>historyAction(async active=>{
    if(!id){if(!deletedLocal)return false;restore(deletedLocal);setQuestion(deletedLocal.question);setScope(deletedLocal.scope);setDeletedLocal(null);setSaveNotice('已恢复本机对话。');return true;}
    if(!account.user)return false;
    const changed=await changeConversationArchive(account.request,id,false,active);if(!changed)return false;
    setHistoryLists(updateConversationLists(lists.current,changed));setSaveNotice('对话已恢复，点击对话名称即可继续。');return true;
  });
  function restore(saved) {
    history.current=asList(saved.messages);state.current=saved.state;conversation.current=saved.conversationId;latest.current=saved.pending;
    setMessages([...history.current]);setRetry(saved.pending||null);setScope(old=>({...old,preferences:{...old.preferences,...state.current.preferences}}));persist();
  }
  async function loadCloud(id,version) {
    const saved=await account.request('conversations/'+id);
    if(version!==request.current.id)return;
    if(saved?.conversation?.archived_at){if(conversation.current===id)clear();throw Error('这段对话已被删除，请先在回收站恢复。');}
    const turns=asList(saved?.turns);
    const last=turns.at(-1),completed=turns.filter(turn=>turn?.state_after).at(-1);
    const recovered=last&&last.status!=='complete'?{...last.input,conversationId:id,turnId:last.id,conversationState:completed?.state_after||normalizeDialogueState()}:null;
    restore({messages:messagesFromTurns(turns),state:normalizeDialogueState(completed?.state_after),conversationId:id,pending:recovered});
    setSaveNotice(last?.status==='pending'?'上次查询尚未结束，可稍后恢复结果。':'已恢复账号中的对话，可以接着聊。');
  }
  const openConversation=async id=>{if(pending||historyOperation.current.busy)return false;if(!id){clear();return true;}const version=++request.current.id;setMemoryReady(false);try{await loadCloud(id,version);return version===request.current.id;}catch(error){if(version===request.current.id)setSaveNotice(error.message);return false;}finally{if(version===request.current.id)setMemoryReady(true);}};
  const recover=async()=>{if(!conversation.current||pending)return;const version=request.current.id;try{await loadCloud(conversation.current,version);}catch(error){if(version===request.current.id)setSaveNotice(error.message);}};
  const send=async(text,options={})=>{
    const q=String(text??question).trim();if(!memoryReady||!q||request.current.controller||historyOperation.current.busy)return;
    const controller=new AbortController(),id=++request.current.id;request.current.controller=controller;
    const active=()=>id===request.current.id&&!controller.signal.aborted;
    // 只有从输入框提交才清空草稿；点击追问按钮不能丢掉正在写的内容。
    if(text==null)setQuestion('');
    setPending(true);setTasks([]);setRetry(null);setDeletedLocal(null);draft.current={};setDrafts([]);setSaveNotice('');
    const scoped=applyDialogueState({...scope,...options,question:q,history:history.current},state.current);
    const remembered=rememberGuideInput({...scoped.preferences,...options.preferences},q,undefined,undefined,scoped.history);
    // 重试沿用同一份请求和同一条用户气泡；服务端轮次必须换新编号，才能避开已完成轮次的缓存。
    const bubbleTurnId=options.retry&&latest.current?(latest.current.bubbleTurnId||latest.current.turnId):undefined;
    // 压缩提示只统计本轮之前的对话；当前这条用户消息不算「更早」。
    const priorMessages=history.current.length,priorTurns=history.current.filter(item=>item.role==='user').length;
    let attempt=options.retry&&latest.current?{...latest.current,bubbleTurnId}:snapshotGuideRequest({...scoped,preferences:remembered.preferences,history:requestHistory(scoped.history,scoped),conversationState:state.current,conversationTurns:priorTurns,historyMessages:priorMessages});
    attempt={...attempt,turnId:options.retry?crypto.randomUUID():attempt.turnId||crypto.randomUUID()};
    if(!options.retry){state.current=rememberDialogueQuestion(state.current,attempt);setScope(old=>({...old,preferences:remembered.preferences}));updatePlan({...remembered.planPatch,...options.planPatch});}
    setResumeAvailable(false);
    const context=dialogueContext({...attempt,dialogueState:state.current});
    if(context.excluded.includes(attempt.nodeId)){attempt.nodeId=undefined;setScope(current=>({...current,nodeId:undefined}));}
    if(context.mentioned.length)attempt.serviceId=undefined;
    // A retry keeps the same request and user bubble. Failed or partial output is replaceable.
    if(options.retry){
      const index=history.current.findIndex(item=>item.role==='user'&&item.turnId===bubbleTurnId);
      history.current=index>=0?history.current.slice(0,index+1):history.current.filter(item=>item.role==='user'||item.turnId!==attempt.turnId);
    }
    const userTurnId=bubbleTurnId??attempt.turnId;
    if(!history.current.some(item=>item.role==='user'&&item.turnId===userTurnId))history.current=[...history.current,{role:'user',content:q,turnId:userTurnId}];
    latest.current=attempt;renderHistory();
    try{
      if(account.user&&!attempt.conversationId){
        if(!conversation.current){
          try{const created=await account.request('conversations',{body:{title:q.slice(0,80)},signal:controller.signal});if(!active())return;const createdId=created?.conversation?.id;if(createdId){conversation.current=createdId;setHistoryLists({...lists.current,conversations:[created.conversation,...asList(lists.current.conversations)]});}else setSaveNotice('账号保存暂时不可用，对话仍保留在本机。');}
          catch(error){if(!active())return;setSaveNotice('账号保存暂时不可用，对话仍保留在本机。');}
        }
        if(conversation.current)attempt.conversationId=conversation.current;
      }
      // Guest IDs are local only; they do not request authenticated persistence.
      const wire={...attempt,bubbleTurnId:undefined,conversationTurns:attempt.conversationTurns??priorTurns,historyMessages:attempt.historyMessages??priorMessages,...!attempt.conversationId?{turnId:undefined}:{}};
      latest.current=attempt;persist();
      const result=await ask({...wire,signal:controller.signal,onProgress:e=>{if(active()&&e?.taskId)setTasks(old=>[...old.filter(x=>x.taskId!==e.taskId),e]);},onAnswer:e=>{
        if(!active()||!e.taskId)return;
        const prior=draft.current[e.taskId];draft.current[e.taskId]=e.type==='complete'?{role:'expert',...e.reply,isDraft:true,draftComplete:true}:{role:'expert',speaker:host,content:(prior?.content||'')+(e.delta||''),isDraft:true};setDrafts(Object.values(draft.current));
      }});
      if(!active())return;
      state.current=result.conversation?.state?normalizeDialogueState(result.conversation.state):rememberDialogueAnswer(state.current,result,q);
      setScope(old=>({...old,preferences:{...state.current.preferences}}));
      history.current=[...history.current,{role:'expert',...result,speaker:host,turnId:attempt.turnId}];latest.current=null;renderHistory();
      if(result.conversation?.saved===false){latest.current=attempt;persist();setSaveNotice('答复已保留在本机，账号保存暂未确认。');}
      if(result.kind==='unavailable'||result.operations?.trace?.some(t=>t?.status==='failed')){latest.current=attempt;setRetry(latest.current);persist();}
    }catch(error){
      if(!active())return;
      history.current=[...history.current,...stoppedDrafts(),{role:'host',content:error.message||'这次查询未完成，可以稍后重试。',turnId:attempt.turnId,incomplete:true}];renderHistory();setRetry(attempt);
      if(attempt.conversationId)setSaveNotice('可以恢复账号中已完成的查询结果，或重试这个问题。');
      if(error.code==='ACCOUNT_UNAUTHORIZED')account.refresh().catch(()=>{});
    }finally{if(id===request.current.id){request.current.controller=null;draft.current={};setDrafts([]);setPending(false);}}
  };
  useEffect(()=>{
    if(account.status==='loading')return;
    const owner=account.status==='ready'?(account.user?.id||null):null;
    if(owner===accountOwner.current){setMemoryReady(true);return;}
    historyOperation.current.version++;historyOperation.current.busy=false;setHistoryBusy(false);setHistoryError('');setDeletedLocal(null);setHistoryLists({conversations:[],deletedConversations:[]});
    reset();accountOwner.current=owner;const version=++request.current.id;setMemoryReady(false);
    let memory,journal;try{memory=readGuideMemory(localStorage,owner);journal=readConversation(localStorage,owner);}catch{memory=readGuideMemory(null);journal=readConversation(null);}
    setScope({preferences:memory.preferences});setQuestion(memory.draft);restore(journal);setResumeAvailable(!journal.messages.length&&(hasGuideMemory(memory)||hadSavedPlan));
    if(!owner){setMemoryReady(true);return;}
    account.request('conversations').then(async data=>{
      if(version!==request.current.id)return;const saved=asList(data?.conversations);setHistoryLists({...lists.current,conversations:saved});
      if(missingCurrentConversation(journal,saved)){clear();setSaveNotice('这段对话已被删除，可以开始新对话。');return;}
      const current=saved.find(item=>item?.id===journal.conversationId)||(!journal.newConversation&&saved[0]);
      if(current)await loadCloud(current.id,version);
    }).catch(error=>{if(version===request.current.id)setSaveNotice('账号对话暂时无法读取，先继续本机对话。');}).finally(()=>{if(version===request.current.id)setMemoryReady(true);});
  },[account.status,account.user?.id]);
  const continuePlan=()=>{setScope(old=>({...old,preferences:{...old.preferences,...planPreferences(plan)}}));setQuestion(question||'请按已保存的出行条件继续安排行程');setResumeAvailable(false);};
  useEffect(()=>()=>{request.current.id++;request.current.controller?.abort();request.current.controller=null;historyOperation.current.version++;},[]);
  return <Context.Provider value={{messages,drafts,pending,tasks,question,setQuestion,scope,setScope,send,cancel,clear,retry,resumeAvailable,continuePlan,dismissResume:()=>setResumeAvailable(false),memorySaved,scrollState,initializing:!memoryReady,saveNotice,conversations,conversationId:conversation.current,openConversation,recover,historyOwner:account.user?.id||null,historyBusy,historyError,deletedConversations,deletedLocal,refreshConversations,deleteConversation,purgeConversation,restoreConversation}}>{children}</Context.Provider>;
}
