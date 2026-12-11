import { StoreProduct, CustomerOrder, UserAccount, WorkshopStoreSettings, VoiceClip } from '../types/storefront';
import { WorkshopAppState } from '../types/vermicompost';
import {
  DEFAULT_STORE_SETTINGS,
  loadStoreSettings,
  loadProductOverrides,
  loadCustomerOrders,
  loadUserAccounts,
  restoreDomainCachesFromBackup,
  sanitizeStoreSettings,
  mergeProductsWithOverrides,
  loadGoldenTips,
} from './storeStorage';
import { getStoreProducts } from '../data/storefrontProducts';
import { loadWorkshopData, normalizeWorkshopState } from './storage';
import {
  base64AudioToUint8Array,
  buildPersianVoiceDownloadName,
  fetchReadyVoiceClipIndex,
  getAllLocalCachedVoiceClips,
  getAudioExtensionFromMime,
  getLatestVoiceArchiveDownloadMeta,
  recordVoiceArchiveDownloadMeta,
  resolvePreGeneratedVoiceClip,
  sanitizeDownloadFileSegment,
  saveVoiceClipToTelegramDb,
  setLocalCachedVoiceClip,
  upsertLocalVoiceClipIndexEntry,
  type VoiceArchiveDownloadMeta,
} from './voiceClipStorage';
import { resolveApiUrl } from './apiBase';
import { getAdminAuthHeaders } from './sessionTokenStore';

import { createZipBlob, type ZipBundleEntry } from './zipBundle';

const APP_BACKUPS_VAULT_KEY = 'safari_full_app_backups_v1';
const LAST_EXTERNAL_DOWNLOAD_KEY = 'safari_last_external_backup_dl_ms_v1';
const IDB_NAME = 'safari_app_backups_idb_v1';
const IDB_STORE = 'backups';
const IDB_RECORD_KEY = 'latest_snapshots_v2';
const MAX_STORED_BACKUPS = 5;
export const BACKUP_FILE_FORMAT = 'safari-biotech-backup';

