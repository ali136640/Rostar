import type http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

// Live API (BidiGenerateContent) and /voices require v1beta on @google/genai
let _liveAiClient: GoogleGenAI | null = null;

export function getLiveAiClient(): GoogleGenAI {
  if (!_liveAiClient) {
    _liveAiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return _liveAiClient;
}

export function resetGeminiLiveClients(): void {
  _liveAiClient = null;
  _cachedVoices = null;
}

export type GeminiVoiceOption = {
  id: string;
  displayName: string;
  labelFa: string;
  gender: 'male' | 'female' | 'neutral';
  descriptionFa: string;
  accent?: string;
};

export const CURATED_GEMINI_VOICES: GeminiVoiceOption[] = [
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
  {
    id: 'Enceladus',
    displayName: 'Enceladus',
    labelFa: 'Enceladus · صدای آرام و تن‌دار آقا',
    gender: 'male',
    descriptionFa: 'طبیعی با مکث‌های گفتاری روان',
  },
  {
    id: 'Umbriel',
    displayName: 'Umbriel',
    labelFa: 'Umbriel · صدای متعادل و مستحکم آقا',
    gender: 'male',
    descriptionFa: 'واضح برای توضیح مشخصات فنی و آنالیز خاک',
  },
];

export type LiveTranslateLanguageOption = {
  code: string;
  labelFa: string;
  nativeLabel: string;
  flag: string;
};

export const LIVE_TRANSLATE_LANGUAGES: LiveTranslateLanguageOption[] = [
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

const SUPPORTED_LANG_SET = new Set(LIVE_TRANSLATE_LANGUAGES.map((l) => l.code));

export function normalizeTargetLanguageCode(raw?: string): string {
  const clean = String(raw || '').trim();
  if (SUPPORTED_LANG_SET.has(clean)) return clean;
  if (/^[a-z]{2}(?:-[A-Z]{2,4})?$/.test(clean)) return clean;
  return 'en-US';
}

export function normalizeVoiceName(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'Charon';
  if (/^[a-zA-Z0-9_-]{2,48}$/.test(clean) && !clean.startsWith('voice_') && !clean.startsWith('voicekey_')) {
    return clean;
  }
  return 'Charon';
}

let _cachedVoices: { voices: GeminiVoiceOption[]; fetchedAtMs: number; fromApi: boolean } | null = null;

export async function listGeminiVoices(): Promise<{
  voices: GeminiVoiceOption[];
  fromApi: boolean;
}> {
  if (_cachedVoices && Date.now() - _cachedVoices.fetchedAtMs < 15 * 60 * 1000) {
    return { voices: _cachedVoices.voices, fromApi: _cachedVoices.fromApi };
  }

  if (!String(process.env.GEMINI_API_KEY || '').trim()) {
    return { voices: CURATED_GEMINI_VOICES, fromApi: false };
  }

  try {
    const resp = await getLiveAiClient().voices.list({
      type: ['prebuilt'],
      page_size: 100,
    });
    const apiVoices = Array.isArray(resp?.voices) ? resp.voices : [];
    const curatedMap = new Map(CURATED_GEMINI_VOICES.map((v) => [v.id.toLowerCase(), v]));
    const merged: GeminiVoiceOption[] = [...CURATED_GEMINI_VOICES];
    const seen = new Set(CURATED_GEMINI_VOICES.map((v) => v.id.toLowerCase()));

    for (const v of apiVoices) {
      const id = String(v?.id || '').trim();
      if (!id) continue;
      const lower = id.toLowerCase();
      if (seen.has(lower)) {
        const existing = curatedMap.get(lower);
        if (existing && v?.accent) existing.accent = String(v.accent);
        continue;
      }
      seen.add(lower);
      const rawGender = String(v?.gender || '').toLowerCase();
      const gender: 'male' | 'female' | 'neutral' =
        rawGender === 'female' ? 'female' : rawGender === 'male' ? 'male' : 'neutral';
      merged.push({
        id,
        displayName: String(v?.display_name || id),
        labelFa: `${v?.display_name || id}${gender === 'female' ? ' (خانم)' : gender === 'male' ? ' (آقا)' : ''}`,
        gender,
        descriptionFa: String(v?.description || v?.accent || 'صدای استاندارد Gemini 4 Live'),
        accent: v?.accent ? String(v.accent) : undefined,
      });
    }

    _cachedVoices = {
      voices: merged.slice(0, 80),
      fetchedAtMs: Date.now(),
      fromApi: apiVoices.length > 0,
    };
    return { voices: _cachedVoices.voices, fromApi: _cachedVoices.fromApi };
  } catch {
    return { voices: CURATED_GEMINI_VOICES, fromApi: false };
  }
}

export function ensurePlayableWavBase64(base64Data: string, sampleRate = 24000): string {
  const buf = Buffer.from(base64Data, 'base64');
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    return base64Data;
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + buf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(buf.length, 40);
  return Buffer.concat([header, buf]).toString('base64');
}

export async function transcodeWavBase64ToMp3Base64(
  wavBase64: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const wavBuf = Buffer.from(wavBase64, 'base64');
  const tmpId = randomUUID();
  const tmpWavPath = path.join(os.tmpdir(), `safari-tts-${tmpId}.wav`);
  const tmpMp3Path = path.join(os.tmpdir(), `safari-tts-${tmpId}.mp3`);

  const cleanupTmp = () => {
    try {
      if (fs.existsSync(tmpWavPath)) fs.unlinkSync(tmpWavPath);
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(tmpMp3Path)) fs.unlinkSync(tmpMp3Path);
    } catch {
      // ignore
    }
  };

  try {
    fs.writeFileSync(tmpWavPath, wavBuf);
  } catch {
    cleanupTmp();
    return { audioBase64: wavBase64, mimeType: 'audio/wav' };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { audioBase64: string; mimeType: string }) => {
      if (!settled) {
        settled = true;
        cleanupTmp();
        resolve(res);
      }
    };
    try {
      // Output to a seekable file so ffmpeg writes an exact Xing/LAME duration header
      // preventing browsers from misreporting duration or cutting off timeline playback early.
      const ff = spawn('/usr/bin/ffmpeg', [
        '-y',
        '-i',
        tmpWavPath,
        '-ac',
        '1',
        '-ar',
        '24000',
        '-b:a',
        '64k',
        '-write_xing',
        '1',
        '-id3v2_version',
        '3',
        tmpMp3Path,
      ]);
      const timer = setTimeout(() => {
        try {
          ff.kill('SIGKILL');
        } catch {
          // ignore
        }
        finish({ audioBase64: wavBase64, mimeType: 'audio/wav' });
      }, 20000);
      ff.stderr.on('data', () => {
        // ignore ffmpeg stderr logs
      });
      ff.on('error', () => {
        clearTimeout(timer);
        finish({ audioBase64: wavBase64, mimeType: 'audio/wav' });
      });
      ff.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(tmpMp3Path)) {
          try {
            const mp3Buf = fs.readFileSync(tmpMp3Path);
            if (mp3Buf.length > 0) {
              finish({ audioBase64: mp3Buf.toString('base64'), mimeType: 'audio/mpeg' });
              return;
            }
          } catch {
            // fallback to wav below
          }
        }
        finish({ audioBase64: wavBase64, mimeType: 'audio/wav' });
      });
    } catch {
      finish({ audioBase64: wavBase64, mimeType: 'audio/wav' });
    }
  });
}

