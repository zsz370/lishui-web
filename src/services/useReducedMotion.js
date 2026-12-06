import { useEffect, useState, useSyncExternalStore } from 'react';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

// 窄屏使用低分辨率动图，减少首屏下载体积。
export function useCompactMotion() {
  return useSyncExternalStore(
    (listener) => { const query = window.matchMedia('(max-width: 767px)'); query.addEventListener('change', listener); return () => query.removeEventListener('change', listener); },
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false,
  );
}

export const shouldAnimatePortrait = (reduced, source) => Boolean(source && !reduced);
