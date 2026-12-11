import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import {
  formatAudioTimeFa,
  getCachedProbedDuration,
  GlobalAudioKind,
  playGlobalAudioClip,
  probeAudioDuration,
  seekGlobalAudioClip,
  setGlobalAudioPlaybackRate,
  stopGlobalAudio,
  toggleGlobalAudioClip,
  useGlobalAudioState,
} from '../utils/globalAudioManager';

export interface UnifiedAudioTimelineProps {
  clipId: string;
  src?: string | null;
  title?: string;
  kind?: GlobalAudioKind;
  isLoading?: boolean;
  onRequestPlay?: () => void | Promise<void>;
  compact?: boolean;
  tone?: 'emerald' | 'amber' | 'indigo' | 'dark';
  className?: string;
}

const TONE_CLASSES: Record<
  NonNullable<UnifiedAudioTimelineProps['tone']>,
  {
    wrapper: string;
    playBtn: string;
    stopBtn: string;
    trackAccent: string;
    timeText: string;
    badge: string;
  }
> = {
  emerald: {
    wrapper:
      'bg-white/95 dark:bg-stone-900/90 border-emerald-200 dark:border-emerald-800/80 text-stone-800 dark:text-stone-100',
    playBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    stopBtn:
      'bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200',
    trackAccent: 'accent-emerald-700',
    timeText: 'text-emerald-900 dark:text-emerald-200',
    badge: 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200',
  },
  amber: {
    wrapper:
      'bg-amber-50/95 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-stone-900 dark:text-amber-100',
    playBtn: 'bg-amber-500 hover:bg-amber-600 text-stone-950',
    stopBtn:
      'bg-white/90 hover:bg-amber-100 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-amber-200',
    trackAccent: 'accent-amber-600',
    timeText: 'text-amber-950 dark:text-amber-200',
    badge: 'bg-amber-200/80 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200',
  },
  indigo: {
    wrapper:
      'bg-indigo-50/95 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-800 text-indigo-950 dark:text-indigo-100',
    playBtn: 'bg-indigo-700 hover:bg-indigo-800 text-white',
    stopBtn:
      'bg-white/90 hover:bg-indigo-100 dark:bg-stone-800 dark:hover:bg-stone-700 text-indigo-800 dark:text-indigo-200',
    trackAccent: 'accent-indigo-600',
    timeText: 'text-indigo-900 dark:text-indigo-200',
    badge: 'bg-indigo-100 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200',
  },
  dark: {
    wrapper: 'bg-black/35 border-white/20 text-white backdrop-blur-xs',
    playBtn: 'bg-amber-400 hover:bg-amber-300 text-stone-950',
    stopBtn: 'bg-white/15 hover:bg-white/25 text-white',
    trackAccent: 'accent-amber-400',
    timeText: 'text-amber-200',
    badge: 'bg-white/15 text-amber-200',
  },
};

const PLAYBACK_RATES = [1, 1.25, 1.5];