export async function transcodeAudioBase64ToPcm16k(
  audioBase64: string,
  mimeType = 'audio/mpeg'
): Promise<Buffer> {
  const cleanB64 = String(audioBase64 || '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .trim();
  const inputBuf = Buffer.from(cleanB64, 'base64');
  const lowerMime = String(mimeType || '').toLowerCase();

  if (lowerMime.includes('pcm') && lowerMime.includes('16000')) {
    return inputBuf;
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const inputArgs: string[] = ['-y'];
    if (lowerMime.includes('wav')) inputArgs.push('-f', 'wav');
    else if (lowerMime.includes('mpeg') || lowerMime.includes('mp3')) inputArgs.push('-f', 'mp3');
    else if (lowerMime.includes('ogg') || lowerMime.includes('opus')) inputArgs.push('-f', 'ogg');
    else if (lowerMime.includes('webm')) inputArgs.push('-f', 'webm');
    else if (lowerMime.includes('pcm') || lowerMime.includes('l16')) {
      inputArgs.push('-f', 's16le', '-ar', '24000', '-ac', '1');
    }

    const ff = spawn('/usr/bin/ffmpeg', [
      ...inputArgs,
      '-i',
      'pipe:0',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-f',
      's16le',
      'pipe:1',
    ]);

    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ff.kill('SIGKILL');
        } catch {
          // ignore
        }
        reject(new Error('FFMPEG_PCM_TIMEOUT'));
      }
    }, 10000);

    ff.stdout.on('data', (c: Buffer) => chunks.push(c));
    ff.stderr.on('data', () => {
      // ignore ffmpeg logs
    });
    ff.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    ff.on('close', (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        const merged = Buffer.concat(chunks);
        if (code === 0 && merged.length > 0) {
          resolve(merged);
        } else {
          reject(new Error('FFMPEG_PCM_DECODE_FAILED'));
        }
      }
    });

    ff.stdin.write(inputBuf);
    ff.stdin.end();
  });
}

