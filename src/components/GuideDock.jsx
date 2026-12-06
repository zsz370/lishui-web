import { Link, useLocation } from 'react-router-dom';
import { host } from '../data/personas.js';

// 每页右下角的角色入口：无边框、无背景，只有角色与一句「问问淮源姐」。对话页本身不再重复。
export default function GuideDock() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/guide')) return null;
  return <aside className="guide-dock" aria-label="问问淮源姐">
    <Link className="guide-dock-link" to="/guide">问问淮源姐</Link>
    <figure className="guide-dock-figure">
      <img src={host.dock || host.motionPoster} alt="" width="320" height="542" loading="lazy" decoding="async" />
    </figure>
  </aside>;
}
