import { useState, useSyncExternalStore } from 'react';
import Photo from './Photo.jsx';
import { guideSpeechActivity } from '../services/guideSpeechActivity.js';
import { guideAnimationSource } from '../services/guideAnimation.js';
import { shouldAnimatePortrait, useReducedMotion } from '../services/useReducedMotion.js';

export default function GuideMedia({ persona, state = 'idle', animate = true }) {
  const reduced = useReducedMotion();
  const speaking = useSyncExternalStore(guideSpeechActivity.subscribe, guideSpeechActivity.getSnapshot, () => false);
  const [failedSources, setFailedSources] = useState([]);
  const candidate = guideAnimationSource(persona, speaking || state === 'speaking');
  const source = shouldAnimatePortrait(reduced, animate) ? candidate : undefined;
  const poster = persona.motionPoster || persona.portrait;
  const fail = () => setFailedSources((current) => current.includes(source) ? current : [...current, source]);
  return <span className={`guide-media${persona.transparent ? ' guide-media--transparent' : ''}`}>
    {source && !failedSources.includes(source)
      ? <img className="guide-motion-image" src={source} width="320" height="480"
          alt={`${persona.name}的动态数字人形象`} draggable={false} decoding="async"
          onError={fail} />
      : <Photo src={poster} fallbackSrc={persona.transparent ? undefined : persona.portrait} alt={`${persona.name}的全身数字人形象`} fallback="人物形象暂时无法加载" eager />}
  </span>;
}