function preprocessPersianSpeechText(rawText: string): string {
  const withoutDirectionLines = String(rawText || '')
    // Strip standalone tone / delivery / instruction / audio-direction lines
    .replace(
      /^[ \t]*(?:دستور(?:ات)?\s*(?:لحن|صوت|صدا|گوینده|اجرا|خوانش)?|لحن\s*(?:صدا|گوینده|اجرا|بیان|صحبت|کلی)?|سبک\s*(?:بیان|اجرا|خوانش|صدا)?|تن\s*صدا|سرعت\s*(?:خوانش|گفتار)?|حس\s*و\s*حال|تنظیم(?:ات)?\s*(?:صوت|صدا|لحن)|tone|style|voice\s*(?:style|tone|direction)?|delivery|direction|instruction|prompt)[ \t]*[:：\-][^\n]*$/gim,
      ''
    )
    // Strip leading speaker/script labels while preserving the spoken text on that line
    .replace(
      /^[ \t]*(?:گوینده(?:\s*آقا|\s*خانم)?|متن\s*(?:اصلی|گفتار|صوتی)?|اسکریپت|راوی|speaker|narrator|script|text)[ \t]*[:：\-][ \t]*/gim,
      ''
    )
    // Strip inline stage/tone bracketed or XML cues (e.g. [با لحن گرم], [مکث], <pause>)
    .replace(/\[[^\]]{1,140}\]/g, ' ')
    .replace(/<[^>]{1,100}>/g, ' ')
    // Strip parenthesized tone/pause cues without removing normal product/city parentheses
    .replace(
      /\(\s*(?:با\s*)?(?:لحن|صدای|تن|مکث|تاکید|تأکید|نفس|سرعت|ریتم|آهنگ|حالت|گوینده|tone|style|pause|voice|breath|delivery|slow|fast|warm|calm)\b[^)]{0,110}\)/gi,
      ' '
    );

  return withoutDirectionLines
    .replace(/[*#_`•]/g, ' ')
    .replace(/pH/gi, 'میزان اسیدیته')
    .replace(/EC/gi, 'شوری')
    .replace(/dS\/m/gi, 'دسی‌زیمنس بر متر')
    .replace(/C\/N/gi, 'نسبت کربن به ازت')
    .replace(/km\/h/gi, 'کیلومتر در ساعت')
    .replace(/°C/gi, ' درجه سانتی‌گراد')
    .replace(/ET0/gi, 'میزان تبخیر')
    .replace(/%/g, ' درصد')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitScriptIntoSpeechSegments(text: string, maxChars = 340): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return [clean];

  const sentences = clean
    .split(/(?<=[.!؟؛\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        segments.push(current);
        current = '';
      }
      const words = sentence.split(/\s+/);
      let chunk = '';
      for (const word of words) {
        if ((chunk + ' ' + word).trim().length > maxChars && chunk) {
          segments.push(chunk.trim());
          chunk = word;
        } else {
          chunk = (chunk ? chunk + ' ' : '') + word;
        }
      }
      if (chunk.trim()) segments.push(chunk.trim());
      continue;
    }

    if ((current + ' ' + sentence).trim().length > maxChars && current) {
      segments.push(current.trim());
      current = sentence;
    } else {
      current = (current ? current + ' ' : '') + sentence;
    }
  }

  if (current.trim()) {
    segments.push(current.trim());
  }

  return segments.length > 0 ? segments : [clean];
}

async function synthesizeSingleSegmentWithGemini4Live(params: {
  segmentText: string;
  voiceToneCue: string;
  voiceName: string;
  timeoutMs: number;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let sawTurnComplete = false;
    let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    const audioChunks: Buffer[] = [];
    let hardTimer: ReturnType<typeof setTimeout> | null = null;
    let settleAfterAudioTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (closeSession = true) => {
      if (hardTimer) clearTimeout(hardTimer);
      if (settleAfterAudioTimer) clearTimeout(settleAfterAudioTimer);
      if (closeSession && sessionRef) {
        try {
          sessionRef.close();
        } catch {
          // ignore close errors
        }
        sessionRef = null;
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup(true);
      reject(err);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      const pcmBuffer = Buffer.concat(audioChunks);
      cleanup(true);
      if (pcmBuffer.length < 320) {
        reject(new Error('EMPTY_GEMINI4_LIVE_AUDIO'));
        return;
      }
      resolve(pcmBuffer);
    };

    const scheduleSettleIfTurnComplete = () => {
      if (!sawTurnComplete || audioChunks.length === 0) return;
      if (settleAfterAudioTimer) clearTimeout(settleAfterAudioTimer);
      settleAfterAudioTimer = setTimeout(succeed, 380);
    };

    hardTimer = setTimeout(() => {
      if (sawTurnComplete && audioChunks.length > 0) {
        succeed();
      } else {
        // Never return partial/truncated mid-sentence audio on timeout
        fail(new Error('GEMINI4_LIVE_INCOMPLETE_OR_TIMEOUT'));
      }
    }, params.timeoutMs);

    void getLiveAiClient()
      .live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: params.voiceName },
            },
          },
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          systemInstruction: `You are a strict verbatim Persian text-to-speech reader.
Apply a ${params.voiceToneCue} silently in your vocal delivery only—NEVER speak, repeat, or mention any word about tone, style, role, or instructions aloud.
CRITICAL RULES:
- Speak ONLY the exact Persian text from the user message, word-for-word from first word to last word.
- NEVER add greetings, confirmations («حتماً»، «بله»، «باشه»، «در ادامه»), introductions, speaker labels, stage directions, or commentary.
- Do not skip, shorten, or paraphrase any part of the text.`,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            let gotAudioInMsg = false;
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                gotAudioInMsg = true;
              }
            }
            if (sc?.turnComplete || (sc as any)?.generationComplete) {
              sawTurnComplete = true;
            }
            if (sawTurnComplete && (gotAudioInMsg || sc?.turnComplete || (sc as any)?.generationComplete)) {
              scheduleSettleIfTurnComplete();
            }
          },
          onerror: (errEvent) => {
            const msg = String((errEvent as any)?.message || (errEvent as any)?.error || 'GEMINI4_LIVE_ERROR');
            fail(new Error(msg));
          },
          onclose: (closeEvt) => {
            if (!settled) {
              if (sawTurnComplete && audioChunks.length > 0) {
                succeed();
              } else {
                const reason = String((closeEvt as any)?.reason || 'GEMINI4_LIVE_CLOSED');
                fail(new Error(reason));
              }
            }
          },
        },
      })
      .then((session) => {
        if (settled) {
          try {
            session.close();
          } catch {
            // ignore
          }
          return;
        }
        sessionRef = session;
        // Send ONLY the clean verbatim text in the user turn so no prompt wrapper can ever be spoken aloud
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [{ text: params.segmentText }],
            },
          ],
          turnComplete: true,
        });
      })
      .catch((err) => {
        fail(err instanceof Error ? err : new Error(String(err || 'GEMINI4_LIVE_CONNECT_FAILED')));
      });
  });
}

