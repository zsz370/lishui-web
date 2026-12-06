// Formatting for audio only; the displayed, reviewed answer remains unchanged.
export function speechText(value) {
  return String(value || '')
    .replace(/[ \t]*\[(?:K|W)\d+\]/g, '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s<>，。；！？”）]+/g, '')
    .replace(/<\|[^>]*\|>|\[(?:laughter|breath|S\d+)\]/gi, '')
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|[-*+][ \t]+)/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim();
}

export function splitNaturalSpeech(value, limit = 320) {
  if (!Number.isInteger(limit) || limit < 20 || limit > 600) throw new Error('Invalid speech chunk length');
  const characters = Array.from(speechText(value)), chunks = [];
  while (characters.length > (chunks.length ? limit : Math.min(limit, 160))) {
    const target = chunks.length ? limit : Math.min(limit, 160);
    let end = target;
    for (let index = target - 1; index >= Math.floor(target / 2); index--) {
      if (/[。！？；\n]/u.test(characters[index])) { end = index + 1; break; }
    }
    if (end === target) for (let index = target - 1; index >= Math.floor(target / 2); index--) {
      if (/[，,\s]/u.test(characters[index])) { end = index + 1; break; }
    }
    chunks.push(characters.splice(0, end).join(''));
  }
  if (characters.length) chunks.push(characters.join(''));
  return chunks;
}
