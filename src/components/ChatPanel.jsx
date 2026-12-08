import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PaperPlaneRight, SpeakerHigh, Stop } from '@phosphor-icons/react';
import { host } from '../data/personas.js';
import { useGuideSession } from '../data/guideSessionContext.js';
import { dialogueContext } from '../services/conversationContext.js';
import { agentPersona } from '../data/agentPersona.js';
import GuideCollaboration, { ExpertProgress } from './GuideCollaboration.jsx';
import { createAnswerSpeech } from '../services/answerSpeech.js';
import { keyboardViewport, nearMessageEnd, messageScrollUpdate } from '../services/chatViewport.js';
import { useItinerary } from '../data/store.jsx';
import { adoptRecommendation } from '../services/itineraryRecommendation.js';
import GuidePortrait from './GuidePortrait.jsx';
import { guideMotionPreference, useGuideMotionPaused } from '../services/guideMotionPreference.js';
import GuideChoices from './GuideChoices.jsx';
import { answerDetailSections, spokenAnswerText } from '../services/answerText.js';
import { useAccount } from '../data/account.jsx';
import { offlineDemo } from '../services/api.js';
import './ChatProgress.css';
import GuideHistory from './GuideHistory.jsx';
import RichMessage from './RichCards.jsx';

export default function ChatPanel() {
  const session=useGuideSession(), {plan,updatePlan}=useItinerary(), navigate=useNavigate();
  const {user}=useAccount();
  const scroll=useRef(null), messageContent=useRef(null), speechController=useRef(null), panel=useRef(null), atEnd=useRef(session.scrollState.current.pinned), forceEnd=useRef(false), firstScroll=useRef(true);
  const [params,setParams]=useSearchParams(), [newContent,setNewContent]=useState(false);
  const [speech,setSpeech]=useState({status:'idle',messageId:null});
  const [viewport,setViewport]=useState({active:false,height:0,top:0});
  const motionPaused=useGuideMotionPaused();
  useLayoutEffect(()=>{
    const element=scroll.current, saved={...session.scrollState.current};
    if(!element)return;
    // Layout is committed here; restore before a navigation or background-tab frame can intervene.
    element.scrollTop=saved.pinned?element.scrollHeight:saved.top;
    atEnd.current=saved.pinned;firstScroll.current=false;
    // Unmounting can zero DOM geometry; onScroll already saved the last visible position.
  },[]);
  useEffect(()=>{speechController.current=createAnswerSpeech({onState:setSpeech});return ()=>speechController.current?.dispose();},[]);
  useEffect(()=>{if(session.pending)speechController.current?.stop();},[session.pending]);
  useEffect(()=>{speechController.current?.stop();},[user?.id]);
  useEffect(()=>{
    const visual=window.visualViewport;
    let baseline=window.innerHeight, frame;
    const measure=()=>{
      const focused=panel.current?.contains(document.activeElement)&&document.activeElement?.matches('textarea,input');
      if(!focused)baseline=window.innerHeight;
      const value=keyboardViewport({layoutHeight:Math.max(baseline,window.innerHeight),height:visual?.height||window.innerHeight,offsetTop:visual?.offsetTop||0,scale:visual?.scale||1,focused,mobile:window.innerWidth<768});
      setViewport(value); document.body.classList.toggle('chat-keyboard-open',value.active);
    };
    const update=()=>{window.cancelAnimationFrame(frame);frame=window.requestAnimationFrame(measure);};
    measure();
    window.addEventListener('resize',update);visual?.addEventListener('resize',update);visual?.addEventListener('scroll',update);
    document.addEventListener('focusin',update);document.addEventListener('focusout',update);
    return ()=>{window.cancelAnimationFrame(frame);window.removeEventListener('resize',update);visual?.removeEventListener('resize',update);visual?.removeEventListener('scroll',update);document.removeEventListener('focusin',update);document.removeEventListener('focusout',update);document.body.classList.remove('chat-keyboard-open');};
  },[]);
  useLayoutEffect(()=>{
    const element=scroll.current;if(!element)return;
    if(firstScroll.current)return;
    const update=messageScrollUpdate(element,{pinned:atEnd.current,force:forceEnd.current,hasMessages:Boolean(session.messages.length)});
    element.scrollTop=update.top;atEnd.current=update.pinned;forceEnd.current=false;
    session.scrollState.current={top:element.scrollTop,pinned:atEnd.current};setNewContent(update.showLatest);
  },[session.messages,session.drafts,session.tasks,viewport.active,viewport.height]);
  useEffect(()=>{
    const element=scroll.current,content=messageContent.current;
    if(!element||!content||typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(()=>{
      if(!atEnd.current)return;
      element.scrollTop=element.scrollHeight;
      session.scrollState.current={top:element.scrollTop,pinned:true};
    });
    observer.observe(element);observer.observe(content);
    return()=>observer.disconnect();
  },[]);
  const rememberScroll=()=>{const element=scroll.current;if(!element||firstScroll.current||!element.getClientRects().length||!element.clientHeight)return;atEnd.current=nearMessageEnd(element);session.scrollState.current={top:element.scrollTop,pinned:atEnd.current};if(atEnd.current)setNewContent(false);};
  const latest=()=>{const element=scroll.current;if(!element)return;atEnd.current=true;element.scrollTop=element.scrollHeight;session.scrollState.current={top:element.scrollTop,pinned:true};setNewContent(false);};
  const send=(text,options={})=>{
    speechController.current?.stop();forceEnd.current=true;
    const q=String(text??session.question).trim(), context=dialogueContext({question:q,history:session.messages,nodeId:params.get('node')});session.send(text,options);
    const nodeId=options.nodeId;
    if(context.excluded.includes(params.get('node'))){const next=new URLSearchParams(params);next.delete('node');setParams(next,{replace:true});}
    if(nodeId&&params.get('node')!==nodeId){const next=new URLSearchParams(params);next.set('node',nodeId);next.delete('service');setParams(next,{replace:true});}
  };
  const choose=choice=>send(choice.question,{preferences:choice.preferences,planPatch:choice.planPatch});
  const adopt=recommended=>{speechController.current?.stop();updatePlan(adoptRecommendation(recommended,plan));navigate('/itinerary');};
  return <div ref={panel} className={'guide-conversation'+(viewport.active?' is-keyboard-open':'')} style={{'--chat-visible-height':viewport.height+'px','--chat-viewport-top':viewport.top+'px'}}>
    <div className="guide-dialogue"><div className="guide-dialogue-top"><span>从一个问题开始，慢慢聊。</span><div className="guide-dialogue-tools"><GuideHistory session={session} plan={plan}/><button type="button" className="text-link" onClick={()=>{speechController.current?.stop();session.clear();const next=new URLSearchParams(params);next.delete('node');next.delete('service');setParams(next,{replace:true});document.getElementById('huaiyuan-question')?.focus();}}>新对话</button></div></div>
      <div className="guide-dialogue-messages" ref={scroll} onScroll={rememberScroll} role="log" tabIndex={0} aria-label="与淮源姐的对话记录" aria-live="polite" aria-busy={session.pending}>
        <div ref={messageContent}>
        {!session.messages.length&&<div className="guide-chat-welcome"><h2>{agentPersona.opening.welcome}</h2><p>{agentPersona.opening.capabilities}</p><p>{agentPersona.opening.invitation}</p><div>{agentPersona.opening.examples.map(q=><button type="button" key={q} onClick={()=>send(q)}>{q}</button>)}</div></div>}
        {session.messages.map((m,i)=><Message key={i} message={m} speech={speech.messageId===i?speech:null} onPlay={()=>speechController.current?.play(i,spokenAnswerText(m))} onStop={()=>speechController.current?.stop()} pending={session.pending} onSend={send} onChoose={choose} onAdopt={adopt} plan={plan}/>)}
        {session.drafts.length>0&&<div className="guide-response-draft">{session.drafts.map((m,i)=><Message key={i} message={m} pending />)}</div>}
      {session.pending&&<div className="guide-query-state" role="status"><p>{session.tasks.some(task=>task?.taskId==='conversation')?'正在回答…':session.drafts.length?'正在继续整理…':'正在理解你的问题…'}</p><ExpertProgress tasks={session.tasks}/><button type="button" onClick={session.cancel}>停止查询</button></div>}
        </div>
      </div>
      {newContent&&<button type="button" className="guide-new-content text-link" onClick={latest}>查看最新内容</button>}
      {session.retry&&!session.pending&&<div className="guide-retry"><button type="button" aria-label="使用上次的条件重试这个问题" onClick={()=>{forceEnd.current=true;session.send(session.retry.question,{retry:true});}}>重试这个问题</button></div>}
      <form className="guide-composer" onSubmit={e=>{e.preventDefault();send();}}><label className="sr-only" htmlFor="huaiyuan-question">向淮源姐提问</label><textarea id="huaiyuan-question" rows={2} maxLength={1000} placeholder="向淮源姐提问" disabled={session.initializing} value={session.question} onChange={e=>session.setQuestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();send();}}}/><button type="submit" className="ink-button guide-send" disabled={session.initializing||session.pending||!session.question.trim()} aria-label="发送问题"><PaperPlaneRight size={22} aria-hidden="true"/></button></form><p className={'guide-input-note'+(session.memorySaved?'':' is-storage-error')}><span className="guide-keyboard-hint">Enter 发送，Shift + Enter 换行。</span>{session.memorySaved?'':'当前浏览器无法保存，请及时导出行程。'}</p>
    </div>
    <aside className={'guide-presence'+(speech.status==='playing'?' is-speaking':'')}><GuidePortrait persona={host} state={session.pending?'speaking':'idle'} /><h2>淮源姐</h2><p>{session.pending?'正在为你整理答复':speech.status==='playing'?'正在朗读':'你的溧水旅行向导'}</p><small>数字人形象为AI生成</small><button type="button" className="text-link portrait-motion-toggle" aria-pressed={motionPaused} onClick={()=>guideMotionPreference.set(!motionPaused)}>{motionPaused?"恢复动态形象":"暂停动态形象"}</button></aside>
  </div>;
}
function Message({message:m,speech,onPlay,onStop,pending,onSend,onChoose,onAdopt,plan}) {
 if(m.role==='user')return <div className="guide-user-message">{String(m.content??'')}</div>;
 const active=['starting','playing'].includes(speech?.status);
 const groups=(Array.isArray(m.choiceGroups)?m.choiceGroups:[]).filter(group=>group&&!(group.id==='trip-budget'&&plan?.budget));
 const topics=(Array.isArray(m.relatedTopics)?m.relatedTopics:[]).filter(topic=>topic&&typeof topic.nodeId==='string'&&Array.isArray(topic.questions));
 const suggest=(Array.isArray(m.suggest)?m.suggest:[]).filter(question=>typeof question==='string'&&question);
 const usedUrls=new Set((Array.isArray(m.sources)?m.sources:[]).map(source=>source?.url));
 const links=(Array.isArray(m.links)?m.links:[]).filter(l=>l&&typeof l.url==='string'&&l.url&&!usedUrls.has(l.url));
 // 追问按钮在查询中只做视觉禁用：真禁用会让键盘焦点掉回 body。
 const ask=(question,options)=>{if(!pending)onSend(question,options);};
 return <article className={'guide-assistant-message'+(m.incomplete?' is-incomplete':'')}><p className="guide-message-author">淮源姐{m.kind==='casual'&&typeof m.source==='string'&&m.source.includes('AI生成')?' · AI生成':''}</p>{m.diagnostics?.contextCompressed?.droppedTurns>0&&<p className="guide-compressed-note">已压缩更早的 {m.diagnostics.contextCompressed.droppedTurns} 轮对话</p>}<div className="guide-message-text">{String(m.content??'').replace(/[ \t]*\[(?:K|W)\d+\]/g,'')}</div>
  {!m.incomplete&&answerDetailSections(m).map(section=><div className="guide-message-text" key={section.qaId||section.title}><p className="guide-detail-title">{section.title}</p><p>{section.content}</p></div>)}
  {!m.isDraft&&!m.incomplete&&<RichMessage message={m} onAdopt={onAdopt} pending={pending} />}
  {m.isDraft&&!m.draftComplete&&<small className="guide-stream-state">正在回答…</small>}
  {speech?.status==='playing'&&speech.fragment&&<p className="guide-speech-caption" aria-live="polite">{speech.fragment}</p>}
  {m.incomplete&&<p className="guide-stream-state">答复未完成，请重试后参考完整结果。</p>}
  {!m.isDraft&&!m.incomplete&&onSend&&<>
    {groups.length>0&&<GuideChoices groups={groups} pending={pending} onChoose={onChoose}/>}
    {topics.length>0&&<div className="guide-related-topics" aria-label="可以继续了解的主题">{topics.map(topic=><section key={topic.nodeId}><h3><Link to={topic.url}>{topic.title}</Link></h3>{topic.questions.filter(question=>typeof question==='string'&&question).map(question=><button type="button" key={question} aria-disabled={pending||undefined} onClick={()=>ask(question,{nodeId:topic.nodeId})}>{question}</button>)}</section>)}</div>}
    {suggest.length>0&&<div className="guide-follow-up" aria-label="继续提问">{suggest.map(question=><button type="button" key={question} aria-disabled={pending||undefined} onClick={()=>ask(question)}>{question}</button>)}</div>}
  </>}
  {!m.isDraft&&!m.incomplete&&m.role!=='host'&&<div className="guide-answer-actions"><button type="button" aria-label={active?'停止朗读淮源姐答复':'朗读淮源姐答复'} aria-pressed={active} title={offlineDemo?'离线使用设备中文声音':'朗读时，这条答复会用于语音合成'} disabled={pending&&!active} onClick={active?onStop:onPlay}>{active?<Stop size={16} aria-hidden="true"/>:<SpeakerHigh size={16} aria-hidden="true"/>} {speech?.status==='starting'?'准备语音…':active?'停止朗读':offlineDemo?'设备朗读（离线）':'朗读答复'}</button>{speech?.status==='error'&&<small role="status">{speech.error}</small>}</div>}
  {!m.isDraft&&!m.incomplete&&m.role!=='host'&&<GuideCollaboration message={m}/>}
  {links.length>0&&!m.isDraft&&!m.incomplete&&<div className="guide-answer-links">{links.map(l=>l.url.startsWith('/')?<Link key={l.url} to={l.url}>{l.label||l.url}</Link>:<a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label||l.url}</a>)}</div>}
 </article>;
}