export async function synthesizeWithGemini4LiveNarration(params: {
  scriptText: string;
  mode?: string;
  voiceName?: string;
  storeName?: string;
  timeoutMs?: number;
}): Promise<{ pcmBuffer: Buffer; modelUsed: 'gemini-4-live'; voiceName: string }> {
  const voiceName = normalizeVoiceName(params.voiceName);
  const cleanText = preprocessPersianSpeechText(params.scriptText);
  if (!cleanText) {
    throw new Error('EMPTY_SPEECH_TEXT');
  }
  const mode = params.mode || 'product';
  const voiceToneCue =
    mode === 'weather'
      ? 'clear and steady Persian broadcast tone'
      : mode === 'tip'
      ? 'clear and friendly Persian educational tone'
      : 'clear and natural Persian narration tone';

  // Split long narration cleanly at sentence boundaries so Gemini 4 Live never skips or truncates long scripts
  const segments = splitScriptIntoSpeechSegments(cleanText, 340);
  const pcmParts: Buffer[] = [];
  const gapSilence = Buffer.alloc(24000 * 2 * 0.14); // 140ms natural breath pause at 24kHz 16-bit mono

  for (let i = 0; i < segments.length; i++) {
    const segBuf = await synthesizeSingleSegmentWithGemini4Live({
      segmentText: segments[i],
      voiceToneCue,
      voiceName,
      timeoutMs: Math.max(32000, params.timeoutMs || 40000),
    });
    if (i > 0) pcmParts.push(gapSilence);
    pcmParts.push(segBuf);
  }

  return {
    pcmBuffer: Buffer.concat(pcmParts),
    modelUsed: 'gemini-4-live',
    voiceName,
  };
}

const ttsModelCooldownUntil = new Map<string, number>();

export async function synthesizeSpeechToMp3WithGemini4(params: {
  scriptText: string;
  mode?: string;
  voiceName?: string;
  storeName?: string;
  voiceEngine?: 'gemini-4-live';
}): Promise<
  | {
      ok: true;
      buffer: Buffer;
      audioBase64: string;
      mimeType: string;
      modelUsed: 'gemini-4-live';
      voiceName: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code: string;
      retryable: boolean;
      retryAfterSec: number;
    }