export function getLastExternalBackupDownloadMs(): number {
  try {
    return Number(localStorage.getItem(LAST_EXTERNAL_DOWNLOAD_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

export function markExternalBackupDownloadedNow(): number {
  const now = Date.now();
  try {
    localStorage.setItem(LAST_EXTERNAL_DOWNLOAD_KEY, String(now));
  } catch {
    // ignore storage errors
  }
  return now;
}

export interface FullAppBackupSnapshot {
  format?: string;
  id: string;
  version: number;
  createdAtIso: string;
  createdAtFa: string;
  label: string;
  summary: {
    workshopName: string;
    pwaAppName: string;
    hasLogo: boolean;
    productOverridesCount: number;
    ordersCount: number;
    usersCount: number;
    voiceClipsCount?: number;
    voiceArchiveLatestClipAtFa?: string;
    voiceStudioLastDownloadAtFa?: string;
    voiceStudioLastDownloadLocation?: string;
    batchCode: string;
  };
  data: {
    settings: WorkshopStoreSettings;
    productOverrides: Record<string, Partial<StoreProduct>>;
    orders: CustomerOrder[];
    users: UserAccount[];
    workshopState: WorkshopAppState;
    voiceClips?: VoiceClip[];
  };
  /** Present when an admin uploads a raw Rostar-telegram-db-*.json (or legacy safari-telegram-db-*.json) cloud snapshot */
  rawTelegramSnapshot?: Record<string, any>;
}

function openBackupsIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeBackupsToIdb(list: FullAppBackupSnapshot[]): Promise<{ ok: boolean; error?: string }> {
  const db = await openBackupsIdb();
  if (!db) return { ok: false, error: 'IndexedDB در این مرورگر در دسترس نیست.' };
  try {
    return await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(list.slice(0, MAX_STORED_BACKUPS), IDB_RECORD_KEY);
        tx.oncomplete = () => resolve({ ok: true });
        tx.onabort = () => {
          const errName = (tx.error as any)?.name || '';
          resolve({
            ok: false,
            error:
              errName === 'QuotaExceededError'
                ? 'ظرفیت فضای مرورگر تکمیل شده است؛ قدیمی‌ترین نسخه یا فایل‌های بزرگ را با خروجی ZIP دانلود کنید.'
                : 'ذخیره‌سازی در حافظه IndexedDB لغو شد.',
          });
        };
        tx.onerror = () => {
          const errName = (tx.error as any)?.name || '';
          resolve({
            ok: false,
            error:
              errName === 'QuotaExceededError'
                ? 'ظرفیت فضای مرورگر تکمیل شده است؛ نسخه پشتیبان را در فایل دانلود کنید.'
                : 'خطا در نوشتن نسخه پشتیبان در حافظه مرورگر.',
          });
        };
      } catch (err: any) {
        resolve({
          ok: false,
          error:
            err?.name === 'QuotaExceededError'
              ? 'فضای ذخیره‌سازی مرورگر پر شده است.'
              : 'خطا در تراکنش IndexedDB.',
        });
      }
    });
  } finally {
    db.close();
  }
}

async function readBackupsFromIdb(): Promise<FullAppBackupSnapshot[]> {
  const db = await openBackupsIdb();
  if (!db) return [];
  try {
    return await new Promise<FullAppBackupSnapshot[]>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_RECORD_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? val.slice(0, MAX_STORED_BACKUPS) : []);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export function listLocalAppBackups(): FullAppBackupSnapshot[] {
  try {
    const raw = localStorage.getItem(APP_BACKUPS_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_STORED_BACKUPS);
  } catch {
    return [];
  }
}

export async function listLocalAppBackupsAsync(): Promise<FullAppBackupSnapshot[]> {
  const lsList = listLocalAppBackups();
  const idbList = await readBackupsFromIdb();
  if (idbList.length > 0 && idbList.length >= lsList.length) {
    return idbList.slice(0, MAX_STORED_BACKUPS);
  }
  if (lsList.length > 0 && idbList.length === 0) {
    void writeBackupsToIdb(lsList);
  }
  return lsList;
}

function stripHeavyVoiceAudioForLocalStorage(snap: FullAppBackupSnapshot): FullAppBackupSnapshot {
  if (!snap?.data?.voiceClips || snap.data.voiceClips.length === 0) {
    return snap;
  }
  return {
    ...snap,
    data: {
      ...snap.data,
      voiceClips: undefined,
    },
  };
}

async function saveBackupListToStorageAsync(list: FullAppBackupSnapshot[]): Promise<{
  ok: boolean;
  saved: FullAppBackupSnapshot[];
  error?: string;
}> {
  const trimmed = list.slice(0, MAX_STORED_BACKUPS);
  const idbRes = await writeBackupsToIdb(trimmed);

  const lsMirror = trimmed.map(stripHeavyVoiceAudioForLocalStorage);
  try {
    localStorage.setItem(APP_BACKUPS_VAULT_KEY, JSON.stringify(lsMirror));
    return { ok: true, saved: trimmed, error: idbRes.ok ? undefined : idbRes.error };
  } catch {
    for (let limit = lsMirror.length - 1; limit >= 1; limit--) {
      try {
        localStorage.setItem(APP_BACKUPS_VAULT_KEY, JSON.stringify(lsMirror.slice(0, limit)));
        return { ok: true, saved: trimmed, error: idbRes.ok ? undefined : idbRes.error };
      } catch {
        // try fewer
      }
    }
    try {
      localStorage.removeItem(APP_BACKUPS_VAULT_KEY);
    } catch {
      // ignore
    }
    return { ok: idbRes.ok, saved: trimmed, error: idbRes.error };
  }
}

function saveBackupListToStorage(list: FullAppBackupSnapshot[]): {
  ok: boolean;
  saved: FullAppBackupSnapshot[];
  error?: string;
} {
  const trimmed = list.slice(0, MAX_STORED_BACKUPS);
  void writeBackupsToIdb(trimmed);

  const lsMirror = trimmed.map(stripHeavyVoiceAudioForLocalStorage);
  try {
    localStorage.setItem(APP_BACKUPS_VAULT_KEY, JSON.stringify(lsMirror));
    return { ok: true, saved: trimmed };
  } catch {
    for (let limit = lsMirror.length - 1; limit >= 1; limit--) {
      try {
        localStorage.setItem(APP_BACKUPS_VAULT_KEY, JSON.stringify(lsMirror.slice(0, limit)));
        return { ok: true, saved: trimmed };
      } catch {
        // try fewer
      }
    }
    try {
      localStorage.removeItem(APP_BACKUPS_VAULT_KEY);
    } catch {
      // ignore
    }
    return { ok: true, saved: trimmed };
  }
}

function normalizeVoiceClipsArray(rawList: any): VoiceClip[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((vc) => Boolean(vc && typeof vc.id === 'string' && typeof vc.audioBase64 === 'string' && vc.audioBase64.length > 0))
    .map((vc) => ({
      id: String(vc.id),
      kind: vc.kind === 'tip' || vc.kind === 'weather' ? vc.kind : 'product',
      targetId: String(vc.targetId || ''),
      scriptText: String(vc.scriptText || ''),
      audioBase64: String(vc.audioBase64),
      mimeType: String(vc.mimeType || 'audio/mpeg'),
      updatedAt: String(vc.updatedAt || ''),
      updatedAtMs: typeof vc.updatedAtMs === 'number' ? vc.updatedAtMs : Date.now(),
    }));
}

function buildNormalizedSnapshot(raw: any): FullAppBackupSnapshot {
  const isTelegramCloudFormat =
    Number(raw?.version) === 1 &&
    raw?.settings &&
    typeof raw.settings === 'object' &&
    raw?.voiceClips &&
    typeof raw.voiceClips === 'object' &&
    !raw?.data;

  const dataSource = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  const rawSettings = dataSource?.settings;
  const rawWorkshop = dataSource?.workshopState || dataSource?.workshop;

  if (!rawSettings || typeof rawSettings !== 'object') {
    throw new Error('بخش تنظیمات برنامه در فایل پشتیبان یافت نشد.');
  }

  const normalizedSettings = sanitizeStoreSettings({
    ...DEFAULT_STORE_SETTINGS,
    ...rawSettings,
  });

  const normalizedWorkshop = normalizeWorkshopState(rawWorkshop || loadWorkshopData());

  const safeOverrides: Record<string, Partial<StoreProduct>> =
    dataSource?.productOverrides &&
    typeof dataSource.productOverrides === 'object' &&
    !Array.isArray(dataSource.productOverrides)
      ? dataSource.productOverrides
      : {};

  const safeOrders: CustomerOrder[] = Array.isArray(dataSource?.orders) ? dataSource.orders : [];
  const safeUsers: UserAccount[] = Array.isArray(dataSource?.users) ? dataSource.users : [];
  const safeVoices: VoiceClip[] = normalizeVoiceClipsArray(dataSource?.voiceClips || raw?.voiceClipsList);

  const voiceCountFromMeta = isTelegramCloudFormat
    ? Math.max(safeVoices.length, Object.keys(raw.voiceClips || {}).length)
    : Math.max(safeVoices.length, Number(raw?.summary?.voiceClipsCount || 0));

  const now = new Date();
  const createdAtIso =
    typeof raw?.createdAtIso === 'string' && raw.createdAtIso.trim()
      ? raw.createdAtIso
      : typeof raw?.updatedAt === 'string' && raw.updatedAt.trim()
      ? raw.updatedAt
      : now.toISOString();
  const createdAtFa =
    typeof raw?.createdAtFa === 'string' && raw.createdAtFa.trim()
      ? raw.createdAtFa
      : now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }) +
        ' - ' +
        now.toLocaleDateString('fa-IR');

  return {
    format: BACKUP_FILE_FORMAT,
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : `BKP-${now.getTime()}`,
    version: typeof raw?.version === 'number' && raw.version > 0 ? raw.version : 3,
    createdAtIso,
    createdAtFa,
    label:
      typeof raw?.label === 'string' && raw.label.trim()
        ? raw.label.trim()
        : isTelegramCloudFormat
        ? `بک‌آپ تلگرام (${createdAtFa})`
        : `بک‌آپ کامل سامانه (${createdAtFa})`,
    summary: {
      workshopName:
        raw?.summary?.workshopName || normalizedSettings.workshopName || 'روستار',
      pwaAppName:
        raw?.summary?.pwaAppName ||
        normalizedSettings.pwaAppName ||
        normalizedSettings.workshopName ||
        'فروشگاه روستار',
      hasLogo: Boolean(
        normalizedSettings.appLogoDataUrl || normalizedSettings.pwaAppIconDataUrl
      ),
      productOverridesCount: Object.keys(safeOverrides).length,
      ordersCount: safeOrders.length,
      usersCount: safeUsers.length,
      voiceClipsCount: voiceCountFromMeta,
      voiceArchiveLatestClipAtFa: raw?.summary?.voiceArchiveLatestClipAtFa,
      voiceStudioLastDownloadAtFa: raw?.summary?.voiceStudioLastDownloadAtFa,
      voiceStudioLastDownloadLocation: raw?.summary?.voiceStudioLastDownloadLocation,
      batchCode: normalizedWorkshop?.config?.batchCode || 'BATCH-01',
    },
    data: {
      settings: normalizedSettings,
      productOverrides: safeOverrides,
      orders: safeOrders,
      users: safeUsers,
      workshopState: normalizedWorkshop,
      ...(safeVoices.length > 0 ? { voiceClips: safeVoices } : {}),
    },
    ...(isTelegramCloudFormat ? { rawTelegramSnapshot: raw } : {}),
  };
}

