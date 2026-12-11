import React, { useEffect, useRef, useState } from 'react';
import {
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Radio,
  Send,
  Square,
  Volume2,
  Download,
} from 'lucide-react';
import {
  DEFAULT_GEMINI_VOICES,
  DEFAULT_LIVE_TRANSLATE_LANGUAGES,
  type GeminiLiveSessionHandle,
  type GeminiVoiceOption,
  type LiveTranslateLanguageOption,
  getPreferredGeminiVoiceSettings,
  savePreferredGeminiVoiceSettings,
  startGeminiLiveAudioSession,
} from '../utils/geminiLiveAudio';
import {
  base64AudioToBlobUrl,
  downloadVoiceClipAudio,
  fetchAvailableGeminiVoices,
  resolvePreGeneratedVoiceClip,
  translateVoiceClipWithGemini4,
} from '../utils/voiceClipStorage';
import {
  claimExternalAudioSession,
  releaseExternalAudioSession,
  stopGlobalAudio,
  toggleGlobalAudioClip,
  useGlobalAudioState,
} from '../utils/globalAudioManager';
import { UnifiedAudioTimeline } from './UnifiedAudioTimeline';

export type LiveTranscriptItem = {
  id: string;
  role: 'user' | 'assistant' | 'input' | 'translated';
  text: string;
  timestamp: string;
};

interface GeminiLiveVoicePanelProps {
  initialMode?: 'live' | 'translate';
  city?: string;
  province?: string;
  customerName?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  showClipTranslator?: boolean;
  availableClipTargets?: Array<{
    clipId: string;
    label: string;
    scriptText?: string;
  }>;
  onVoiceChange?: (voiceName: string) => void;
}

