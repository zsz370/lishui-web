// 透明动图直接使用 animated WebP：避免原生视频叠加层与各设备 WebM alpha 解码差异。
// compact 为窄屏版本，同一循环节奏、分辨率更低。
export function guideAnimationSource(persona, speaking = false, compact = false) {
  const set = compact ? persona?.portraitMotionCompact : persona?.portraitMotion;
  return set?.[speaking ? 'speaking' : 'idle'];
}
