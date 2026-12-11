import { useSyncExternalStore } from 'react';

export type GlobalAudioKind =
  | 'product'
  | 'tip'
  | 'weather'
  | 'dub'
  | 'live'
  | 'tts'
  | 'other';

export interface GlobalAudioSnapshot {
  clipId: string | null;
  kind: GlobalAudioKind | null;
  title: string;
  src: string | null;
  isPlaying: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  isExternalSession: boolean;
  error: string | null;
}

export interface PlayAudioClipOptions {
  clipId: string;
  url: string;
  title?: string;
  kind?: GlobalAudioKind;
  startTime?: number;
}

export interface PlayAudioClipResult {
  ok: boolean;
  notAllowed?: boolean;
  error?: string;
}

const INITIAL_SNAPSHOT: GlobalAudioSnapshot = {
  clipId: null,
  kind: null,
  title: '',
  src: null,
  isPlaying: false,
  isPaused: false,
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  isExternalSession: false,
  error: null,
};

let snapshot: GlobalAudioSnapshot = { ...INITIAL_SNAPSHOT };
const listeners = new Set<() => void>();
const probedDurationCache = new Map<string, number>();

let sharedAudio: HTMLAudioElement | null = null;
let activeExternalSession: {
  sessionId: string;
  stopCallback: () => void;
} | null = null;
let lastLoadToken = 0;

function emitSnapshot(patch: Partial<GlobalAudioSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  });
}

function getResolvedAudioDuration(audio: HTMLAudioElement, fallbackUrl?: string | null): number {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    if (fallbackUrl) probedDurationCache.set(fallbackUrl, audio.duration);
    return audio.duration;
  }
  try {
    if (audio.seekable && audio.seekable.length > 0) {
      const end = audio.seekable.end(audio.seekable.length - 1);
      if (Number.isFinite(end) && end > 0) {
        if (fallbackUrl) probedDurationCache.set(fallbackUrl, end);
        return end;
      }
    }
  } catch {
    // ignore seekable read errors
  }
  if (fallbackUrl && probedDurationCache.has(fallbackUrl)) {
    return probedDurationCache.get(fallbackUrl) || 0;
  }
  return 0;
}

export function getCachedProbedDuration(url?: string | null): number {
  if (!url) return 0;
  return probedDurationCache.get(url) || 0;
}

/**
 * Probes exact full duration of an audio Blob/HTTP URL without interrupting active playback.
 * Uses Web Audio API decode fallback if browser metadata initially reports Infinity/0.
 */
export async function probeAudioDuration(url: string): Promise<number> {
  if (!url || typeof window === 'undefined') return 0;
  const cached = probedDurationCache.get(url);
  if (cached && cached > 0) return cached;

  const metaDuration = await new Promise<number>((resolve) => {
    const probe = new Audio();
    probe.preload = 'metadata';
    let done = false;
    const finish = (val: number) => {
      if (done) return;
      done = true;
      probe.removeEventListener('loadedmetadata', onMeta);
      probe.removeEventListener('durationchange', onMeta);
      probe.removeEventListener('error', onErr);
      try {
        probe.removeAttribute('src');
      } catch {
        // ignore
      }
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };
    const onMeta = () => {
      const d = getResolvedAudioDuration(probe, null);
      if (d > 0) finish(d);
    };
    const onErr = () => finish(0);
    probe.addEventListener('loadedmetadata', onMeta);
    probe.addEventListener('durationchange', onMeta);
    probe.addEventListener('error', onErr);
    probe.src = url;
    setTimeout(() => finish(0), 2500);
  });

  if (metaDuration > 0) {
    probedDurationCache.set(url, metaDuration);
    if (snapshot.src === url && snapshot.duration <= 0) {
      emitSnapshot({ duration: metaDuration });
    }
    return metaDuration;
  }

  // Fallback for blob URLs where browser metadata omits duration header: decode via AudioContext
  if (url.startsWith('blob:') && typeof AudioContext !== 'undefined') {
    let ctx: AudioContext | null = null;
    try {
      const resp = await fetch(url);
      const buf = await resp.arrayBuffer();
      ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(buf);
      if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
        probedDurationCache.set(url, decoded.duration);
        if (snapshot.src === url && snapshot.duration <= 0) {
          emitSnapshot({ duration: decoded.duration });
        }
        return decoded.duration;
      }
    } catch {
      // ignore decode errors
    } finally {
      if (ctx) {
        try {
          await ctx.close();
        } catch {
          // ignore
        }
      }
    }
  }

  return 0;
}

