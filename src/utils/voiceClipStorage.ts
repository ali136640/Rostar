import { StoreProduct, VoiceClip } from '../types/storefront';
import { GoldenTipItem } from '../data/agriculturalGoldenTips';
import { parseJsonResponseSafe } from './safeFetchJson';
import { formatDeviceDateTime } from './deviceTime';
import { resolveApiUrl } from './apiBase';
import { getAdminAuthHeaders } from './sessionTokenStore';
import { isRunningInIframe } from './localStudioFs';
import { stopGlobalAudio } from './globalAudioManager';

const IDB_NAME = 'safari_biotech_voice_cache_v1';
const IDB_STORE = 'clips';
const VOICE_INDEX_CACHE_KEY = 'safari_voice_clip_index_v1';
const VOICE_ARCHIVE_DOWNLOAD_META_KEY = 'safari_voice_archive_last_download_v1';
const VOICE_INDEX_TTL_MS = 10 * 60 * 1000; // 10 minutes metadata index cache

export type VoiceArchiveDownloadMeta = {
  downloadedAtIso: string;
  downloadedAtFa: string;
  downloadedAtMs: number;
  clipCount: number;
  locationLabel?: string;
};

export function getLatestVoiceArchiveDownloadMeta(): VoiceArchiveDownloadMeta | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(VOICE_ARCHIVE_DOWNLOAD_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.downloadedAtMs === 'number') {
      return parsed as VoiceArchiveDownloadMeta;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function recordVoiceArchiveDownloadMeta(params: {
  clipCount: number;
  locationLabel?: string;
}): VoiceArchiveDownloadMeta {
  const now = new Date();
  const meta: VoiceArchiveDownloadMeta = {
    downloadedAtIso: now.toISOString(),
    downloadedAtFa: formatDeviceDateTime(now),
    downloadedAtMs: now.getTime(),
    clipCount: Math.max(0, Number(params.clipCount) || 0),
    locationLabel: params.locationLabel ? String(params.locationLabel).trim().slice(0, 140) : undefined,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VOICE_ARCHIVE_DOWNLOAD_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // ignore storage quota errors
  }
  return meta;
}

export type VoiceClipIndexEntry = {
  kind: 'product' | 'tip' | 'weather';
  targetId: string;
  scriptText: string;
  updatedAt: string;
  telegramFileId?: string;
  telegramSynced?: boolean;
  source?: 'telegram' | 'cloud' | 'local';
};

export const VOICE_CLIP_UPDATED_EVENT = 'safari_voice_clip_updated';

export type TelegramVoiceSyncResult = {
  ok: boolean;
  telegramSynced: boolean;
  localCached?: boolean;
  telegramFileId?: string;
  deduplicated?: boolean;
  retryAfterSec?: number;
  error?: string;
};

export type VoiceClipSaveOutcome = VoiceClip & {
  telegramSynced: boolean;
  telegramFileId?: string;
  telegramError?: string;
};

export function inferAudioMimeFromFile(file: { type?: string; name?: string }): string {
  const rawType = String(file?.type || '').trim().toLowerCase();
  if (rawType && rawType !== 'application/octet-stream' && rawType !== 'audio/*') {
    return rawType;
  }
  const name = String(file?.name || '').trim().toLowerCase();
  if (name.endsWith('.wav')) return 'audio/wav';
  if (name.endsWith('.ogg') || name.endsWith('.oga')) return 'audio/ogg';
  if (name.endsWith('.opus')) return 'audio/opus';
  if (name.endsWith('.m4a') || name.endsWith('.mp4')) return 'audio/mp4';
  if (name.endsWith('.aac')) return 'audio/aac';
  if (name.endsWith('.webm')) return 'audio/webm';
  if (name.endsWith('.flac')) return 'audio/flac';
  if (name.endsWith('.amr')) return 'audio/amr';
  if (name.endsWith('.3gp') || name.endsWith('.3gpp')) return 'audio/3gpp';
  return 'audio/mpeg';
}

export async function saveVoiceClipToTelegramDb(
  clip: VoiceClip,
  skipMasterPin = false,
  productMeta?: { voiceIntroText?: string; voiceUpdatedAt?: string }
): Promise<TelegramVoiceSyncResult> {
  const attemptOnce = async (): Promise<TelegramVoiceSyncResult> => {
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/db/voice-clip'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ clip, skipMasterPin, productMeta }),
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(90000) : undefined,
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        telegramSynced?: boolean;
        localCached?: boolean;
        telegramFileId?: string;
        deduplicated?: boolean;
        retryAfterSec?: number;
        error?: string;
      }>(resp, 'خطا در ذخیره فایل صوتی در تلگرام');
      const data = parsed.data;
      const synced = Boolean(data?.telegramSynced ?? (parsed.ok && data?.ok && data?.telegramFileId));
      return {
        ok: Boolean(parsed.ok && data?.ok),
        telegramSynced: synced,
        localCached: Boolean(data?.localCached ?? parsed.ok),
        telegramFileId: data?.telegramFileId,
        deduplicated: data?.deduplicated,
        retryAfterSec: data?.retryAfterSec,
        error: synced ? undefined : (data?.error || parsed.errorMessage || 'خطا در ارسال فایل صوتی به تلگرام'),
      };
    } catch (err: any) {
      return {
        ok: false,
        telegramSynced: false,
        error: err?.message || 'خطا در ارتباط با سرویس تلگرام',
      };
    }
  };

  const first = await attemptOnce();
  if (first.telegramSynced) return first;

  const waitMs = Math.min(25, Math.max(1.2, Number(first.retryAfterSec || 1.2))) * 1000;
  await new Promise((r) => setTimeout(r, waitMs));
  const second = await attemptOnce();
  return second.telegramSynced ? second : { ...second, error: second.error || first.error };
}

