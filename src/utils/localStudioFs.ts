export interface StudioContentPayload {
  postTitle: string;
  hook3Sec: string;
  reelVideoScript: string;
  carouselSlides: string[];
  instagramCaption: string;
  hashtags: string[];
  telegramPostText: string;
  notebookLmSourceMarkdown: string;
}

export interface LocalStudioSavedItem {
  id: string;
  folderName: string;
  categoryKey: string;
  categoryLabel: string;
  sourceKind: 'product' | 'tip' | 'custom' | string;
  sourceName: string;
  format: string;
  providerUsed: string;
  modelUsed: string;
  createdAt: string;
  createdAtMs: number;
  localFolderPath: string;
  content: StudioContentPayload;
}

export interface LocalStudioCategoryGroup {
  categoryKey: string;
  categoryLabel: string;
  folderPath: string;
  count: number;
  items: LocalStudioSavedItem[];
}

const IDB_NAME = 'safari_studio_dir_handle_db';
const IDB_STORE = 'handles';
const IDB_KEY = 'studio_root_handle';

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isBrowserDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !isRunningInIframe() &&
    typeof (window as any).showDirectoryPicker === 'function'
  );
}

export function sanitizeFolderSegment(raw: string, fallback = 'general'): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!clean || clean === '.' || clean === '..') return fallback;
  return clean;
}

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IDB'));
  });
}

