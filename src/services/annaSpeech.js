import { guideSpeechActivity } from './guideSpeechActivity.js';
import { splitNaturalSpeech } from './speechText.js';

export function createSpeechCoordinator() {
  let active;
  return {
    claim(stop) { if (active && active !== stop) active(); active = stop; },
    release(stop) { if (active === stop) active = undefined; },
  };
}
const coordinator = createSpeechCoordinator();
const SILENCE = '/assets/guide/voice/silence.wav';

export function createAnnaSpeech({
  fetcher = globalThis.fetch, Audio = globalThis.Audio, objectURLs = globalThis.URL,
  onState = () => {}, schedule = setTimeout, unschedule = clearTimeout,
  activity = guideSpeechActivity, playback = coordinator,
} = {}) {
  const owner = Symbol('anna-speech');
  let generation = 0, disposed = false, audio, timer, pending, removeListeners = () => {}, clipIndex = -1;
  let state = { status: 'idle', messageId: null, fragment: '', voiceName: 'anna', error: '', segmentIndex: 0 };
  const urls = new Set();
  const clearTimer = () => { if (timer !== undefined) unschedule(timer); timer = undefined; };
  const publish = changes => {
    state = { ...state, ...changes };
    if (changes.status) activity.set(owner, changes.status === 'playing');
    if (!disposed) onState(state);
  };
  const releaseURL = url => { if (urls.delete(url)) objectURLs.revokeObjectURL(url); };
  const cancel = (notify = true) => {
    generation++; clipIndex = -1; pending?.abort(); pending = undefined; clearTimer(); removeListeners(); removeListeners = () => {};
    activity.set(owner, false); playback.release(stop);
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = undefined; }
    for (const url of [...urls]) releaseURL(url);
    if (notify && ['starting', 'playing'].includes(state.status)) publish({ status: 'stopped', fragment: '' });
  };
  const stop = () => cancel();
  const current = run => !disposed && run === generation;
  const fail = (run, error) => {
    if (!current(run)) return;
    cancel(false);
    publish({ status: 'error', fragment: '', error: error?.name === 'NotAllowedError' ? '浏览器没有启动声音，请再点一次朗读。' : error?.safeMessage || '语音暂时无法播放，点朗读可重试，文字仍可阅读。' });
  };
  const guardStart = run => { clearTimer(); timer = schedule(() => fail(run, new Error('Speech start timeout')), 40000); };

  const playSegments = (messageId, segments) => {
    if (disposed) return;
    cancel(false); playback.claim(stop);
    const run = generation;
    publish({ status: 'starting', messageId, fragment: '', error: '', segmentIndex: 0 });
    if (!Audio || !fetcher || !objectURLs?.createObjectURL) return fail(run, new Error('Unsupported audio'));
    if (!segments.length || segments.reduce((size, item) => size + item.text.length, 0) > 12000) return fail(run, { safeMessage: '没有可朗读的文字，或答复过长，请分段阅读。' });
    if (segments.some(item => !item.text?.trim() || item.url && !/^\/assets\/guide\/voice\/anna-v2-welcome-0[1-3]\.mp3$/.test(item.url))) return fail(run, new Error('Invalid audio segment'));
    pending = new AbortController();
    const signal = pending.signal, loaded = new Map();
    try { audio = new Audio(); audio.preload = 'auto'; audio.controls = false; audio.disableRemotePlayback = true; } catch (error) { return fail(run, error); }
    const player = audio;
    guardStart(run);
    // Start this same element during the trusted click, then reuse it for audio
    // loaded asynchronously. The short silence carries no guide speech.
    let unlocked;
    try {
      player.src = SILENCE;
      unlocked = Promise.resolve(player.play()).then(() => { if (current(run)) { player.pause(); player.removeAttribute('src'); player.load(); } }).catch(() => {});
    } catch { unlocked = Promise.resolve(); }
    const load = index => {
      if (loaded.has(index)) return loaded.get(index);
      const segment = segments[index];
      const promise = (async () => {
        const response = await fetcher(segment.url || '/api/speech', segment.url
          ? { signal, credentials: 'same-origin', cache: 'force-cache' }
          : { method: 'POST', signal, credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: segment.text }) });
        if (!response.ok) {
          const error = new Error('Speech request failed');
          error.safeMessage = response.status === 429 ? '语音使用较频繁，请稍后重试，文字仍可阅读。' : response.status === 503 ? '语音暂时不可用，请稍后重试，文字仍可阅读。' : undefined;
          throw error;
        }
        if (!/audio\/(?:mpeg|mp3|wav)/i.test(response.headers.get('content-type') || '')) throw new Error('Invalid speech response');
        const blob = await response.blob();
        if (blob.size < 1024 || blob.size > 4 * 1024 * 1024) throw new Error('Invalid speech size');
        if (!current(run)) return { cancelled: true };
        const url = objectURLs.createObjectURL(blob); urls.add(url);
        return { url };
      })().catch(error => ({ error })); // A prefetched failure is reported when its segment is needed.
      loaded.set(index, promise);
      return promise;
    };
    const begin = async index => {
      if (!current(run)) return;
      clipIndex = index; publish({ status: 'starting', fragment: '', segmentIndex: index }); guardStart(run);
      const [clip] = await Promise.all([load(index), unlocked]);
      if (!current(run)) return;
      if (clip.error || clip.cancelled) return fail(run, clip.error);
      const matches = () => current(run) && clipIndex === index;
      const playing = () => {
        if (!matches()) return;
        clearTimer(); publish({ status: 'playing', fragment: segments[index].text, segmentIndex: index });
        timer = schedule(() => fail(run, new Error('Speech playback timeout')), 180000);
        if (index + 1 < segments.length) load(index + 1);
      };
      const ended = () => {
        if (!matches()) return;
        clearTimer(); removeListeners(); releaseURL(clip.url); loaded.delete(index);
        activity.set(owner, false);
        if (index + 1 < segments.length) begin(index + 1);
        else { cancel(false); publish({ status: 'completed', fragment: '' }); }
      };
      const failed = () => { if (matches()) fail(run, new Error('Audio playback failed')); };
      const waiting = () => { if (matches()) { publish({ status: 'starting', fragment: '' }); guardStart(run); } };
      const events = { playing, ended, error: failed, waiting, stalled: waiting };
      removeListeners();
      for (const [type, listener] of Object.entries(events)) player.addEventListener(type, listener);
      removeListeners = () => { for (const [type, listener] of Object.entries(events)) player.removeEventListener(type, listener); };
      player.src = clip.url;
      try { await player.play(); } catch (error) { if (matches()) fail(run, error); }
    };
    begin(0);
  };
  return {
    play: (messageId, text) => playSegments(messageId, splitNaturalSpeech(text).map(text => ({ text }))),
    playSegments,
    stop,
    dispose: () => { disposed = true; cancel(false); },
  };
}