async function fetchVoiceClipFromTelegramDb(clipId: string): Promise<VoiceClip | null> {
  try {
    const resp = await fetch(resolveApiUrl(`/api/telegram/db/voice-clip/${encodeURIComponent(clipId)}`));
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (data?.ok && data?.clip && data.clip.audioBase64) {
      return data.clip as VoiceClip;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchVoiceIndexFromTelegramDb(): Promise<Record<string, VoiceClipIndexEntry> | null> {
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/voice-index'), { cache: 'no-store' });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (data?.ok && data?.entries && typeof data.entries === 'object') {
      return data.entries as Record<string, VoiceClipIndexEntry>;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildProductVoiceClipId(productId: string): string {
  return `prod_${productId}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

export function buildTipVoiceClipId(tipId: string): string {
  return `tip_${tipId}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

export function buildWeatherVoiceClipId(cityOrDefault = 'general'): string {
  const safe = (cityOrDefault || 'general')
    .replace(/[\u0600-\u06FF\s]+/g, (m) => {
      // Deterministic lightweight ASCII slug for Persian city names + general key
      let hash = 0;
      for (let i = 0; i < m.length; i++) {
        hash = (hash * 31 + m.charCodeAt(i)) >>> 0;
      }
      return `c${hash.toString(36)}`;
    })
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
  return `weather_${safe || 'general'}`.slice(0, 128);
}

/**
 * Generates a 100% product-specific, natural conversational Persian introduction script
 * tailored strictly to this product's own category, description, highlights, and specifications.
 */
export function buildProductSpecificVoiceScript(prod: StoreProduct): string {
  if (prod.voiceIntroText && prod.voiceIntroText.trim().length >= 20) {
    return prod.voiceIntroText.trim();
  }

  const cleanHighlight1 = (prod.highlights?.[0] || '')
    .replace(/pH/gi, 'میزان اسیدیته')
    .replace(/EC/gi, 'شوری خاک')
    .replace(/%/g, ' درصد')
    .trim();
  const cleanHighlight2 = (prod.highlights?.[1] || '')
    .replace(/pH/gi, 'میزان اسیدیته')
    .replace(/EC/gi, 'شوری خاک')
    .replace(/%/g, ' درصد')
    .trim();
  const cleanDesc = (prod.description || prod.tagline || '')
    .replace(/pH/gi, 'میزان اسیدیته')
    .replace(/EC/gi, 'شوری')
    .replace(/dS\/m/gi, 'دسی‌زیمنس بر متر')
    .replace(/C\/N/gi, 'نسبت کربن به ازت')
    .replace(/%/g, ' درصد')
    .trim();

  const availablePkgs = prod.packagingOptions
    .filter((p) => !p.isOutOfStock)
    .slice(0, 2)
    .map((p) => p.weightOrVolume)
    .join(' و ');

  const catSpecificTip: Record<string, string> = {
    vermicompost:
      'این ورمی‌کمپوست خالص را می‌توانید به صورت مستقیم در چالکود پای درخت یا مخلوط با خاک گلدان استفاده کنید تا جذب ریشه به حداکثر برسد.',
    compost:
      'به دلیل پاستوریزه شدن در دمای بالا، این کمپوست بدون بذر علف هرز بوده و برای اصلاح بافت خاک‌های رسی و شنی در فصل آماده‌سازی زمین فوق‌العاده است.',
    liquid:
      'این عصاره مایع صددرصد محلول است و می‌توانید بدون نگرانی از گرفتگی نازل‌ها، در آبیاری قطره‌ای یا محلول‌پاشی برگی به کار ببرید.',
    mineral:
      'زئولیت شکری با جذب نمک و سدیم اضافی آب و خاک، ریشه را از سوختگی نجات داده و ماندگاری رطوبت پای گیاه را افزایش می‌دهد.',
    substrate:
      'این بستر سبک و بافرشده با تهویه عالی، انتخاب ایده‌آلی برای گیاهان حساس آپارتمانی، ارکیده، بلوبری و سالن‌های پرورش قارچ است.',
    starter:
      'این کرم‌های خاکی زنده به همراه بستر مادری غنی و کوکون فراوان با بسته‌بندی هوادهی‌شده به صورت زنده به سراسر کشور ارسال می‌شوند.',
  };

  const brandName = 'رُستار';
  const closingGuidance =
    catSpecificTip[prod.category] ||
    (cleanDesc ? cleanDesc.split('۔')[0].split('.')[0] + '.' : `هم‌اکنون با تضمین کیفیت مستقیم از کارگاه ${brandName} قابل سفارش است.`);

  const parts = [
    `سلام و درود خدمت شما همراه گرامی فروشگاه ${brandName}.`,
    `معرفی محصول «${prod.name}» از دسته ${prod.categoryLabel}.`,
    cleanDesc ? `${cleanDesc.slice(0, 220)}.` : '',
    cleanHighlight1
      ? `از ویژگی‌های شاخص این محصول می‌توان به ${cleanHighlight1}${cleanHighlight2 ? ' و ' + cleanHighlight2 : ''} اشاره کرد.`
      : '',
    closingGuidance,
    availablePkgs ? `این محصول هم‌اکنون در بسته‌بندی‌های ${availablePkgs} آماده ثبت سفارش است.` : '',
  ].filter(Boolean);

  return parts.join(' ');
}

export function buildProductSpecificVoiceScriptWithBrand(
  prod: StoreProduct,
  storeName?: string
): string {
  const brand = String(storeName || 'رُستار').trim() || 'رُستار';
  return buildProductSpecificVoiceScript(prod)
    .replace(/فروشگاه رُستار/g, brand.startsWith('فروشگاه') ? brand : `فروشگاه ${brand}`)
    .replace(/کارگاه رُستار/g, brand.startsWith('کارگاه') ? brand : `کارگاه ${brand}`);
}

export function buildTipVoiceScript(tip: GoldenTipItem, storeName?: string): string {
  const brand = String(storeName || 'رُستار').trim() || 'رُستار';
  const workshopPhrase = brand.startsWith('کارگاه') ? brand : `کارگاه ${brand}`;
  const stepsText = tip.steps.slice(0, 3).join(' سپس ');
  return [
    `نکته طلایی ${tip.categoryLabel}: ${tip.title}.`,
    tip.summary,
    `ترفند تخصصی ${workshopPhrase}: ${tip.goldenTrick}`,
    stepsText ? `مراحل اجرا: ${stepsText}` : '',
    `نکته احتیاطی مهم: ${tip.commonMistake}`,
  ]
    .filter(Boolean)
    .join(' ');
}

function openClipsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function getLocalCachedVoiceClip(clipId: string): Promise<VoiceClip | null> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(clipId);
      req.onsuccess = () => resolve((req.result as VoiceClip) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function getAllLocalCachedVoiceClips(): Promise<VoiceClip[]> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as VoiceClip[]) : [];
        resolve(list.filter((c) => Boolean(c && c.id && c.audioBase64)));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function setLocalCachedVoiceClip(clip: VoiceClip): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(clip);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage quota failures
  }
}

export async function deleteLocalCachedVoiceClips(clipIds: string[]): Promise<void> {
  const cleanIds = Array.from(new Set(clipIds.map((id) => String(id || '').trim()).filter(Boolean)));
  if (cleanIds.length === 0) return;
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      for (const id of cleanIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore IndexedDB delete failures
  }
}

export async function clearAllLocalCachedVoiceClips(): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore IndexedDB clear failures
  }
}

export async function deleteVoiceClipsFromStudio(params: {
  clipIds?: string[];
  deleteAll?: boolean;
  kind?: 'product' | 'tip' | 'weather';
}): Promise<{
  ok: boolean;
  deletedClipIds: string[];
  deletedCount: number;
  remainingCount: number;
  dbVersionMs?: number;
  error?: string;
}> {
  const cleanIds = Array.isArray(params.clipIds)
    ? Array.from(new Set(params.clipIds.map((id) => String(id || '').trim()).filter(Boolean)))
    : [];

  if (!params.deleteAll && cleanIds.length === 0) {
    return {
      ok: false,
      deletedClipIds: [],
      deletedCount: 0,
      remainingCount: Object.keys(readLocalReadyVoiceClipIndex()).length,
      error: 'هیچ فایل صوتی برای حذف انتخاب نشده است.',
    };
  }

  if (params.deleteAll || cleanIds.length > 1) {
    stopGlobalAudio();
  } else if (cleanIds.length === 1) {
    stopGlobalAudio(cleanIds[0]);
  }

  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/voice-clip/delete'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        clipIds: cleanIds,
        deleteAll: Boolean(params.deleteAll),
        kind: params.kind,
      }),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(45000) : undefined,
    });
    const parsed = await parseJsonResponseSafe<{
      ok?: boolean;
      deletedClipIds?: string[];
      deletedCount?: number;
      remainingCount?: number;
      dbVersionMs?: number;
      error?: string;
    }>(resp, 'خطا در حذف فایل صوتی از پایگاه داده');

    if (!parsed.ok || !parsed.data?.ok) {
      return {
        ok: false,
        deletedClipIds: [],
        deletedCount: 0,
        remainingCount: Object.keys(readLocalReadyVoiceClipIndex()).length,
        error: parsed.errorMessage || parsed.data?.error || 'حذف فایل صوتی ناموفق بود.',
      };
    }

    const serverDeletedIds = Array.isArray(parsed.data.deletedClipIds) ? parsed.data.deletedClipIds : [];
    const idsToRemove = Array.from(new Set([...cleanIds, ...serverDeletedIds]));
    const cached = readCachedVoiceIndex();
    const prevEntries = cached?.entries || {};

    let nextEntries: Record<string, VoiceClipIndexEntry> = { ...prevEntries };
    if (params.deleteAll && !params.kind) {
      nextEntries = {};
      await clearAllLocalCachedVoiceClips();
    } else if (params.deleteAll && params.kind) {
      const removedByKind: string[] = [...idsToRemove];
      for (const [cid, entry] of Object.entries(nextEntries)) {
        if (entry?.kind === params.kind) {
          removedByKind.push(cid);
          delete nextEntries[cid];
        }
      }
      await deleteLocalCachedVoiceClips(removedByKind);
    } else {
      for (const cid of idsToRemove) {
        delete nextEntries[cid];
      }
      await deleteLocalCachedVoiceClips(idsToRemove);
    }

    writeCachedVoiceIndex(nextEntries, Date.now());

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(VOICE_CLIP_UPDATED_EVENT, {
          detail: {
            action: 'delete',
            deletedClipIds: idsToRemove,
            deleteAll: Boolean(params.deleteAll),
            kind: params.kind,
          },
        })
      );
    }

    return {
      ok: true,
      deletedClipIds: idsToRemove,
      deletedCount: Number(parsed.data.deletedCount ?? idsToRemove.length),
      remainingCount: Number(parsed.data.remainingCount ?? Object.keys(nextEntries).length),
      dbVersionMs: parsed.data.dbVersionMs,
    };
  } catch (err: any) {
    return {
      ok: false,
      deletedClipIds: [],
      deletedCount: 0,
      remainingCount: Object.keys(readLocalReadyVoiceClipIndex()).length,
      error: err?.message || 'خطا در ارتباط با سرور برای حذف فایل صوتی',
    };
  }
}

