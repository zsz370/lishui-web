import { useState, useSyncExternalStore } from 'react';
import Photo from './Photo.jsx';
import { guideSpeechActivity } from '../services/guideSpeechActivity.js';
import { guideAnimationSource } from '../services/guideAnimation.js';
import { shouldAnimatePortrait, useCompactMotion, useReducedMotion } from '../services/useReducedMotion.js';
import { useGuideMotionPaused } from '../services/guideMotionPreference.js';

export default function GuideMedia({ persona, state = 'idle', poster, alt }) {
  const reduced = useReducedMotion();
  const paused = useGuideMotionPaused();
  const compact = useCompactMotion();
  const speaking = useSyncExternalStore(guideSpeechActivity.subscribe, guideSpeechActivity.getSnapshot, () => false);
  const [failedSources, setFailedSources] = useState([]);
  const candidate = guideAnimationSource(persona, speaking || state === 'speaking', compact);
  const source = shouldAnimatePortrait(reduced, !paused) ? candidate : undefined;
  const still = poster || persona.motionPoster || persona.portrait;
  const fail = () => setFailedSources((current) => current.includes(source) ? current : [...current, source]);
  return <span className={`guide-media${persona.transparent ? ' guide-media--transparent' : ''}`}>
    {source && !failedSources.includes(source)
      ? <img className="guide-motion-image" src={source} width={compact ? 182 : 274} height={compact ? 480 : 720}
          alt={alt ?? `${persona.name}的动态数字人形象`} draggable={false} decoding="async"
          onError={fail} />
      : <Photo src={still} fallbackSrc={persona.transparent ? undefined : persona.portrait} alt={alt ?? `${persona.name}的全身数字人形象`} fallback="人物形象暂时无法加载" eager />}
  </span>;
}
