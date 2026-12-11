import { StoreProduct } from '../types/storefront';
import { getProductImageAlt, getProductImageSrc } from '../data/productDefaultImages';
import { resolveStorefrontGalleryItems } from '../data/seoCatalogMeta';
import { resolveAssetOrApiUrl } from './apiBase';
import { resolveDeviceCachedImageUrl, isCacheableMediaUrl } from './mediaCache';

const OFFLINE_CATALOG_META_KEY = 'safari_offline_catalog_meta_v1';
const OFFLINE_VISITED_PAGES_KEY = 'safari_offline_visited_pages_v1';
const VISITED_PAGES_CACHE = 'safari-visited-pages-v1';
export const OFFLINE_CACHE_UPDATED_EVENT = 'safari_biotech_offline_cache_updated';

export interface OfflineCatalogSnapshotMeta {
  cachedAt: string;
  cachedAtMs: number;
  productCount: number;
  cachedImageCount: number;
  syncedDbVersionMs: number;
  visitedTabs: string[];
}

export function getOfflineVisitedTabs(): string[] {
  try {
    const raw = localStorage.getItem(OFFLINE_VISITED_PAGES_KEY);
    if (!raw) return ['catalog'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    // ignore storage read error
  }
  return ['catalog'];
}

export async function recordOfflineVisitedPage(tab: string, productId?: string): Promise<OfflineCatalogSnapshotMeta> {
  if (typeof window === 'undefined') return readOfflineCatalogMeta();
  try {
    const existing = getOfflineVisitedTabs();
    const next = Array.from(new Set([...existing, tab])).slice(-12);
    localStorage.setItem(OFFLINE_VISITED_PAGES_KEY, JSON.stringify(next));

    // Also store current visited navigation shell/URL in Workbox visited-pages CacheStorage when online
    if (navigator.onLine && typeof caches !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      if (productId) {
        url.searchParams.set('product', productId);
      } else {
        url.searchParams.delete('product');
      }
      const cache = await caches.open(VISITED_PAGES_CACHE);
      const already = await cache.match(url.toString());
      if (!already) {
        const resp = await fetch(window.location.pathname || './', { cache: 'no-cache' }).catch(() => null);
        if (resp && resp.ok) {
          await cache.put(url.toString(), resp.clone());
        }
      }
    }
  } catch {
    // ignore cache failures
  }
  return readOfflineCatalogMeta();
}

export function readOfflineCatalogMeta(): OfflineCatalogSnapshotMeta {
  try {
    const raw = localStorage.getItem(OFFLINE_CATALOG_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        cachedAt: String(parsed?.cachedAt || ''),
        cachedAtMs: Number(parsed?.cachedAtMs || 0),
        productCount: Number(parsed?.productCount || 0),
        cachedImageCount: Number(parsed?.cachedImageCount || 0),
        syncedDbVersionMs: Number(parsed?.syncedDbVersionMs || 0),
        visitedTabs: getOfflineVisitedTabs(),
      };
    }
  } catch {
    // ignore
  }
  return {
    cachedAt: '',
    cachedAtMs: 0,
    productCount: 0,
    cachedImageCount: 0,
    syncedDbVersionMs: 0,
    visitedTabs: getOfflineVisitedTabs(),
  };
}

let lastWarmSignature = '';

/**
 * Collects EVERY product image (primary + ALL secondary gallery photos) plus optional storefront logo/seal assets.
 */
export function collectAllCatalogImageUrls(
  products: StoreProduct[],
  extraUrls: (string | undefined)[] = []
): string[] {
  const urlSet = new Set<string>();
  for (const p of products) {
    const items = resolveStorefrontGalleryItems(
      p,
      getProductImageSrc(p),
      getProductImageAlt(p)
    );
    for (const item of items) {
      if (item.src && isCacheableMediaUrl(item.src)) {
        urlSet.add(item.src);
      }
    }
    const primary = getProductImageSrc(p);
    if (primary && isCacheableMediaUrl(primary)) {
      urlSet.add(primary);
    }
  }
  for (const raw of extraUrls) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const resolved = resolveAssetOrApiUrl(clean, '');
    if (resolved && isCacheableMediaUrl(resolved)) {
      urlSet.add(resolved);
    }
  }
  return Array.from(urlSet);
}

/**
 * Quietly warms the offline Cache Storage with ALL active product primary + gallery images
 * whenever the user visits online or a newer DB version arrives, ensuring the latest photos
 * appear cleanly and stay cached offline until the next server update.
 */
export async function warmCacheCatalogAssets(
  products: StoreProduct[],
  options?: { dbVersionMs?: number; forceRefresh?: boolean; extraUrls?: (string | undefined)[] }
): Promise<OfflineCatalogSnapshotMeta> {
  const prevMeta = readOfflineCatalogMeta();
  if (typeof window === 'undefined' || !products || products.length === 0) {
    return prevMeta;
  }

  const dbVersionMs = Number(options?.dbVersionMs || prevMeta.syncedDbVersionMs || 0);
  const urls = collectAllCatalogImageUrls(products, options?.extraUrls || []);
  const sig = `${dbVersionMs}|${products.map((p) => `${p.id}:${p.imageUrl || ''}:${p.inStock ? 1 : 0}:${(p.galleryImages || []).map((g) => g.src).join(',')}`).join('|')}|${urls.join(',')}`;

  const versionAdvanced = dbVersionMs > 0 && dbVersionMs !== prevMeta.syncedDbVersionMs;
  const shouldWarmImages =
    navigator.onLine &&
    (Boolean(options?.forceRefresh) || versionAdvanced || sig !== lastWarmSignature);

  let cachedImageCount = prevMeta.cachedImageCount || urls.length;
  if (shouldWarmImages) {
    lastWarmSignature = sig;
    let warmed = 0;
    await Promise.allSettled(
      urls.map(async (url) => {
        try {
          await resolveDeviceCachedImageUrl(url, {
            forceRefresh: Boolean(options?.forceRefresh || versionAdvanced),
          });
          warmed += 1;
        } catch {
          // skip failed individual image fetch
        }
      })
    );
    cachedImageCount = warmed > 0 ? warmed : urls.length;
  }

  const meta: OfflineCatalogSnapshotMeta = {
    cachedAt: new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
    cachedAtMs: Date.now(),
    productCount: products.length,
    cachedImageCount,
    syncedDbVersionMs: dbVersionMs,
    visitedTabs: getOfflineVisitedTabs(),
  };

  try {
    localStorage.setItem(OFFLINE_CATALOG_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors
  }

  if (shouldWarmImages && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_CACHE_UPDATED_EVENT, { detail: meta }));
  }

  return meta;
}