export function normalizeCleanBase64(raw: string): string {
  return String(raw || '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .trim();
}

/**
 * Fetches a pre-generated Base64 voice clip strictly from local IndexedDB device cache first.
 * Only downloads from Telegram Cloud DB if the clip has NEVER been opened/cached on this device,
 * or if a newer expectedUpdatedAt timestamp explicitly differs from the cached copy.
 */
export async function resolvePreGeneratedVoiceClip(
  clipId: string,
  expectedUpdatedAt?: string
): Promise<VoiceClip | null> {
  const local = await getLocalCachedVoiceClip(clipId);
  const indexUpdatedAt = expectedUpdatedAt || readCachedVoiceIndex()?.entries?.[clipId]?.updatedAt;
  if (local && local.audioBase64) {
    const hasExplicitNewerVersion =
      Boolean(indexUpdatedAt) &&
      Boolean(local.updatedAt) &&
      local.updatedAt !== indexUpdatedAt;
    if (!hasExplicitNewerVersion) {
      return local;
    }
  }

  // Primary Cloud Source: Telegram Cloud DB (no daily read quota limits!)
  try {
    const tgClip = await fetchVoiceClipFromTelegramDb(clipId);
    if (tgClip && tgClip.audioBase64) {
      await setLocalCachedVoiceClip(tgClip);
      upsertLocalVoiceClipIndexEntry(tgClip);
      return tgClip;
    }
  } catch {
    // fall through
  }

  if (local && local.audioBase64) {
    return local;
  }
  return null;
}

import {
  DEFAULT_GEMINI_VOICES,
  DEFAULT_LIVE_TRANSLATE_LANGUAGES,
  type GeminiVoiceEngine,
  type GeminiVoiceOption,
  type LiveTranslateLanguageOption,
  getPreferredGeminiVoiceSettings,
} from './geminiLiveAudio';

export async function fetchAvailableGeminiVoices(): Promise<{
  voices: GeminiVoiceOption[];
  translateLanguages: LiveTranslateLanguageOption[];
  liveModel: string;
  liveTranslateModel: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/ai/voices'), { cache: 'no-store' });
    const parsed = await parseJsonResponseSafe<{
      ok?: boolean;
      voices?: GeminiVoiceOption[];
      translateLanguages?: LiveTranslateLanguageOption[];
      liveModel?: string;
      liveTranslateModel?: string;
    }>(resp);
    if (parsed.ok && parsed.data?.ok) {
      return {
        voices:
          Array.isArray(parsed.data.voices) && parsed.data.voices.length > 0
            ? parsed.data.voices
            : DEFAULT_GEMINI_VOICES,
        translateLanguages:
          Array.isArray(parsed.data.translateLanguages) && parsed.data.translateLanguages.length > 0
            ? parsed.data.translateLanguages
            : DEFAULT_LIVE_TRANSLATE_LANGUAGES,
        liveModel: parsed.data.liveModel || 'gemini-4-live',
        liveTranslateModel: parsed.data.liveTranslateModel || 'gemini-4-live-translate',
      };
    }
  } catch {
    // fallback to defaults
  }
  return {
    voices: DEFAULT_GEMINI_VOICES,
    translateLanguages: DEFAULT_LIVE_TRANSLATE_LANGUAGES,
    liveModel: 'gemini-4-live',
    liveTranslateModel: 'gemini-4-live-translate',
  };
}