export async function fetchVoiceBundleFromServer(): Promise<VoiceClip[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const resp = await fetch(resolveApiUrl('/api/telegram/db/export-voice-bundle'), {
      headers: getAdminAuthHeaders(),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    if (data?.ok && Array.isArray(data.clips)) {
      return normalizeVoiceClipsArray(data.clips);
    }
    return [];
  } catch {
    return [];
  }
}

export async function hydrateLocalVoiceCacheFromClips(clips: VoiceClip[]): Promise<number> {
  let count = 0;
  for (const vc of clips) {
    if (!vc || !vc.id || !vc.audioBase64) continue;
    await setLocalCachedVoiceClip(vc);
    upsertLocalVoiceClipIndexEntry(vc);
    count++;
  }
  return count;
}

export async function reconcileAndSyncLatestVoiceStudioArchive(options?: {
  syncUnsyncedToServer?: boolean;
}): Promise<{
  clips: VoiceClip[];
  syncedToServerCount: number;
  latestClipAtMs: number;
  latestClipAtFa?: string;
  lastDownloadMeta: VoiceArchiveDownloadMeta | null;
}> {
  const [serverClips, localClips, freshVoiceIndex] = await Promise.all([
    fetchVoiceBundleFromServer(),
    getAllLocalCachedVoiceClips(),
    fetchReadyVoiceClipIndex(true).catch(() => ({} as Record<string, any>)),
  ]);

  const serverMap = new Map<string, VoiceClip>();
  for (const c of serverClips) {
    if (c?.id && c.audioBase64) serverMap.set(c.id, c);
  }
  const localMap = new Map<string, VoiceClip>();
  for (const c of localClips) {
    if (c?.id && c.audioBase64) localMap.set(c.id, c);
  }

  const mergedMap = new Map<string, VoiceClip>();
  const allClipIds = new Set<string>([
    ...Array.from(serverMap.keys()),
    ...Array.from(localMap.keys()),
    ...Object.keys(freshVoiceIndex || {}),
  ]);

  for (const id of allClipIds) {
    const sClip = serverMap.get(id);
    const lClip = localMap.get(id);
    const idxEntry = freshVoiceIndex?.[id];

    let winner: VoiceClip | undefined;
    if (sClip && lClip) {
      const sMs = Number(sClip.updatedAtMs || 0);
      const lMs = Number(lClip.updatedAtMs || 0);
      if (lMs > sMs) {
        winner = lClip;
      } else if (sMs > lMs) {
        winner = sClip;
      } else if (idxEntry?.updatedAt && lClip.updatedAt === idxEntry.updatedAt && sClip.updatedAt !== idxEntry.updatedAt) {
        winner = lClip;
      } else {
        winner = sClip;
      }
    } else {
      winner = lClip || sClip;
    }

    // If the fresh voice index points to a missing clip or a newer updatedAt, pull it directly
    if ((!winner || (idxEntry?.updatedAt && winner.updatedAt !== idxEntry.updatedAt)) && idxEntry) {
      const fetched = await resolvePreGeneratedVoiceClip(id, idxEntry.updatedAt).catch(() => null);
      if (fetched && fetched.audioBase64) {
        const fetchedMs = Number(fetched.updatedAtMs || 0);
        const winnerMs = Number(winner?.updatedAtMs || 0);
        if (!winner || fetchedMs >= winnerMs) {
          winner = fetched;
        }
      }
    }

    if (winner && winner.audioBase64) {
      mergedMap.set(id, winner);
    }
  }

  const mergedVoices = Array.from(mergedMap.values());

  // Ensure local IndexedDB & index stay hydrated with the newest clip copies
  const toHydrateLocally = mergedVoices.filter((clip) => {
    const local = localMap.get(clip.id);
    if (!local) return true;
    return Number(clip.updatedAtMs || 0) > Number(local.updatedAtMs || 0) || clip.updatedAt !== local.updatedAt;
  });
  if (toHydrateLocally.length > 0) {
    await hydrateLocalVoiceCacheFromClips(toHydrateLocally);
  }

  // Push any unsynced or strictly newer local Voice Studio clips to the server/Telegram DB before backing up
  let syncedToServerCount = 0;
  if (options?.syncUnsyncedToServer) {
    const adminHeaders = getAdminAuthHeaders();
    const hasBearer = Boolean((adminHeaders as Record<string, string>)['Authorization']);
    if (hasBearer) {
      for (const clip of mergedVoices) {
        const sClip = serverMap.get(clip.id);
        const idxEntry = freshVoiceIndex?.[clip.id];
        const unsyncedOnTelegram = idxEntry ? idxEntry.telegramSynced === false : false;
        const localIsNewer =
          !sClip ||
          unsyncedOnTelegram ||
          Number(clip.updatedAtMs || 0) > Number(sClip.updatedAtMs || 0) + 1000 ||
          (clip.updatedAt && sClip.updatedAt && clip.updatedAt !== sClip.updatedAt && Number(clip.updatedAtMs || 0) >= Number(sClip.updatedAtMs || 0));
        if (localIsNewer) {
          const syncRes = await saveVoiceClipToTelegramDb(
            clip,
            true,
            clip.kind === 'product'
              ? { voiceIntroText: clip.scriptText, voiceUpdatedAt: clip.updatedAt }
              : undefined
          ).catch(() => null);
          if (syncRes?.telegramSynced || syncRes?.localCached || syncRes?.ok) {
            syncedToServerCount++;
          }
        }
      }
    }
  }

  let latestClipAtMs = 0;
  let latestClipAtFa: string | undefined;
  for (const c of mergedVoices) {
    const ms = Number(c.updatedAtMs || 0);
    if (ms >= latestClipAtMs) {
      latestClipAtMs = ms;
      latestClipAtFa = c.updatedAt || latestClipAtFa;
    }
  }
  if (!latestClipAtFa && latestClipAtMs > 0) {
    const d = new Date(latestClipAtMs);
    latestClipAtFa =
      d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }) +
      ' - ' +
      d.toLocaleDateString('fa-IR');
  }

  return {
    clips: mergedVoices,
    syncedToServerCount,
    latestClipAtMs,
    latestClipAtFa,
    lastDownloadMeta: getLatestVoiceArchiveDownloadMeta(),
  };
}