> {
  if (!String(process.env.GEMINI_API_KEY || '').trim()) {
    return {
      ok: false,
      status: 503,
      error: 'سرویس تولید صدای هوش مصنوعی در حال حاضر در سرور پیکربندی نشده است.',
      code: 'NO_API_KEY',
      retryable: false,
      retryAfterSec: 0,
    };
  }

  const voiceName = normalizeVoiceName(params.voiceName);
  const mode = params.mode || 'product';
  const ttsInputText = preprocessPersianSpeechText(params.scriptText);
  if (!ttsInputText) {
    return {
      ok: false,
      status: 400,
      error: 'متن معتبر برای تولید صدا وجود ندارد.',
      code: 'EMPTY_TEXT',
      retryable: false,
      retryAfterSec: 0,
    };
  }

  const keyTag = (process.env.GEMINI_API_KEY || '').slice(-8);
  const liveCooldownKey = `gemini-4-live:${keyTag}`;
  const nowMs = Date.now();
  const liveCooldown = ttsModelCooldownUntil.get(liveCooldownKey) || 0;

  let lastTtsError: any = null;
  let isDailyQuotaExhausted = false;
  let suggestedRetrySec = 6;
  let attemptedAny = false;

  const extractRetryAfterSec = (msg: string): number => {
    const m = /retry(?:\s*in|Delay["':\s]+)(\d+(?:\.\d+)?)s/i.exec(msg);
    if (m) return Math.min(20, Math.max(2, Math.ceil(Number(m[1]))));
    return 6;
  };

  if (liveCooldown <= nowMs) {
    attemptedAny = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const liveRes = await synthesizeWithGemini4LiveNarration({
          scriptText: ttsInputText,
          mode,
          voiceName,
          storeName: params.storeName,
          timeoutMs: 42000,
        });
        const wavBase64 = ensurePlayableWavBase64(liveRes.pcmBuffer.toString('base64'), 24000);
        const mp3 = await transcodeWavBase64ToMp3Base64(wavBase64);
        return {
          ok: true,
          buffer: Buffer.from(mp3.audioBase64, 'base64'),
          audioBase64: mp3.audioBase64,
          mimeType: mp3.mimeType,
          modelUsed: 'gemini-4-live',
          voiceName,
        };
      } catch (liveErr: any) {
        lastTtsError = liveErr;
        const errMsg = String(liveErr?.message || liveErr || '');
        if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
          break;
        }
        if (/PerDay|FreeTier|GenerateRequestsPerDay/i.test(errMsg)) {
          isDailyQuotaExhausted = true;
          ttsModelCooldownUntil.set(liveCooldownKey, Date.now() + 1000 * 60 * 5);
          break;
        }
        if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
          const waitSec = extractRetryAfterSec(errMsg);
          suggestedRetrySec = waitSec;
          if (attempt === 0 && waitSec <= 10) {
            await new Promise((resolve) => setTimeout(resolve, waitSec * 1000 + 350));
            continue;
          }
          ttsModelCooldownUntil.set(liveCooldownKey, Date.now() + 1000 * 25);
          break;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          continue;
        }
        break;
      }
    }
  }

  const msg = String(lastTtsError?.message || lastTtsError || '');
  const isQuota = !attemptedAny || isDailyQuotaExhausted || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
  const isAuth = msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403');
  const isBusy =
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('TIMEOUT') ||
    msg.includes('GEMINI4_LIVE_INCOMPLETE_OR_TIMEOUT');
  const retryable = !isAuth && !isDailyQuotaExhausted;
  const userFriendlyError = isDailyQuotaExhausted
    ? 'سهمیه روزانه کلید رایگان گوگل AI Studio برای تولید صوت تکمیل شده است؛ می‌توانید از «آپلود فایل صوتی MP3» استفاده کنید یا کلید دارای صورت‌حساب متصل نمایید.'
    : isQuota
    ? 'محدودیت سرعت درخواست لحظه‌ای (RPM) سرویس Gemini 4 Live؛ چند ثانیه صبر و مجدداً تلاش می‌شود.'
    : isAuth
    ? 'کلید API گوگل AI Studio نامعتبر یا غیرفعال است؛ لطفاً کلید معتبر را در تنظیمات متصل کنید.'
    : isBusy
    ? 'سرویس تولید صدای Gemini 4 Live موقتاً شلوغ است؛ مجدداً تلاش کنید.'
    : 'فایل صوتی از سرویس Gemini 4 Live دریافت نشد. لطفاً اتصال شبکه را بررسی کنید.';

  return {
    ok: false,
    status: isQuota ? 429 : isAuth ? 403 : isBusy ? 503 : 502,
    error: userFriendlyError,
    code: isDailyQuotaExhausted
      ? 'DAILY_QUOTA_EXCEEDED'
      : isQuota
      ? 'RATE_LIMIT_RPM'
      : isAuth
      ? 'API_KEY_INVALID'
      : isBusy
      ? 'UNAVAILABLE'
      : 'TTS_FAILED',
    retryable,
    retryAfterSec: isQuota ? suggestedRetrySec : 3,
  };
}

