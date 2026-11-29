import { useState } from 'react';
import { accountAvatars, getAccountAvatar } from '../data/accountAvatars.js';
import './AccountAvatar.css';

export default function AccountAvatar({ user, avatarId = user?.avatarId, size = 52 }) {
  const avatar = getAccountAvatar(avatarId), [failed, setFailed] = useState(null);
  const initial = Array.from(String(user?.username || '旅').trim())[0] || '旅';
  return <span className="account-avatar" style={{width:size,height:size,fontSize:Math.max(12,size*.38)}} aria-hidden="true">
    {avatar.src && failed !== avatar.src ? <img src={avatar.src} alt="" onError={() => setFailed(avatar.src)} width={size} height={size} /> : <span>{initial.toUpperCase()}</span>}
  </span>;
}
export function AvatarPicker({ value, onChange, username, disabled }) {
  return <fieldset className="account-avatar-picker" disabled={disabled}><legend>选择头像</legend><div>{accountAvatars.map(avatar =>
    <button type="button" key={avatar.id} aria-pressed={value===avatar.id} onClick={() => onChange(avatar.id)}><AccountAvatar user={{username}} avatarId={avatar.id} /><span>{avatar.label}</span></button>
  )}</div></fieldset>;
}