export async function storeBrowserDirHandle(handle: any): Promise<void> {
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export async function loadStoredBrowserDirHandle(): Promise<any | null> {
  try {
    const db = await openHandlesDb();
    const handle = await new Promise<any | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function clearStoredBrowserDirHandle(): Promise<void> {
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function ensureDirHandlePermission(
  handle: any,
  requestIfNeeded = false
): Promise<boolean> {
  if (!handle) return false;
  try {
    const opts = { mode: 'readwrite' };
    if (typeof handle.queryPermission === 'function') {
      const status = await handle.queryPermission(opts);
      if (status === 'granted') return true;
      if (requestIfNeeded && typeof handle.requestPermission === 'function') {
        const next = await handle.requestPermission(opts);
        return next === 'granted';
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function pickBrowserStudioDirectory(): Promise<{
  ok: boolean;
  handle?: any;
  name?: string;
  error?: string;
}> {
  if (isRunningInIframe()) {
    return {
      ok: false,
      error:
        'در حالت پیش‌نمایش داخلی (iFrame)، مرورگر اجازه دسترسی مستقیم به دیسک را نمی‌دهد؛ از پوشه لوکال سرور، حافظه مرورگر یا دانلود فایل زیپ استفاده کنید.',
    };
  }
  if (!isBrowserDirectoryPickerSupported()) {
    return {
      ok: false,
      error: 'مرورگر فعلی از انتخاب مستقیم پوشه ویندوز/سیستم پشتیبانی نمی‌کند؛ مسیر پوشه سرور فعال است.',
    };
  }
  try {
    const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
    const granted = await ensureDirHandlePermission(handle, true);
    if (!granted) {
      return { ok: false, error: 'دسترسی نوشتن به پوشه انتخابی تایید نشد.' };
    }
    await storeBrowserDirHandle(handle);
    return { ok: true, handle, name: String(handle.name || 'پوشه انتخابی') };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: 'انتخاب پوشه توسط کاربر لغو شد.' };
    }
    return {
      ok: false,
      error:
        err?.name === 'SecurityError'
          ? 'انتخاب پوشه محلی مرورگر داخل iFrame محدود است؛ از مسیر لوکال سرور استفاده می‌شود.'
          : err?.message || 'خطا در اتصال پوشه سیستم',
    };
  }
}

async function writeTextFileToDir(dirHandle: any, fileName: string, text: string): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(text);
  await writable.close();
}

async function writeDataUrlToDir(dirHandle: any, fileName: string, dataUrl: string): Promise<void> {
  const m = String(dataUrl || '').match(/^data:([^;,]+);base64,(.+)$/i);
  if (!m) return;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: m[1] });
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

export async function saveItemToBrowserDirectory(
  rootHandle: any,
  params: {
    categoryLabel: string;
    sourceKind: string;
    sourceName: string;
    format: string;
    providerUsed: string;
    modelUsed: string;
    content: StudioContentPayload;
    mediaImagesBase64?: string[];
    reelVideoBase64?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const permitted = await ensureDirHandlePermission(rootHandle, true);
    if (!permitted) {
      return { ok: false, error: 'مجوز دسترسی به پوشه سیستم منقضی شده است.' };
    }
    const categoryKey = sanitizeFolderSegment(params.categoryLabel || 'عمومی', 'general');
    const catDir = await rootHandle.getDirectoryHandle(categoryKey, { create: true });
    const nowMs = Date.now();
    const stamp = new Date(nowMs).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const titleSlug = sanitizeFolderSegment(params.content.postTitle || 'post', 'post').slice(0, 38);
    const folderName = `${stamp}_${titleSlug}`;
    const itemDir = await catDir.getDirectoryHandle(folderName, { create: true });

    const id = `cs-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      categoryKey,
      categoryLabel: String(params.categoryLabel || categoryKey).trim(),
      sourceKind: params.sourceKind,
      sourceName: params.sourceName,
      format: params.format,
      providerUsed: params.providerUsed,
      modelUsed: params.modelUsed,
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
      content: params.content,
    };

    await writeTextFileToDir(itemDir, 'content.json', JSON.stringify(record, null, 2));
    await writeTextFileToDir(
      itemDir,
      'instagram.txt',
      [
        `عنوان: ${params.content.postTitle || ''}`,
        `\nقلاب ۳ ثانیه:\n${params.content.hook3Sec || ''}`,
        `\nاسکریپت ویدیو / ریلز:\n${params.content.reelVideoScript || ''}`,
        Array.isArray(params.content.carouselSlides) && params.content.carouselSlides.length > 0
          ? `\nاسلایدهای کاروسل:\n${params.content.carouselSlides.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
          : '',
        `\nکپشن اینستاگرام:\n${params.content.instagramCaption || ''}`,
        Array.isArray(params.content.hashtags) ? `\nهشتگ‌ها:\n${params.content.hashtags.join(' ')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    );
    await writeTextFileToDir(itemDir, 'telegram.txt', String(params.content.telegramPostText || ''));
    await writeTextFileToDir(
      itemDir,
      'notebooklm.md',
      String(
        params.content.notebookLmSourceMarkdown ||
          `# ${params.content.postTitle}\n\n${params.content.instagramCaption || ''}`
      )
    );
    if (Array.isArray(params.mediaImagesBase64)) {
      for (let i = 0; i < params.mediaImagesBase64.length; i++) {
        const imgUrl = params.mediaImagesBase64[i];
        if (imgUrl && imgUrl.startsWith('data:image/')) {
          const ext = imgUrl.includes('png') ? 'png' : 'jpg';
          await writeDataUrlToDir(itemDir, `slide-${i + 1}.${ext}`, imgUrl);
        }
      }
    }
    if (params.reelVideoBase64 && params.reelVideoBase64.startsWith('data:video/')) {
      const ext = params.reelVideoBase64.includes('mp4') ? 'mp4' : 'webm';
      await writeDataUrlToDir(itemDir, `reel-video.${ext}`, params.reelVideoBase64);
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در نوشتن فایل در پوشه مرورگر' };
  }
}

export async function readCategoriesFromBrowserDirectory(
  rootHandle: any
): Promise<{ ok: boolean; categories: LocalStudioCategoryGroup[]; error?: string }> {
  try {
    const permitted = await ensureDirHandlePermission(rootHandle, false);
    if (!permitted) {
      return { ok: false, categories: [], error: 'نیاز به تایید مجدد دسترسی پوشه سیستم' };
    }
    const categories: LocalStudioCategoryGroup[] = [];
    for await (const [catName, catEntry] of rootHandle.entries()) {
      if (catEntry?.kind !== 'directory') continue;
      const items: LocalStudioSavedItem[] = [];
      let categoryLabel = catName.replace(/-/g, ' ');
      for await (const [subName, subEntry] of catEntry.entries()) {
        if (subEntry?.kind !== 'directory') continue;
        try {
          const jsonHandle = await subEntry.getFileHandle('content.json');
          const file = await jsonHandle.getFile();
          const parsed = JSON.parse(await file.text());
          if (parsed && parsed.content) {
            if (parsed.categoryLabel) categoryLabel = String(parsed.categoryLabel);
            items.push({
              id: parsed.id || subName,
              folderName: subName,
              categoryKey: catName,
              categoryLabel: parsed.categoryLabel || categoryLabel,
              sourceKind: parsed.sourceKind || 'custom',
              sourceName: parsed.sourceName || '',
              format: parsed.format || 'reels',
              providerUsed: parsed.providerUsed || '',
              modelUsed: parsed.modelUsed || '',
              createdAt: parsed.createdAt || new Date().toISOString(),
              createdAtMs: Number(parsed.createdAtMs) || Date.now(),
              localFolderPath: `${rootHandle.name}/${catName}/${subName}`,
              content: parsed.content,
            });
          }
        } catch {
          // ignore invalid subfolder
        }
      }
      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      categories.push({
        categoryKey: catName,
        categoryLabel,
        folderPath: `${rootHandle.name}/${catName}`,
        count: items.length,
        items,
      });
    }
    categories.sort((a, b) => b.count - a.count || a.categoryLabel.localeCompare(b.categoryLabel, 'fa'));
    return { ok: true, categories };
  } catch (err: any) {
    return { ok: false, categories: [], error: err?.message || 'خطا در خواندن پوشه سیستم' };
  }
}

export async function deleteItemFromBrowserDirectory(
  rootHandle: any,
  categoryKey: string,
  folderName: string
): Promise<boolean> {
  try {
    const permitted = await ensureDirHandlePermission(rootHandle, true);
    if (!permitted) return false;
    const catDir = await rootHandle.getDirectoryHandle(categoryKey);
    await catDir.removeEntry(folderName, { recursive: true });
    return true;
  } catch {
    return false;
  }
}
