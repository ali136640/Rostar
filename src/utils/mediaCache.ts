import { resolveApiUrl } from './apiBase';

const IMAGE_CACHE_NAME = 'safari-product-images-v1';
const OPENED_PRODUCTS_STORAGE_KEY = 'safari_device_opened_products_v1';
const SITE_PRELOAD_VERSION_KEY = 'safari_site_preloaded_version_v1';

const resolvedBlobUrlMap = new Map<string, string>();
const inFlightImageFetches = new Map<string, Promise<string>>();

export function isRemoteHttpUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  return Boolean(
    clean &&
      (/^https?:\/\//i.test(clean) ||
        clean.startsWith('/api/telegram/db/media/') ||
        clean.startsWith('api/telegram/db/media/'))
  );
}

export function isCacheableMediaUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return false;
  return (
    isRemoteHttpUrl(clean) ||
    clean.startsWith('/') ||
    clean.startsWith('./') ||
    clean.startsWith('img/')
  );
}

function normalizeCacheFetchTarget(cleanUrl: string): string {
  if (
    /^https?:\/\//i.test(cleanUrl) ||
    cleanUrl.startsWith('/api/') ||
    cleanUrl.startsWith('api/')
  ) {
    return resolveApiUrl(cleanUrl);
  }
  return cleanUrl;
}

function isImmutableTelegramMediaUrl(url: string): boolean {
  return url.includes('/api/telegram/db/media/');
}

export function getOpenedProductIds(): Set<string> {
  try {
    const raw = localStorage.getItem(OPENED_PRODUCTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export function isProductOpenedBefore(productId: string): boolean {
  return getOpenedProductIds().has(productId);
}

export function markProductOpened(productId: string): void {
  if (!productId) return;
  try {
    const current = getOpenedProductIds();
    if (current.has(productId)) return;
    current.add(productId);
    localStorage.setItem(OPENED_PRODUCTS_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage quota errors
  }
}

export function hasDeviceCompletedInitialPreload(coreVersion: string): boolean {
  try {
    return localStorage.getItem(SITE_PRELOAD_VERSION_KEY) === coreVersion;
  } catch {
    return false;
  }
}

export function markDeviceCompletedInitialPreload(coreVersion: string): void {
  try {
    localStorage.setItem(SITE_PRELOAD_VERSION_KEY, coreVersion);
  } catch {
    // ignore
  }
}

/**
 * Resolves a product or gallery image from the device's Cache Storage if previously cached,
 * or fetches & persists it once so subsequent app opens work completely offline until a new update arrives.
 * Data/blob URIs bypass Cache Storage cleanly.
 */
export async function resolveDeviceCachedImageUrl(
  url: string,
  options?: { forceRefresh?: boolean }
): Promise<string> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl || !isCacheableMediaUrl(cleanUrl)) {
    return cleanUrl;
  }

  const targetUrl = normalizeCacheFetchTarget(cleanUrl);
  const shouldForceReload =
    Boolean(options?.forceRefresh) && !isImmutableTelegramMediaUrl(targetUrl);

  if (!shouldForceReload) {
    const existingBlob = resolvedBlobUrlMap.get(targetUrl);
    if (existingBlob) {
      return existingBlob;
    }
  }

  const pendingKey = shouldForceReload ? `${targetUrl}::refresh` : targetUrl;
  const pending = inFlightImageFetches.get(pendingKey);
  if (pending) {
    return pending;
  }

  const task = (async (): Promise<string> => {
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(IMAGE_CACHE_NAME);
        if (!shouldForceReload) {
          const cachedResp = await cache.match(targetUrl);
          if (cachedResp) {
            const blob = await cachedResp.blob();
            const blobUrl = URL.createObjectURL(blob);
            resolvedBlobUrlMap.set(targetUrl, blobUrl);
            return blobUrl;
          }
        }

        const isCrossOrigin =
          /^https?:\/\//i.test(targetUrl) &&
          typeof window !== 'undefined' &&
          !targetUrl.startsWith(window.location.origin);

        const networkResp = await fetch(targetUrl, {
          mode: isCrossOrigin ? 'cors' : 'same-origin',
          cache: shouldForceReload ? 'reload' : 'no-cache',
        });
        if (networkResp.ok) {
          await cache.put(targetUrl, networkResp.clone());
          const blob = await networkResp.blob();
          const prevBlob = resolvedBlobUrlMap.get(targetUrl);
          const blobUrl = URL.createObjectURL(blob);
          resolvedBlobUrlMap.set(targetUrl, blobUrl);
          if (prevBlob && prevBlob !== blobUrl) {
            try {
              URL.revokeObjectURL(prevBlob);
            } catch {
              // ignore revoke error
            }
          }
          return blobUrl;
        }

        // If forceRefresh network failed (e.g. flaky offline), fall back to cached entry if any
        if (shouldForceReload) {
          const staleResp = await cache.match(targetUrl);
          if (staleResp) {
            const blob = await staleResp.blob();
            const blobUrl = URL.createObjectURL(blob);
            resolvedBlobUrlMap.set(targetUrl, blobUrl);
            return blobUrl;
          }
        }
      }
    } catch {
      // Fall back to direct URL if CORS/Cache API blocks cloning
    } finally {
      inFlightImageFetches.delete(pendingKey);
    }
    return targetUrl;
  })();

  inFlightImageFetches.set(pendingKey, task);
  return task;
}