export const GeminiLiveVoicePanel: React.FC<GeminiLiveVoicePanelProps> = ({
  initialMode = 'live',
  city,
  province,
  customerName,
  title,
  subtitle,
  compact = false,
  showClipTranslator = false,
  availableClipTargets = [],
  onVoiceChange,
}) => {
  const initialPrefs = getPreferredGeminiVoiceSettings();
  const [mode, setMode] = useState<'live' | 'translate'>(initialMode);
  const [voices, setVoices] = useState<GeminiVoiceOption[]>(DEFAULT_GEMINI_VOICES);
  const [languages, setLanguages] = useState<LiveTranslateLanguageOption[]>(
    DEFAULT_LIVE_TRANSLATE_LANGUAGES
  );
  const [selectedVoice, setSelectedVoice] = useState<string>(initialPrefs.voiceName || 'Charon');
  const [translateVoice, setTranslateVoice] = useState<string>('');
  const [targetLang, setTargetLang] = useState<string>(initialPrefs.translateTargetLang || 'en-US');

  const [sessionStatus, setSessionStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [isModelSpeaking, setIsModelSpeaking] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeModelLabel, setActiveModelLabel] = useState<string>('');
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [quickTextInput, setQuickTextInput] = useState<string>('');

  // Export/Dubbing Translator State (for Voice Studio / Admin)
  const [dubClipId, setDubClipId] = useState<string>('');
  const [dubSourceText, setDubSourceText] = useState<string>('');
  const [isDubbing, setIsDubbing] = useState<boolean>(false);
  const [dubResult, setDubResult] = useState<{
    audioBase64: string;
    mimeType: string;
    inputTranscript: string;
    outputTranscript: string;
    targetLanguageCode: string;
  } | null>(null);
  const [dubAudioUrl, setDubAudioUrl] = useState<string | null>(null);
  const globalAudio = useGlobalAudioState();

  const dubClipIdUnified = `dub:live-translate:${dubResult?.targetLanguageCode || targetLang}`;
  const isPlayingDub =
    Boolean(dubResult?.audioBase64) &&
    globalAudio.clipId === dubClipIdUnified &&
    globalAudio.isPlaying;

  const sessionRef = useRef<GeminiLiveSessionHandle | null>(null);
  const dubBlobUrlRef = useRef<string | null>(null);
  const dubClipIdRef = useRef<string>(dubClipIdUnified);
  dubClipIdRef.current = dubClipIdUnified;
  const stopSessionRef = useRef<() => void>(() => {});

  useEffect(() => {
    let active = true;
    void fetchAvailableGeminiVoices().then((res) => {
      if (!active) return;
      if (res.voices.length > 0) setVoices(res.voices);
      if (res.translateLanguages.length > 0) setLanguages(res.translateLanguages);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      sessionRef.current?.close();
      sessionRef.current = null;
      releaseExternalAudioSession('external:gemini-live');
      stopGlobalAudio(dubClipIdRef.current);
      if (dubBlobUrlRef.current) {
        URL.revokeObjectURL(dubBlobUrlRef.current);
        dubBlobUrlRef.current = null;
      }
    };
  }, []);

  const appendTranscript = (role: LiveTranscriptItem['role'], chunk: string) => {
    const clean = String(chunk || '');
    if (!clean.trim()) return;
    const nowTime = new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const joined = `${last.text}${last.text.endsWith(' ') || clean.startsWith(' ') ? '' : ' '}${clean}`;
        return [...prev.slice(0, -1), { ...last, text: joined }];
      }
      return [
        ...prev.slice(-18),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role,
          text: clean.trim(),
          timestamp: nowTime,
        },
      ];
    });
  };

  const handleStopSession = () => {
    sessionRef.current?.close();
    sessionRef.current = null;
    releaseExternalAudioSession('external:gemini-live');
    setSessionStatus('idle');
    setIsMuted(false);
    setMicLevel(0);
    setIsModelSpeaking(false);
  };
  stopSessionRef.current = handleStopSession;

  const handleStartSession = async () => {
    if (sessionStatus !== 'idle') {
      handleStopSession();
      return;
    }
    setErrorMsg(null);
    // Immediately stop any active MP3/timeline or TTS audio before opening live mic/speaker
    claimExternalAudioSession(
      'external:gemini-live',
      'live',
      mode === 'translate' ? 'مترجم صوتی همزمان' : 'گفتگوی صوتی زنده',
      () => stopSessionRef.current()
    );
    setSessionStatus('connecting');
    setIsMuted(false);

    try {
      const handle = await startGeminiLiveAudioSession({
        mode,
        voiceName: mode === 'live' ? selectedVoice : translateVoice || undefined,
        targetLanguageCode: mode === 'translate' ? targetLang : undefined,
        city,
        province,
        customerName,
        enableMicrophone: true,
        callbacks: {
          onReady: (info) => {
            setSessionStatus('connected');
            setActiveModelLabel(info.model);
          },
          onInputTranscript: (txt) => {
            appendTranscript(mode === 'translate' ? 'input' : 'user', txt);
          },
          onOutputTranscript: (txt) => {
            appendTranscript(mode === 'translate' ? 'translated' : 'assistant', txt);
          },
          onMicLevel: (pct) => setMicLevel(pct),
          onSpeakingState: (speaking) => setIsModelSpeaking(speaking),
          onError: (msg) => {
            setErrorMsg(msg);
          },
          onClose: () => {
            sessionRef.current = null;
            releaseExternalAudioSession('external:gemini-live');
            setSessionStatus('idle');
            setIsMuted(false);
            setMicLevel(0);
            setIsModelSpeaking(false);
          },
        },
      });
      sessionRef.current = handle;
      setSessionStatus('connected');
    } catch (err: any) {
      releaseExternalAudioSession('external:gemini-live');
      setSessionStatus('idle');
      setErrorMsg(err?.message || 'اتصال صوتی زنده برقرار نشد.');
    }
  };

  const handleModeSwitch = (nextMode: 'live' | 'translate') => {
    if (nextMode === mode) return;
    if (sessionStatus !== 'idle') {
      handleStopSession();
    }
    setMode(nextMode);
    setErrorMsg(null);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    sessionRef.current?.setMuted(nextMuted);
  };

  const handleSendQuickText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTextInput.trim() || !sessionRef.current || mode !== 'live') return;
    const text = quickTextInput.trim();
    appendTranscript('user', text);
    sessionRef.current.sendText(text);
    setQuickTextInput('');
  };

  const handleDubWithLiveTranslate = async () => {
    setErrorMsg(null);
    setIsDubbing(true);
    try {
      let clipAudioBase64: string | undefined;
      let clipMimeType: string | undefined;
      let sourceText = dubSourceText.trim();

      if (dubClipId) {
        const clip = await resolvePreGeneratedVoiceClip(dubClipId).catch(() => null);
        if (clip?.audioBase64) {
          clipAudioBase64 = clip.audioBase64;
          clipMimeType = clip.mimeType || 'audio/mpeg';
        }
        if (!sourceText && clip?.scriptText) {
          sourceText = clip.scriptText;
        }
      }

      if (!clipAudioBase64 && sourceText.length < 3) {
        throw new Error('لطفاً یک ویس آماده از لیست انتخاب کنید یا متن فارسی مورد نظر را بنویسید.');
      }

      const res = await translateVoiceClipWithGemini4({
        audioBase64: clipAudioBase64,
        mimeType: clipMimeType,
        sourceText: clipAudioBase64 ? undefined : sourceText,
        targetLanguageCode: targetLang,
        voiceName: translateVoice || undefined,
      });
      if (dubBlobUrlRef.current) {
        URL.revokeObjectURL(dubBlobUrlRef.current);
        dubBlobUrlRef.current = null;
      }
      if (res.audioBase64) {
        const nextUrl = base64AudioToBlobUrl(res.audioBase64, res.mimeType || 'audio/mpeg');
        dubBlobUrlRef.current = nextUrl;
        setDubAudioUrl(nextUrl);
      } else {
        setDubAudioUrl(null);
      }
      setDubResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'ترجمه و دوبله صوتی با خطا مواجه شد.');
    } finally {
      setIsDubbing(false);
    }
  };

  const handleTogglePlayDub = async () => {
    if (!dubResult?.audioBase64) return;
    let url = dubAudioUrl || dubBlobUrlRef.current;
    if (!url) {
      url = base64AudioToBlobUrl(dubResult.audioBase64, dubResult.mimeType || 'audio/mpeg');
      dubBlobUrlRef.current = url;
      setDubAudioUrl(url);
    }
    await toggleGlobalAudioClip({
      clipId: dubClipIdUnified,
      url,
      title: `دوبله صوتی (${dubResult.targetLanguageCode})`,
      kind: 'dub',
    });
  };

  const selectedLangObj = languages.find((l) => l.code === targetLang) || languages[0];

  return (
    <div
      className={`rounded-2xl border-2 ${
        mode === 'translate'
          ? 'border-indigo-400/60 dark:border-indigo-700 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/60 dark:from-indigo-950/35 dark:via-stone-900 dark:to-sky-950/25'
          : 'border-emerald-500/45 dark:border-emerald-700 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 dark:from-emerald-950/35 dark:via-stone-900 dark:to-teal-950/25'
      } ${compact ? 'p-3' : 'p-4'} space-y-3 shadow-xs`}
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs ${
              mode === 'translate' ? 'bg-indigo-700' : 'bg-emerald-700'
            }`}
          >
            {mode === 'translate' ? <Languages className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 flex-wrap">
              <span>
                {title ||
                  (mode === 'translate'
                    ? 'مترجم و دوبلور صوتی همزمان (Gemini 4 Live Translate)'
                    : 'گفتگوی صوتی زنده هوشمند (Gemini 4 Live)')}
              </span>
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-stone-900 text-amber-300 dark:bg-stone-800">
                {mode === 'translate' ? 'gemini-4-live-translate' : 'gemini-4-live'}
              </span>
            </div>
            <p className="text-[10.5px] text-stone-600 dark:text-stone-400 truncate mt-0.5">
              {subtitle ||
                (mode === 'translate'
                  ? 'ترجمه گفتار به گفتار زنده با حفظ لحن و رونوشت دوطرفه برای صادرات و مشتریان چندزبانه'
                  : 'مکالمه صوتی مستقیم و لحظه‌ای با مشاور هوشمند روستار با قابلیت قطع و پاسخ فوری')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-white/80 dark:bg-stone-900/80 p-1 rounded-xl border border-stone-200 dark:border-stone-700 shrink-0">
          <button
            type="button"
            onClick={() => handleModeSwitch('live')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
              mode === 'live'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>گفتگوی زنده 4 Live</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('translate')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
              mode === 'translate'
                ? 'bg-indigo-700 text-white shadow-2xs'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>مترجم زنده 4 Translate</span>
          </button>
        </div>
      </div>

      {/* Voice / Language Selectors & Live Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
        {mode === 'live' ? (
          <div className="sm:col-span-6">
            <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
              صدای گوینده Gemini 4 Live:
            </label>
            <select
              value={selectedVoice}
              disabled={sessionStatus !== 'idle'}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedVoice(v);
                savePreferredGeminiVoiceSettings({ voiceName: v });
                onVoiceChange?.(v);
              }}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold disabled:opacity-60"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.labelFa}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div className="sm:col-span-4">
              <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                زبان مقصد ترجمه صوتی:
              </label>
              <select
                value={targetLang}
                disabled={sessionStatus !== 'idle'}
                onChange={(e) => {
                  setTargetLang(e.target.value);
                  savePreferredGeminiVoiceSettings({ translateTargetLang: e.target.value });
                }}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 text-xs font-bold disabled:opacity-60"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.flag} {lang.labelFa}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                صدای خروجی ترجمه:
              </label>
              <select
                value={translateVoice}
                disabled={sessionStatus !== 'idle'}
                onChange={(e) => setTranslateVoice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-indigo-300 dark:border-indigo-700 text-xs font-bold disabled:opacity-60"
              >
                <option value="">همسان با لحن گوینده اصلی (پیشنهادی)</option>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.displayName} ({v.gender === 'female' ? 'خانم' : v.gender === 'male' ? 'آقا' : 'طبیعی'})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className={`${mode === 'live' ? 'sm:col-span-6' : 'sm:col-span-5'} flex flex-wrap items-center gap-2`}>
          <button
            type="button"
            onClick={() => void handleStartSession()}
            disabled={sessionStatus === 'connecting'}
            className={`flex-1 min-w-[165px] px-3.5 py-2 rounded-xl font-bold text-xs text-white shadow-xs transition-all flex items-center justify-center gap-2 ${
              sessionStatus === 'connected'
                ? 'bg-rose-600 hover:bg-rose-700'
                : mode === 'translate'
                ? 'bg-indigo-700 hover:bg-indigo-800'
                : 'bg-emerald-700 hover:bg-emerald-800'
            } disabled:opacity-60`}
          >
            {sessionStatus === 'connecting' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال برقراری تماس زنده...</span>
              </>
            ) : sessionStatus === 'connected' ? (
              <>
                <PhoneOff className="w-4 h-4" />
                <span>قطع مکالمه صوتی زنده</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>
                  {mode === 'translate'
                    ? `شروع ترجمه زنده به ${selectedLangObj?.nativeLabel || targetLang}`
                    : 'شروع مکالمه صوتی زنده با میکروفون'}
                </span>
              </>
            )}
          </button>

          {sessionStatus === 'connected' && (
            <button
              type="button"
              onClick={handleToggleMute}
              className={`px-3 py-2 rounded-xl font-bold text-xs border transition-colors flex items-center gap-1.5 ${
                isMuted
                  ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-900 dark:text-amber-200'
                  : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isMuted ? 'وصل میکروفون' : 'سکوت موقت'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Signal & Activity Bar when Connected */}
      {sessionStatus === 'connected' && (
        <div className="p-2.5 rounded-xl bg-white/90 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isModelSpeaking
                  ? 'bg-emerald-500 animate-ping'
                  : isMuted
                  ? 'bg-amber-500'
                  : 'bg-emerald-500 animate-pulse'
              }`}
            />
            <span className="font-bold text-stone-800 dark:text-stone-200">
              {isModelSpeaking
                ? mode === 'translate'
                  ? 'در حال پخش صوت ترجمه‌شده (24kHz)...'
                  : 'مشاور هوشمند در حال پاسخگویی صوتی...'
                : isMuted
                ? 'میکروفون در حالت سکوت موقت است'
                : 'میکروفون فعال (16kHz PCM) — با صدای عادی صحبت کنید'}
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-[140px]">
            <Volume2 className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  mode === 'translate' ? 'bg-indigo-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.max(4, micLevel)}%` }}
              />
            </div>
            {activeModelLabel && (
              <span className="text-[10px] font-mono text-stone-400 hidden sm:inline">
                {activeModelLabel}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Live Quick Text Turn (Only for gemini-4-live) */}
      {sessionStatus === 'connected' && mode === 'live' && (
        <form onSubmit={handleSendQuickText} className="flex items-center gap-2">
          <input
            type="text"
            value={quickTextInput}
            onChange={(e) => setQuickTextInput(e.target.value)}
            placeholder="یا پیام متنی کوتاه بفرستید تا همزمان با صدا پاسخ دهد..."
            className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
          />
          <button
            type="submit"
            disabled={!quickTextInput.trim()}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            <span>ارسال</span>
          </button>
        </form>
      )}

      {/* Live Transcripts Box */}
      {transcripts.length > 0 && (
        <div className="p-3 rounded-xl bg-white/85 dark:bg-stone-900/85 border border-stone-200 dark:border-stone-800 space-y-2 max-h-48 overflow-y-auto text-xs">
          <div className="flex items-center justify-between text-[10.5px] font-bold text-stone-500">
            <span>رونوشت زنده مکالمه صوتی</span>
            <button
              type="button"
              onClick={() => setTranscripts([])}
              className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              پاک کردن
            </button>
          </div>
          {transcripts.map((t) => {
            const isIncoming = t.role === 'user' || t.role === 'input';
            return (
              <div
                key={t.id}
                className={`p-2 rounded-xl text-[11.5px] leading-relaxed ${
                  isIncoming
                    ? 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100'
                    : mode === 'translate'
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-950 dark:text-indigo-100'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold opacity-70 mb-0.5">
                  <span>
                    {t.role === 'user'
                      ? '🎙️ گفتار شما'
                      : t.role === 'input'
                      ? '🎙️ گفتار مبدا'
                      : t.role === 'translated'
                      ? `🌐 ترجمه صوتی (${selectedLangObj?.nativeLabel || targetLang})`
                      : '🌿 پاسخ صوتی مشاور روستار'}
                  </span>
                  <span className="font-mono">{t.timestamp}</span>
                </div>
                <div dir="auto">{t.text}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Voice Studio Clip / Script Export Dubbing Section (Gemini 4 Live Translate) */}
      {showClipTranslator && mode === 'translate' && (
        <div className="p-3.5 rounded-2xl bg-white/95 dark:bg-stone-900/95 border border-indigo-200 dark:border-indigo-800 space-y-2.5 text-xs">
          <div className="font-extrabold text-indigo-950 dark:text-indigo-200 flex items-center justify-between flex-wrap gap-2">
            <span>🌍 دوبله و ترجمه صوتی فایل‌های استودیو برای صادرات و شبکه‌های اجتماعی</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200">
              Gemini 4 Live Translate
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                انتخاب از ویس‌های تولیدشده استودیو (اختیاری):
              </label>
              <select
                value={dubClipId}
                onChange={(e) => {
                  const val = e.target.value;
                  setDubClipId(val);
                  const found = availableClipTargets.find((c) => c.clipId === val);
                  if (found?.scriptText) {
                    setDubSourceText(found.scriptText);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
              >
                <option value="">-- انتخاب فایل صوتی آماده یا متن جدید در زیر --</option>
                {availableClipTargets.map((item) => (
                  <option key={item.clipId} value={item.clipId}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                یا متن فارسی دلخواه جهت دوبله به {selectedLangObj?.labelFa}:
              </label>
              <input
                type="text"
                value={dubSourceText}
                onChange={(e) => setDubSourceText(e.target.value)}
                placeholder="مثال: ورمیکمپوست خالص روستار مناسب صادرات به باغداران..."
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDubbing}
              onClick={() => void handleDubWithLiveTranslate()}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-2 shadow-xs"
            >
              {isDubbing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال ترجمه و دوبله با Gemini 4 Live Translate...</span>
                </>
              ) : (
                <>
                  <Languages className="w-4 h-4" />
                  <span>تولید فایل صوتی ترجمه‌شده ({selectedLangObj?.nativeLabel})</span>
                </>
              )}
            </button>

            {dubResult && (
              <>
                <button
                  type="button"
                  onClick={() => void handleTogglePlayDub()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5"
                >
                  {isPlayingDub ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlayingDub ? 'مکث پخش' : 'پخش صوت ترجمه‌شده'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadVoiceClipAudio(
                      { audioBase64: dubResult.audioBase64, mimeType: dubResult.mimeType },
                      `dubbed-${dubResult.targetLanguageCode}`,
                      'ترجمه-صوتی'
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-bold text-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود MP3 دوبله</span>
                </button>
              </>
            )}
          </div>

          {dubResult && dubAudioUrl && (
            <UnifiedAudioTimeline
              clipId={dubClipIdUnified}
              src={dubAudioUrl}
              title={`دوبله صوتی (${selectedLangObj?.nativeLabel || dubResult.targetLanguageCode})`}
              kind="dub"
              tone="indigo"
              onRequestPlay={handleTogglePlayDub}
            />
          )}

          {dubResult && (dubResult.inputTranscript || dubResult.outputTranscript) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[11px]">
              {dubResult.inputTranscript && (
                <div className="p-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <div className="font-bold text-stone-500 text-[10px] mb-0.5">متن شناسایی‌شده مبدا:</div>
                  <div dir="auto">{dubResult.inputTranscript}</div>
                </div>
              )}
              {dubResult.outputTranscript && (
                <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                  <div className="font-bold text-indigo-700 dark:text-indigo-300 text-[10px] mb-0.5">
                    متن ترجمه‌شده ({dubResult.targetLanguageCode}):
                  </div>
                  <div dir="auto">{dubResult.outputTranscript}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300 font-bold">
          ⚠️ {errorMsg}
        </div>
      )}
    </div>
  );
};
