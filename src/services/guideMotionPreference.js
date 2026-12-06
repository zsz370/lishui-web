// 动态形象开关：全局共享并写入本机，对话页与各页右下角向导保持一致。
import { useSyncExternalStore } from 'react';

const KEY = 'lishui-guide-motion-off';
function read() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }

let paused = read();
const listeners = new Set();
export const guideMotionPreference = {
  getSnapshot: () => paused,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  set(next) {
    const value = Boolean(next);
    if (value === paused) return;
    paused = value;
    try { if (value) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* 隐私模式下不落盘 */ }
    listeners.forEach(listener => listener());
  },
};

export function useGuideMotionPaused() {
  return useSyncExternalStore(guideMotionPreference.subscribe, guideMotionPreference.getSnapshot, () => false);
}