export async function createFullAppBackupWithVoices(
  liveWorkshopState?: WorkshopAppState,
  customLabel?: string,
  currentListOverride?: FullAppBackupSnapshot[]
): Promise<{
  ok: boolean;
  backup: FullAppBackupSnapshot;
  backups: FullAppBackupSnapshot[];
  syncedVoicesToServerCount?: number;
  warning?: string;
}> {
  const voiceReconciliation = await reconcileAndSyncLatestVoiceStudioArchive({
    syncUnsyncedToServer: true,
  });
  const mergedVoices = voiceReconciliation.clips;

  const settings = loadStoreSettings();
  const productOverrides = loadProductOverrides();
  const orders = loadCustomerOrders();
  const users = loadUserAccounts();
  const workshopState = normalizeWorkshopState(liveWorkshopState || loadWorkshopData());

  const now = new Date();
  const createdAtFa =
    now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }) +
    ' - ' +
    now.toLocaleDateString('fa-IR');

  const snapshot: FullAppBackupSnapshot = {
    format: BACKUP_FILE_FORMAT,
    id: `BKP-${now.getTime()}`,
    version: 3,
    createdAtIso: now.toISOString(),
    createdAtFa,
    label: (customLabel || `بک‌آپ کامل سامانه (${createdAtFa})`).trim(),
    summary: {
      workshopName: settings.workshopName || 'روستار',
      pwaAppName: settings.pwaAppName || settings.workshopName || 'فروشگاه روستار',
      hasLogo: Boolean(settings.appLogoDataUrl || settings.pwaAppIconDataUrl),
      productOverridesCount: Object.keys(productOverrides).length,
      ordersCount: orders.length,
      usersCount: users.length,
      voiceClipsCount: mergedVoices.length,
      voiceArchiveLatestClipAtFa: voiceReconciliation.latestClipAtFa,
      voiceStudioLastDownloadAtFa: voiceReconciliation.lastDownloadMeta?.downloadedAtFa,
      voiceStudioLastDownloadLocation: voiceReconciliation.lastDownloadMeta?.locationLabel,
      batchCode: workshopState?.config?.batchCode || 'BATCH-01',
    },
    data: {
      settings,
      productOverrides,
      orders,
      users,
      workshopState,
      voiceClips: mergedVoices,
    },
  };

  const existing =
    currentListOverride && currentListOverride.length > 0
      ? currentListOverride
      : await listLocalAppBackupsAsync();
  const nextList = [snapshot, ...existing.filter((item) => item.id !== snapshot.id)].slice(
    0,
    MAX_STORED_BACKUPS
  );
  const res = await saveBackupListToStorageAsync(nextList);

  return {
    ok: res.ok,
    backup: snapshot,
    backups: res.saved,
    syncedVoicesToServerCount: voiceReconciliation.syncedToServerCount,
    warning: res.error,
  };
}

