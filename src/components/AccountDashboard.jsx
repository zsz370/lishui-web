import { Link } from 'react-router-dom';
import { MapTrifold } from '@phosphor-icons/react';
import AccountAvatar from './AccountAvatar.jsx';
import './Account.css';

export default function AccountDashboard({ user, cards, trash, busy, listLoading, listError, onLogout, onToggleTrash, onRefresh, onOpenCard, onMoveCard, onPurgeCard, onEditAvatar, onEditPassword }) {
  return <>
    <header className="account-heading"><h1>我的账号</h1><p>把喜欢的地方和安排好的行程留在这里。</p></header>
    <section className="account-profile" aria-label="登录信息">
      <div className="account-identity"><AccountAvatar user={user} /><div><span>当前账号</span><strong>{user.username || user.email}</strong></div></div>
      <div className="account-profile-actions"><button className="account-text-action" type="button" disabled={busy} onClick={onEditAvatar} aria-haspopup="dialog">更换头像</button><button className="account-text-action" type="button" disabled={busy} onClick={onEditPassword} aria-haspopup="dialog">修改密码</button><button className="account-text-action" type="button" disabled={busy} onClick={onLogout}>退出登录</button></div>
    </section>
    <section className="account-library" aria-labelledby="account-cards-heading" aria-busy={listLoading}>
      <header className="account-library-heading">
        <div><h2 id="account-cards-heading">{trash ? '行程回收站' : '已保存的行程卡'}</h2><p>{trash ? '移入回收站的卡片可以恢复。' : '选一张卡片，接着编辑你的旅程。'}</p></div>
        <div className="account-library-actions">
          <button type="button" className="account-text-action" disabled={busy} onClick={onToggleTrash}>{trash ? '返回行程卡' : '查看回收站'}</button>
          <button type="button" className="account-text-action" disabled={listLoading || busy} onClick={onRefresh}>刷新列表</button>
        </div>
      </header>
      {listLoading && <p className="account-list-status" role="status">正在读取行程卡…</p>}
      {listError && <div className="account-list-status" role="status"><p>{listError}</p><button type="button" className="account-text-action" disabled={busy} onClick={onRefresh}>重试读取</button></div>}
      <div className="account-cards">{cards.map(card => <article key={card.id}>
        <h3>{card.title}</h3>
        <p className="account-card-date">更新于 {new Date(card.updated_at).toLocaleString('zh-CN', { timeZone:'Asia/Shanghai' })}</p>
        <div>{!trash && <button type="button" className="experience-button" disabled={busy || listLoading} onClick={() => onOpenCard(card)}>载入编辑</button>}<button type="button" className="account-text-action" disabled={busy || listLoading} onClick={() => onMoveCard(card)}>{trash ? "恢复卡片" : "移到回收站"}</button>{trash && <button type="button" className="account-text-action account-danger-action" disabled={busy || listLoading} onClick={() => onPurgeCard(card)}>永久删除</button>}</div>
      </article>)}</div>
      {!listLoading && !cards.length && !listError && <div className="account-empty">
        <MapTrifold size={42} weight="light" aria-hidden="true" />
        <h3>{trash ? '回收站是空的' : '还没有保存的行程卡'}</h3>
        <p>{trash ? '正常保存的卡片仍在行程列表里。' : '先选好想去的地方，再到行程页把这次安排保存到账号。'}</p>
        {trash ? <button className="account-text-action" type="button" onClick={onToggleTrash} disabled={busy}>返回行程卡</button> : <Link className="experience-button" to="/itinerary">去整理行程</Link>}
      </div>}
      {(cards.length > 0 || listError) && <Link className="account-text-action account-continue" to="/itinerary">去整理行程</Link>}
      {cards.length > 0 && !trash && <p className="account-library-note">载入卡片会替换本机当前草稿；出发前可在行程页重新查天气、住宿与路线。</p>}
    </section>
  </>;
}