export async function translateVoiceClipWithGemini4(params: {
  audioBase64?: string;
  mimeType?: string;
  sourceText?: string;
  targetLanguageCode: string;
  voiceName?: string;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  inputTranscript: string;
  outputTranscript: string;
  targetLanguageCode: string;
  modelUsed: string;
}> {
  const resp = await fetch(resolveApiUrl('/api/ai/voice-translate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const parsed = await parseJsonResponseSafe<{
    ok?: boolean;
    audioBase64?: string;
    mimeType?: string;
    inputTranscript?: string;
    outputTranscript?: string;
    targetLanguageCode?: string;
    modelUsed?: string;
    error?: string;
  }>(resp, 'خطا در ترجمه صوتی با Gemini 4 Live Translate');
  if (!parsed.ok || !parsed.data?.audioBase64) {
    throw new Error(parsed.errorMessage || parsed.data?.error || 'ترجمه صوتی ناموفق بود.');
  }
  return {
    audioBase64: normalizeCleanBase64(parsed.data.audioBase64),
    mimeType: parsed.data.mimeType || 'audio/mpeg',
    inputTranscript: parsed.data.inputTranscript || '',
    outputTranscript: parsed.data.outputTranscript || '',
    targetLanguageCode: parsed.data.targetLanguageCode || params.targetLanguageCode,
    modelUsed: parsed.data.modelUsed || 'gemini-4-live-translate',
  };
}

/**
 * Generates (via Gemini 4 Live / AI TTS) or uploads a compact audio clip and persists it permanently in Telegram Cloud DB + IndexedDB
 */
export async function generateAndPersistVoiceClip(params: {
  clipId: string;
  kind: 'product' | 'tip' | 'weather';
  targetId: string;
  productName: string;
  categoryLabel?: string;
  tagline?: string;
  description?: string;
  highlights?: string[];
  specs?: { label: string; value: string }[];
  priceSummary?: string;
  customScriptText: string;
  skipMasterPin?: boolean;
  voiceName?: string;
  voiceEngine?: GeminiVoiceEngine;
  productMeta?: { voiceIntroText?: string; voiceUpdatedAt?: string };
}): Promise<VoiceClipSaveOutcome> {
  const prefs = getPreferredGeminiVoiceSettings();
  const resolvedVoiceName = params.voiceName || prefs.voiceName || 'Charon';
  const resolvedVoiceEngine: GeminiVoiceEngine = 'gemini-4-live';

  const resp = await fetch(resolveApiUrl('/api/ai/product-voice'), {
    method: 'POST',
    headers: getAdminAuthHeaders(),
    body: JSON.stringify({
      productId: params.targetId,
      productName: params.productName,
      categoryLabel: params.categoryLabel,
      tagline: params.tagline,
      description: params.description,
      highlights: params.highlights,
      specs: params.specs,
      priceSummary: params.priceSummary,
      customScriptText: params.customScriptText,
      mode: params.kind,
      voiceName: resolvedVoiceName,
      voiceEngine: resolvedVoiceEngine,
    }),
  });
  const parsed = await parseJsonResponseSafe<{
    audioBase64?: string;
    mimeType?: string;
    scriptText?: string;
    modelUsed?: string;
    voiceName?: string;
    error?: string;
    code?: string;
    retryable?: boolean;
    retryAfterSec?: number;
  }>(
    resp,
    'سرویس تولید صدای Gemini 4 Live موقتاً شلوغ است یا در دسترس نیست؛ می‌توانید از گزینه «آپلود فایل صوتی MP3» استفاده کنید.'
  );
  const data = parsed.data;
  const audioBase64 = data?.audioBase64;
  if (!parsed.ok || !audioBase64) {
    const errObj = new Error(
      parsed.errorMessage ||
        'تولید فایل صوتی ابری موقتاً ممکن نشد؛ چند لحظه دیگر تلاش کنید یا فایل صوتی آپلود کنید.'
    ) as Error & { code?: string; retryable?: boolean; retryAfterSec?: number; httpStatus?: number };
    errObj.code = data?.code;
    errObj.retryable = data?.retryable ?? (resp.status === 429 || resp.status === 503 || resp.status === 502);
    errObj.retryAfterSec = data?.retryAfterSec;
    errObj.httpStatus = resp.status;
    throw errObj;
  }

  const cleanAudioBase64 = normalizeCleanBase64(audioBase64);
  if (!cleanAudioBase64 || cleanAudioBase64.length > 2800000) {
    throw new Error('حجم کد صوتی تولیدشده بیش از سقف مجاز پایگاه داده است؛ لطفاً متن معرفی را کوتاه‌تر کنید.');
  }

  const nowStr = formatDeviceDateTime(new Date());
  const resolvedScript =
    typeof data?.scriptText === 'string' && data.scriptText.trim()
      ? data.scriptText.trim()
      : params.customScriptText;
  const clip: VoiceClip = {
    id: params.clipId,
    kind: params.kind,
    targetId: params.targetId,
    scriptText: resolvedScript,
    audioBase64: cleanAudioBase64,
    mimeType: data?.mimeType || 'audio/mpeg',
    updatedAt: nowStr,
    updatedAtMs: Date.now(),
  };

  await setLocalCachedVoiceClip(clip);
  upsertLocalVoiceClipIndexEntry(clip);

  const productMeta =
    params.productMeta ??
    (params.kind === 'product'
      ? { voiceIntroText: clip.scriptText, voiceUpdatedAt: clip.updatedAt }
      : undefined);

  const tgRes = await saveVoiceClipToTelegramDb(clip, Boolean(params.skipMasterPin), productMeta);
  upsertLocalVoiceClipIndexEntry({
    ...clip,
    telegramFileId: tgRes.telegramFileId || '',
    telegramSynced: tgRes.telegramSynced,
    source: tgRes.telegramSynced ? 'telegram' : 'local',
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(VOICE_CLIP_UPDATED_EVENT, {
        detail: { clipId: clip.id, kind: clip.kind, targetId: clip.targetId },
      })
    );
  }
  return {
    ...clip,
    telegramSynced: tgRes.telegramSynced,
    telegramFileId: tgRes.telegramFileId,
    telegramError: tgRes.telegramSynced ? undefined : tgRes.error,
  };
}

export async function saveUploadedVoiceClip(params: {
  clipId: string;
  kind: 'product' | 'tip' | 'weather';
  targetId: string;
  scriptText: string;
  audioBase64: string;
  mimeType: string;
  skipMasterPin?: boolean;
  productMeta?: { voiceIntroText?: string; voiceUpdatedAt?: string };
}): Promise<VoiceClipSaveOutcome> {
  const cleanAudioBase64 = normalizeCleanBase64(params.audioBase64);
  if (!cleanAudioBase64 || cleanAudioBase64.length > 2800000) {
    throw new Error('حجم فایل صوتی نباید بیش از ۲ مگابایت باشد (لطفاً فایل MP3 فشرده‌تر انتخاب کنید).');
  }
  const nowStr = formatDeviceDateTime(new Date());
  const clip: VoiceClip = {
    id: params.clipId,
    kind: params.kind,
    targetId: params.targetId,
    scriptText: params.scriptText,
    audioBase64: cleanAudioBase64,
    mimeType: params.mimeType || 'audio/mpeg',
    updatedAt: nowStr,
    updatedAtMs: Date.now(),
  };
  await setLocalCachedVoiceClip(clip);
  upsertLocalVoiceClipIndexEntry(clip);

  const productMeta =
    params.productMeta ??
    (params.kind === 'product'
      ? { voiceIntroText: clip.scriptText, voiceUpdatedAt: clip.updatedAt }
      : undefined);

  const tgRes = await saveVoiceClipToTelegramDb(clip, Boolean(params.skipMasterPin), productMeta);
  upsertLocalVoiceClipIndexEntry({
    ...clip,
    telegramFileId: tgRes.telegramFileId || '',
    telegramSynced: tgRes.telegramSynced,
    source: tgRes.telegramSynced ? 'telegram' : 'local',
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(VOICE_CLIP_UPDATED_EVENT, {
        detail: { clipId: clip.id, kind: clip.kind, targetId: clip.targetId },
      })
    );
  }
  return {
    ...clip,
    telegramSynced: tgRes.telegramSynced,
    telegramFileId: tgRes.telegramFileId,
    telegramError: tgRes.telegramSynced ? undefined : tgRes.error,
  };
}

export async function retrySyncVoiceClipToTelegram(clipId: string): Promise<TelegramVoiceSyncResult> {
  const localClip =
    (await getLocalCachedVoiceClip(clipId)) ||
    (await resolvePreGeneratedVoiceClip(clipId).catch(() => null));
  if (!localClip || !localClip.audioBase64) {
    // Attempt server-side cache sync as fallback in case audio exists in server media cache
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/db/sync-pending-voices'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ limit: 30 }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp, 'فایل صوتی در حافظه یافت نشد.');
      if (parsed.ok && parsed.data && Number(parsed.data.syncedCount || 0) > 0) {
        return { ok: true, telegramSynced: true, localCached: true };
      }
    } catch {
      // ignore
    }
    return {
      ok: false,
      telegramSynced: false,
      error: 'فایل صوتی در حافظه مرورگر یافت نشد؛ لطفاً مجدداً تولید یا آپلود کنید.',
    };
  }
  const productMeta =
    localClip.kind === 'product'
      ? { voiceIntroText: localClip.scriptText, voiceUpdatedAt: localClip.updatedAt }
      : undefined;
  const tgRes = await saveVoiceClipToTelegramDb(localClip, false, productMeta);
  if (tgRes.telegramSynced) {
    upsertLocalVoiceClipIndexEntry({
      ...localClip,
      telegramFileId: tgRes.telegramFileId || '',
      telegramSynced: true,
      source: 'telegram',
    });
  }
  return tgRes;
}

export async function syncAllPendingVoicesWithTelegram(): Promise<{
  ok: boolean;
  serverSyncedCount: number;
  browserUploadedCount: number;
  remainingPendingCount: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let serverSyncedCount = 0;
  let browserUploadedCount = 0;

  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/sync-pending-voices'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ limit: 60 }),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(120000) : undefined,
    });
    const parsed = await parseJsonResponseSafe<{
      ok?: boolean;
      syncedCount?: number;
      errors?: Array<{ clipId: string; targetId: string; error: string }>;
      error?: string;
    }>(resp, 'خطا در همگام‌سازی صوت‌های کش سرور با تلگرام');

    if (parsed.data) {
      serverSyncedCount = Number(parsed.data.syncedCount || 0);
      if (Array.isArray(parsed.data.errors)) {
        for (const err of parsed.data.errors) {
          if (err?.error) errors.push(`${err.targetId || err.clipId}: ${err.error}`);
        }
      }
    } else if (parsed.errorMessage) {
      errors.push(parsed.errorMessage);
    }
  } catch (err: any) {
    errors.push(err?.message || 'خطا در ارتباط با سرور برای همگام‌سازی صوت‌ها');
  }

  // Also upload any local browser IndexedDB clips missing or unsynced on the Telegram server index
  const freshIndex = await fetchReadyVoiceClipIndex(true).catch(() => ({} as Record<string, VoiceClipIndexEntry>));
  const localClips = await getAllLocalCachedVoiceClips().catch(() => []);
  for (const clip of localClips) {
    const entry = freshIndex[clip.id];
    const alreadySynced = Boolean(entry && (entry.telegramSynced ?? Boolean(entry.telegramFileId)));
    if (alreadySynced) continue;

    const productMeta =
      clip.kind === 'product'
        ? { voiceIntroText: clip.scriptText, voiceUpdatedAt: clip.updatedAt }
        : undefined;
    const upRes = await saveVoiceClipToTelegramDb(clip, true, productMeta);
    if (upRes.telegramSynced) {
      browserUploadedCount++;
      upsertLocalVoiceClipIndexEntry({
        ...clip,
        telegramFileId: upRes.telegramFileId || '',
        telegramSynced: true,
        source: 'telegram',
      });
    } else if (upRes.error) {
      errors.push(`${clip.targetId || clip.id}: ${upRes.error}`);
    }
  }

  const finalIndex = await fetchReadyVoiceClipIndex(true).catch(() => freshIndex);
  const remainingPendingCount = Object.values(finalIndex).filter(
    (entry) => entry && entry.telegramSynced === false
  ).length;

  return {
    ok: errors.length === 0 && remainingPendingCount === 0,
    serverSyncedCount,
    browserUploadedCount,
    remainingPendingCount,
    errors: errors.slice(0, 10),
  };
}