export function createLocalAppBackup(
  liveWorkshopState?: WorkshopAppState,
  customLabel?: string,
  currentListOverride?: FullAppBackupSnapshot[]
): {
  ok: boolean;
  backup: FullAppBackupSnapshot;
  backups: FullAppBackupSnapshot[];
  warning?: string;
} {
  const settings = loadStoreSettings();
  const productOverrides = loadProductOverrides();
  const orders = loadCustomerOrders();
  const users = loadUserAccounts();
  const workshopState = normalizeWorkshopState(liveWorkshopState || loadWorkshopData());

  const now = new Date();
  const createdAtFa =
    now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }) +
    ' - ' +
    now.toLocaleDateString('fa-IR');

  const snapshot: FullAppBackupSnapshot = {
    format: BACKUP_FILE_FORMAT,
    id: `BKP-${now.getTime()}`,
    version: 3,
    createdAtIso: now.toISOString(),
    createdAtFa,
    label: (customLabel || `بک‌آپ کامل سامانه (${createdAtFa})`).trim(),
    summary: {
      workshopName: settings.workshopName || 'روستار',
      pwaAppName: settings.pwaAppName || settings.workshopName || 'فروشگاه روستار',
      hasLogo: Boolean(settings.appLogoDataUrl || settings.pwaAppIconDataUrl),
      productOverridesCount: Object.keys(productOverrides).length,
      ordersCount: orders.length,
      usersCount: users.length,
      voiceClipsCount: 0,
      batchCode: workshopState?.config?.batchCode || 'BATCH-01',
    },
    data: {
      settings,
      productOverrides,
      orders,
      users,
      workshopState,
    },
  };

  const existing = currentListOverride && currentListOverride.length > 0 ? currentListOverride : listLocalAppBackups();
  const nextList = [snapshot, ...existing.filter((item) => item.id !== snapshot.id)].slice(
    0,
    MAX_STORED_BACKUPS
  );
  const res = saveBackupListToStorage(nextList);

  return {
    ok: res.ok,
    backup: snapshot,
    backups: res.saved,
    warning: res.error,
  };
}

