import type { WorkshopStoreSettings } from '../types/storefront';

type AnalyticsParams = Record<string, string | number | boolean | undefined | unknown[]>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    _paq?: unknown[][];
    fbq?: ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[] };
    _fbq?: unknown;
    __safariAnalyticsGaId?: string;
    __safariAnalyticsMatomoKey?: string;
    __safariAnalyticsMetaPixelId?: string;
  }
}

const ENV_GA_MEASUREMENT_ID =
  typeof import.meta !== 'undefined'
    ? String((import.meta as any).env?.VITE_GA_MEASUREMENT_ID || '').trim()
    : '';

const ENV_MATOMO_URL =
  typeof import.meta !== 'undefined'
    ? String((import.meta as any).env?.VITE_MATOMO_URL || '').trim().replace(/\/+$/, '')
    : '';

const ENV_MATOMO_SITE_ID =
  typeof import.meta !== 'undefined'
    ? String((import.meta as any).env?.VITE_MATOMO_SITE_ID || '').trim()
    : '';

const ENV_META_PIXEL_ID =
  typeof import.meta !== 'undefined'
    ? String((import.meta as any).env?.VITE_META_PIXEL_ID || '').trim()
    : '';

let activeGaId = ENV_GA_MEASUREMENT_ID;
let activeMatomoUrl = ENV_MATOMO_URL;
let activeMatomoSiteId = ENV_MATOMO_SITE_ID;
let activeMetaPixelId = ENV_META_PIXEL_ID;

function isValidGa4Id(val: string): boolean {
  return /^G-[A-Z0-9]{4,20}$/i.test(val.trim());
}

function isValidHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidMetaPixelId(val: string): boolean {
  return /^\d{8,22}$/.test(val.trim());
}

export function configureAnalytics(settings?: Partial<WorkshopStoreSettings> | null): void {
  const ga = String(settings?.analyticsGa4Id || '').trim() || ENV_GA_MEASUREMENT_ID;
  const matomoUrl = String(settings?.analyticsMatomoUrl || '').trim().replace(/\/+$/, '') || ENV_MATOMO_URL;
  const matomoSiteId = String(settings?.analyticsMatomoSiteId || '').trim() || ENV_MATOMO_SITE_ID;
  const pixelId = String(settings?.analyticsMetaPixelId || '').trim() || ENV_META_PIXEL_ID;

  activeGaId = isValidGa4Id(ga) ? ga.toUpperCase() : '';
  activeMatomoUrl = isValidHttpUrl(matomoUrl) ? matomoUrl : '';
  activeMatomoSiteId = /^\d{1,8}$/.test(matomoSiteId) ? matomoSiteId : '';
  activeMetaPixelId = isValidMetaPixelId(pixelId) ? pixelId : '';

  initAnalytics();
}

