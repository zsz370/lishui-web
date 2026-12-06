// 一次性答复的流式补齐：只做切分与节奏，不改写内容。
// 事件类型用 chunk 而不是 delta：delta 只表示模型或行程链路的真实增量，这里不冒充。
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// 逐字累积，遇到句末标点或达到长度上限就切出一块；任何字符都不会丢。
export function answerChunks(content, maxLength = 48) {
  const text = String(content || '');
  if (!text) return [];
  const chunks = [];
  let current = '';
  for (const char of text) {
    current += char;
    if (/[。！？；\n]/.test(char) || current.length >= maxLength) { chunks.push(current); current = ''; }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function streamAnswer(content, { emit, signal, chunkMs = 28, maxTotalMs = 1200 } = {}) {
  const chunks = answerChunks(content);
  if (!chunks.length) return 0;
  const delay = Math.max(8, Math.min(chunkMs, Math.floor(maxTotalMs / chunks.length)));
  for (const chunk of chunks) {
    if (signal?.aborted) break;
    emit({ taskId: 'conversation', type: 'chunk', delta: chunk });
    await sleep(delay);
  }
  return chunks.length;
}
