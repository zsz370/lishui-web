import { AppError, requireValue, textField } from './core.mjs';

export const SPEECH_MODEL = 'FunAudioLLM/CosyVoice2-0.5B';
export const SPEECH_VOICE = `${SPEECH_MODEL}:anna`;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export function speechConfig(env = process.env) {
  const integer = (name, fallback, min, max) => {
    const value = Number(env[name] || fallback);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${name}`);
    return value;
  };
  if (env.SPEECH_ENABLED && !['true', 'false'].includes(env.SPEECH_ENABLED)) throw new Error('Invalid SPEECH_ENABLED');
  return {
    key: env.SPEECH_ENABLED === 'false' ? undefined : env.SPEECH_API_KEY || env.LLM_API_KEY,
    timeoutMs: integer('SPEECH_TIMEOUT_MS', 30000, 1000, 60000),
    maxInflight: integer('SPEECH_MAX_INFLIGHT', 2, 1, 4),
    dailyBytes: integer('SPEECH_DAILY_BYTE_LIMIT', 600000, 1000, 10000000),
  };
}

export function validateSpeech(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => key !== 'text')) throw new AppError('INVALID_INPUT', '朗读请求格式不正确');
  const text = textField(input.text, '朗读文本', 600);
  if (!text.isWellFormed() || Buffer.byteLength(text, 'utf8') > 1800 || /<\|[^>]*\|>|\[(?:laughter|breath|S\d+)\]/i.test(text) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(text)) throw new AppError('INVALID_INPUT', '朗读文本包含不支持的内容');
  return text;
}

export function createSpeech(config = speechConfig(), { fetcher = fetch, day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) } = {}) {
  let inflight = 0, usageDay = day(), usedBytes = 0;
  return {
    status: () => ({ configured: !!config.key, voice: 'anna' }),
    async synthesize(input, { signal } = {}) {
      const text = validateSpeech(input);
      requireValue(config.key, '语音');
      signal?.throwIfAborted();
      if (inflight >= config.maxInflight) throw new AppError('RATE_LIMITED', '语音正在忙，请稍后重试。', 429);
      const currentDay = day();
      if (usageDay !== currentDay) { usageDay = currentDay; usedBytes = 0; }
      const bytes = Buffer.byteLength(text);
      if (usedBytes + bytes > config.dailyBytes) throw new AppError('SPEECH_QUOTA', '今天的语音使用较多，请继续阅读文字。', 429);
      usedBytes += bytes; inflight++;
      try {
        const runtimeSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(config.timeoutMs)]) : AbortSignal.timeout(config.timeoutMs);
        const response = await fetcher('https://api.siliconflow.cn/v1/audio/speech', {
          method: 'POST', redirect: 'error', signal: runtimeSignal,
          headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: SPEECH_MODEL, voice: SPEECH_VOICE, input: text, response_format: 'mp3', sample_rate: 44100, speed: 1, gain: 0 }),
        });
        if (!response.ok) { await response.body?.cancel(); throw new AppError('UPSTREAM_FAILED', '语音暂时没有连上，请重试或继续阅读文字。', 502); }
        const length = Number(response.headers.get('content-length'));
        if (length > MAX_AUDIO_BYTES || !response.body) { await response.body?.cancel(); throw new AppError('UPSTREAM_FAILED', '语音没有返回可播放的音频。', 502); }
        const reader = response.body.getReader(), chunks = []; let size = 0;
        try {
          while (true) {
            runtimeSignal.throwIfAborted();
            const { done, value } = await reader.read();
            if (done) break;
            size += value.length;
            if (size > MAX_AUDIO_BYTES) throw new AppError('UPSTREAM_FAILED', '语音没有返回可播放的音频。', 502);
            chunks.push(Buffer.from(value));
          }
        } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        runtimeSignal.throwIfAborted();
        const audio = Buffer.concat(chunks);
        const mp3 = audio.subarray(0, 3).toString() === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0);
        if (!mp3 || audio.length < 1024) throw new AppError('UPSTREAM_FAILED', '语音没有返回可播放的音频。', 502);
        return audio;
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof AppError) throw error;
        throw new AppError('UPSTREAM_FAILED', '语音暂时没有连上，请重试或继续阅读文字。', 502);
      } finally { inflight--; }
    },
  };
}