function cancelBrowserSpeechSynthesis() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function stopExternalSessionIfAny(exceptSessionId?: string) {
  if (activeExternalSession && activeExternalSession.sessionId !== exceptSessionId) {
    const prev = activeExternalSession;
    activeExternalSession = null;
    try {
      prev.stopCallback();
    } catch {
      // ignore
    }
  }
  if (exceptSessionId !== 'external:browser-tts') {
    cancelBrowserSpeechSynthesis();
  }
}

function ensureSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (sharedAudio) return sharedAudio;

  const audio = new Audio();
  audio.preload = 'auto';

  audio.addEventListener('loadedmetadata', () => {
    const dur = getResolvedAudioDuration(audio, snapshot.src);
    if (dur > 0) {
      emitSnapshot({ duration: dur });
    } else if (snapshot.src) {
      void probeAudioDuration(snapshot.src);
    }
  });

  audio.addEventListener('durationchange', () => {
    const dur = getResolvedAudioDuration(audio, snapshot.src);
    if (dur > 0) {
      emitSnapshot({ duration: dur });
    }
  });

  audio.addEventListener('timeupdate', () => {
    const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const dur = getResolvedAudioDuration(audio, snapshot.src) || snapshot.duration;
    emitSnapshot({ currentTime: cur, duration: dur });
  });

  audio.addEventListener('play', () => {
    if (snapshot.isExternalSession) return;
    emitSnapshot({ isPlaying: true, isPaused: false, error: null });
  });

  audio.addEventListener('pause', () => {
    if (snapshot.isExternalSession || !snapshot.clipId) return;
    // Rely strictly on audio.ended so seeking or variable duration never misclassifies a pause as ended
    if (audio.ended) return;
    emitSnapshot({
      isPlaying: false,
      isPaused: true,
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : snapshot.currentTime,
    });
  });

  audio.addEventListener('ended', () => {
    if (snapshot.isExternalSession) return;
    try {
      audio.currentTime = 0;
    } catch {
      // ignore
    }
    emitSnapshot({
      isPlaying: false,
      isPaused: false,
      currentTime: 0,
    });
  });

  audio.addEventListener('ratechange', () => {
    emitSnapshot({ playbackRate: audio.playbackRate || 1 });
  });

  audio.addEventListener('error', () => {
    if (snapshot.isExternalSession || !snapshot.src) return;
    emitSnapshot({
      isPlaying: false,
      isPaused: false,
      error: 'پخش فایل صوتی در مرورگر با خطا مواجه شد.',
    });
  });

  sharedAudio = audio;
  return audio;
}

function pauseAndResetSharedAudio(clearMetadata: boolean) {
  lastLoadToken += 1;
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
      if (clearMetadata) {
        sharedAudio.removeAttribute('src');
        sharedAudio.load();
      }
    } catch {
      // ignore
    }
  }
  if (clearMetadata) {
    emitSnapshot({
      clipId: null,
      kind: null,
      title: '',
      src: null,
      isPlaying: false,
      isPaused: false,
      currentTime: 0,
      duration: 0,
      isExternalSession: false,
      error: null,
    });
  } else {
    emitSnapshot({
      isPlaying: false,
      isPaused: false,
      currentTime: 0,
    });
  }
}

export function subscribeGlobalAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getGlobalAudioSnapshot(): GlobalAudioSnapshot {
  return snapshot;
}

export function useGlobalAudioState(): GlobalAudioSnapshot {
  return useSyncExternalStore(
    subscribeGlobalAudio,
    getGlobalAudioSnapshot,
    () => INITIAL_SNAPSHOT
  );
}