function readCachedVoiceIndex(): { fetchedAtMs: number; entries: Record<string, VoiceClipIndexEntry> } | null {
  try {
    const raw = localStorage.getItem(VOICE_INDEX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return {
        fetchedAtMs: Number(parsed.fetchedAtMs || 0),
        entries: parsed.entries as Record<string, VoiceClipIndexEntry>,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCachedVoiceIndex(entries: Record<string, VoiceClipIndexEntry>, fetchedAtMs = Date.now()) {
  try {
    localStorage.setItem(VOICE_INDEX_CACHE_KEY, JSON.stringify({ fetchedAtMs, entries }));
  } catch {
    // ignore
  }
}

export function upsertLocalVoiceClipIndexEntry(
  clip: Pick<VoiceClip, 'id' | 'kind' | 'targetId' | 'scriptText' | 'updatedAt'> & {
    telegramFileId?: string;
    telegramSynced?: boolean;
    source?: 'telegram' | 'cloud' | 'local';
  }
) {
  const cached = readCachedVoiceIndex();
  const prev = cached?.entries?.[clip.id];
  const next: Record<string, VoiceClipIndexEntry> = {
    ...(cached?.entries || {}),
    [clip.id]: {
      kind: clip.kind,
      targetId: clip.targetId,
      scriptText: clip.scriptText || '',
      updatedAt: clip.updatedAt || '',
      telegramFileId: clip.telegramFileId ?? prev?.telegramFileId,
      telegramSynced: clip.telegramSynced ?? prev?.telegramSynced,
      source: clip.source ?? prev?.source,
    },
  };
  writeCachedVoiceIndex(next, cached?.fetchedAtMs || Date.now());
}

export function readLocalReadyVoiceClipIndex(): Record<string, VoiceClipIndexEntry> {
  return readCachedVoiceIndex()?.entries || {};
}

export function writeVoiceClipIndexFromBootstrap(entries: Record<string, VoiceClipIndexEntry>): void {
  if (!entries || typeof entries !== 'object') return;
  const cached = readCachedVoiceIndex();
  const prevEntries = cached?.entries || {};
  const removedIds = Object.keys(prevEntries).filter((id) => !(id in entries));
  if (removedIds.length > 0) {
    void deleteLocalCachedVoiceClips(removedIds);
  }
  writeCachedVoiceIndex({ ...entries }, Date.now());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(VOICE_CLIP_UPDATED_EVENT, {
        detail: { source: 'telegram-bootstrap', removedCount: removedIds.length },
      })
    );
  }
}

export async function fetchReadyVoiceClipIndex(forceRefresh = false): Promise<Record<string, VoiceClipIndexEntry>> {
  const cached = readCachedVoiceIndex();
  const isFresh = cached && Date.now() - cached.fetchedAtMs < VOICE_INDEX_TTL_MS;

  if (!forceRefresh && isFresh) {
    return cached.entries;
  }

  // Sole Cloud Index: Telegram Cloud DB (fast & unlimited)
  const tgEntries = await fetchVoiceIndexFromTelegramDb();
  if (tgEntries !== null) {
    const prevEntries = cached?.entries || {};
    const removedIds = Object.keys(prevEntries).filter((id) => !(id in tgEntries));
    if (removedIds.length > 0) {
      await deleteLocalCachedVoiceClips(removedIds);
    }
    writeCachedVoiceIndex(tgEntries, Date.now());
    return tgEntries;
  }

  return cached?.entries || {};
}

function detectAudioMimeFromBytes(bytes: Uint8Array, fallbackMime = 'audio/mpeg'): string {
  if (bytes.length >= 12) {
    // RIFF....WAVE
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x41 &&
      bytes[10] === 0x56 &&
      bytes[11] === 0x45
    ) {
      return 'audio/wav';
    }
    // OggS
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
      return 'audio/ogg';
    }
    // fLaC
    if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
      return 'audio/flac';
    }
    // ID3 tag or MPEG sync frame (0xFF 0xE0..0xFF)
    if (
      (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    ) {
      return 'audio/mpeg';
    }
  }
  return fallbackMime || 'audio/mpeg';
}

