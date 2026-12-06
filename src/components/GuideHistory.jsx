import { useEffect, useRef, useState } from 'react';
import { ClockCounterClockwise } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import OverlayDialog from './OverlayDialog.jsx';
import './GuideHistory.css';

export default function GuideHistory({ session, plan }) {
  const [open, setOpen] = useState(false), [view, setView] = useState('history'), [confirm, setConfirm] = useState(null), [notice, setNotice] = useState(''), [restoreRetry, setRestoreRetry] = useState(undefined);
  const cancelButton = useRef(null), deleteSource = useRef(null), status = useRef(null), errorStatus = useRef(null);
  useEffect(() => { setOpen(false); setConfirm(null); setNotice(''); }, [session.historyOwner]);
  useEffect(() => { if (confirm) cancelButton.current?.focus(); }, [confirm]);
  useEffect(() => { if (open && session.historyError) errorStatus.current?.focus(); }, [open, session.historyError]);
  const blocked = session.pending || session.initializing || session.historyBusy;
  const deleted = Array.isArray(session.deletedConversations) ? session.deletedConversations : [];
  const conversations = Array.isArray(session.conversations) ? session.conversations.filter(item => item && item.id) : [];
  const show = () => { setOpen(true); setView('history'); setConfirm(null); setNotice(''); setRestoreRetry(undefined); session.refreshConversations(); };
  const confirmDelete = (item, element, mode='archive') => { deleteSource.current=element; setConfirm({...item,mode}); setNotice(''); setRestoreRetry(undefined); };
  const savedConditions = [plan.date && '出行 '+plan.date.replaceAll('-','/'),
    session.scope.preferences?.companions && '同行 '+({family:'亲子',seniors:'长辈',general:'常规'}[session.scope.preferences.companions] || session.scope.preferences.companions),
    plan.budget && '总预算 '+plan.budget+'元', session.scope.preferences?.budget && '每晚住宿预算 '+session.scope.preferences.budget+'元'].filter(Boolean);
  const hasDraft = Boolean(session.resumeAvailable || savedConditions.length || plan.stops?.length);
  const resume = () => { session.continuePlan(); setOpen(false); window.requestAnimationFrame(() => document.getElementById('huaiyuan-question')?.focus()); };
  const select = async id => { if (await session.openConversation(id)) setOpen(false); else setNotice(session.saveNotice || '这段对话暂时无法打开，请重试。'); };
  const finish = message => { setConfirm(null); setRestoreRetry(undefined); setNotice(message); window.requestAnimationFrame(() => status.current?.focus()); };
  const remove = async () => { const done = confirm.mode==='purge' ? await session.purgeConversation(confirm.id) : await session.deleteConversation(confirm.id); if (done) finish(confirm.mode==='purge' ? '对话已永久删除，无法恢复。' : '对话已删除，可在回收站恢复。'); };
  const restore = async id => { setRestoreRetry(id); if (await session.restoreConversation(id)) finish(id ? '对话已恢复，在历史对话中点击名称即可继续。' : '已恢复本机对话。'); };
  return <>
    <button type="button" className="guide-history-trigger" disabled={!open&&blocked} onClick={show} aria-label="历史与草稿" aria-haspopup="dialog"><ClockCounterClockwise size={18} aria-hidden="true" /><span>历史与草稿</span>{session.resumeAvailable && <i aria-label="有保存的草稿" />}</button>
    {open && <OverlayDialog title="历史与草稿" onClose={() => setOpen(false)}>
      <section className="guide-history-draft"><h3>上次的行程</h3>
        {!hasDraft && <p>还没有行程草稿，可以先挑选喜欢的地方。</p>}
        {savedConditions.length > 0 && <p>{savedConditions.join(' · ')}</p>}
        {session.question && <p className="guide-history-excerpt">未发送：{session.question}</p>}
        <div className="visitor-dialog-actions">{hasDraft && <button type="button" onClick={resume}>继续规划</button>}<Link to="/itinerary" onClick={() => setOpen(false)}>查看行程草稿</Link></div>
        {session.resumeAvailable && <button type="button" className="guide-history-text" onClick={() => { session.dismissResume(); setOpen(false); }}>先聊新的问题</button>}
      </section>
      <section className="guide-history-list" aria-busy={Boolean(session.historyBusy)}>
        <div className="guide-history-heading"><h3>{view==='history' ? '历史对话' : '回收站'}</h3><button type="button" className="guide-history-action" aria-pressed={view==='deleted'} disabled={blocked} onClick={() => { setView(view==='history' ? 'deleted' : 'history'); setConfirm(null); }}>{view==='history' ? '回收站' : '返回历史对话'}</button></div>
        <p className="guide-history-status" ref={status} tabIndex={-1} role="status">{session.historyBusy ? '正在处理…' : notice}</p>
        {session.historyError && <div role="alert" className="guide-history-error" tabIndex={-1} ref={errorStatus}><p>{session.historyError}</p><button type="button" className="guide-history-action" disabled={blocked} onClick={() => confirm ? remove() : restoreRetry!==undefined ? restore(restoreRetry) : session.refreshConversations()}>重试</button></div>}
        {confirm && <div className="guide-history-confirm" role="group" aria-label={confirm.mode==="purge"?"确认永久删除会话":"确认删除会话"}><h4>{confirm.mode==="purge"?"永久删除":"删除"}「{confirm.title}」？</h4><p>行程草稿会保留。{confirm.mode==="purge"?"这段云端对话和全部轮次会从数据库永久删除，无法恢复。":confirm.id ? "这段对话可从回收站恢复。" : "本机对话可在开始新的聊天前恢复；刷新页面后无法恢复。"}</p><div className="visitor-dialog-actions"><button type="button" ref={cancelButton} disabled={blocked} onClick={() => { setConfirm(null); window.requestAnimationFrame(() => deleteSource.current?.focus()); }}>取消</button><button type="button" disabled={blocked} onClick={remove}>{confirm.mode==="purge"?"确认永久删除":"确认删除"}</button></div></div>}
        {view==='history' ? <>
          {conversations.length > 0 && <ul>{conversations.map(item => <li key={item.id} className="guide-history-row"><button type="button" className="guide-history-open" disabled={blocked} aria-current={session.conversationId===item.id ? 'true' : undefined} onClick={() => select(item.id)}><span>{item.title || '未命名对话'}</span>{session.conversationId===item.id && <small>当前对话</small>}</button><button type="button" className="guide-history-action guide-history-delete" disabled={blocked} aria-label={'删除对话：'+(item.title || '未命名对话')} onClick={event => confirmDelete({id:item.id,title:item.title || '未命名对话'},event.currentTarget)}>删除</button></li>)}</ul>}
          {!session.conversationId && session.messages.length > 0 && <div className="guide-history-row"><span className="guide-history-local">当前本机对话</span><button type="button" className="guide-history-action guide-history-delete" disabled={blocked} onClick={event => confirmDelete({id:null,title:'当前本机对话'},event.currentTarget)}>删除本机对话</button></div>}
          {!conversations.length && !session.messages.length && <p>还没有历史对话，从一个感兴趣的问题开始吧。</p>}
        </> : <>
          {deleted.length > 0 && <ul>{deleted.filter(item => item && item.id).map(item => <li key={item.id} className="guide-history-row"><span className="guide-history-local">{item.title || "未命名对话"}</span><span className="guide-history-row-actions"><button type="button" className="guide-history-action" disabled={blocked} aria-label={"恢复对话："+(item.title || "未命名对话")} onClick={() => restore(item.id)}>恢复</button><button type="button" className="guide-history-action guide-history-delete" disabled={blocked} aria-label={"永久删除对话："+(item.title || "未命名对话")} onClick={event => confirmDelete({id:item.id,title:item.title || "未命名对话"},event.currentTarget,"purge")}>永久删除</button></span></li>)}</ul>}
          {session.deletedLocal && <div className="guide-history-row"><span className="guide-history-local">刚删除的本机对话</span><button type="button" className="guide-history-action" disabled={blocked} onClick={() => restore(null)}>恢复本机对话</button></div>}
          {!deleted.length && !session.deletedLocal && <p>回收站为空。</p>}
        </>}
      </section>
    </OverlayDialog>}
  </>;
}