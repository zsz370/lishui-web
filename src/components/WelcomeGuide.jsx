import { memo, useEffect, useRef, useState } from 'react';
import GuideMedia from './GuideMedia.jsx';
import { createAnnaSpeech } from '../services/annaSpeech.js';
import { welcomeLines as lines, welcomeSpeech } from '../data/welcomeSpeech.js';
import { useAccount } from '../data/account.jsx';

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

// Isolate the looping guide media from the rest of the homepage.
export default memo(function WelcomeGuide({ host }) {
  const reduced = useReducedMotion();
  const { user } = useAccount();
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);
  const [welcoming, setWelcoming] = useState(false);
  const [speech, setSpeech] = useState({ status: 'idle', error: '' });
  const speechController = useRef(null);
  const speaking = speech.status === 'playing';
  const listening = ['starting', 'playing'].includes(speech.status);
  const cancelSpeech = () => speechController.current?.stop();

  useEffect(() => {
    const controller = createAnnaSpeech({ onState: state => {
      setSpeech(state);
      if (state.status === 'playing') setStep(state.segmentIndex);
      if (['completed', 'error', 'stopped'].includes(state.status)) setWelcoming(false);
    } });
    speechController.current = controller;
    return () => controller.dispose();
  }, []);
  useEffect(() => { cancelSpeech(); }, [user?.id]);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem('lishui-welcome-seen') === '1';
      sessionStorage.setItem('lishui-welcome-seen', '1');
    } catch { /* Storage can be unavailable in private browsing. */ }
    if (!seen && !reduced) {
      setWelcoming(true);
      setRun((value) => value + 1);
    }
  }, []);

  useEffect(() => {
    if (!welcoming || listening) return undefined;
    const timers = [
      window.setTimeout(() => setStep(1), 4500),
      window.setTimeout(() => setStep(2), 9000),
      window.setTimeout(() => setWelcoming(false), 14000),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [run, welcoming, listening]);

  const replay = () => {
    cancelSpeech();
    setSpeech(state => ({ ...state, error: '' }));
    setStep(0);
    setWelcoming(true);
    setRun((value) => value + 1);
  };

  const listen = () => {
    if (listening) {
      cancelSpeech();
      setWelcoming(false);
      return;
    }
    setStep(0);
    setWelcoming(true);
    speechController.current?.playSegments('welcome', welcomeSpeech);
  };

  return (
    <aside className="welcome-guide" aria-label="淮源姐欢迎导览">
      <div className="welcome-bubble">
        <div className="welcome-bubble-heading">
          <span className={`welcome-status-dot ${welcoming ? 'is-active' : ''}`} />
          <span>{host.name}<span className="welcome-role"> · 你的溧水导游</span></span>
          <span className="welcome-step">{String(step + 1).padStart(2, '0')} / 03</span>
        </div>
        <p aria-live="polite" aria-atomic="true">{lines[step]}</p>
      </div>
      <div className="welcome-stage">
        <GuideMedia persona={host} animate={!reduced} state={speaking ? 'speaking' : 'idle'} />
      </div>
      <div className="welcome-controls">
        <button className="welcome-listen" type="button" onClick={listen} aria-label={listening ? '停止介绍（淮源姐）' : '听欢迎介绍（淮源姐）'} aria-pressed={listening}>
          <span aria-hidden="true">{listening ? 'Ⅱ' : '▷'}</span>{listening ? '停止介绍' : '听欢迎介绍'}
        </button>
        <button type="button" onClick={replay}>重播字幕</button>
      </div>
      <div className="welcome-footnote" role="status">{speech.error || (speech.status === 'starting' ? '正在准备语音…' : '数字人形象与语音为 AI 生成 · 点击后播放语音')}</div>
    </aside>
  );
});
