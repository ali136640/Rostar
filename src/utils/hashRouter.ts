import { getProductIdBySlug, getProductSlug } from '../data/seoCatalogMeta';

export type CustomerTabId =
  | 'catalog'
  | 'calculator'
  | 'tips'
  | 'weather'
  | 'cart'
  | 'orders'
  | 'club'
  | 'profile';

export type LegalPageKey = 'about' | 'contact' | 'terms' | 'privacy' | 'returns' | 'shipping';

export type AppHashRouteState =
  | { kind: 'tab'; tab: CustomerTabId; categorySlug?: string; productSlug?: string }
  | { kind: 'legal'; page: LegalPageKey }
  | { kind: 'blog'; articleSlug?: string };

const TAB_TO_HASH: Record<CustomerTabId, string> = {
  catalog: '#/products',
  calculator: '#/calculator',
  tips: '#/tips',
  weather: '#/weather',
  cart: '#/cart',
  orders: '#/orders',
  club: '#/club',
  profile: '#/profile',
};

const HASH_TO_TAB: Record<string, CustomerTabId> = {
  products: 'catalog',
  catalog: 'catalog',
  calculator: 'calculator',
  tips: 'tips',
  weather: 'weather',
  cart: 'cart',
  orders: 'orders',
  club: 'club',
  profile: 'profile',
};

const LEGAL_PAGES = new Set<LegalPageKey>(['about', 'contact', 'terms', 'privacy', 'returns', 'shipping']);

function stripBasePrefix(rawPathname: string): string {
  const pathStr = String(rawPathname || '/').split('?')[0].split('#')[0];
  let cleaned = pathStr.replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';

  // Strip GitHub Pages repo sub-path if present (e.g. /fertilierstore/product/...)
  if (typeof window !== 'undefined' && window.location?.hostname?.toLowerCase().endsWith('.github.io')) {
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length > 0) {
      const firstSeg = parts[0].toLowerCase();
      const knownRouteHead =
        firstSeg === 'product' ||
        firstSeg === 'category' ||
        firstSeg === 'blog' ||
        LEGAL_PAGES.has(firstSeg as LegalPageKey) ||
        Boolean(HASH_TO_TAB[firstSeg]);
      if (!knownRouteHead) {
        parts.shift();
        cleaned = parts.join('/');
      }
    }
  } else {
    // Also strip Vite BASE_URL when configured as a non-root prefix like /fertilierstore/
    const viteBase =
      (typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL) || '/';
    const baseSeg = String(viteBase).replace(/^\/+|\/+$/g, '');
    if (baseSeg && baseSeg !== '.' && cleaned.toLowerCase().startsWith(`${baseSeg.toLowerCase()}/`)) {
      cleaned = cleaned.slice(baseSeg.length + 1);
    } else if (baseSeg && cleaned.toLowerCase() === baseSeg.toLowerCase()) {
      cleaned = '';
    }
  }
  return cleaned;
}

function parseRouteSegments(trimmedRoute: string): AppHashRouteState | null {
  const cleaned = trimmedRoute.replace(/^\/+|\/+$/g, '');
  if (!cleaned) {
    return { kind: 'tab', tab: 'catalog' };
  }

  const segments = cleaned
    .split('?')[0]
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s).trim();
      } catch {
        return s.trim();
      }
    })
    .filter(Boolean);

  if (segments.length === 0) {
    return { kind: 'tab', tab: 'catalog' };
  }

  const first = segments[0].toLowerCase();
  const second = segments[1] ? segments[1].toLowerCase() : undefined;

  if (first === 'product' && second) {
    const matchedId = getProductIdBySlug(second);
    return {
      kind: 'tab',
      tab: 'catalog',
      productSlug: matchedId ? getProductSlug({ id: matchedId }) : second,
    };
  }

  if (first === 'category' && second) {
    return {
      kind: 'tab',
      tab: 'catalog',
      categorySlug: second,
    };
  }

  if (first === 'blog') {
    return {
      kind: 'blog',
      articleSlug: second,
    };
  }

  if (LEGAL_PAGES.has(first as LegalPageKey)) {
    return {
      kind: 'legal',
      page: first as LegalPageKey,
    };
  }

  if (HASH_TO_TAB[first]) {
    return {
      kind: 'tab',
      tab: HASH_TO_TAB[first],
    };
  }

  return null;
}

