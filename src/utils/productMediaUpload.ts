import { uploadMediaUnifiedToTelegram } from './storeStorage';

export interface UnifiedProductPhotoUploadResult {
  ok: boolean;
  url?: string;
  deduplicated?: boolean;
  warning?: string;
  error?: string;
}

function loadHtmlImageFromDataUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('خواندن یا پردازش فایل تصویر ناموفق بود.'));
    img.src = src;
  });
}

function renderStandardProductCoverCanvas(
  img: HTMLImageElement,
  targetW = 960,
  targetH = 720
): string {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const scale = Math.max(targetW / img.width, targetH / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, (targetW - w) / 2, (targetH - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل انتخابی با خطا مواجه شد.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

/**
 * Canonical single upload formula shared identically across:
 * - Primary product photo upload (AdminStoreManager & Live Editor)
 * - Additional product gallery photo uploads (AdminStoreManager & Live Editor)
 * Uses 960x720 4:3 cover crop + JPEG 0.85 + SHA-256 deduplicated Telegram DB backup.
 */
export async function uploadProductPhotoViaUnifiedPipeline(params: {
  file: File;
  productId?: string;
  productName?: string;
  kind?: 'primary' | 'gallery';
}): Promise<UnifiedProductPhotoUploadResult> {
  try {
    const rawDataUrl = await readFileAsDataUrl(params.file);
    const img = await loadHtmlImageFromDataUrl(rawDataUrl);
    const compressed = renderStandardProductCoverCanvas(img, 960, 720);
    if (!compressed) {
      return { ok: false, error: 'پردازش و فشرده‌سازی تصویر ناموفق بود.' };
    }
    const cleanId = String(params.productId || 'item')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32);
    const prefix = params.kind === 'gallery' ? `gal-${cleanId}` : `prod-${cleanId}`;
    const up = await uploadMediaUnifiedToTelegram({
      dataUrl: compressed,
      prefix,
      caption: params.productName ? `${params.productName} (${params.kind === 'gallery' ? 'گالری' : 'اصلی'})` : undefined,
    });
    if (!up.ok || !up.url) {
      return { ok: false, error: up.error || 'آپلود تصویر در آرشیو تلگرام انجام نشد.' };
    }
    return {
      ok: true,
      url: up.url,
      deduplicated: up.deduplicated,
      warning: up.warning,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'فرمت فایل انتخابی قابل پردازش نبود.',
    };
  }
}