export function base64AudioToBlobUrl(audioBase64: string, mimeType = 'audio/mpeg'): string {
  const bytes = base64AudioToUint8Array(audioBase64);
  const resolvedMime = detectAudioMimeFromBytes(bytes, mimeType);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: resolvedMime });
  return URL.createObjectURL(blob);
}

function normalizeAudioFileExtension(mimeType = 'audio/mpeg'): string {
  const mime = String(mimeType || 'audio/mpeg').toLowerCase();
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('opus')) return 'opus';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('aac')) return 'aac';
  if (mime.includes('flac')) return 'flac';
  if (mime.includes('amr')) return 'amr';
  if (mime.includes('3gp')) return '3gp';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  return 'mp3';
}

function stripInvisibleAndNormalizeText(raw: string): string {
  return String(raw || '')
    // Replace ZWNJ/ZWJ/NBSP with space so compound Persian words remain separated cleanly
    .replace(/[\u200C\u200D\u00A0]+/g, ' ')
    // Strip control chars, bidi controls, zero-width spaces, variation selectors, and Arabic diacritics
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B\u200E\u200F\u2028-\u202F\u2060-\u206F\uFE00-\uFE0F\uFEFF\u064B-\u065F\u0670]/g, '')
    // Normalize Arabic forms to standard Persian letters
    .replace(/\u0643/g, '\u06A9') // ك -> ک
    .replace(/\u064A/g, '\u06CC') // ي -> ی
    .replace(/\u0649/g, '\u06CC') // ى -> ی
    .replace(/\u06C0/g, '\u0647'); // ۀ -> ه
}