/**
 * Stops ALL playing audio across the entire app (HTMLAudioElement clips, Web Speech TTS, Gemini Live WS sessions).
 * If `clipIdFilter` is provided, only stops if that specific clipId is currently active.
 */
export function stopGlobalAudio(clipIdFilter?: string) {
  if (clipIdFilter && snapshot.clipId !== clipIdFilter) {
    return;
  }
  stopExternalSessionIfAny();
  pauseAndResetSharedAudio(true);
}

export function pauseGlobalAudio(clipIdFilter?: string) {
  if (clipIdFilter && snapshot.clipId !== clipIdFilter) {
    return;
  }
  if (snapshot.isExternalSession) {
    stopGlobalAudio(clipIdFilter);
    return;
  }
  if (sharedAudio && !sharedAudio.paused) {
    try {
      sharedAudio.pause();
    } catch {
      // ignore
    }
  }
}

/**
 * Claims global exclusive audio ownership for non-HTMLAudio streams (e.g. Gemini 4 Live WebSocket or browser SpeechSynthesis).
 * Immediately pauses/resets any playing MP3/timeline clip and stops any prior external audio session.
 */
export function claimExternalAudioSession(
  sessionId: string,
  kind: GlobalAudioKind,
  title: string,
  stopCallback: () => void
) {
  stopExternalSessionIfAny(sessionId);
  pauseAndResetSharedAudio(true);
  activeExternalSession = { sessionId, stopCallback };
  emitSnapshot({
    clipId: sessionId,
    kind,
    title,
    src: null,
    isPlaying: true,
    isPaused: false,
    currentTime: 0,
    duration: 0,
    isExternalSession: true,
    error: null,
  });
}

export function releaseExternalAudioSession(sessionId: string) {
  if (activeExternalSession?.sessionId === sessionId) {
    activeExternalSession = null;
  }
  if (snapshot.clipId === sessionId) {
    emitSnapshot({ ...INITIAL_SNAPSHOT });
  }
}

/**
 * Plays a specific clip via the single shared HTMLAudioElement.
 * If another clip or live/TTS session was active, it is immediately stopped first.
 */
