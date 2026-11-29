export const ENTRANCE_DURATION = 500;
export const ENTRANCE_SCENE_INTERVAL = 5000;
export const ENTRANCE_SCENES = Object.freeze(['lakeside', 'wuxiang', 'bridge']);

// Only loaded photos participate in the background crossfade.
export function readyEntranceScenes(loaded, failed) {
  return ENTRANCE_SCENES.filter(id => !failed.includes(id)
    && loaded.includes(id));
}

export function nextEntranceScene(current, ready) {
  const index = ENTRANCE_SCENES.indexOf(current);
  for (let offset = 1; offset <= ENTRANCE_SCENES.length; offset++) {
    const candidate = ENTRANCE_SCENES[(index + offset) % ENTRANCE_SCENES.length];
    if (ready.includes(candidate)) return candidate;
  }
  return current;
}

export function shouldRotateEntrance({ open, leaving, visible, reduced, ready }) {
  return open && !leaving && visible && !reduced && ready.length > 1;
}
// Each new homepage document gets a cover; in-app route changes reuse the dismissed component.
export function shouldShowEntrance({ enabled = false, pathname = '/', search = '', hash = '', preview = false, replay = false } = {}) {
  if (!enabled || pathname !== '/') return false;
  if (preview) return replay;
  return !search && !hash;
}