export async function translateSpeechWithGemini4Live(params: {
  audioBase64?: string;
  mimeType?: string;
  sourceText?: string;
  targetLanguageCode: string;
  voiceName?: string;
}): Promise<
  | {
      ok: true;
      audioBase64: string;
      mimeType: string;
      inputTranscript: string;
      outputTranscript: string;
      targetLanguageCode: string;
      modelUsed: 'gemini-4-live-translate';
    }
  | {
      ok: false;
      status: number;
      error: string;
    }
> {
  if (!String(process.env.GEMINI_API_KEY || '').trim()) {
    return {
      ok: false,
      status: 503,
      error: 'سرویس ترجمه صوتی Gemini 4 Live Translate در سرور پیکربندی نشده است.',
    };
  }

  const targetLanguageCode = normalizeTargetLanguageCode(params.targetLanguageCode);
  let sourceAudioB64 = String(params.audioBase64 || '').trim();
  let sourceMime = String(params.mimeType || 'audio/mpeg').trim();

  // Strictly only 16kHz PCM audio input is accepted by gemini-4-live-translate:
  // If only text was supplied, synthesize source audio first via Gemini 4 Live.
  if (!sourceAudioB64 && params.sourceText && params.sourceText.trim().length >= 2) {
    const srcTts = await synthesizeSpeechToMp3WithGemini4({
      scriptText: params.sourceText.trim(),
      mode: 'product',
      voiceName: params.voiceName,
      voiceEngine: 'gemini-4-live',
    });
    if (!srcTts.ok) {
      return { ok: false, status: srcTts.status, error: srcTts.error };
    }
    sourceAudioB64 = srcTts.audioBase64;
    sourceMime = srcTts.mimeType;
  }

  if (!sourceAudioB64) {
    return {
      ok: false,
      status: 400,
      error: 'فایل صوتی یا متن مبدا برای ترجمه با Gemini 4 Live Translate الزامی است.',
    };
  }

  let pcm16kBuf: Buffer;
  try {
    pcm16kBuf = await transcodeAudioBase64ToPcm16k(sourceAudioB64, sourceMime);
  } catch (err: any) {
    return {
      ok: false,
      status: 400,
      error: `تبدیل صوت مبدا به فرمت 16kHz PCM ناموفق بود: ${err?.message || 'خطای فرمت صوت'}`,
    };
  }

  const presetVoice = params.voiceName ? normalizeVoiceName(params.voiceName) : '';

  try {
    const translated = await new Promise<{
      pcmBuffer: Buffer;
      inputTranscript: string;
      outputTranscript: string;
    }>((resolve, reject) => {
      let settled = false;
      let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
      const outAudioChunks: Buffer[] = [];
      let inputTranscript = '';
      let outputTranscript = '';
      let hardTimer: ReturnType<typeof setTimeout> | null = null;
      let settleTimer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (hardTimer) clearTimeout(hardTimer);
        if (settleTimer) clearTimeout(settleTimer);
        if (sessionRef) {
          try {
            sessionRef.close();
          } catch {
            // ignore
          }
          sessionRef = null;
        }
      };

      const finishOk = () => {
        if (settled) return;
        settled = true;
        const pcmBuffer = Buffer.concat(outAudioChunks);
        cleanup();
        if (pcmBuffer.length < 320) {
          reject(new Error('خروجی صوتی از مدل Gemini 4 Live Translate دریافت نشد.'));
          return;
        }
        resolve({
          pcmBuffer,
          inputTranscript: inputTranscript.trim(),
          outputTranscript: outputTranscript.trim(),
        });
      };

      const finishErr = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      hardTimer = setTimeout(() => {
        if (outAudioChunks.length > 0) finishOk();
        else finishErr(new Error('زمان انتظار پاسخ سرویس Gemini 4 Live Translate به پایان رسید.'));
      }, 32000);

      void getLiveAiClient()
        .live.connect({
          model: 'gemini-4-live-translate',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...(presetVoice
              ? {
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: presetVoice },
                    },
                  },
                }
              : {}),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const sc = message.serverContent;
              if (sc?.inputTranscription?.text) {
                inputTranscript += sc.inputTranscription.text;
              }
              if (sc?.outputTranscription?.text) {
                outputTranscript += sc.outputTranscription.text;
              }
              for (const part of sc?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  outAudioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                }
              }
              if (sc?.turnComplete && outAudioChunks.length > 0) {
                if (settleTimer) clearTimeout(settleTimer);
                settleTimer = setTimeout(finishOk, 250);
              }
            },
            onerror: (errEvt) => {
              finishErr(
                new Error(String((errEvt as any)?.message || (errEvt as any)?.error || 'LIVE_TRANSLATE_ERROR'))
              );
            },
            onclose: () => {
              if (!settled) {
                if (outAudioChunks.length > 0) finishOk();
                else finishErr(new Error('اتصال Gemini 4 Live Translate پیش از دریافت صوت بسته شد.'));
              }
            },
          },
        })
        .then(async (session) => {
          if (settled) {
            try {
              session.close();
            } catch {
              // ignore
            }
            return;
          }
          sessionRef = session;
          // Stream 16kHz PCM audio in ~100ms chunks (3200 bytes at 16kHz mono s16le)
          const CHUNK_BYTES = 3200;
          for (let offset = 0; offset < pcm16kBuf.length && !settled; offset += CHUNK_BYTES) {
            const slice = pcm16kBuf.subarray(offset, Math.min(offset + CHUNK_BYTES, pcm16kBuf.length));
            session.sendRealtimeInput({
              audio: {
                data: slice.toString('base64'),
                mimeType: 'audio/pcm;rate=16000',
              },
            });
            await new Promise((r) => setTimeout(r, 15));
          }
          if (!settled) {
            const silencePad = Buffer.alloc(6400); // 200ms trailing silence for VAD flush
            session.sendRealtimeInput({
              audio: {
                data: silencePad.toString('base64'),
                mimeType: 'audio/pcm;rate=16000',
              },
            });
            session.sendRealtimeInput({ audioStreamEnd: true });
          }
        })
        .catch((err) => {
          finishErr(err instanceof Error ? err : new Error(String(err)));
        });
    });

    const wavBase64 = ensurePlayableWavBase64(translated.pcmBuffer.toString('base64'), 24000);
    const mp3 = await transcodeWavBase64ToMp3Base64(wavBase64);
    return {
      ok: true,
      audioBase64: mp3.audioBase64,
      mimeType: mp3.mimeType,
      inputTranscript: translated.inputTranscript,
      outputTranscript: translated.outputTranscript,
      targetLanguageCode,
      modelUsed: 'gemini-4-live-translate',
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      error: err?.message || 'خطا در ترجمه صوتی با سرویس Gemini 4 Live Translate',
    };
  }
}