export const UnifiedAudioTimeline: React.FC<UnifiedAudioTimelineProps> = ({
  clipId,
  src,
  title = '',
  kind = 'other',
  isLoading = false,
  onRequestPlay,
  compact = false,
  tone = 'emerald',
  className = '',
}) => {
  const globalAudio = useGlobalAudioState();
  const styles = TONE_CLASSES[tone];

  const isThisClipLoaded =
    globalAudio.clipId === clipId && !globalAudio.isExternalSession;
  const activeSrc = src || (isThisClipLoaded ? globalAudio.src : null);

  const [probedDuration, setProbedDuration] = useState<number>(() =>
    getCachedProbedDuration(activeSrc)
  );
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [scrubPreviewVal, setScrubPreviewVal] = useState<number>(0);
  const isPointerDownRef = useRef<boolean>(false);

  useEffect(() => {
    if (!activeSrc) {
      setProbedDuration(0);
      return;
    }
    const cached = getCachedProbedDuration(activeSrc);
    if (cached > 0) {
      setProbedDuration(cached);
      return;
    }
    let active = true;
    void probeAudioDuration(activeSrc).then((dur) => {
      if (active && dur > 0) {
        setProbedDuration(dur);
      }
    });
    return () => {
      active = false;
    };
  }, [activeSrc]);

  const isPlaying = isThisClipLoaded && globalAudio.isPlaying;
  const duration =
    (isThisClipLoaded && globalAudio.duration > 0 ? globalAudio.duration : 0) ||
    probedDuration ||
    0;
  const liveTime = isThisClipLoaded ? globalAudio.currentTime : 0;
  const displayedTime = isScrubbing ? scrubPreviewVal : liveTime;
  const sliderMax = duration > 0 ? duration : 100;
  const sliderVal = duration > 0 ? Math.min(displayedTime, duration) : 0;

  const handleTogglePlay = async () => {
    if (isLoading) return;
    if (activeSrc) {
      await toggleGlobalAudioClip({
        clipId,
        url: activeSrc,
        title,
        kind,
      });
      return;
    }
    if (onRequestPlay) {
      await onRequestPlay();
    }
  };

  const handleResetAndStop = () => {
    stopGlobalAudio(clipId);
  };

  const commitSeek = (rawTime: number) => {
    if (!Number.isFinite(rawTime) || duration <= 0) return;
    const safeTime = Math.max(0, Math.min(rawTime, duration > 0.25 ? duration - 0.15 : duration));
    seekGlobalAudioClip(
      safeTime,
      activeSrc
        ? {
            clipId,
            url: activeSrc,
            title,
            kind,
          }
        : undefined
    );
  };

  const handleRangeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    if (!Number.isFinite(nextTime) || duration <= 0) return;
    if (isPointerDownRef.current) {
      setIsScrubbing(true);
      setScrubPreviewVal(nextTime);
    } else {
      commitSeek(nextTime);
    }
  };

  const finishScrub = () => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (isScrubbing) {
      setIsScrubbing(false);
      commitSeek(scrubPreviewVal);
    }
  };

  const handleCycleRate = () => {
    const idx = PLAYBACK_RATES.indexOf(globalAudio.playbackRate);
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setGlobalAudioPlaybackRate(nextRate);
  };

  const canScrub = Boolean(activeSrc) && duration > 0;

  return (
    <div
      dir="rtl"
      className={`rounded-xl border ${compact ? 'px-2.5 py-2' : 'px-3 py-2.5'} ${styles.wrapper} ${className}`}
    >
      <div className="flex items-center gap-2">
        {/* Play / Pause Button */}
        <button
          type="button"
          onClick={() => void handleTogglePlay()}
          disabled={isLoading || (!activeSrc && !onRequestPlay)}
          title={isPlaying ? 'مکث پخش' : 'پخش / ادامه پخش'}
          className={`${compact ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg flex items-center justify-center shrink-0 transition-all shadow-2xs disabled:opacity-50 ${styles.playBtn}`}
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>

        {/* Track Slider & Time Display */}
        <div className="flex-1 min-w-0 space-y-1">
          {(!compact && (title || isPlaying)) && (
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
              <div className="flex items-center gap-1 min-w-0 truncate">
                <Volume2 className={`w-3 h-3 shrink-0 ${isPlaying ? 'animate-pulse' : 'opacity-70'}`} />
                <span className="truncate">{title || 'پخش صوتی همگام'}</span>
              </div>
              {isPlaying && (
                <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] shrink-0 ${styles.badge}`}>
                  در حال پخش
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2" dir="ltr">
            <span
              className={`text-[10px] font-mono tabular-nums shrink-0 ${styles.timeText}`}
            >
              {formatAudioTimeFa(displayedTime)}
            </span>
            <input
              type="range"
              min={0}
              max={sliderMax}
              step={0.1}
              value={sliderVal}
              disabled={!canScrub}
              onPointerDown={() => {
                if (!canScrub) return;
                isPointerDownRef.current = true;
                setScrubPreviewVal(liveTime);
              }}
              onPointerUp={finishScrub}
              onPointerCancel={finishScrub}
              onBlur={finishScrub}
              onChange={handleRangeChange}
              aria-label="نوار زمان پخش صوت"
              className={`w-full h-1.5 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${styles.trackAccent}`}
            />
            <span
              className={`text-[10px] font-mono tabular-nums shrink-0 opacity-80 ${styles.timeText}`}
            >
              {duration > 0 ? formatAudioTimeFa(duration) : '--:--'}
            </span>
          </div>
        </div>

        {/* Playback Speed (full mode only) */}
        {!compact && (
          <button
            type="button"
            onClick={handleCycleRate}
            title="تغییر سرعت پخش"
            className={`px-1.5 h-7 rounded-lg text-[10px] font-mono font-bold shrink-0 transition-colors ${styles.stopBtn}`}
          >
            {globalAudio.playbackRate}x
          </button>
        )}

        {/* Stop / Reset Button when loaded */}
        {isThisClipLoaded && (
          <button
            type="button"
            onClick={handleResetAndStop}
            title="توقف کامل و بازگشت به ابتدا"
            className={`${compact ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg flex items-center justify-center shrink-0 transition-colors ${styles.stopBtn}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

// Re-export helper in case a parent needs direct play
export { playGlobalAudioClip };
