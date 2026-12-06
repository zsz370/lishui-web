import { useEffect, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { X } from '@phosphor-icons/react';
import ChatPanel from '../components/ChatPanel.jsx';
import { useGuideSession } from '../data/guideSessionContext.js';
import { getNode } from '../data/nodes.js';
import { getTravelService } from '../data/travelServices.js';
import { responsivePhotos } from '../data/responsiveMedia.js';
import '../components/ChatUsability.css';
import './Guide.css';

const HERO = '/nodes/n_fjb.jpg';
const hero = responsivePhotos[HERO];

export default function Guide() {
  const session = useGuideSession(), [params, setParams] = useSearchParams(), location = useLocation(), handled = useRef(new Set());
  const node = getNode(params.get('node')), service = getTravelService(params.get('service'));
  useEffect(() => {
    if (session.initializing) return;
    const scope = { nodeId: node?.id, serviceId: service?.id, preferences: { ...session.scope.preferences, ...location.state?.preferences } };
    session.setScope(scope);
    const q = params.get('q');
    const timer = q ? window.setTimeout(() => {
      if (handled.current.has(location.key)) return;
      handled.current.add(location.key);
      session.cancel();
      session.send(q, scope);
      const next = new URLSearchParams(params);
      next.delete('q');
      setParams(next, { replace: true });
    }, 0) : null;
    return () => window.clearTimeout(timer);
  }, [location.key, session.initializing]);
  const currentNode = getNode(session.scope.nodeId);
  return <div className="guide-page">
    <section className="section page-hero">
      <img className="section-bg" src={hero?.src || HERO} srcSet={hero?.srcSet} sizes={hero?.srcSet ? '100vw' : undefined} alt="" fetchpriority="high" />
      <div className="section-inner">
        <header className="guide-page-head">
          <div>
            <h1>这一程，和淮源姐聊聊。</h1>
            <p className="lead">一个向导，陪你认识溧水，也把吃住行安排妥当。</p>
          </div>
          <nav className="guide-page-tools" aria-label="随手工具">
            <Link className="text-link" to="/atlas">翻图鉴</Link>
            <Link className="text-link" to="/itinerary">看行程</Link>
            <Link className="text-link" to="/services?service=weather">查天气</Link>
          </nav>
        </header>
      </div>
    </section>
    <div className="guide-page-body">
      {currentNode && <div className="guide-context">正在了解：{currentNode.name}<button type="button" aria-label="移除当前地点上下文" onClick={() => { session.setScope({ ...session.scope, nodeId: undefined }); const next = new URLSearchParams(params); next.delete('node'); setParams(next, { replace: true }); }}><X size={16} aria-hidden="true" /></button></div>}
      {session.saveNotice && <p className="guide-context" role="status">{session.saveNotice}{session.retry?.conversationId && !session.pending && <button type="button" onClick={session.recover}>恢复查询结果</button>}</p>}
      <ChatPanel />
    </div>
  </div>;
}