export function attachGeminiLiveWebSocketServer(
  httpServer: http.Server,
  deps: {
    resolveAllowedOrigin: (origin?: string) => string | null;
    getLiveConsultationContext: () => string;
    getStoreName?: () => string;
  }
): () => void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const activePerIp = new Map<string, number>();

  const getUpgradeIp = (req: http.IncomingMessage): string => {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || req.socket?.remoteAddress || 'unknown';
  };

  const isAllowedUpgradeOrigin = (req: http.IncomingMessage): boolean => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (!origin) return true;
    if (deps.resolveAllowedOrigin(origin)) return true;
    try {
      const u = new URL(origin);
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
      if (reqHost && u.host.toLowerCase() === reqHost) return true;
    } catch {
      return false;
    }
    return false;
  };

  const handleUpgrade = (req: http.IncomingMessage, socket: any, head: Buffer) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      return;
    }

    const isLive = pathname === '/api/ws/gemini-live' || pathname === '/ws/gemini-live';
    const isTranslate =
      pathname === '/api/ws/gemini-live-translate' || pathname === '/ws/gemini-live-translate';

    if (!isLive && !isTranslate) {
      return;
    }

    if (!isAllowedUpgradeOrigin(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const ip = getUpgradeIp(req);
    const current = activePerIp.get(ip) || 0;
    if (current >= 4) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  };

  httpServer.on('upgrade', handleUpgrade);

  wss.on('connection', async (clientWs: WebSocket, req: http.IncomingMessage) => {
    const ip = getUpgradeIp(req);
    activePerIp.set(ip, (activePerIp.get(ip) || 0) + 1);

    let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let closed = false;
    let maxSessionTimer: ReturnType<typeof setTimeout> | null = null;

    const sendJson = (payload: Record<string, unknown>) => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {
        // ignore send errors
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (maxSessionTimer) clearTimeout(maxSessionTimer);
      const count = activePerIp.get(ip) || 1;
      if (count <= 1) activePerIp.delete(ip);
      else activePerIp.set(ip, count - 1);

      if (sessionRef) {
        try {
          sessionRef.close();
        } catch {
          // ignore
        }
        sessionRef = null;
      }
      if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
        try {
          clientWs.close();
        } catch {
          // ignore
        }
      }
    };

    maxSessionTimer = setTimeout(() => {
      sendJson({
        type: 'error',
        message: 'سقف زمان هر نشست صوتی زنده (۶ دقیقه) به پایان رسید؛ برای ادامه مجدداً متصل شوید.',
      });
      cleanup();
    }, 6 * 60 * 1000);

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    if (!String(process.env.GEMINI_API_KEY || '').trim()) {
      sendJson({
        type: 'error',
        message: 'سرویس صوتی Gemini 4 Live در سرور پیکربندی نشده است.',
      });
      cleanup();
      return;
    }

    let urlObj: URL;
    try {
      urlObj = new URL(req.url || '/', 'http://localhost');
    } catch {
      cleanup();
      return;
    }

    const isTranslateMode =
      urlObj.pathname === '/api/ws/gemini-live-translate' ||
      urlObj.pathname === '/ws/gemini-live-translate';

    const rawVoice = urlObj.searchParams.get('voice') || urlObj.searchParams.get('voiceName') || '';
    const presetVoice = rawVoice ? normalizeVoiceName(rawVoice) : 'Charon';
    const targetLanguageCode = normalizeTargetLanguageCode(
      urlObj.searchParams.get('targetLanguageCode') || urlObj.searchParams.get('lang') || 'en-US'
    );
    const cityHint = String(urlObj.searchParams.get('city') || '').trim().slice(0, 60);
    const provinceHint = String(urlObj.searchParams.get('province') || '').trim().slice(0, 60);
    const customerNameHint = String(urlObj.searchParams.get('name') || '').trim().slice(0, 60);

    const modelName = isTranslateMode ? 'gemini-4-live-translate' : 'gemini-4-live';
    const catalogContext = isTranslateMode ? '' : deps.getLiveConsultationContext();
    const locationLine =
      cityHint || provinceHint
        ? `\nموقعیت فعلی کاربر: ${provinceHint ? `استان ${provinceHint} - ` : ''}${cityHint || ''}`
        : '';
    const userLine = customerNameHint ? `\nنام مخاطب: ${customerNameHint}` : '';

    const activeBrand = String(deps.getStoreName?.() || '').trim() || 'روستار';
    const systemInstruction = isTranslateMode
      ? undefined
      : `شما کارشناس ارشد خاک‌شناسی، کودهای زیستی، ورمیکمپوست و باغبانی مجموعه «${activeBrand}» هستید.
پاسخ‌ها را به زبان فارسی طبیعی، صمیمی، علمی، کوتاه و کاربردی (مناسب مکالمه صوتی زنده) بیان کنید.
${userLine}${locationLine}
${catalogContext}`.trim();

    try {
      const liveConfig = isTranslateMode
        ? {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...(rawVoice
              ? {
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: presetVoice },
                    },
                  },
                }
              : {}),
          }
        : {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.MINIMAL,
            },
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: presetVoice },
              },
            },
            systemInstruction,
          };

      const session = await getLiveAiClient().live.connect({
        model: modelName,
        config: liveConfig,
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              sendJson({ type: 'inputTranscript', text: sc.inputTranscription.text });
            }
            if (sc?.outputTranscription?.text) {
              sendJson({ type: 'outputTranscript', text: sc.outputTranscription.text });
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({ type: 'audio', audio: part.inlineData.data });
              }
            }
            if (sc?.interrupted) {
              sendJson({ type: 'interrupted', interrupted: true });
            }
            if (sc?.turnComplete) {
              sendJson({ type: 'turnComplete', turnComplete: true });
            }
          },
          onerror: (errEvt) => {
            const msg = String((errEvt as any)?.message || (errEvt as any)?.error || 'خطای اتصال زنده جمنای');
            sendJson({ type: 'error', message: msg });
            cleanup();
          },
          onclose: () => {
            cleanup();
          },
        },
      });

      if (closed) {
        try {
          session.close();
        } catch {
          // ignore
        }
        return;
      }

      sessionRef = session;
      sendJson({
        type: 'ready',
        model: modelName,
        voiceName: presetVoice,
        targetLanguageCode: isTranslateMode ? targetLanguageCode : 'fa-IR',
      });

      clientWs.on('message', (raw) => {
        if (closed || !sessionRef) return;
        let parsed: any;
        try {
          parsed = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (!parsed || typeof parsed !== 'object') return;

        if (typeof parsed.audio === 'string' && parsed.audio.length > 0 && parsed.audio.length <= 140000) {
          sessionRef.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
          return;
        }

        if (parsed.audioStreamEnd === true) {
          sessionRef.sendRealtimeInput({ audioStreamEnd: true });
          return;
        }

        // Strict safeguard: gemini-4-live-translate accepts ONLY 16kHz PCM audio input
        if (!isTranslateMode && typeof parsed.text === 'string' && parsed.text.trim()) {
          const cleanPrompt = parsed.text.trim().slice(0, 1500);
          sessionRef.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
            turnComplete: true,
          });
        }
      });
    } catch (err: any) {
      sendJson({
        type: 'error',
        message: err?.message || 'برقراری ارتباط با سرویس Gemini 4 Live ناموفق بود.',
      });
      cleanup();
    }
  });

  return () => {
    httpServer.off('upgrade', handleUpgrade);
    for (const c of wss.clients) {
      try {
        c.close();
      } catch {
        // ignore
      }
    }
    try {
      wss.close();
    } catch {
      // ignore
    }
  };
}
