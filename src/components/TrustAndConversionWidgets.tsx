import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  MailCheck,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Sprout,
  Truck,
} from 'lucide-react';
import type { DeliveryMethodId, StoreProduct, WorkshopStoreSettings } from '../types/storefront';
import {
  LEGAL_TRUST_PAGE_META,
  getMergedEncyclopediaArticles,
  getPublicProductImageUrl,
} from '../data/seoCatalogMeta';
import {
  isIsiriStandardVisible,
  isWorkshopQualityVisible,
  resolveStoreName,
  submitContactLeadToTelegramDb,
  submitNewsletterToTelegramDb,
  submitStockNotificationToTelegramDb,
} from '../utils/storeStorage';
import { trackLead } from '../utils/analytics';
import { formatPriceFa, splitWorkingHoursTokens, toFa } from '../utils/formatFa';
import type { LegalPageKey } from '../utils/hashRouter';
import { IRAN_PROVINCES } from '../data/iranCities';
import { resolveCoords } from '../data/iranCityCoords';
import { evaluateSmartShipping } from '../utils/shippingEngine';
import { applyImageFallback } from '../utils/apiBase';
import { AdminSectionEditButton, type AdminEditTargetContext } from './admin/AdminSectionEditButton';
import { LocationTileMap } from './LocationTileMap';

// -----------------------------------------------------------------------------
// 1. Enamad & Trust Badge Component (Safe Attribute Parsing + Empty Link Support)
// -----------------------------------------------------------------------------
function sanitizeSafeHttpsUrl(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // Reject invalid, javascript:, data:, or relative-malformed URLs
  }
  return '';
}

function parseSafeEnamadEmbed(rawHtml?: string): {
  href: string;
  imgSrc: string;
  code: string;
} {
  const srcText = String(rawHtml || '').trim();
  if (!srcText) return { href: '', imgSrc: '', code: '' };

  // Pure regex attribute extraction (zero DOM innerHTML / script execution)
  const hrefMatch = srcText.match(/href\s*=\s*["']([^"']+)["']/i);
  const imgMatch = srcText.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
  const codeMatch =
    srcText.match(/[?&]Code=([A-Za-z0-9_-]{3,80})/i) ||
    srcText.match(/[?&]id=([A-Za-z0-9_-]{3,80})/i);

  return {
    href: sanitizeSafeHttpsUrl(hrefMatch?.[1]),
    imgSrc: sanitizeSafeHttpsUrl(imgMatch?.[1]),
    code: codeMatch?.[1] ? codeMatch[1].trim() : '',
  };
}