export function initAnalytics(): void {
  if (typeof window === 'undefined') return;

  if (activeGaId && isValidGa4Id(activeGaId) && window.__safariAnalyticsGaId !== activeGaId) {
    window.__safariAnalyticsGaId = activeGaId;
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
    window.gtag('js', new Date());
    window.gtag('config', activeGaId, { send_page_view: false });

    const existing = document.querySelector(`script[data-safari-ga="${activeGaId}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.async = true;
      script.dataset.safariGa = activeGaId;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(activeGaId)}`;
      document.head.appendChild(script);
    }
  }

  const matomoKey = activeMatomoUrl && activeMatomoSiteId ? `${activeMatomoUrl}|${activeMatomoSiteId}` : '';
  if (matomoKey && window.__safariAnalyticsMatomoKey !== matomoKey) {
    window.__safariAnalyticsMatomoKey = matomoKey;
    const paq = (window._paq = window._paq || []);
    paq.push(['enableLinkTracking']);
    paq.push(['setTrackerUrl', `${activeMatomoUrl}/matomo.php`]);
    paq.push(['setSiteId', activeMatomoSiteId]);

    const existing = document.querySelector(`script[data-safari-matomo="${activeMatomoSiteId}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.async = true;
      script.dataset.safariMatomo = activeMatomoSiteId;
      script.src = `${activeMatomoUrl}/matomo.js`;
      document.head.appendChild(script);
    }
  }

  if (activeMetaPixelId && isValidMetaPixelId(activeMetaPixelId) && window.__safariAnalyticsMetaPixelId !== activeMetaPixelId) {
    window.__safariAnalyticsMetaPixelId = activeMetaPixelId;
    if (!window.fbq) {
      const n: any = function (...args: unknown[]) {
        if (n.callMethod) {
          n.callMethod(...args);
        } else {
          n.queue.push(args);
        }
      };
      if (!window._fbq) window._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      window.fbq = n;
    }
    window.fbq?.('init', activeMetaPixelId);

    const existing = document.querySelector(`script[data-safari-fbq="${activeMetaPixelId}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.async = true;
      script.dataset.safariFbq = activeMetaPixelId;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
  }
}

export function trackPageView(pagePath: string, pageTitle?: string): void {
  if (typeof window === 'undefined') return;
  initAnalytics();
  const cleanTitle = pageTitle || document.title;

  if (window.gtag && activeGaId) {
    window.gtag('event', 'page_view', {
      page_path: pagePath,
      page_title: cleanTitle,
      page_location: window.location.href,
    });
  }

  if (window._paq && activeMatomoUrl && activeMatomoSiteId) {
    window._paq.push(['setCustomUrl', window.location.href]);
    window._paq.push(['setDocumentTitle', cleanTitle]);
    window._paq.push(['trackPageView']);
  }

  if (window.fbq && activeMetaPixelId) {
    window.fbq('track', 'PageView');
  }
}

function sendEvent(
  name: string,
  params: AnalyticsParams = {},
  matomoCategory = 'Ecommerce',
  fbEventName?: string
): void {
  if (typeof window === 'undefined') return;
  initAnalytics();

  if (window.gtag && activeGaId) {
    window.gtag('event', name, params);
  }

  if (window._paq && activeMatomoUrl && activeMatomoSiteId) {
    const label = String(params.item_name || params.transaction_id || params.lead_type || name);
    const value = typeof params.value === 'number' ? params.value : undefined;
    window._paq.push(['trackEvent', matomoCategory, name, label, value]);
  }

  if (window.fbq && activeMetaPixelId && fbEventName) {
    window.fbq('track', fbEventName, {
      currency: 'IRR',
      value: typeof params.value === 'number' ? params.value : undefined,
      content_name: params.item_name || params.transaction_id || params.lead_type,
    });
  }
}

export function trackViewItem(item: {
  id: string;
  name: string;
  category?: string;
  price?: number;
}): void {
  sendEvent(
    'view_item',
    {
      currency: 'IRR',
      value: Number(item.price || 0) * 10,
      item_name: item.name,
      items: [
        {
          item_id: item.id,
          item_name: item.name,
          item_category: item.category || 'fertilizer',
          price: Number(item.price || 0) * 10,
        },
      ],
    },
    'Ecommerce',
    'ViewContent'
  );
}

export function trackAddToCart(item: {
  id: string;
  name: string;
  variant?: string;
  quantity: number;
  priceToman: number;
}): void {
  sendEvent(
    'add_to_cart',
    {
      currency: 'IRR',
      value: Number(item.priceToman || 0) * Number(item.quantity || 1) * 10,
      item_name: item.name,
      items: [
        {
          item_id: item.id,
          item_name: item.name,
          item_variant: item.variant,
          quantity: item.quantity,
          price: Number(item.priceToman || 0) * 10,
        },
      ],
    },
    'Ecommerce',
    'AddToCart'
  );
}

export function trackBeginCheckout(totalToman: number, itemCount: number): void {
  sendEvent(
    'begin_checkout',
    {
      currency: 'IRR',
      value: Number(totalToman || 0) * 10,
      item_count: itemCount,
    },
    'Ecommerce',
    'InitiateCheckout'
  );
}

export function trackPurchase(order: {
  orderNumber: string;
  totalToman: number;
  shippingToman?: number;
  paymentMethod?: string;
}): void {
  sendEvent(
    'purchase',
    {
      transaction_id: order.orderNumber,
      currency: 'IRR',
      value: Number(order.totalToman || 0) * 10,
      shipping: Number(order.shippingToman || 0) * 10,
      payment_type: order.paymentMethod || 'proforma_invoice',
    },
    'Ecommerce',
    'Purchase'
  );
}

export function trackLead(leadType: 'contact_form' | 'stock_notify' | 'newsletter' | 'calculator'): void {
  sendEvent(
    'generate_lead',
    {
      lead_type: leadType,
    },
    'Lead',
    'Lead'
  );
}
