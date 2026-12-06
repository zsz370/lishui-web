import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useItinerary } from '../data/store.jsx';
import { offlineDemo } from '../services/api.js';
import { useAccount } from '../data/account.jsx';
import { preloadPage } from '../services/pageModules.js';
import RegistrationLinks from './RegistrationLinks.jsx';
import AccountAvatar from './AccountAvatar.jsx';
import GuideDock from './GuideDock.jsx';
import { enhanceReveals } from './revealEnhancer.js';
const EntranceCover = lazy(() => import('../design/EntranceCover.jsx'));

const nav = [
  { to: '/', label: '首页', end: true },
  { to: '/nodes', label: '发现溧水' },
  { to: '/atlas', label: '风物图鉴' },
  { to: '/itinerary', label: '我的行程' },
  { to: '/guide', label: '问淮源姐' },
];

export default function Layout({ children }) {
  const { user } = useAccount();
  const { items } = useItinerary();
  const { pathname, hash, search } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const entrancePreview = import.meta.env.DEV && pathname === '/' && new URLSearchParams(search).get('entrancePreview') === '1';
  const previousPath = useRef(pathname);
  useEffect(() => {
    const warm = () => nav.forEach(item => preloadPage(item.to));
    const idle = window.requestIdleCallback?.(warm, { timeout: 2500 });
    const timer = idle === undefined ? window.setTimeout(warm, 1200) : undefined;
    return () => { if (idle !== undefined) window.cancelIdleCallback(idle); if (timer !== undefined) window.clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (previousPath.current === pathname) return undefined;
    previousPath.current = pathname;
    setMenuOpen(false);
    const main = document.getElementById('main-content');
    const focus = () => {
      const target = hash ? document.getElementById(hash.slice(1)) : [...(main?.querySelectorAll('h1') || [])].find(element => element.getClientRects().length > 0);
      if (!target) return false;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      if (hash) target.scrollIntoView({ block: 'start' });
      return true;
    };
    if (focus() || !main) return undefined;
    const observer = new MutationObserver(() => { if (focus()) observer.disconnect(); });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname, hash]);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      if (target) target.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0, behavior: 'instant' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, hash]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [menuOpen]);
  useEffect(() => {
    const main = document.getElementById('main-content');
    if (!main) return undefined;
    let timer = 0;
    const run = () => { timer = 0; enhanceReveals(main); };
    const schedule = () => { if (!timer) timer = window.setTimeout(run, 140); };
    run();
    const observer = new MutationObserver(schedule);
    observer.observe(main, { childList: true, subtree: true });
    return () => { observer.disconnect(); if (timer) window.clearTimeout(timer); };
  }, [pathname]);
  useEffect(() => {
    const nodes = [...document.querySelectorAll('[data-parallax]')];
    if (!nodes.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const middle = window.innerHeight / 2;
      for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        const speed = Number(node.dataset.parallax) || 0.15;
        node.style.setProperty('--parallax-y', `${((rect.top + rect.height / 2 - middle) * speed).toFixed(1)}px`);
      }
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);
  const toTop = event => { if (new URL(event.currentTarget.href).pathname === pathname) window.scrollTo({ top: 0, behavior: 'instant' }); };
  const count = items.length > 0 ? <span className="nav-count">{items.length}</span> : null;
  return (
    <div className="app-shell">
      <a className="skip-to-content" href="#main-content">跳到正文</a>
      <header className="app-header"><div className="app-header-inner">
        <Link to="/" className="app-brand" onClick={toTop} aria-label="遇见美溧 首页">
          <svg className="app-brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="20" r="18.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 24C13 24 13 14 19 14S25 26 32 26" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="19" cy="14" r="2.2" fill="currentColor" />
          </svg>
          <span className="app-brand-text"><strong>遇见美溧</strong><small>秦淮源头</small></span>
        </Link>
        <nav className="desktop-nav" aria-label="主要导航">{nav.map((item) => <NavLink key={item.to} to={item.to} end={item.end} onClick={toTop} onPointerDown={() => preloadPage(item.to)} onPointerEnter={() => preloadPage(item.to)} onFocus={() => preloadPage(item.to)} className={({ isActive }) => isActive ? 'is-active' : ''}>{item.label}{item.to === '/itinerary' && count}</NavLink>)}<NavLink to="/login" onClick={toTop} className={({ isActive }) => isActive ? 'is-active' : ''}>{user ? '我的账号' : '登录'}</NavLink></nav>
        <button type="button" className="mobile-menu-button" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen(open => !open)}>{menuOpen ? '收起' : '菜单'}</button>
      </div></header>
      <nav className="mobile-menu" id="mobile-menu" aria-label="手机导航" hidden={!menuOpen}>{nav.map((item) => <NavLink key={item.to} to={item.to} end={item.end} onClick={toTop}>{item.label}{item.to === '/itinerary' && count}</NavLink>)}<NavLink to="/login" onClick={toTop}>{user ? '我的账号' : '登录'}</NavLink></nav>
      <main className="app-main" id="main-content" tabIndex={-1}>{offlineDemo && <aside className="offline-demo-notice" aria-label="离线演示说明"><strong>离线演示版</strong><p>可浏览资料、已审固定问答、文化小任务与行程编辑/导出。实时天气、地图、住宿和开放问答未连接；外部出处及导航需要联网打开。</p></aside>}{children}</main>
      <footer className="app-footer"><div className="app-footer-inner"><div><p>愿这一程有山水，也有烟火。</p><span>南京溧水文旅数字导游</span><RegistrationLinks /></div><nav aria-label="页脚导航"><Link to="/atlas">风物图鉴</Link><Link to="/services">出行服务</Link><Link to="/about">关于与隐私</Link><Link to="/login">{user ? '我的账号' : '用户登录'}</Link></nav></div></footer>
      <GuideDock />
      <Suspense fallback={null}><EntranceCover key={entrancePreview ? search : 'entrance'} preview={entrancePreview} /></Suspense>
    </div>
  );
}