export const EnamadBadge: React.FC<{
  enamadId?: string;
  enamadLinkUrl?: string;
  enamadShowCode?: boolean;
  enamadDisplayCode?: string;
  enamadEmbedHtml?: string;
  showWorkshopQualityAssurance?: boolean;
  isiriBadgeEnabled?: boolean;
  compact?: boolean;
}> = ({
  enamadId,
  enamadLinkUrl,
  enamadShowCode = true,
  enamadDisplayCode,
  enamadEmbedHtml,
  showWorkshopQualityAssurance = true,
  isiriBadgeEnabled = true,
  compact = false,
}) => {
  const envEnamadId =
    typeof import.meta !== 'undefined'
      ? String((import.meta as any).env?.VITE_ENAMAD_ID || '').trim()
      : '';
  const safeEmbed = parseSafeEnamadEmbed(enamadEmbedHtml);
  const activeId = (enamadId || envEnamadId || safeEmbed.code).trim();
  const displayCode = (enamadDisplayCode || activeId).trim();

  // Only render a clickable link when the manager specifies enamadLinkUrl (or safe embed href when link isn't cleared)
  const explicitLink = sanitizeSafeHttpsUrl(enamadLinkUrl);
  const verifyHref = explicitLink || (enamadLinkUrl === '' ? '' : safeEmbed.href);
  const showCodeLine = enamadShowCode !== false && Boolean(displayCode);
  const showQualityFallback =
    showWorkshopQualityAssurance !== false && isiriBadgeEnabled !== false;

  const content = (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border border-emerald-700/30 dark:border-emerald-500/30 bg-emerald-950/50 dark:bg-stone-900/80 ${
        compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3 py-2 text-[11px]'
      } text-emerald-100 shadow-xs transition ${verifyHref ? 'hover:border-amber-400/50' : ''}`}
    >
      {safeEmbed.imgSrc ? (
        <img
          src={safeEmbed.imgSrc}
          alt="نماد اعتماد الکترونیکی"
          referrerPolicy="origin"
          className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 shrink-0"
        />
      ) : (
        <div className="w-7 h-7 rounded-lg bg-linear-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </div>
      )}
      <div className="text-right leading-tight">
        <div className="font-bold text-white flex items-center gap-1">
          <span>نماد اعتماد و اصالت</span>
          {verifyHref && <ExternalLink className="w-3 h-3 text-amber-300" />}
        </div>
        {(showCodeLine || showQualityFallback) && (
          <div className="text-[10px] text-emerald-200/90 font-mono">
            {showCodeLine
              ? `شناسه / کد تایید: ${toFa(displayCode)}`
              : 'تضمین کیفیت کارگاهی + ISIRI 13724'}
          </div>
        )}
      </div>
    </div>
  );

  if (verifyHref) {
    return (
      <a
        href={verifyHref}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label="مشاهده گواهی نماد اعتماد الکترونیکی اینماد"
        className="inline-block"
      >
        {content}
      </a>
    );
  }
  return content;
};

// -----------------------------------------------------------------------------
// 2. Shipping Estimator Widget (Product Drawer & Cart)
// -----------------------------------------------------------------------------
export const ShippingEstimator: React.FC<{
  totalWeightKg: number;
  subtotalToman: number;
  storeSettings: WorkshopStoreSettings;
  defaultProvince?: string;
  defaultCity?: string;
  compact?: boolean;
}> = ({
  totalWeightKg,
  subtotalToman,
  storeSettings,
  defaultProvince = 'خراسان رضوی',
  defaultCity = 'گلبهار',
  compact = false,
}) => {
  const [province, setProvince] = useState(defaultProvince || 'خراسان رضوی');
  const [city, setCity] = useState(defaultCity || 'گلبهار');
  const [selectedMethod, setSelectedMethod] = useState<DeliveryMethodId | undefined>(undefined);

  const provinceObj = useMemo(
    () => IRAN_PROVINCES.find((p) => p.name === province) || IRAN_PROVINCES[0],
    [province]
  );

  const estimate = useMemo(() => {
    const safeWeight = Math.max(5, Number(totalWeightKg) || 25);
    return evaluateSmartShipping({
      items: [],
      totalWeightKg: safeWeight,
      subtotalToman,
      selectedMethod,
      destinationProvince: province,
      destinationCity: city,
      settings: storeSettings,
    });
  }, [province, city, totalWeightKg, subtotalToman, storeSettings, selectedMethod]);

  const activeOpt = estimate.selectedOption || estimate.recommendedOption;

  const handleProvinceChange = (nextProvince: string) => {
    setProvince(nextProvince);
    const pObj = IRAN_PROVINCES.find((p) => p.name === nextProvince);
    if (pObj && pObj.cities.length > 0) {
      setCity(pObj.cities[0]);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-900/70 ${
        compact ? 'p-3' : 'p-4'
      } space-y-2.5`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-800 dark:text-stone-100">
          <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>برآورد هوشمند کرایه و زمان ارسال</span>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
          وزن تقریبی: {toFa(Math.max(5, Math.round(totalWeightKg)).toLocaleString('fa-IR'))} کیلوگرم
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div>
          <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
            استان مقصد
          </label>
          <select
            aria-label="استان مقصد جهت برآورد ارسال"
            value={province}
            onChange={(e) => handleProvinceChange(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-semibold"
          >
            {IRAN_PROVINCES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
            شهر مقصد
          </label>
          <select
            aria-label="شهر مقصد جهت برآورد ارسال"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-semibold"
          >
            {provinceObj.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
            شیوه ارسال پیشنهادی
          </label>
          <select
            aria-label="شیوه ارسال"
            value={selectedMethod || estimate.recommendedMethod}
            onChange={(e) => setSelectedMethod(e.target.value as DeliveryMethodId)}
            className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-semibold"
          >
            {estimate.options
              .filter((o) => o.isSuitable)
              .map((opt) => (
                <option key={opt.method} value={opt.method}>
                  {opt.label}
                </option>
              ))}
          </select>
        </div>
      </div>

      {activeOpt && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/80 dark:border-stone-800 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-stone-600 dark:text-stone-300">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>{toFa(activeOpt.suitabilityNote)}</span>
            </span>
            {estimate.hasDestinationDistance && (
              <>
                <span className="hidden sm:inline text-stone-400">•</span>
                <span className="hidden sm:inline">
                  مسافت از {estimate.distanceOriginLabel}: <strong>{toFa(estimate.distanceKm)} کیلومتر</strong>
                </span>
              </>
            )}
          </div>
          <div className="font-extrabold text-emerald-700 dark:text-emerald-400">
            {activeOpt.costToman === 0
              ? 'ارسال رایگان / تحویل درب کارگاه'
              : `برآورد کرایه: ${formatPriceFa(activeOpt.costToman)}`}
          </div>
        </div>
      )}
    </div>
  );
};

// -----------------------------------------------------------------------------
// 3. Back-In-Stock Notify Box ("موجود شدن را خبرم کن")
// -----------------------------------------------------------------------------
export const BackInStockNotifyBox: React.FC<{
  product: StoreProduct;
  packageTitle?: string;
  compact?: boolean;
}> = ({ product, packageTitle, compact = false }) => {
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const cleaned = contact.trim();
    if (cleaned.length < 5) {
      setErrorMsg('لطفاً شماره موبایل یا آیدی تلگرام معتبر وارد کنید.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitStockNotificationToTelegramDb({
        productId: product.id,
        productName: product.name,
        packageTitle,
        contact: cleaned,
      });
      trackLead('stock_notify');
      setDone(true);
      setContact('');
    } catch {
      setErrorMsg('ثبت درخواست با خطا مواجه شد؛ لطفاً مجدد تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 font-bold"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
        <span>درخواست شما ثبت شد؛ به‌محض شارژ موجودی به شما اطلاع می‌دهیم.</span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onClick={(e) => e.stopPropagation()}
      className={`rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 ${
        compact ? 'p-2.5' : 'p-3'
      } space-y-2`}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-900 dark:text-amber-200">
        <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span>ناموجود موقت — موجود شدن را خبرم کن</span>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="موبایل یا @آیدی تلگرام..."
          aria-label="شماره تماس یا آیدی جهت اطلاع‌رسانی موجودی"
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-300/80 dark:border-amber-700 text-xs text-stone-900 dark:text-stone-100"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold shrink-0 disabled:opacity-60 cursor-pointer"
        >
          {submitting ? '...' : 'خبرم کن'}
        </button>
      </div>
      {errorMsg && <p className="text-[10px] text-rose-600 font-bold">{errorMsg}</p>}
    </form>
  );
};

// -----------------------------------------------------------------------------
// 4. Footer Newsletter Form (Firestore-backed)
// -----------------------------------------------------------------------------
export const NewsletterFooterForm: React.FC<{ title?: string }> = ({ title }) => {
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(() => {
    try {
      return Boolean(localStorage.getItem('safari_newsletter_subscribed_v1'));
    } catch {
      return false;
    }
  });
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = contact.trim();
    if (trimmed.length < 5) {
      setErrorMsg('شماره موبایل یا ایمیل معتبر وارد کنید.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitNewsletterToTelegramDb({ contact: trimmed, source: 'footer' });
      trackLead('newsletter');
      setSubscribed(true);
      setContact('');
    } catch {
      setErrorMsg('امکان ثبت عضویت در این لحظه وجود نداشت.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-emerald-950/60 border border-emerald-800/60 p-3 space-y-2 text-right">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
        <MailCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{title?.trim() || 'عضویت در خبرنامه کشاورزی و تخفیف‌های دوره‌ای'}</span>
      </div>
      {subscribed ? (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-200 font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>عضویت شما با موفقیت ثبت شد. توصیه‌های فصلی برای شما ارسال می‌شود.</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="ایمیل یا شماره موبایل..."
            aria-label="ایمیل یا شماره موبایل برای عضویت در خبرنامه"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-emerald-900/70 border border-emerald-700/70 text-[11px] text-white placeholder:text-emerald-300/60"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-extrabold shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? '...' : 'عضویت'}
          </button>
        </form>
      )}
      {errorMsg && <p className="text-[10px] text-rose-300">{errorMsg}</p>}
    </div>
  );
};

// -----------------------------------------------------------------------------
// 5. Legal & Trust Views (#/about, #/contact, #/terms, #/privacy, #/returns, #/shipping)
// -----------------------------------------------------------------------------
export const LegalTrustViews: React.FC<{
  page: LegalPageKey;
  storeSettings: WorkshopStoreSettings;
  onBackToStore: () => void;
  onNavigateLegal: (page: LegalPageKey) => void;
  canAdminEdit?: boolean;
  onAdminEditSection?: (ctx: AdminEditTargetContext) => void;
}> = ({ page, storeSettings, onBackToStore, onNavigateLegal, canAdminEdit, onAdminEditSection }) => {
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSubject, setContactSubject] = useState('مشاوره تغذیه و خرید عمده/خرده');
  const [contactMessage, setContactMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sendError, setSendError] = useState('');
  const legalOverride = storeSettings.legalPagesContent?.[page];

  const brandName = resolveStoreName(storeSettings);
  const supportPhone = storeSettings.supportPhone || '۰۹۱۵۱۱۸۲۴۹۰';
  const workshopProvince = storeSettings.managerProvince || 'خراسان رضوی';
  const workshopCity = storeSettings.managerCity || 'گلبهار';
  const workshopAddress =
    storeSettings.workshopAddress ||
    `خراسان رضوی، شهرستان ${workshopCity} — شهرک صنعتی، ${brandName}`;
  const resolvedCoords = useMemo(() => {
    const lat = Number(storeSettings.workshopLat);
    const lng = Number(storeSettings.workshopLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      return { lat, lng };
    }
    return resolveCoords({ province: workshopProvince, city: workshopCity }) || { lat: 36.5644, lng: 59.1705 };
  }, [storeSettings.workshopLat, storeSettings.workshopLng, workshopProvince, workshopCity]);
  const mapBbox = useMemo(() => {
    const dLat = 0.035;
    const dLng = 0.055;
    return `${(resolvedCoords.lng - dLng).toFixed(4)}%2C${(resolvedCoords.lat - dLat).toFixed(4)}%2C${(
      resolvedCoords.lng + dLng
    ).toFixed(4)}%2C${(resolvedCoords.lat + dLat).toFixed(4)}`;
  }, [resolvedCoords]);
  const pageMeta = LEGAL_TRUST_PAGE_META[page];

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (contactName.trim().length < 2 || contactPhone.trim().length < 8 || contactMessage.trim().length < 5) {
      setSendError('لطفاً نام، شماره تماس معتبر و متن پیام خود را کامل وارد نمایید.');
      return;
    }
    setSending(true);
    setSendError('');
    try {
      await submitContactLeadToTelegramDb({
        fullName: contactName,
        phoneNumber: contactPhone,
        subject: contactSubject,
        message: contactMessage,
      });
      trackLead('contact_form');
      setSentSuccess(true);
      setContactName('');
      setContactPhone('');
      setContactMessage('');
    } catch {
      setSendError('ارسال پیام با خطا مواجه شد؛ لطفاً با شماره ۰۹۱۵۱۱۸۲۴۹۰ تماس بگیرید.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label={pageMeta.title}
      className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت به فروشگاه</span>
          </button>
          <div>
            <h1 className="text-sm sm:text-base font-black text-stone-900 dark:text-white">
              {legalOverride?.title?.trim() || pageMeta.title}
            </h1>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {brandName} · بیش از {toFa(15)} سال تجربه تولید استاندارد
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(
            [
              { id: 'about', label: 'درباره ما' },
              { id: 'contact', label: 'تماس با ما' },
              { id: 'shipping', label: 'شرایط ارسال' },
              { id: 'returns', label: 'ضمانت و مرجوعی' },
              { id: 'terms', label: 'قوانین' },
              { id: 'privacy', label: 'حریم خصوصی' },
            ] as { id: LegalPageKey; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateLegal(item.id)}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                page === item.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {item.label}
            </button>
          ))}
          <AdminSectionEditButton
            visible={Boolean(canAdminEdit)}
            label="ویرایش صفحه"
            onEdit={() => onAdminEditSection?.({ section: 'legal_page', legalPageKey: page })}
          />
        </div>
      </div>

      {page === 'about' && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs text-sm leading-8 text-stone-700 dark:text-stone-300">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div className="md:col-span-2 space-y-3">
              {isWorkshopQualityVisible(storeSettings) && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                  <Award className="w-4 h-4" />
                  <span>تضمین کیفیت از سال ۱۳۹۰ تا امروز ({toFa('2011-2026')})</span>
                </div>
              )}
              <h2 className="text-lg font-black text-stone-900 dark:text-white">
                {legalOverride?.heading?.trim() || `داستان تولید علمی و بی‌واسطه در ${brandName}`}
              </h2>
              <p>
                {legalOverride?.body?.trim() ? (
                  legalOverride.body
                ) : (
                  <>
                    {brandName} فعالیت تخصصی خود را بیش از {toFa(15)} سال پیش با هدف تولید کودهای آلی و
                    اصلاح‌کننده‌های زیستی خاک منطبق بر اقلیم خشک و نیمه‌خشک ایران آغاز کرد. تمامی
                    تولیدات ما پیش از بسته‌بندی تحت فاز حرارتی استاندارد (پاستوریزاسیون ۶۰ تا ۶۵ درجه)،
                    فرآوری بیولوژیک با کرم <em>Eisenia fetida</em> و سرند دو مرحله‌ای قرار می‌گیرند.
                  </>
                )}
              </p>
            </div>
            <img
              src={getPublicProductImageUrl('img/products/lab-quality-analysis.webp')}
              alt={`آزمایشگاه کنترل کیفی و سرند ورمیکمپوست ${brandName}`}
              width={800}
              height={600}
              loading="lazy"
              className="w-full h-48 object-cover rounded-2xl border border-stone-200 dark:border-stone-700"
            />
          </div>

          <div
            className={`grid grid-cols-1 ${
              isIsiriStandardVisible(storeSettings) ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            } gap-3 pt-2`}
          >
            {isIsiriStandardVisible(storeSettings) && (
              <div className="rounded-xl bg-stone-50 dark:bg-stone-800/70 p-4 border border-stone-200/70 dark:border-stone-700">
                <div className="font-black text-emerald-700 dark:text-emerald-400 text-base">
                  استاندارد ISIRI {toFa(13724)}
                </div>
                <p className="text-xs mt-1 text-stone-600 dark:text-stone-400">
                  کنترل دوره‌ای ماده آلی، pH، شوری (EC) و عاری بودن کامل از بذر علف هرز و نماتد.
                </p>
              </div>
            )}
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/70 p-4 border border-stone-200/70 dark:border-stone-700">
              <div className="font-black text-emerald-700 dark:text-emerald-400 text-base">
                فرمولاسیون دقیق و ثبت بچ
              </div>
              <p className="text-xs mt-1 text-stone-600 dark:text-stone-400">
                رهگیری مواد اولیه (تفاله قهوه بافرشده، زئولیت کلینوپتیلولیت، کود دامی پوسیده) در هر دوره تولید.
              </p>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/70 p-4 border border-stone-200/70 dark:border-stone-700">
              <div className="font-black text-emerald-700 dark:text-emerald-400 text-base">
                مشاوره تخصصی رایگان
              </div>
              <p className="text-xs mt-1 text-stone-600 dark:text-stone-400">
                طراحی برنامه تغذیه چالکود باغات و گلخانه‌ها همراه با کارشناسان {brandName} ({toFa(supportPhone)}).
              </p>
            </div>
          </div>
        </div>
      )}

      {page === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-stone-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>{legalOverride?.heading?.trim() || 'ارسال پیام مستقیم و درخواست مشاوره یا پیش‌فاکتور'}</span>
              </h2>
              <AdminSectionEditButton
                visible={Boolean(canAdminEdit)}
                label="ویرایش"
                onEdit={() => onAdminEditSection?.({ section: 'legal_page', legalPageKey: 'contact' })}
              />
            </div>
            {legalOverride?.body?.trim() && (
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">{legalOverride.body}</p>
            )}

            {sentSuccess && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>پیام شما با موفقیت در سیستم ثبت شد. کارشناسان ما در کوتاه‌ترین زمان با شما تماس می‌گیرند.</span>
              </div>
            )}

            <form onSubmit={handleContactSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="مثال: علی رضایی (باغ پسته رفسنجان)"
                  className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    شماره موبایل *
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="0915xxxxxxx"
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white text-left"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    موضوع پیام
                  </label>
                  <select
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white"
                  >
                    <option value="مشاوره تغذیه و خرید عمده/خرده">مشاوره تغذیه و خرید عمده/خرده</option>
                    <option value="استعلام قیمت تناژ و باربری">استعلام قیمت تناژ و باربری</option>
                    <option value="درخواست برگه آنالیز آزمایشگاهی (COA)">درخواست برگه آنالیز آزمایشگاهی (COA)</option>
                    <option value="راه‌اندازی کارگاه و خرید کرم زنده">راه‌اندازی کارگاه و خرید کرم زنده</option>
                    <option value="پیگیری سفارش یا انتقاد و پیشنهاد">پیگیری سفارش یا انتقاد و پیشنهاد</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  متن پیام / مساحت زمین و نوع محصول *
                </label>
                <textarea
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="توضیح بفرمایید چه نوع کشت یا باغی دارید و چه حجمی مدنظر شماست..."
                  className="w-full px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white"
                />
              </div>
              {sendError && <p className="text-rose-600 font-bold">{sendError}</p>}
              <button
                type="submit"
                disabled={sending}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'در حال ثبت...' : 'ثبت و ارسال پیام'}</span>
              </button>
            </form>
          </div>

          <div className="space-y-4">
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 space-y-3 shadow-xs text-xs">
              <h2 className="text-sm font-black text-stone-900 dark:text-white">
                اطلاعات تماس مستقیم و شبکه‌های رسمی کارگاه
              </h2>
              <div className="space-y-2.5 text-stone-700 dark:text-stone-300">
                <a
                  href={`tel:${supportPhone.replace(/[^0-9+]/g, '') || '09151182490'}`}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 font-bold text-emerald-900 dark:text-emerald-200"
                >
                  <Phone className="w-4 h-4 text-emerald-600" />
                  <span>تلفن تماس مستقیم و مشاوره:</span>
                  <span dir="ltr" className="mr-auto font-black">
                    {toFa(supportPhone)}
                  </span>
                </a>
                {(() => {
                  const normPhone = (p: string) =>
                    String(p || '')
                      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
                      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                      .replace(/[^\d]/g, '');
                  const seenPhones = new Set<string>();
                  const primaryNorm = normPhone(supportPhone || '09151182490');
                  if (primaryNorm) seenPhones.add(primaryNorm);
                  return (storeSettings.workshopConsultants || [])
                    .filter((c) => {
                      if (!c || c.isActive === false || (!c.name.trim() && !c.phone.trim())) return false;
                      const pNorm = normPhone(c.phone);
                      if (pNorm && seenPhones.has(pNorm)) return false;
                      if (pNorm) seenPhones.add(pNorm);
                      return true;
                    })
                    .map((cons) => (
                      <a
                        key={cons.id}
                        href={`tel:${cons.phone.replace(/[^0-9+]/g, '') || '09151182490'}`}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 font-bold text-stone-800 dark:text-stone-200"
                      >
                        <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div>{cons.name}</div>
                          <div className="text-[10.5px] font-normal text-stone-500 dark:text-stone-400">
                            {cons.roleTitle}
                            {cons.specialty ? ` · ${cons.specialty}` : ''}
                          </div>
                        </div>
                        <span dir="ltr" className="mr-auto font-black font-mono">
                          {toFa(cons.phone)}
                        </span>
                      </a>
                    ));
                })()}
                <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70">
                  <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-stone-900 dark:text-white">آدرس کارگاه تولیدی:</div>
                    <p className="text-stone-600 dark:text-stone-400 mt-0.5">{workshopAddress}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(() => {
                    const rawBot = String(storeSettings.telegramBotUsername || '').replace(/^@+/, '').trim();
                    const contactBotUsername =
                      rawBot && rawBot.toLowerCase() !== 'rostarbot' && rawBot.toLowerCase() !== 'fertilierstorebot'
                        ? rawBot
                        : 'Rostar051bot';
                    return (
                      <a
                        href={`https://t.me/${contactBotUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>ربات تلگرام @{contactBotUsername}</span>
                      </a>
                    );
                  })()}
                  <a
                    href="https://www.instagram.com/rostar.store/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                  >
                    <span>اینستاگرام @rostar.store</span>
                  </a>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-700 flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  <span>
                    موقعیت جغرافیایی مبدأ بارگیری ({workshopProvince} / {workshopCity})
                  </span>
                </span>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${resolvedCoords.lat}&mlon=${resolvedCoords.lng}#map=12/${resolvedCoords.lat}/${resolvedCoords.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                >
                  <span>مسیریابی نقشه</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <LocationTileMap
                lat={resolvedCoords.lat}
                lng={resolvedCoords.lng}
                title={brandName}
                subtitle={workshopCity}
                heightClassName="h-60"
              />
            </div>
          </div>
        </div>
      )}

      {(page === 'terms' || page === 'privacy' || page === 'returns' || page === 'shipping') && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs text-xs sm:text-sm leading-8 text-stone-700 dark:text-stone-300">
          {legalOverride?.bullets && legalOverride.bullets.length > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-black text-stone-900 dark:text-white">
                  {legalOverride.heading?.trim() || pageMeta.title}
                </h2>
                <AdminSectionEditButton
                  visible={Boolean(canAdminEdit)}
                  label="ویرایش متن"
                  onEdit={() => onAdminEditSection?.({ section: 'legal_page', legalPageKey: page })}
                />
              </div>
              <ul className="list-disc pr-5 space-y-2">
                {legalOverride.bullets.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </>
          ) : (
            <>
              {page === 'shipping' && (
                <>
                  <h2 className="text-base font-black text-stone-900 dark:text-white">
                    {legalOverride?.heading?.trim() || 'شرایط ارسال و بارگیری سفارش‌های خرده و عمده (تناژ)'}
                  </h2>
                  <ul className="list-disc pr-5 space-y-2">
                    <li>
                      سفارش‌های خرد (۱۰ تا ۱۵۰ کیلوگرم یا گالن‌های ۵ و ۲۰ لیتری) طی ۱ تا ۳ روز کاری از طریق پیک شهری یا باربری ترمینال به سراسر کشور ارسال می‌گردند.
                    </li>
                    <li>
                      سفارش‌های باغی و گلخانه‌ای از ۲۰۰ کیلوگرم به بالا با وانت نیسان، خاور مسقف، کامیون تک یا تریلی مستقیم از کارگاه مبدأ ({workshopCity} / {workshopProvince}) بارگیری می‌شوند.
                    </li>
                    <li>
                      امکان تحویل حضوری درب کارگاه با هماهنگی قبلی و کسر کامل هزینه کرایه نیز برای مشتریان عزیز فراهم است.
                    </li>
                    <li>
                      جهت اطلاع دقیق از کرایه شهر مقصد می‌توانید از ابزار «برآورد هوشمند کرایه» در صفحه محصول و سبد خرید استفاده کنید.
                    </li>
                  </ul>
                </>
              )}
              {page === 'returns' && (
                <>
                  <h2 className="text-base font-black text-stone-900 dark:text-white">
                    {legalOverride?.heading?.trim() || 'ضمانت کیفیت آزمایشگاهی و رویه بازگشت یا تعویض کالا'}
                  </h2>
                  <ul className="list-disc pr-5 space-y-2">
                    <li>
                      تمامی محموله‌های ورمیکمپوست و کمپوست حرارتی مطابق مشخصات فنی درج‌شده در فروشگاه
                      {isIsiriStandardVisible(storeSettings)
                        ? ' و برگه آنالیز آزمایشگاهی (COA / استاندارد ISIRI 13724)'
                        : ''}{' '}
                      از نظر pH، شوری و خلوص عرضه و تحویل می‌گردند.
                    </li>
                    <li>
                      در صورت بروز هرگونه آسیب فیزیکی به بسته‌بندی حین حمل‌ونقل یا عدم انطباق با مشخصات درج‌شده، مشتری تا ۷ روز پس از تحویل می‌تواند با ثبت تصویر یا تماس با شماره {toFa(supportPhone)} درخواست تعویض یا جبران کسری نماید.
                    </li>
                    <li>
                      برای کرم زنده ایزینیا فتیدا، سلامت و زنده بودن توده در لحظه تحویل با بسته‌بندی تهویه‌دار کارگاهی تضمین می‌شود.
                    </li>
                  </ul>
                </>
              )}
              {page === 'terms' && (
                <>
                  <h2 className="text-base font-black text-stone-900 dark:text-white">
                    {legalOverride?.heading?.trim() || `شرایط و ضوابط ثبت سفارش در ${brandName}`}
                  </h2>
                  <ul className="list-disc pr-5 space-y-2">
                    <li>
                      قیمت‌های درج‌شده در وب‌سایت مطابق نرخ مصوب روز کارگاه محاسبه می‌گردند و در سفارش‌های پلکانی و تناژ تخفیف حجمی به صورت خودکار اعمال می‌شود.
                    </li>
                    <li>
                      ثبت سفارش به منزله صدور پیش‌فاکتور است؛ در روش پیش‌فاکتور، کارشناس فروش پیش از بارگیری نهایی جزئیات حمل و زمان تحویل را با خریدار هماهنگ می‌کند.
                    </li>
                    <li>
                      کدهای تخفیف کارگاهی و امتیاز باشگاه مشتریان مطابق سقف مجاز هر کد روی جمع سبد خرید محاسبه می‌گردند.
                    </li>
                  </ul>
                </>
              )}
              {page === 'privacy' && (
                <>
                  <h2 className="text-base font-black text-stone-900 dark:text-white">
                    {legalOverride?.heading?.trim() || 'سیاست حفظ حریم خصوصی کاربران'}
                  </h2>
                  <ul className="list-disc pr-5 space-y-2">
                    <li>
                      اطلاعات هویتی، شماره تماس و نشانی تحویل مشتریان صرفاً برای هماهنگی ارسال کالا، صدور پیش‌فاکتور و ارائه مشاوره فنی باغبانی استفاده می‌شود.
                    </li>
                    <li>
                      اطلاعات تماس ثبت‌شده در فرم‌ها و خبرنامه نزد {brandName} محفوظ بوده و تحت هیچ شرایطی در اختیار اشخاص ثالث یا تبلیغ‌کنندگان قرار نمی‌گیرد.
                    </li>
                    <li>
                      در صورت تمایل به حذف یا ویرایش اطلاعات حساب کاربری خود می‌توانید از تب پروفایل یا شماره تماس {toFa(supportPhone)} اقدام نمایید.
                    </li>
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};

// -----------------------------------------------------------------------------
// 6. Blog Index & Article Reader (#/blog and #/blog/<slug>)
// -----------------------------------------------------------------------------
export const BlogSectionView: React.FC<{
  articleSlug: string | null;
  products: StoreProduct[];
  storeSettings?: WorkshopStoreSettings;
  onSelectArticle: (slug: string | null) => void;
  onSelectProduct: (product: StoreProduct) => void;
  onBackToStore: () => void;
  canAdminEdit?: boolean;
  onAdminEditSection?: (ctx: AdminEditTargetContext) => void;
}> = ({
  articleSlug,
  products,
  storeSettings,
  onSelectArticle,
  onSelectProduct,
  onBackToStore,
  canAdminEdit,
  onAdminEditSection,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('همه');

  const articles = useMemo(
    () => getMergedEncyclopediaArticles(storeSettings),
    [storeSettings]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['همه']);
    for (const art of articles) {
      if (art.categoryLabel) set.add(art.categoryLabel);
    }
    return Array.from(set);
  }, [articles]);

  const filteredArticles = useMemo(() => {
    if (selectedCategory === 'همه') return articles;
    return articles.filter((a) => a.categoryLabel === selectedCategory);
  }, [articles, selectedCategory]);

  const activeArticleIndex = useMemo(
    () => (articleSlug ? articles.findIndex((a) => a.slug === articleSlug) : -1),
    [articleSlug, articles]
  );

  const activeArticle = activeArticleIndex >= 0 ? articles[activeArticleIndex] : null;
  const prevArticle = activeArticleIndex > 0 ? articles[activeArticleIndex - 1] : null;
  const nextArticle =
    activeArticleIndex >= 0 && activeArticleIndex < articles.length - 1
      ? articles[activeArticleIndex + 1]
      : null;

  const activeStoreName = resolveStoreName(storeSettings);

  return (
    <section
      aria-label={`دانشنامه علمی کشاورزی و باغبانی ${activeStoreName}`}
      className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={activeArticle ? () => onSelectArticle(null) : onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{activeArticle ? 'همه مقالات' : 'بازگشت به فروشگاه'}</span>
          </button>
          <div>
            <h1 className="text-sm sm:text-base font-black text-stone-900 dark:text-white flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <span>{storeSettings?.blogSectionTitle?.trim() || `دانشنامه علمی و مقالات تخصصی ${activeStoreName}`}</span>
            </h1>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {storeSettings?.blogSectionSubtitle?.trim() ||
                `تدوین‌شده بر اساس منابع معتبر علمی و تجربه میدانی ${activeStoreName} (${toFa(articles.length)} مقاله جامع)`}
            </p>
          </div>
        </div>
        <AdminSectionEditButton
          visible={Boolean(canAdminEdit)}
          label={activeArticle ? 'ویرایش این مقاله' : 'ویرایش دانشنامه / مقاله جدید'}
          onEdit={() =>
            onAdminEditSection?.(
              activeArticle
                ? { section: 'blog_article', articleSlug: activeArticle.slug }
                : { section: 'blog_section' }
            )
          }
        />
      </div>

      {!activeArticle ? (
        <div className="space-y-4">
          {categories.length > 2 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-2.5">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredArticles.map((art) => (
              <article
                key={art.slug}
                onClick={() => onSelectArticle(art.slug)}
                className="group bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-xs hover:border-emerald-500/70 hover:shadow-md transition flex flex-col cursor-pointer"
              >
                <div className="relative overflow-hidden bg-stone-100 dark:bg-stone-800">
                  <img
                    src={getPublicProductImageUrl(art.coverImage || 'img/products/vermicompost-grade-a.webp')}
                    alt={art.coverAlt || art.title}
                    width={800}
                    height={600}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => applyImageFallback(e, 'img/products/vermicompost-grade-a.webp')}
                    className="w-full h-44 object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-emerald-950/85 text-amber-200 text-[10px] font-bold backdrop-blur-xs">
                    {art.categoryLabel}
                  </span>
                  <AdminSectionEditButton
                    visible={Boolean(canAdminEdit)}
                    variant="overlay"
                    label="ویرایش"
                    onEdit={() => onAdminEditSection?.({ section: 'blog_article', articleSlug: art.slug })}
                    className="absolute top-2.5 left-2.5 z-10"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400">
                      <span>{toFa(art.publishedAt)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {toFa(art.readTimeMinutes || 8)} دقیقه مطالعه
                      </span>
                    </div>
                    <h2 className="text-xs sm:text-sm font-black text-stone-900 dark:text-white leading-6 line-clamp-2">
                      {art.title}
                    </h2>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-5 line-clamp-3">
                      {art.excerpt}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400 border-t border-stone-100 dark:border-stone-800 pt-2">
                      <span>{toFa(art.sections?.length || 0)} بخش تخصصی</span>
                      <span>{toFa(art.sources?.length || 0)} منبع معتبر</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectArticle(art.slug);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>مطالعه خلاصه جامع و منابع</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <article className="max-w-4xl mx-auto bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-xs">
          <figure className="bg-stone-100 dark:bg-stone-800">
            <img
              src={getPublicProductImageUrl(activeArticle.coverImage || 'img/products/vermicompost-grade-a.webp')}
              alt={activeArticle.coverAlt || activeArticle.title}
              width={1200}
              height={720}
              referrerPolicy="no-referrer"
              onError={(e) => applyImageFallback(e, 'img/products/vermicompost-grade-a.webp')}
              className="w-full h-56 sm:h-80 object-cover"
            />
            {activeArticle.coverAlt && (
              <figcaption className="px-5 py-2 text-[11px] text-stone-500 dark:text-stone-400 border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-900/80">
                تصویر شاخص: {activeArticle.coverAlt}
              </figcaption>
            )}
          </figure>
          <div className="p-5 sm:p-8 space-y-7">
            <div className="space-y-2.5 border-b border-stone-200 dark:border-stone-800 pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
                  {activeArticle.categoryLabel}
                </span>
                <span>نویسنده و تدوین: {activeArticle.authorName}</span>
                <span>•</span>
                <span>انتشار: {toFa(activeArticle.publishedAt)}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-semibold text-stone-700 dark:text-stone-300">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  {toFa(activeArticle.readTimeMinutes || 8)} دقیقه مطالعه (خلاصه تخصصی ۲ صفحه‌ای)
                </span>
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-stone-900 dark:text-white leading-9">
                {activeArticle.title}
              </h2>
              {activeArticle.subtitle && (
                <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 leading-7">
                  {activeArticle.subtitle}
                </p>
              )}
            </div>

            {activeArticle.plainSummary && activeArticle.plainSummary.length > 0 && (
              <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 p-4 sm:p-5 space-y-2.5">
                <h3 className="text-sm sm:text-base font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>خلاصه اجرایی و کاربردی (راهنمای سریع مزرعه و گلخانه)</span>
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm leading-7 text-stone-800 dark:text-stone-200 list-disc pr-5">
                  {activeArticle.plainSummary.map((line, idx) => (
                    <li key={idx}>{toFa(line)}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeArticle.scientificAnalysis && activeArticle.scientificAnalysis.length > 0 && (
              <div className="space-y-3 text-xs sm:text-sm leading-8 text-stone-700 dark:text-stone-300">
                <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-white flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>چکیده علمی و مکانیزم زیست‌فناوری خاک</span>
                </h3>
                {activeArticle.scientificAnalysis.map((p, pIdx) => (
                  <p key={pIdx} className="bg-stone-50 dark:bg-stone-800/50 rounded-xl p-4 border border-stone-200/70 dark:border-stone-700/60 leading-8">
                    {toFa(p)}
                  </p>
                ))}
              </div>
            )}

            {activeArticle.sections && activeArticle.sections.length > 0 && (
              <div className="space-y-7 text-xs sm:text-sm leading-8 text-stone-700 dark:text-stone-300">
                {activeArticle.sections.map((sec, idx) => (
                  <section
                    key={idx}
                    className="space-y-3.5 pt-5 border-t border-stone-200/80 dark:border-stone-800 first:border-t-0 first:pt-0"
                  >
                    <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-white flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black shrink-0">
                        {toFa(idx + 1)}
                      </span>
                      <span>{sec.heading}</span>
                    </h3>

                    {sec.image && (
                      <figure className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 my-3">
                        <img
                          src={getPublicProductImageUrl(sec.image)}
                          alt={sec.imageAlt || sec.heading}
                          width={960}
                          height={640}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => applyImageFallback(e, 'img/products/vermicompost-grade-a.webp')}
                          className="w-full h-52 sm:h-64 object-cover"
                        />
                        {(sec.imageCaption || sec.imageAlt) && (
                          <figcaption className="px-3.5 py-2 text-[11px] text-stone-600 dark:text-stone-400 border-t border-stone-200/70 dark:border-stone-800">
                            شکل {toFa(idx + 1)}: {toFa(sec.imageCaption || sec.imageAlt || '')}
                          </figcaption>
                        )}
                      </figure>
                    )}

                    <div className="space-y-3">
                      {sec.paragraphs.map((p, pIdx) => (
                        <p key={pIdx} className="leading-8 text-justify">
                          {toFa(p)}
                        </p>
                      ))}
                    </div>

                    {sec.bullets && sec.bullets.length > 0 && (
                      <ul className="list-disc pr-5 space-y-2 bg-stone-50 dark:bg-stone-800/60 rounded-xl p-4 border border-stone-200 dark:border-stone-700 leading-7">
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx}>{toFa(b)}</li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            )}

            {activeArticle.sources && activeArticle.sources.length > 0 && (
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 p-4 sm:p-5 space-y-2.5">
                <h3 className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>منابع و مراجع علمی معتبر (مستندات استخراج خلاصه مقاله)</span>
                </h3>
                <ol className="list-decimal pr-5 space-y-1.5 text-[11px] sm:text-xs text-stone-700 dark:text-stone-300 leading-6">
                  {activeArticle.sources.map((src, idx) => (
                    <li key={idx} dir="auto">
                      {src}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {activeArticle.relatedProductIds.length > 0 && (
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-3">
                <h3 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>محصولات مرتبط پیشنهادی برای این مقاله</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {activeArticle.relatedProductIds
                    .map((pid) => products.find((p) => p.id === pid))
                    .filter((p): p is StoreProduct => Boolean(p))
                    .map((relProd) => (
                      <button
                        key={relProd.id}
                        type="button"
                        onClick={() => onSelectProduct(relProd)}
                        className="text-right p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/70 hover:border-emerald-500 transition cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-stone-900 dark:text-white line-clamp-1">
                          {relProd.name}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold mt-1">
                          مشاهده مشخصات و قیمت →
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {(prevArticle || nextArticle) && (
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {prevArticle ? (
                  <button
                    type="button"
                    onClick={() => onSelectArticle(prevArticle.slug)}
                    className="text-right p-3 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-emerald-500 bg-stone-50/70 dark:bg-stone-800/40 transition cursor-pointer"
                  >
                    <div className="text-[10px] text-stone-500 dark:text-stone-400">مقاله قبلی</div>
                    <div className="text-xs font-extrabold text-stone-900 dark:text-white line-clamp-1 mt-0.5">
                      {prevArticle.title}
                    </div>
                  </button>
                ) : (
                  <div />
                )}
                {nextArticle && (
                  <button
                    type="button"
                    onClick={() => onSelectArticle(nextArticle.slug)}
                    className="text-left p-3 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-emerald-500 bg-stone-50/70 dark:bg-stone-800/40 transition cursor-pointer"
                  >
                    <div className="text-[10px] text-stone-500 dark:text-stone-400">مقاله بعدی</div>
                    <div className="text-xs font-extrabold text-stone-900 dark:text-white line-clamp-1 mt-0.5">
                      {nextArticle.title}
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </article>
      )}
    </section>
  );
};
