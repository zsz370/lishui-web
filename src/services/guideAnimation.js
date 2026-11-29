// These transparent animations are transcoded from the original audited avatar videos.
// An image avoids native video overlays and device-specific WebM alpha decoding.
export function guideAnimationSource(persona, speaking = false) {
  const original = persona?.portraitMotion?.[speaking ? 'speaking' : 'idle'];
  return original?.endsWith('.webm') ? original.slice(0, -5) + '.webp' : undefined;
}