export function deleteLocalAppBackup(
  backupId: string,
  currentListOverride?: FullAppBackupSnapshot[]
): FullAppBackupSnapshot[] {
  const source = currentListOverride && currentListOverride.length > 0 ? currentListOverride : listLocalAppBackups();
  const filtered = source.filter((b) => b.id !== backupId);
  const res = saveBackupListToStorage(filtered);
  return res.saved;
}

export function restoreFullAppBackup(snapshot: FullAppBackupSnapshot): {
  ok: boolean;
  workshopState?: WorkshopAppState;
  settings?: WorkshopStoreSettings;
  error?: string;
} {
  try {
    const normalized = buildNormalizedSnapshot(snapshot);
    const restored = restoreDomainCachesFromBackup({
      settings: normalized.data.settings,
      productOverrides: normalized.data.productOverrides,
      orders: normalized.data.orders,
      users: normalized.data.users,
      workshop: normalized.data.workshopState,
    });
    if (normalized.data.voiceClips && normalized.data.voiceClips.length > 0) {
      void hydrateLocalVoiceCacheFromClips(normalized.data.voiceClips);
    }
    return {
      ok: true,
      workshopState: restored.workshopState,
      settings: restored.settings,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'خطا در بازگردانی نسخه پشتیبان',
    };
  }
}