function truncateByCodepointsAndUtf8Bytes(input: string, maxChars: number, maxBytes: number): string {
  let chars = 0;
  let bytes = 0;
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) || 0;
    const chBytes = code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
    if (chars + 1 > maxChars || bytes + chBytes > maxBytes) {
      break;
    }
    out += ch;
    chars += 1;
    bytes += chBytes;
  }
  return out;
}

export function buildPersianVoiceDownloadName(
  kind: 'product' | 'tip' | 'weather',
  persianTitle?: string | null
): string {
  const cleanTitle = stripInvisibleAndNormalizeText(persianTitle || '')
    .replace(/[\\/:*?"<>|()[\]{}+.,،؛!؟]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (kind === 'product') {
    return cleanTitle ? `معرفی-صوتی-${cleanTitle}` : 'معرفی-صوتی-محصول';
  }
  if (kind === 'tip') {
    return cleanTitle ? `نکته-طلایی-${cleanTitle}` : 'نکته-طلایی-باغبانی';
  }
  return cleanTitle || 'گزارش-هواشناسی-کشاورزی';
}

export function sanitizeDownloadFileSegment(
  rawName: string,
  fallback = 'صوت-کارگاه-رُستار',
  maxLength = 72
): string {
  const cleanFallback =
    stripInvisibleAndNormalizeText(fallback)
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[^\u0621-\u064A\u0660-\u0669\u067E\u0686\u0698\u06A9\u06AF\u06CC\u06F0-\u06F9a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[.\-_]+|[.\-_]+$/g, '') || 'safari-audio';

  const sanitized = stripInvisibleAndNormalizeText(rawName || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    // Whitelist strictly safe Persian/Arabic base letters, digits, ASCII alphanumerics, '-', '_'
    .replace(/[^\u0621-\u064A\u0660-\u0669\u067E\u0686\u0698\u06A9\u06AF\u06CC\u06F0-\u06F9a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/_+/g, '_')
    .replace(/^[.\-_]+|[.\-_]+$/g, '');

  let bounded = truncateByCodepointsAndUtf8Bytes(sanitized, maxLength, 140)
    .replace(/^[.\-_]+|[.\-_]+$/g, '');

  if (!bounded || bounded === '.' || bounded === '..') {
    bounded = cleanFallback;
  }

  // Avoid Windows/DOS reserved filenames rejected by File System Access API
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(bounded)) {
    bounded = `clip-${bounded}`;
  }

  return bounded || 'safari-audio';
}

export function getAudioExtensionFromMime(mimeType = 'audio/mpeg'): string {
  return normalizeAudioFileExtension(mimeType);
}

export function base64AudioToUint8Array(audioBase64: string): Uint8Array {
  const clean = normalizeCleanBase64(audioBase64);
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64AudioToBlob(
  audioBase64: string,
  mimeType = 'audio/mpeg'
): { blob: Blob; mime: string; ext: string } {
  const bytes = base64AudioToUint8Array(audioBase64);
  const mime = detectAudioMimeFromBytes(bytes, mimeType);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  return { blob, mime, ext: getAudioExtensionFromMime(mime) };
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    !isRunningInIframe() &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

function buildStrictAsciiFallbackFileName(rawBase: string, ext: string): string {
  let hash = 0;
  for (let i = 0; i < rawBase.length; i++) {
    hash = (hash * 31 + rawBase.charCodeAt(i)) >>> 0;
  }
  const asciiPart = stripInvisibleAndNormalizeText(rawBase)
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 32);
  const suffix = hash.toString(36) || Date.now().toString(36);
  const base = asciiPart ? `safari-${asciiPart}-${suffix}` : `safari-voice-${suffix}`;
  return `${base}.${ext}`;
}

export async function writeVoiceClipToDirectoryHandle(
  rootDirHandle: FileSystemDirectoryHandle,
  clip: { audioBase64: string; mimeType?: string },
  fileBaseName: string,
  optionalSubfolders: string[] = []
): Promise<string> {
  const { blob, ext } = base64AudioToBlob(clip.audioBase64, clip.mimeType || 'audio/mpeg');
  const safeBase = sanitizeDownloadFileSegment(fileBaseName, 'safari-voice', 72);
  let safeFileName = `${safeBase}.${ext}`;

  // Ensure readwrite permission is active if handle came from earlier selection
  const permHandle = rootDirHandle as FileSystemDirectoryHandle & {
    queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  };
  if (typeof permHandle.queryPermission === 'function') {
    const state = await permHandle.queryPermission({ mode: 'readwrite' });
    if (state !== 'granted' && typeof permHandle.requestPermission === 'function') {
      await permHandle.requestPermission({ mode: 'readwrite' });
    }
  }

  let targetDir = rootDirHandle;
  for (const folder of optionalSubfolders) {
    const safeFolder = sanitizeDownloadFileSegment(folder, '', 48);
    if (safeFolder && safeFolder !== 'safari-audio') {
      try {
        targetDir = await targetDir.getDirectoryHandle(safeFolder, { create: true });
      } catch {
        // Fallback to rootDirHandle if OS/browser rejects nested subfolder creation
        targetDir = rootDirHandle;
        break;
      }
    }
  }

  let fileHandle: FileSystemFileHandle;
  try {
    fileHandle = await targetDir.getFileHandle(safeFileName, { create: true });
  } catch (err) {
    // If Chromium/OS still rejects any character in the Persian filename, retry with a guaranteed safe ASCII filename
    const fallbackName = buildStrictAsciiFallbackFileName(fileBaseName, ext);
    try {
      fileHandle = await targetDir.getFileHandle(fallbackName, { create: true });
      safeFileName = fallbackName;
    } catch {
      fileHandle = await rootDirHandle.getFileHandle(fallbackName, { create: true });
      safeFileName = fallbackName;
      void err;
    }
  }

  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
  return safeFileName;
}

export function downloadVoiceClipAudio(
  clip: { audioBase64: string; mimeType?: string },
  fileBaseName: string,
  optionalFolderPrefix?: string
): string {
  const { mime, ext } = base64AudioToBlob(clip.audioBase64, clip.mimeType || 'audio/mpeg');
  const safeBase = sanitizeDownloadFileSegment(fileBaseName, 'صوت-کارگاه-رُستار', 72);
  const prefix = optionalFolderPrefix
    ? sanitizeDownloadFileSegment(optionalFolderPrefix, '', 36)
    : '';
  const finalBase = prefix && prefix !== 'safari-audio' ? `${prefix}-${safeBase}` : safeBase;
  const fullFileName = `${finalBase}.${ext}`;
  const url = base64AudioToBlobUrl(clip.audioBase64, mime);
  const a = document.createElement('a');
  a.href = url;
  a.download = fullFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fullFileName;
}
