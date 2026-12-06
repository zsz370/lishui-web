import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAccount } from '../data/account.jsx';
import { useItinerary } from '../data/store.jsx';
import '../components/Account.css';
import AccountDashboard from '../components/AccountDashboard.jsx';
import { createLatestRequest } from '../services/latestRequest.js';
import { passwordPattern, passwordHint, validUsername } from '../services/accountCredentials.js';
import { AvatarPicker } from '../components/AccountAvatar.jsx';
import OverlayDialog from '../components/OverlayDialog.jsx';

export default function Account(){
  const account=useAccount(),{loadAccountCard}=useItinerary(),navigate=useNavigate(),[params]=useSearchParams();
  const [mode,setMode]=useState('login'),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[cards,setCards]=useState([]),[trash,setTrash]=useState(false),[listError,setListError]=useState('');
  const listing=useRef(createLatestRequest()),[listLoading,setListLoading]=useState(false);
  const legacyLogin=mode==='login'&&username.includes('@');
  const [avatarId,setAvatarId]=useState('initials'),[editingAvatar,setEditingAvatar]=useState(false),[avatarNotice,setAvatarNotice]=useState('');
  const [editingPassword,setEditingPassword]=useState(false),[newPassword,setNewPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[passwordNotice,setPasswordNotice]=useState('');
  useEffect(()=>{setEditingAvatar(false);setAvatarId(account.user?.avatarId||'initials');},[account.user?.id]);
  const loadCards=async()=>{const ticket=listing.current.begin();setListError('');setListLoading(true);try{const result=await account.request('cards'+(trash?'?trash=true':''),{signal:ticket.controller.signal});if(listing.current.current(ticket))setCards(result.cards||[]);}catch(error){if(listing.current.current(ticket))setListError(error.message);}finally{if(listing.current.current(ticket))setListLoading(false);}};
  useEffect(()=>{if(/access_token=|refresh_token=/.test(window.location.hash)){window.history.replaceState(null,'',window.location.pathname+window.location.search);setNotice('请用用户名和密码登录。');}},[]);
  useEffect(()=>{listing.current.cancel();setCards([]);setListError('');setListLoading(false);if(account.user)loadCards();return()=>listing.current.cancel();},[account.user?.id,trash]);
  const authenticate=async event=>{event.preventDefault();if(busy)return;if(mode==='signup'&&(!validUsername(username)||!passwordPattern.test(password))){setNotice(!validUsername(username)?'用户名请使用3–24位中文、字母、数字、下划线或短横线。':passwordHint);return;}if(mode==='signup'&&password!==confirm){setNotice('两次密码不一致，请重新确认。');return;}setBusy(true);setNotice('');try{await account.authenticate(mode,username,password,avatarId);setPassword('');setConfirm('');if(params.get('next')==='itinerary')navigate('/itinerary');}catch(error){setNotice(error.message);}finally{setBusy(false);}};
  const saveAvatar=async()=>{if(busy)return;setBusy(true);setAvatarNotice('');try{await account.updateAvatar(avatarId);setEditingAvatar(false);setNotice('头像已保存。');}catch(error){setAvatarNotice(error.message);}finally{setBusy(false);}};
  const openCard=async card=>{if(busy)return;setBusy(true);setNotice('');try{const result=await account.request('cards/'+card.id);loadAccountCard(result.card);navigate('/itinerary');}catch(error){setNotice(error.message);}finally{setBusy(false);}};
  const moveCard=async card=>{if(busy)return;setBusy(true);setNotice('');try{await account.request('cards/'+card.id+'/'+(trash?'restore':'trash'),{body:{revision:card.updated_at}});setNotice(trash?'已恢复行程卡。':'已移到回收站，可以恢复。');await loadCards();}catch(error){setNotice(error.message);}finally{setBusy(false);}};
  const purgeCard=async card=>{if(busy||!window.confirm('永久删除「'+card.title+'」？此操作无法恢复。'))return;setBusy(true);setNotice('');try{await account.request('cards/'+card.id+'/purge',{body:{revision:card.updated_at}});setNotice('行程卡已永久删除。');await loadCards();}catch(error){setNotice(error.message);}finally{setBusy(false);}};
  const changePassword=async event=>{event.preventDefault();if(busy)return;if(!passwordPattern.test(newPassword)){setPasswordNotice(passwordHint);return;}if(newPassword!==confirmPassword){setPasswordNotice('两次输入的新密码不一致。');return;}setBusy(true);setPasswordNotice('');try{await account.request('password',{body:{password:newPassword}});setEditingPassword(false);setNewPassword('');setConfirmPassword('');setNotice('密码已修改，请记住新密码。');}catch(error){setPasswordNotice(error.message);}finally{setBusy(false);}};  const logout=async()=>{if(busy)return;setBusy(true);try{const result=await account.logout();setNotice(result.revoked?'已退出登录，账号里的行程卡仍然保留。':'已退出当前浏览器，远端会话撤销暂未得到确认。');}catch(error){setNotice(error.message);}finally{setBusy(false);}};
  return <div className="account">
    {!account.user&&<section className="section page-hero">
      <img className="section-bg" src="/assets/catalog/street-hello-city.jpg" alt="" fetchpriority="high" />
      <div className="section-inner">
        <div className="section-head">
          <p className="eyebrow">遇见美溧</p>
          <h1>登录遇见美溧</h1>
          <p className="lead">把喜欢的风景、安排好的行程和与淮源姐的对话留在同一个账号里。</p>
        </div>
      </div>
    </section>}
    <section className="section">
      <div className="section-inner">
        {account.status==='loading'&&<p className="account-notice" role="status">正在确认登录状态…</p>}
        {account.error&&<div className="account-notice" role="status"><p>{account.error}</p><button className="text-link" type="button" onClick={()=>account.refresh().catch(()=>{})}>重试连接</button></div>}
        {account.status==='ready'&&!account.configured&&<p className="account-notice" role="status">账号服务正在准备中。可以先在本机编辑行程，复制文字或导出行程卡。</p>}
        {!account.user&&<div className="account-auth-layout">
          <aside className="account-auth-visual" aria-label="遇见美溧账号说明">
            <ul className="account-auth-points"><li>行程卡保存后可在其他设备载入</li><li>登录对话自动保存，可从回收站恢复或永久删除</li><li>支持修改密码，登录状态到期后重新登录</li></ul>
          </aside>
          <section className="account-auth-card" aria-label="登录或注册表单">
            <div className="account-tabs" role="group" aria-label="选择登录或注册"><button type="button" aria-pressed={mode==='login'} onClick={()=>{setMode('login');setNotice('');}}>登录</button><button type="button" aria-pressed={mode==='signup'} onClick={()=>{setMode('signup');setNotice('');}}>注册账号</button></div>
            <form className="account-form" onSubmit={authenticate}>
              <div className="field"><label htmlFor="account-username">用户名</label><input id="account-username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} maxLength={mode==='signup'?24:254} minLength={3} required onChange={event=>setUsername(event.target.value)}/></div>
              <div className="field"><label htmlFor="account-password">密码</label><input id="account-password" type="password" autoComplete={mode==='signup'?'new-password':'current-password'} value={password} minLength={8} maxLength={legacyLogin?128:15} pattern={legacyLogin?undefined:'(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])[^\\s]{8,15}'} title={legacyLogin?undefined:passwordHint} aria-describedby={mode==='signup'?'password-rule':undefined} required onChange={event=>setPassword(event.target.value)}/>{mode==='signup'&&<small id="password-rule">{passwordHint}</small>}</div>
              {mode==='signup'&&<div className="field"><label htmlFor="account-confirm">再次输入密码</label><input id="account-confirm" type="password" autoComplete="new-password" value={confirm} minLength={8} maxLength={15} required onChange={event=>setConfirm(event.target.value)}/></div>}
              {mode==='signup'&&<AvatarPicker value={avatarId} onChange={setAvatarId} username={username} disabled={busy}/>}
              <button className="ink-button" type="submit" disabled={busy||!account.configured||account.status!=='ready'}>{busy?'正在处理…':mode==='signup'?'注册账号':'登录'}</button>
            </form>
          </section>
        </div>}
        {notice&&<p className="account-notice" role="status">{notice}</p>}
        {account.user&&<AccountDashboard user={account.user} cards={cards} trash={trash} busy={busy} listLoading={listLoading} listError={listError}
          onEditAvatar={()=>{setAvatarId(account.user.avatarId||'initials');setAvatarNotice('');setEditingAvatar(true);}}
          onLogout={logout} onRefresh={loadCards} onOpenCard={openCard} onMoveCard={moveCard} onPurgeCard={purgeCard} onEditPassword={()=>setEditingPassword(true)}
          onToggleTrash={()=>{listing.current.cancel();setCards([]);setTrash(value=>!value);}}/>}
      </div>
    </section>
    {account.user&&editingAvatar&&<OverlayDialog title="更换头像" onClose={()=>setEditingAvatar(false)}><AvatarPicker value={avatarId} onChange={setAvatarId} username={account.user.username} disabled={busy}/>{avatarNotice&&<p role="status">{avatarNotice}</p>}<div className="visitor-dialog-actions"><button type="button" disabled={busy} onClick={saveAvatar}>{busy?'正在保存…':'保存头像'}</button><button type="button" onClick={()=>setEditingAvatar(false)}>取消</button></div></OverlayDialog>}
    {account.user&&editingPassword&&<OverlayDialog title="修改密码" onClose={()=>setEditingPassword(false)}><form className="account-form" onSubmit={changePassword}><div className="field"><label htmlFor="account-new-password">新密码</label><input id="account-new-password" type="password" autoComplete="new-password" value={newPassword} minLength={8} maxLength={15} title={passwordHint} required onChange={event=>setNewPassword(event.target.value)} aria-describedby="account-password-rule"/><small id="account-password-rule">{passwordHint}</small></div><div className="field"><label htmlFor="account-confirm-password">再次输入新密码</label><input id="account-confirm-password" type="password" autoComplete="new-password" value={confirmPassword} minLength={8} maxLength={15} required onChange={event=>setConfirmPassword(event.target.value)}/></div>{passwordNotice&&<p role="status">{passwordNotice}</p>}<div className="visitor-dialog-actions"><button type="submit" disabled={busy}>{busy?"正在保存…":"保存新密码"}</button><button type="button" disabled={busy} onClick={()=>setEditingPassword(false)}>取消</button></div></form></OverlayDialog>}
  </div>;
}