export function downloadBackupJsonFile(snapshot: FullAppBackupSnapshot): void {
  const normalized = buildNormalizedSnapshot(snapshot);
  const { rawTelegramSnapshot: _omitRaw, ...downloadable } = normalized;
  const json = JSON.stringify(downloadable, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const datePart = (normalized.createdAtIso || new Date().toISOString())
    .slice(0, 10)
    .replace(/[^0-9-]/g, '');
  const safeId = String(normalized.id || '0000')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(-6) || '0000';
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rostar-backup-${datePart}-${safeId}.json`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  markExternalBackupDownloadedNow();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadBackupZipBundle(snapshot: FullAppBackupSnapshot): void {
  const normalized = buildNormalizedSnapshot(snapshot);
  const { rawTelegramSnapshot: _omitRaw, ...downloadable } = normalized;
  const datePart = (normalized.createdAtIso || new Date().toISOString())
    .slice(0, 10)
    .replace(/[^0-9-]/g, '');
  const safeId = String(normalized.id || '0000')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(-6) || '0000';

  const voiceClips = Array.isArray(normalized.data.voiceClips) ? normalized.data.voiceClips : [];
  const baseProducts = getStoreProducts(normalized.data.workshopState?.config?.sellingPricePerKg);
  const resolvedProducts = mergeProductsWithOverrides(baseProducts, normalized.data.productOverrides || {});
  const productTitleById = new Map(resolvedProducts.map((p) => [p.id, p.name]));
  const goldenTipsList = loadGoldenTips();
  const tipTitleById = new Map(goldenTipsList.map((t) => [t.id, t.title]));

  const usedPaths = new Set<string>();
  const voiceEntries: ZipBundleEntry[] = [];
  const voiceManifestEntries: {
    id: string;
    kind: string;
    targetId: string;
    title: string;
    filePath: string;
    updatedAt: string;
    bytes: number;
  }[] = [];

  voiceClips.forEach((clip, idx) => {
    if (!clip?.id || !clip.audioBase64) return;
    try {
      const bytes = base64AudioToUint8Array(clip.audioBase64);
      if (bytes.length === 0) return;
      const ext = getAudioExtensionFromMime(clip.mimeType || 'audio/mpeg');
      const subfolder =
        clip.kind === 'tip'
          ? 'نکات-طلایی'
          : clip.kind === 'weather'
          ? 'هواشناسی'
          : 'معرفی-محصولات';
      const titleSeed =
        clip.kind === 'weather'
          ? 'گزارش-هواشناسی-کشاورزی'
          : clip.kind === 'product'
          ? productTitleById.get(clip.targetId) || clip.targetId || clip.id
          : tipTitleById.get(clip.targetId) || clip.targetId || clip.id;
      const rawBase = buildPersianVoiceDownloadName(clip.kind, titleSeed);
      const safeBase = sanitizeDownloadFileSegment(rawBase, `voice-${idx + 1}`, 72);
      let entryPath = `voice-studio-archive/${subfolder}/${safeBase}.${ext}`;
      if (usedPaths.has(entryPath)) {
        entryPath = `voice-studio-archive/${subfolder}/${safeBase}-${idx + 1}.${ext}`;
      }
      usedPaths.add(entryPath);
      voiceEntries.push({
        name: entryPath,
        content: bytes,
        mtime: clip.updatedAtMs ? new Date(clip.updatedAtMs) : new Date(),
      });
      voiceManifestEntries.push({
        id: clip.id,
        kind: clip.kind,
        targetId: clip.targetId,
        title: titleSeed,
        filePath: entryPath,
        updatedAt: clip.updatedAt || '',
        bytes: bytes.length,
      });
    } catch {
      // skip malformed audio clip without breaking backup ZIP export
    }
  });

  const manifest = {
    format: BACKUP_FILE_FORMAT,
    version: normalized.version,
    createdAtIso: normalized.createdAtIso,
    createdAtFa: normalized.createdAtFa,
    summary: normalized.summary,
    voiceArchiveFilesCount: voiceManifestEntries.length,
    note: 'فایل پشتیبان جامع سامانه روستار همراه با آخرین آرشیو صوتی استودیو ویس — قابل بازیابی در پنل مدیریت',
  };

  const zipEntries: ZipBundleEntry[] = [
    {
      name: `Rostar-backup-${datePart}-${safeId}.json`,
      content: JSON.stringify(downloadable),
    },
    {
      name: 'manifest.json',
      content: JSON.stringify(manifest, null, 2),
    },
    {
      name: 'README-FA.txt',
      content: [
        `نام مجموعه: ${normalized.summary.workshopName}`,
        `تاریخ نسخه: ${normalized.createdAtFa}`,
        `تعداد محصولات ویرایش‌شده: ${normalized.summary.productOverridesCount}`,
        `تعداد سفارش‌ها: ${normalized.summary.ordersCount}`,
        `تعداد کاربران: ${normalized.summary.usersCount}`,
        `تعداد فایل‌های صوتی استودیو ویس: ${voiceManifestEntries.length}`,
        normalized.summary.voiceArchiveLatestClipAtFa
          ? `آخرین فایل صوتی استودیو ویس: ${normalized.summary.voiceArchiveLatestClipAtFa}`
          : '',
        '',
        'پوشه voice-studio-archive شامل آخرین فایل‌های صوتی آماده استودیو جامع ویس (محصولات، نکات طلایی و هواشناسی) است.',
        'برای بازیابی، فایل .json داخل این بسته زیپ را استخراج کرده و در بخش «بارگذاری فایل پشتیبان» انتخاب کنید.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    ...voiceEntries,
  ];

  if (voiceManifestEntries.length > 0) {
    zipEntries.push({
      name: 'voice-studio-archive/archive-manifest.json',
      content: JSON.stringify(
        {
          exportedAtIso: new Date().toISOString(),
          totalAudioFiles: voiceManifestEntries.length,
          clips: voiceManifestEntries,
        },
        null,
        2
      ),
    });
    recordVoiceArchiveDownloadMeta({
      clipCount: voiceManifestEntries.length,
      locationLabel: `بسته پشتیبان ZIP (${normalized.createdAtFa})`,
    });
  }

  const zipBlob = createZipBlob(zipEntries);

  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rostar-backup-${datePart}-${safeId}.zip`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  markExternalBackupDownloadedNow();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function refreshSnapshotWithLatestVoices(
  snapshot: FullAppBackupSnapshot
): Promise<FullAppBackupSnapshot> {
  const normalized = buildNormalizedSnapshot(snapshot);
  const voiceReconciliation = await reconcileAndSyncLatestVoiceStudioArchive({
    syncUnsyncedToServer: true,
  });

  const clipMap = new Map<string, VoiceClip>();
  for (const c of normalized.data.voiceClips || []) {
    if (c?.id && c.audioBase64) clipMap.set(c.id, c);
  }
  for (const c of voiceReconciliation.clips) {
    if (!c?.id || !c.audioBase64) continue;
    const prev = clipMap.get(c.id);
    if (!prev || Number(c.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
      clipMap.set(c.id, c);
    }
  }
  const merged = Array.from(clipMap.values());

  return {
    ...normalized,
    summary: {
      ...normalized.summary,
      voiceClipsCount: merged.length,
      voiceArchiveLatestClipAtFa:
        voiceReconciliation.latestClipAtFa || normalized.summary.voiceArchiveLatestClipAtFa,
      voiceStudioLastDownloadAtFa:
        voiceReconciliation.lastDownloadMeta?.downloadedAtFa ||
        normalized.summary.voiceStudioLastDownloadAtFa,
      voiceStudioLastDownloadLocation:
        voiceReconciliation.lastDownloadMeta?.locationLabel ||
        normalized.summary.voiceStudioLastDownloadLocation,
    },
    data: {
      ...normalized.data,
      voiceClips: merged,
    },
  };
}

export async function downloadBackupWithLatestVoices(
  snapshot: FullAppBackupSnapshot,
  format: 'json' | 'zip' = 'zip'
): Promise<{ voiceClipsCount: number }> {
  const enriched = await refreshSnapshotWithLatestVoices(snapshot);
  if (format === 'zip') {
    downloadBackupZipBundle(enriched);
  } else {
    downloadBackupJsonFile(enriched);
  }
  return {
    voiceClipsCount: enriched.data.voiceClips?.length || 0,
  };
}

export interface BackupPreviewInfo {
  snapshot: FullAppBackupSnapshot;
  schemaValid: boolean;
  workshopName: string;
  createdAtFa: string;
  ordersCount: number;
  productOverridesCount: number;
  usersCount: number;
  voiceClipsCount: number;
  batchCode: string;
}

export function inspectBackupPayloadSummary(rawText: string): BackupPreviewInfo {
  const snapshot = parseUploadedBackupJson(rawText);
  return {
    snapshot,
    schemaValid: true,
    workshopName: snapshot.summary.workshopName,
    createdAtFa: snapshot.createdAtFa,
    ordersCount: snapshot.summary.ordersCount,
    productOverridesCount: snapshot.summary.productOverridesCount,
    usersCount: snapshot.summary.usersCount,
    voiceClipsCount: snapshot.summary.voiceClipsCount || 0,
    batchCode: snapshot.summary.batchCode,
  };
}

export function parseUploadedBackupJson(rawText: string): FullAppBackupSnapshot {
  const cleanedText = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!cleanedText) {
    throw new Error('فایل انتخاب‌شده خالی است.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(cleanedText);
  } catch {
    throw new Error('فرمت فایل انتخاب‌شده JSON معتبر نیست و قابل خواندن نمی‌باشد.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ساختار فایل پشتیبان معتبر نیست.');
  }

  const isFormatA =
    Number(parsed?.version) === 1 &&
    parsed?.settings &&
    typeof parsed.settings === 'object' &&
    parsed?.voiceClips &&
    typeof parsed.voiceClips === 'object' &&
    !parsed?.data;

  const isFormatB =
    Boolean(parsed?.data?.settings) ||
    Boolean(parsed?.settings && (parsed?.workshopState || parsed?.workshop));

  if (!isFormatA && !isFormatB) {
    throw new Error('فایل انتخاب‌شده یک بک‌آپ کامل معتبر سامانه روستار نیست.');
  }

  return buildNormalizedSnapshot(parsed);
}


