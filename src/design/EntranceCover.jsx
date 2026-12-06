import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDesignReview } from '../data/designReview.jsx';
import { responsiveHero } from '../data/responsiveMedia.js';
import RegistrationLinks from '../components/RegistrationLinks.jsx';
import { shouldShowEntrance, ENTRANCE_DURATION } from './introPolicy.js';
import { RevealLines } from '../components/Reveal.jsx';
import './EntranceCover.css';

// 进入页：一幅全出血图 + 一行字 + 一个入口，不轮播、不叠信息条。
export default function EntranceCover({ preview = false, enabled = true }) {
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

  useEffect(() => () => clearTimeout(timer.current), []);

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
  const photo = responsiveHero.lakeside;
  return <dialog ref={dialog} className={'entrance-dialog' + (leaving ? ' is-leaving' : '')}
    aria-labelledby="entrance-title" aria-modal="true"
    onCancel={event => { event.preventDefault(); leave(false); }}>
    <img className="entrance-photo" src={photo.src} srcSet={photo.srcSet} sizes="100vw" alt="" fetchpriority="high" />
    <div className="entrance-content">
      <RevealLines as="h1" id="entrance-title" lines={['山水之间', '遇见美溧']} />
      <p>在秦淮源头，寻一段山水与烟火</p>
      <button ref={enter} type="button" className="enter-button" onClick={() => leave(true)} disabled={leaving}>进入溧水</button>
    </div>
    <RegistrationLinks className="entrance-records" />
    <button type="button" className="entrance-skip" onClick={() => leave(false)}>跳过开场</button>
  </dialog>;
}