/**
 * Parse both hash routes (#/product/...) and clean pathnames (/product/...)
 * without clobbering Telegram Mini App initData hashes (#tgWebAppData=...).
 */
export function parseAppRoute(rawHash?: string, rawPathname?: string): AppHashRouteState | null {
  const hashStr =
    typeof rawHash === 'string'
      ? rawHash
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  if (hashStr) {
    if (hashStr.includes('tgWebAppData=') || hashStr.includes('tgWebAppVersion=')) {
      return null;
    }
    if (hashStr.startsWith('#/') || hashStr === '#') {
      const trimmed = hashStr.replace(/^#\/?/, '').trim();
      if (trimmed) {
        return parseRouteSegments(trimmed);
      }
    }
  }

  const pathStr =
    typeof rawPathname === 'string'
      ? rawPathname
      : typeof window !== 'undefined'
        ? window.location.pathname
        : '';
  const cleanPath = stripBasePrefix(pathStr);
  if (cleanPath && cleanPath !== 'index.html' && cleanPath !== '404.html') {
    const matched = parseRouteSegments(cleanPath);
    if (matched) return matched;
  }

  if (hashStr === '#' || hashStr === '#/') {
    return { kind: 'tab', tab: 'catalog' };
  }
  return null;
}

export function parseHashRoute(rawHash?: string): AppHashRouteState | null {
  return parseAppRoute(rawHash);
}

export function buildCleanPathFromRouteState(params: {
  tab: CustomerTabId;
  activeCategory?: string;
  openProduct?: { id?: string; slug?: string } | null;
  legalPage?: LegalPageKey | null;
  blogOpen?: boolean;
  blogArticleSlug?: string | null;
}): string {
  if (params.legalPage) {
    return `/${params.legalPage}`;
  }
  if (params.blogOpen) {
    return params.blogArticleSlug ? `/blog/${params.blogArticleSlug}` : '/blog';
  }
  if (params.tab === 'catalog') {
    if (params.openProduct) {
      return `/product/${getProductSlug(params.openProduct)}`;
    }
    if (params.activeCategory && params.activeCategory !== 'all') {
      return `/category/${params.activeCategory}`;
    }
    return '/products';
  }
  const hashVer = TAB_TO_HASH[params.tab] || '#/products';
  return hashVer.replace(/^#/, '');
}

export function buildHashFromRouteState(params: {
  tab: CustomerTabId;
  activeCategory?: string;
  openProduct?: { id?: string; slug?: string } | null;
  legalPage?: LegalPageKey | null;
  blogOpen?: boolean;
  blogArticleSlug?: string | null;
}): string {
  return `#${buildCleanPathFromRouteState(params)}`;
}

export function shouldUseCleanHistoryRouting(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return false;
  const currentHash = window.location.hash || '';
  if (currentHash.includes('tgWebAppData=') || currentHash.includes('tgWebAppVersion=')) {
    return false;
  }
  const viteBase =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL) || '/';
  // Clean pathnames on root '/' hosting keep all /img/* and /assets/* URLs intact.
  // Relative './' builds (GitHub Pages subpath) keep #/... client sync so ./ assets never 404 on pushState.
  return viteBase === '/';
}

export function syncBrowserHash(nextHashOrPath: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const currentHash = window.location.hash || '';
  if (currentHash.includes('tgWebAppData=') || currentHash.includes('tgWebAppVersion=')) return;

  const cleanPath = `/${String(nextHashOrPath || '/products').replace(/^[#/]+/, '')}`;
  const normalizedHash = `#${cleanPath}`;

  try {
    if (shouldUseCleanHistoryRouting()) {
      const url = new URL(window.location.href);
      if (url.pathname === cleanPath && !url.hash) return;
      url.pathname = cleanPath;
      url.hash = '';
      if (replace) {
        window.history.replaceState(null, '', url.toString());
      } else {
        window.history.pushState(null, '', url.toString());
      }
      return;
    }

    if (currentHash === normalizedHash) return;
    if (replace) {
      const url = new URL(window.location.href);
      url.hash = normalizedHash;
      window.history.replaceState(null, '', url.toString());
    } else {
      window.location.hash = normalizedHash;
    }
  } catch {
    // ignore restricted history API in sandboxed frames
  }
}
