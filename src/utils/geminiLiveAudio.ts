import { resolveApiUrl } from './apiBase';

export type GeminiVoiceEngine = 'gemini-4-live';

export type GeminiVoiceOption = {
  id: string;
  displayName: string;
  labelFa: string;
  gender: 'male' | 'female' | 'neutral';
  descriptionFa: string;
  accent?: string;
};

export type LiveTranslateLanguageOption = {
  code: string;
  labelFa: string;
  nativeLabel: string;
  flag: string;
};

export const DEFAULT_GEMINI_VOICES: GeminiVoiceOption[] = [
  {
    id: 'Charon',
    displayName: 'Charon',
    labelFa: 'Charon · صدای بم و مطمئن مشاور آقا (پیش‌فرض)',
    gender: 'male',
    descriptionFa: 'گرم، تخصصی و مناسب معرفی محصولات کشاورزی و گزارش هواشناسی',
  },
  {
    id: 'Orus',
    displayName: 'Orus',
    labelFa: 'Orus · صدای رسمی و مستندساز آقا',
    gender: 'male',
    descriptionFa: 'مناسب نکات طلایی علمی، آزمایشگاهی و راهنمای کارگاه',
  },
  {
    id: 'Fenrir',
    displayName: 'Fenrir',
    labelFa: 'Fenrir · صدای پرانرژی و تبلیغاتی آقا',
    gender: 'male',
    descriptionFa: 'پرتحرک و مناسب معرفی‌های کوتاه و اطلاع‌رسانی',
  },
  {
    id: 'Puck',
    displayName: 'Puck',
    labelFa: 'Puck · صدای صمیمی و محاوره‌ای',
    gender: 'male',
    descriptionFa: 'روان و نزدیک برای گفتگوی صوتی زنده با مشتریان',
  },
  {
    id: 'Zephyr',
    displayName: 'Zephyr',
    labelFa: 'Zephyr · صدای روشن، شفاف و خوش‌بیان خانم',
    gender: 'female',
    descriptionFa: 'شفاف و دلنشین برای معرفی گیاهان آپارتمانی و راهنمای مشتری',
  },
  {
    id: 'Kore',
    displayName: 'Kore',
    labelFa: 'Kore · صدای آرام و آموزشی خانم',
    gender: 'female',
    descriptionFa: 'متین و واضح برای آموزش تغذیه گیاه و نکات مراقبتی',
  },
  {
    id: 'Aoede',
    displayName: 'Aoede',
    labelFa: 'Aoede · صدای ملایم و گرم خانم',
    gender: 'female',
    descriptionFa: 'مناسب توضیحات طولانی و گفتگوی مشاوره‌ای',
  },
  {
    id: 'Fola',
    displayName: 'Fola',
    labelFa: 'Fola · صدای طبیعی استودیویی',
    gender: 'neutral',
    descriptionFa: 'موزون و چندزبانه برای ترجمه زنده و دوبله',
  },
];

export const DEFAULT_LIVE_TRANSLATE_LANGUAGES: LiveTranslateLanguageOption[] = [
  { code: 'en-US', labelFa: 'انگلیسی (بین‌المللی و صادراتی)', nativeLabel: 'English', flag: '🇬🇧' },
  { code: 'ar-XA', labelFa: 'عربی (عراق، امارات، قطر و عمان)', nativeLabel: 'العربية', flag: '🇮🇶' },
  { code: 'tr-TR', labelFa: 'ترکی استانبولی', nativeLabel: 'Türkçe', flag: '🇹🇷' },
  { code: 'ru-RU', labelFa: 'روسی (بازار اوراسیا)', nativeLabel: 'Русский', flag: '🇷🇺' },
  { code: 'fa-IR', labelFa: 'فارسی (ترجمه به فارسی)', nativeLabel: 'فارسی', flag: '🇮🇷' },
  { code: 'de-DE', labelFa: 'آلمانی', nativeLabel: 'Deutsch', flag: '🇩🇪' },
  { code: 'fr-FR', labelFa: 'فرانسوی', nativeLabel: 'Français', flag: '🇫🇷' },
  { code: 'es-ES', labelFa: 'اسپانیایی', nativeLabel: 'Español', flag: '🇪🇸' },
  { code: 'zh-CN', labelFa: 'چینی', nativeLabel: '中文', flag: '🇨🇳' },
  { code: 'hi-IN', labelFa: 'هندی', nativeLabel: 'हिन्दी', flag: '🇮🇳' },
];

const VOICE_PREFS_STORAGE_KEY = 'safari_gemini_voice_prefs_v1';

export type GeminiVoicePreferences = {
  voiceName: string;
  voiceEngine: GeminiVoiceEngine;
  translateTargetLang: string;
};

