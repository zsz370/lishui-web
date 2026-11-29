import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDesignReview } from '../data/designReview.jsx';
import { responsiveHero } from '../data/responsiveMedia.js';
import RegistrationLinks from '../components/RegistrationLinks.jsx';
import { shouldShowEntrance, ENTRANCE_DURATION } from './introPolicy.js';
import { ENTRANCE_SCENES, ENTRANCE_SCENE_INTERVAL, readyEntranceScenes, nextEntranceScene, shouldRotateEntrance } from './introPolicy.js';
import './EntranceCover.css';

export default function EntranceCover({ preview = false, enabled = true, simulatePhotoFailure = false }) {
  const { setEntryActive } = useDesignReview();
  const [open, setOpen] = useState(() => shouldShowEntrance({
    enabled,
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    preview,
    replay: preview,
  }));
  const [leaving, setLeaving] = useState(false);
  const [scene, setScene] = useState('lakeside');
  const [loaded, setLoaded] = useState([]);
  const [failed, setFailed] = useState([]);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ready = useMemo(() => readyEntranceScenes(loaded, failed), [loaded, failed]);
  const dialog = useRef(null);
  const timer = useRef(null);
  const finishing = useRef(false);
  const enter = useRef(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const element = dialog.current;
    if (typeof element.showModal !== 'function') {
      setOpen(false);
      return undefined;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setEntryActive(true);
    if (!element.open) element.showModal();
    enter.current?.focus();
    return () => {
      clearTimeout(timer.current);
      element.close();
      document.body.style.overflow = previous;
      setEntryActive(false);
    };
  }, [open, setEntryActive]);

  useEffect(() => {
    if (!open) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateVisibility = () => setVisible(!document.hidden);
    const updateMotion = () => setReduced(media.matches);
    document.addEventListener('visibilitychange', updateVisibility);
    media.addEventListener('change', updateMotion);
    updateVisibility();
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      media.removeEventListener('change', updateMotion);
    };
  }, [open]);

  useEffect(() => {
    if (!open || leaving) return undefined;
    if (ready.length && !ready.includes(scene)) {
      setScene(nextEntranceScene(scene, ready));
      return undefined;
    }
    if (!shouldRotateEntrance({ open, leaving, visible, reduced, ready })) return undefined;
    const rotation = setTimeout(() => setScene(current => nextEntranceScene(current, ready)), ENTRANCE_SCENE_INTERVAL);
    return () => clearTimeout(rotation);
  }, [open, leaving, scene, ready, visible, reduced]);

  function finish() {
    setOpen(false);
    requestAnimationFrame(() => {
      const title = document.getElementById('home-title');
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    });
  }

  function leave(animated) {
    if (finishing.current && animated) return;
    finishing.current = true;
    if (!animated || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      clearTimeout(timer.current);
      finish();
      return;
    }
    setLeaving(true);
    timer.current = setTimeout(finish, ENTRANCE_DURATION);
  }

  if (!open) return null;
  return <dialog ref={dialog} className={'entrance-dialog' + (leaving ? ' is-leaving' : '')}
    aria-labelledby="entrance-title" aria-modal="true"
    onCancel={event => { event.preventDefault(); leave(false); }}>
    <div className={'entrance-landscape' + (failed.length === ENTRANCE_SCENES.length ? ' is-photo-failed' : '')} aria-hidden="true">
      {ENTRANCE_SCENES.map(id => {
        const photo = simulatePhotoFailure ? { src: '/assets/entrance-preview-missing.webp' } : responsiveHero[id];
        return <img key={id} src={photo.src} srcSet={photo.srcSet} sizes="100vw" alt=""
          data-scene={id} className={scene === id && ready.includes(id) ? 'is-current' : ''}
          fetchpriority={id === 'lakeside' ? 'high' : 'auto'}
          onLoad={() => setLoaded(previous => previous.includes(id) ? previous : [...previous, id])}
          onError={() => setFailed(previous => previous.includes(id) ? previous : [...previous, id])} />;
      })}
    </div>
    <div className="entrance-content">
      <p>遇见美溧</p>
      <h1 id="entrance-title">山水之间<br />遇见美溧</h1>
      <span>在秦淮源头，寻一段山水与烟火</span>
      <button ref={enter} type="button" className="entrance-enter" onClick={() => leave(true)} disabled={leaving}>
        进入溧水
      </button>
    </div>
    <div className="entrance-bottom"><span>南京溧水文旅数字导游</span>
      <RegistrationLinks className="entrance-records" />
      <button type="button" onClick={() => leave(false)}>跳过开场</button>
    </div>
  </dialog>;
}