export async function playGlobalAudioClip(
  options: PlayAudioClipOptions
): Promise<PlayAudioClipResult> {
  const { clipId, url, title = '', kind = 'other', startTime } = options;
  if (!url) {
    return { ok: false, error: 'آدرس فایل صوتی معتبر نیست.' };
  }

  const audio = ensureSharedAudio();
  if (!audio) {
    return { ok: false, error: 'مرورگر از پخش صوت پشتیبانی نمی‌کند.' };
  }

  // Immediately stop any external session (Gemini Live / browser speechSynthesis)
  stopExternalSessionIfAny();

  const isSameClip = snapshot.clipId === clipId && snapshot.src === url && !snapshot.isExternalSession;
  const loadToken = ++lastLoadToken;

  if (!isSameClip) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // ignore
    }
    audio.src = url;
    audio.playbackRate = snapshot.playbackRate || 1;
    const knownDur = getCachedProbedDuration(url);
    emitSnapshot({
      clipId,
      kind,
      title,
      src: url,
      isPlaying: false,
      isPaused: true,
      currentTime: typeof startTime === 'number' && startTime > 0 ? startTime : 0,
      duration: knownDur,
      isExternalSession: false,
      error: null,
    });
    if (knownDur <= 0) {
      void probeAudioDuration(url);
    }
  } else {
    if (title && title !== snapshot.title) {
      emitSnapshot({ title });
    }
    if (audio.ended) {
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  if (typeof startTime === 'number' && Number.isFinite(startTime) && startTime >= 0) {
    try {
      audio.currentTime = startTime;
    } catch {
      // ignore
    }
  }

  try {
    await audio.play();
    if (loadToken !== lastLoadToken) {
      return { ok: false };
    }
    const resolvedDur = getResolvedAudioDuration(audio, url) || snapshot.duration;
    emitSnapshot({
      clipId,
      kind,
      title,
      src: url,
      isPlaying: true,
      isPaused: false,
      duration: resolvedDur,
      isExternalSession: false,
      error: null,
    });
    return { ok: true };
  } catch (err: any) {
    if (loadToken !== lastLoadToken) {
      return { ok: false };
    }
    const isNotAllowed = err?.name === 'NotAllowedError';
    emitSnapshot({
      isPlaying: false,
      isPaused: !isNotAllowed,
      error: isNotAllowed ? null : 'پخش صوت در مرورگر با خطا مواجه شد.',
    });
    return {
      ok: false,
      notAllowed: isNotAllowed,
      error: isNotAllowed
        ? 'برای شروع پخش روی دکمه پخش کلیک کنید.'
        : 'پخش صوت در مرورگر با خطا مواجه شد.',
    };
  }
}

/**
 * Toggles play/pause for the specified clip.
 * - If this clip is currently playing -> pauses it (keeping current timeline position).
 * - If this clip is paused OR another clip is playing -> plays/switches to this clip cleanly.
 */
export async function toggleGlobalAudioClip(
  options: PlayAudioClipOptions
): Promise<PlayAudioClipResult> {
  if (
    snapshot.clipId === options.clipId &&
    snapshot.src === options.url &&
    snapshot.isPlaying &&
    !snapshot.isExternalSession
  ) {
    pauseGlobalAudio(options.clipId);
    return { ok: true };
  }
  return playGlobalAudioClip(options);
}

/**
 * Seeks the timeline for a clip. If the clip isn't currently loaded into the shared player yet,
 * loads it (stopping any other active audio) and sets its currentTime without leaving desynced tracks.
 */
export function seekGlobalAudioClip(
  targetTimeSec: number,
  options?: PlayAudioClipOptions
) {
  const clamped = Math.max(0, Number.isFinite(targetTimeSec) ? targetTimeSec : 0);
  const audio = ensureSharedAudio();
  if (!audio) return;

  if (options && (snapshot.clipId !== options.clipId || snapshot.src !== options.url)) {
    stopExternalSessionIfAny();
    try {
      audio.pause();
    } catch {
      // ignore
    }
    audio.src = options.url;
    audio.playbackRate = snapshot.playbackRate || 1;
    const knownDur = getCachedProbedDuration(options.url);
    emitSnapshot({
      clipId: options.clipId,
      kind: options.kind || 'other',
      title: options.title || '',
      src: options.url,
      isPlaying: false,
      isPaused: true,
      currentTime: clamped,
      duration: knownDur,
      isExternalSession: false,
      error: null,
    });
    const applySeekWhenReady = () => {
      try {
        const dur = getResolvedAudioDuration(audio, options.url);
        const safeCap = dur > 0.25 ? dur - 0.15 : dur;
        audio.currentTime = dur > 0 ? Math.min(clamped, safeCap) : clamped;
        if (dur > 0) emitSnapshot({ duration: dur });
      } catch {
        // ignore
      }
      audio.removeEventListener('loadedmetadata', applySeekWhenReady);
    };
    audio.addEventListener('loadedmetadata', applySeekWhenReady);
    return;
  }

  const dur = getResolvedAudioDuration(audio, snapshot.src) || snapshot.duration;
  const safeCap = dur > 0.25 ? dur - 0.15 : dur;
  const finalTime = dur > 0 ? Math.min(clamped, safeCap) : clamped;
  try {
    audio.currentTime = finalTime;
  } catch {
    // ignore
  }
  emitSnapshot({ currentTime: finalTime });
}

export function setGlobalAudioPlaybackRate(rate: number) {
  const safeRate = Math.min(2, Math.max(0.75, rate));
  if (sharedAudio) {
    sharedAudio.playbackRate = safeRate;
  }
  emitSnapshot({ playbackRate: safeRate });
}

export function formatAudioTimeFa(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '۰:۰۰';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toLocaleString('fa-IR')}:${secs.toString().padStart(2, '0').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])}`;
}