export function getPreferredGeminiVoiceSettings(): GeminiVoicePreferences {
  const defaults: GeminiVoicePreferences = {
    voiceName: 'Charon',
    voiceEngine: 'gemini-4-live',
    translateTargetLang: 'en-US',
  };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(VOICE_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      voiceName:
        typeof parsed?.voiceName === 'string' && parsed.voiceName.trim()
          ? parsed.voiceName.trim()
          : defaults.voiceName,
      voiceEngine: 'gemini-4-live',
      translateTargetLang:
        typeof parsed?.translateTargetLang === 'string' && parsed.translateTargetLang.trim()
          ? parsed.translateTargetLang.trim()
          : defaults.translateTargetLang,
    };
  } catch {
    return defaults;
  }
}

export function savePreferredGeminiVoiceSettings(partial: Partial<GeminiVoicePreferences>): GeminiVoicePreferences {
  const next: GeminiVoicePreferences = {
    ...getPreferredGeminiVoiceSettings(),
    ...partial,
    voiceEngine: 'gemini-4-live',
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function resolveWebSocketUrl(apiPath: string): string {
  const httpUrl = resolveApiUrl(apiPath);
  if (/^https?:\/\//i.test(httpUrl)) {
    return httpUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  }
  const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';
  const normalizedPath = httpUrl.startsWith('/') ? httpUrl : `/${httpUrl}`;
  return `${proto}//${host}${normalizedPath}`;
}

function downsampleFloat32To16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000 || inputSampleRate <= 0) return input;
  const ratio = inputSampleRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(input.length - 1, low + 1);
    const frac = srcIdx - low;
    result[i] = input[low] * (1 - frac) + input[high] * frac;
  }
  return result;
}

function float32ToInt16Base64(floatData: Float32Array, inputSampleRate: number): { base64: string; levelPct: number } {
  const resampled = downsampleFloat32To16k(floatData, inputSampleRate);
  const int16 = new Int16Array(resampled.length);
  let sumSq = 0;
  for (let i = 0; i < resampled.length; i++) {
    const s = Math.max(-1, Math.min(1, resampled[i]));
    sumSq += s * s;
    int16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  const rms = Math.sqrt(sumSq / Math.max(1, resampled.length));
  const levelPct = Math.min(100, Math.round(rms * 380));

  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return { base64: btoa(binary), levelPct };
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const clean = String(base64 || '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const len = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export type GeminiLiveCallbacks = {
  onReady?: (info: { model: string; voiceName?: string; targetLanguageCode?: string }) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onInterrupted?: () => void;
  onMicLevel?: (pct: number) => void;
  onSpeakingState?: (isSpeaking: boolean) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
};

export type GeminiLiveSessionHandle = {
  sendText: (text: string) => void;
  setMuted: (muted: boolean) => void;
  endAudioTurn: () => void;
  close: () => void;
};

export async function startGeminiLiveAudioSession(params: {
  mode: 'live' | 'translate';
  voiceName?: string;
  targetLanguageCode?: string;
  city?: string;
  province?: string;
  customerName?: string;
  enableMicrophone?: boolean;
  callbacks: GeminiLiveCallbacks;
}): Promise<GeminiLiveSessionHandle> {
  const qs = new URLSearchParams();
  if (params.voiceName) qs.set('voiceName', params.voiceName);
  if (params.targetLanguageCode) qs.set('targetLanguageCode', params.targetLanguageCode);
  if (params.city) qs.set('city', params.city);
  if (params.province) qs.set('province', params.province);
  if (params.customerName) qs.set('name', params.customerName);

  const wsPath =
    params.mode === 'translate' ? '/api/ws/gemini-live-translate' : '/api/ws/gemini-live';
  const wsUrl = `${resolveWebSocketUrl(wsPath)}?${qs.toString()}`;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  // Separate 24kHz AudioContext strictly for Gemini Live 24kHz output audio
  const outputCtx = new AudioCtx({ sampleRate: 24000 });
  if (outputCtx.state === 'suspended') {
    await outputCtx.resume().catch(() => {});
  }

  let inputCtx: AudioContext | null = null;
  let micStream: MediaStream | null = null;
  let processor: ScriptProcessorNode | null = null;
  let micSource: MediaStreamAudioSourceNode | null = null;
  let silentGain: GainNode | null = null;

  let nextStartTime = 0;
  const activeSources = new Set<AudioBufferSourceNode>();
  let isClosed = false;
  let isMuted = false;

  const stopQueuedAudio = () => {
    for (const src of activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    activeSources.clear();
    nextStartTime = outputCtx.currentTime;
    params.callbacks.onSpeakingState?.(false);
  };

  const schedulePcm24kChunk = (base64Pcm: string) => {
    if (isClosed) return;
    if (outputCtx.state === 'suspended') {
      void outputCtx.resume().catch(() => {});
    }
    const samples = base64Pcm24kToFloat32(base64Pcm);
    if (samples.length === 0) return;
    const buffer = outputCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const source = outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputCtx.destination);

    const now = outputCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTime);
    nextStartTime = startAt + buffer.duration;
    activeSources.add(source);
    params.callbacks.onSpeakingState?.(true);

    source.onended = () => {
      activeSources.delete(source);
      if (activeSources.size === 0) {
        params.callbacks.onSpeakingState?.(false);
      }
    };
    source.start(startAt);
  };

  const ws = new WebSocket(wsUrl);

  const cleanup = () => {
    if (isClosed) return;
    isClosed = true;
    stopQueuedAudio();
    try {
      processor?.disconnect();
      micSource?.disconnect();
      silentGain?.disconnect();
    } catch {
      // ignore
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      micStream = null;
    }
    if (inputCtx && inputCtx.state !== 'closed') {
      void inputCtx.close().catch(() => {});
    }
    if (outputCtx && outputCtx.state !== 'closed') {
      void outputCtx.close().catch(() => {});
    }
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    params.callbacks.onMicLevel?.(0);
    params.callbacks.onClose?.();
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data || '{}'));
      if (msg.type === 'ready') {
        params.callbacks.onReady?.({
          model: msg.model || (params.mode === 'translate' ? 'gemini-4-live-translate' : 'gemini-4-live'),
          voiceName: msg.voiceName,
          targetLanguageCode: msg.targetLanguageCode,
        });
      } else if (msg.type === 'audio' && msg.audio) {
        schedulePcm24kChunk(msg.audio);
      } else if (msg.audio) {
        schedulePcm24kChunk(msg.audio);
      } else if (msg.type === 'inputTranscript' && msg.text) {
        params.callbacks.onInputTranscript?.(String(msg.text));
      } else if (msg.type === 'outputTranscript' && msg.text) {
        params.callbacks.onOutputTranscript?.(String(msg.text));
      } else if (msg.type === 'interrupted' || msg.interrupted) {
        stopQueuedAudio();
        params.callbacks.onInterrupted?.();
      } else if (msg.type === 'turnComplete') {
        params.callbacks.onTurnComplete?.();
      } else if (msg.type === 'error' && msg.message) {
        params.callbacks.onError?.(String(msg.message));
      }
    } catch {
      // ignore malformed messages
    }
  };

  ws.onerror = () => {
    if (!isClosed) {
      params.callbacks.onError?.('خطا در اتصال WebSocket به سرویس Gemini 4 Live');
    }
  };

  ws.onclose = () => {
    cleanup();
  };

  // Wait until WS opens (or fail cleanly) before starting mic capture
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('اتصال به سرویس صوتی Gemini 4 Live بیش از حد طول کشید.'));
    }, 12000);
    const prevOnOpen = ws.onopen;
    ws.onopen = (ev) => {
      clearTimeout(timer);
      if (typeof prevOnOpen === 'function') prevOnOpen.call(ws, ev);
      resolve();
    };
    const prevOnErr = ws.onerror;
    ws.onerror = (ev) => {
      clearTimeout(timer);
      if (typeof prevOnErr === 'function') prevOnErr.call(ws, ev);
      reject(new Error('برقراری ارتباط با سرویس Gemini 4 Live میسر نشد.'));
    };
  }).catch((err) => {
    cleanup();
    throw err;
  });

  if (params.enableMicrophone !== false) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cleanup();
      throw new Error('مرورگر یا این پنجره اجازه دسترسی به میکروفون را ندارد.');
    }

    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      cleanup();
      throw new Error('دسترسی به میکروفون رد شد یا میکروفونی متصل نیست.');
    }

    inputCtx = new AudioCtx({ sampleRate: 16000 });
    if (inputCtx.state === 'suspended') {
      await inputCtx.resume().catch(() => {});
    }
    micSource = inputCtx.createMediaStreamSource(micStream);
    processor = inputCtx.createScriptProcessor(4096, 1, 1);
    silentGain = inputCtx.createGain();
    silentGain.gain.value = 0;

    micSource.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(inputCtx.destination);

    processor.onaudioprocess = (e) => {
      if (isClosed || ws.readyState !== WebSocket.OPEN) return;
      if (isMuted) {
        params.callbacks.onMicLevel?.(0);
        return;
      }
      const channel = e.inputBuffer.getChannelData(0);
      const { base64, levelPct } = float32ToInt16Base64(channel, inputCtx?.sampleRate || 16000);
      params.callbacks.onMicLevel?.(levelPct);
      try {
        ws.send(JSON.stringify({ audio: base64 }));
      } catch {
        // ignore transient send errors
      }
    };
  }

  return {
    sendText: (text: string) => {
      if (!isClosed && ws.readyState === WebSocket.OPEN && params.mode === 'live' && text.trim()) {
        ws.send(JSON.stringify({ text: text.trim() }));
      }
    },
    setMuted: (muted: boolean) => {
      isMuted = muted;
      if (muted && !isClosed && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ audioStreamEnd: true }));
      }
    },
    endAudioTurn: () => {
      if (!isClosed && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ audioStreamEnd: true }));
      }
    },
    close: cleanup,
  };
}
