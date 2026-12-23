import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Volume2,
  Square,
  Loader2,
  Send,
  Truck,
  Headphones,
  ShieldCheck,
  Award,
  PackageCheck,
  ArrowUp,
  Phone,
  MapPin,
  Clock,
  Smartphone,
  ChevronLeft,
  Mail,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Printer,
  FileText,
  X,
  Copy,
  Check,
  WifiOff,
  RefreshCw,
  Star,
  Camera,
  Gift,
  Tag,
  ExternalLink,
  ShoppingBag,
  HelpCircle,
  MessageSquarePlus,
  GitCompare,
} from 'lucide-react';
import {
  stopGlobalAudio,
  toggleGlobalAudioClip,
  useGlobalAudioState,
} from '../utils/globalAudioManager';
import { UnifiedAudioTimeline } from './UnifiedAudioTimeline';
import { CatalogComparisonSection } from './CatalogComparisonSection';
import { RostarPackaging3D } from './RostarPackaging3D';
import { FertilizerEfficiencyChart } from './FertilizerEfficiencyChart';
import { StoreProduct, PackageOption, CartItem, CustomerOrder, UserAccount, OrderStatus, WorkshopStoreSettings, CustomerReviewItem, CustomerQuestionItem } from '../types/storefront';
import { getStoreProducts } from '../data/storefrontProducts';
import { getProductImageSrc, getProductImageAlt, resolveFallbackProductImagePath } from '../data/productDefaultImages';
import { SeoHeadManager } from './SeoHeadManager';
import {
  EnamadBadge,
  ShippingEstimator,
  BackInStockNotifyBox,
  NewsletterFooterForm,
  LegalTrustViews,
  BlogSectionView,
} from './TrustAndConversionWidgets';
import {
  resolveProductMediaMeta,
  resolveStorefrontGalleryItems,
  getPublicProductImageUrl,
  getProductIdBySlug,
} from '../data/seoCatalogMeta';
import {
  parseHashRoute,
  buildHashFromRouteState,
  syncBrowserHash,
  type CustomerTabId,
  type LegalPageKey,
} from '../utils/hashRouter';
import {
  trackPageView,
  trackViewItem,
  trackAddToCart,
  trackBeginCheckout,
  trackPurchase,
} from '../utils/analytics';
import { toFa, formatPriceFa } from '../utils/formatFa';
import {
  loadCustomerOrders,
  saveCustomerOrder,
  loadProductOverrides,
  loadStoreSettings,
  saveStoreSettings,
  loadUserAccounts,
  setCurrentUser,
  saveUserAccount,
  normalizeDigits,
  mergeProductsWithOverrides,
  resolveProductBaseUnitPrice,
  syncFromTelegramCloudDb,
  computeCustomerLoyaltySummary,
  evaluateCouponCode,
  loadGoldenTips,
  fetchMyCustomerOrders,
  trackGuestOrder,
  getAdminSessionToken,
  getCustomerSessionToken,
  getStoredTelegramDbVersionMs,
  isWorkshopQualityVisible,
  isIsiriStandardVisible,
  resolveStoreName,
  submitCustomerQuestionToServer,
  DB_SYNC_EVENT
} from '../utils/storeStorage';
import { COMPREHENSIVE_PLANT_PROFILES, searchPlantProfiles } from '../data/plantProfiles';
import { IRAN_PROVINCES, resolveManagerProvinceCity } from '../data/iranCities';
import { getCurrentPersianDate } from '../data/vermicompostData';
import {
  TIP_CATEGORIES,
  SEASONAL_GOLDEN_CALENDAR,
  GoldenTipItem,
  TipCategory,
} from '../data/agriculturalGoldenTips';
import { AuthModal } from './AuthModal';
import { IranLocationSelector } from './IranLocationSelector';
import { StoreSealBadge } from './StoreSealBadge';
import { AgriculturalWeatherWidget } from './AgriculturalWeatherWidget';
import {
  buildProductVoiceClipId,
  buildTipVoiceClipId,
  buildProductSpecificVoiceScriptWithBrand,
  buildTipVoiceScript,
  resolvePreGeneratedVoiceClip,
  base64AudioToBlobUrl,
  readLocalReadyVoiceClipIndex,
  fetchReadyVoiceClipIndex,
  VOICE_CLIP_UPDATED_EVENT,
} from '../utils/voiceClipStorage';
import { resolveApiUrl, resolveAssetOrApiUrl, resolvePublicAssetUrl, applyImageFallback, buildGithubPagesUrl, normalizeBaseUrl, sanitizeSafeHttpUrl, getExecutedPageUrl } from '../utils/apiBase';
import {
  resolveDeviceCachedImageUrl,
  markProductOpened,
  markDeviceCompletedInitialPreload,
} from '../utils/mediaCache';
import {
  CONSULTANT_FAQ_CATEGORIES,
  CONSULTANT_FAQ_ITEMS,
  ConsultantFaqCategory,
} from '../data/consultantFaq';
import { CORE_APP_VERSION } from '../config/coreAppManifest';
import { parseJsonResponseSafe } from '../utils/safeFetchJson';
import { formatDeviceDate, useDeviceClock } from '../utils/deviceTime';
import {
  resolveTelegramOrUrlLaunchTarget,
  getTelegramCustomerProfile,
  getCachedTelegramPhone,
  resolveTelegramUserPhoneFromServer,
  syncTelegramPhoneToServer,
  requestTelegramMiniAppContact,
  canRequestTelegramMiniAppContact,
  isInsideTelegramWebApp,
  triggerTelegramHaptic,
  notifyServerTelegramNewOrder,
} from '../utils/telegramWebApp';
import { evaluateSmartShipping, formatDeliveryMethodFa } from '../utils/shippingEngine';
import {
  evaluateUnitPricing,
  buildCustomWeightPackageOption,
  formatTierRangeLabel,
  getConsistentCouponDescription,
  getPackagePricingDivisor,
  getTierDiscountPercent,
  isProductAvailableForSale,
  normalizeUnitPricingConfig,
  snapQuantityToStep,
} from '../utils/pricingEngine';
import {
  useOnlineStatus,
} from '../hooks/useOnlineStatus';
import {
  warmCacheCatalogAssets,
  recordOfflineVisitedPage,
  readOfflineCatalogMeta,
  OfflineCatalogSnapshotMeta,
  OFFLINE_CACHE_UPDATED_EVENT,
} from '../utils/offlineCatalogCache';
import {
  ADMIN_SECTION_REGISTRY,
  AdminSectionEditButton,
  type AdminEditTargetContext,
} from './admin/AdminSectionEditButton';
import {
  AdminStorefrontLiveEditorModal,
  DEFAULT_FOOTER_TRUST_STRIP,
} from './admin/AdminStorefrontLiveEditorModal';

function canonicalizePhoneNumber(raw?: string): string {
  const cleaned = normalizeDigits(String(raw || '')).replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+98')) {
    const rest = cleaned.slice(3).replace(/^0+/, '');
    return rest.startsWith('9') ? `0${rest}` : rest;
  }
  if (cleaned.startsWith('0098')) {
    const rest = cleaned.slice(4).replace(/^0+/, '');
    return rest.startsWith('9') ? `0${rest}` : rest;
  }
  if (cleaned.startsWith('98') && cleaned.length >= 12) {
    const rest = cleaned.slice(2).replace(/^0+/, '');
    return rest.startsWith('9') ? `0${rest}` : rest;
  }
  if (cleaned.startsWith('9') && cleaned.length === 10) {
    return `0${cleaned}`;
  }
  return cleaned.replace(/^\+/, '');
}

const ORDER_PIPELINE_STEPS: { status: Exclude<OrderStatus, 'cancelled'>; label: string; shortLabel: string }[] = [
  { status: 'registered', label: 'ثبت اولیه سفارش', shortLabel: 'ثبت سفارش' },
  { status: 'confirmed', label: 'تایید و صدور پیش‌فاکتور', shortLabel: 'صدور پیش‌فاکتور' },
  { status: 'processing', label: 'آماده‌سازی و بارگیری', shortLabel: 'بارگیری کارگاه' },
  { status: 'shipped', label: 'ارسال با باربری', shortLabel: 'ارسال باربری' },
  { status: 'delivered', label: 'تحویل نهایی خریدار', shortLabel: 'تحویل نهایی' },
];

function getOrderStageMeta(status: OrderStatus): {
  stepIndex: number;
  label: string;
  hint: string;
  badgeClass: string;
  surfaceAccent: string;
} {
  switch (status) {
    case 'registered':
      return {
        stepIndex: 0,
        label: 'در انتظار بررسی و تایید کارگاه',
        hint: 'سفارش شما ثبت شد و پیش‌فاکتور اولیه آماده بررسی کارشناسان فروش است.',
        badgeClass: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700',
        surfaceAccent: 'from-amber-500/15 via-transparent to-emerald-500/10',
      };
    case 'confirmed':
      return {
        stepIndex: 1,
        label: 'تایید و صدور پیش‌فاکتور فروش',
        hint: 'پیش‌فاکتور فروش با مهر کارگاه تایید شده و سفارش وارد صف بسته‌بندی می‌شود.',
        badgeClass: 'bg-sky-100 dark:bg-sky-950/60 text-sky-900 dark:text-sky-300 border-sky-300 dark:border-sky-700',
        surfaceAccent: 'from-sky-500/15 via-transparent to-emerald-500/10',
      };
    case 'processing':
      return {
        stepIndex: 2,
        label: 'در حال آماده‌سازی و بارگیری کیسه‌ها',
        hint: 'اقلام سفارش شما در کارگاه توزین، پلمپ و آماده تحویل به ناوگان حمل است.',
        badgeClass: 'bg-violet-100 dark:bg-violet-950/60 text-violet-900 dark:text-violet-300 border-violet-300 dark:border-violet-700',
        surfaceAccent: 'from-violet-500/15 via-transparent to-emerald-500/10',
      };
    case 'shipped':
      return {
        stepIndex: 3,
        label: 'ارسال‌شده (تحویل باربری / در مسیر)',
        hint: 'محموله از کارگاه خارج شده و از طریق باربری در مسیر مقصد شما قرار دارد.',
        badgeClass: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700',
        surfaceAccent: 'from-indigo-500/15 via-transparent to-emerald-500/10',
      };
    case 'delivered':
      return {
        stepIndex: 4,
        label: 'تحویل نهایی گردید ✓',
        hint: 'سفارش با موفقیت تحویل خریدار شد. پیش‌فاکتور و رسید قابل چاپ در دسترس است.',
        badgeClass: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
        surfaceAccent: 'from-emerald-500/20 via-transparent to-teal-500/10',
      };
    case 'cancelled':
      return {
        stepIndex: -1,
        label: 'لغو شده',
        hint: 'این سفارش لغو شده است. برای ثبت مجدد می‌توانید از سبد خرید اقدام کنید.',
        badgeClass: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700',
        surfaceAccent: 'from-rose-500/15 via-transparent to-stone-500/10',
      };
    default:
      return {
        stepIndex: 0,
        label: 'در حال پیگیری',
        hint: 'وضعیت سفارش توسط واحد فروش در حال پیگیری است.',
        badgeClass: 'bg-stone-100 text-stone-800 border-stone-300',
        surfaceAccent: 'from-stone-500/10 via-transparent to-emerald-500/10',
      };
  }
}

function CachedProductImage({
  product,
  className,
  onClick,
  alt,
  loading = 'lazy',
  width = 800,
  height = 600,
}: {
  product: StoreProduct;
  className?: string;
  onClick?: () => void;
  alt?: string;
  loading?: 'lazy' | 'eager';
  width?: number;
  height?: number;
}) {
  const rawSrc = getProductImageSrc(product);
  const [resolvedSrc, setResolvedSrc] = useState<string>(rawSrc);

  useEffect(() => {
    let active = true;
    const resolveLatest = () => {
      setResolvedSrc(rawSrc);
      void resolveDeviceCachedImageUrl(rawSrc).then((cachedUrl) => {
        if (active && cachedUrl) {
          setResolvedSrc(cachedUrl);
        }
      });
    };
    resolveLatest();
    window.addEventListener(OFFLINE_CACHE_UPDATED_EVENT, resolveLatest);
    return () => {
      active = false;
      window.removeEventListener(OFFLINE_CACHE_UPDATED_EVENT, resolveLatest);
    };
  }, [rawSrc]);

  return (
    <img
      src={resolvedSrc}
      alt={alt || getProductImageAlt(product, resolveStoreName())}
      width={width}
      height={height}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        const fallback = getProductImageSrc({ id: product.id, category: product.category });
        if (resolvedSrc !== fallback) {
          setResolvedSrc(fallback);
        }
      }}
      onClick={onClick}
      className={className}
    />
  );
}

function CachedGalleryImage({
  src,
  alt,
  fallbackProduct,
  className,
  loading = 'lazy',
  width = 800,
  height = 600,
}: {
  src: string;
  alt: string;
  fallbackProduct: StoreProduct;
  className?: string;
  loading?: 'lazy' | 'eager';
  width?: number;
  height?: number;
}) {
  const [resolvedSrc, setResolvedSrc] = useState<string>(src);

  useEffect(() => {
    let active = true;
    const resolveLatest = () => {
      setResolvedSrc(src);
      void resolveDeviceCachedImageUrl(src).then((cachedUrl) => {
        if (active && cachedUrl) {
          setResolvedSrc(cachedUrl);
        }
      });
    };
    resolveLatest();
    window.addEventListener(OFFLINE_CACHE_UPDATED_EVENT, resolveLatest);
    return () => {
      active = false;
      window.removeEventListener(OFFLINE_CACHE_UPDATED_EVENT, resolveLatest);
    };
  }, [src]);

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        const fallback = getProductImageSrc({ id: fallbackProduct.id, category: fallbackProduct.category });
        if (resolvedSrc !== fallback) {
          setResolvedSrc(fallback);
        }
      }}
      className={className}
    />
  );
}

const CUSTOMER_CART_STORAGE_KEY = 'safari_customer_cart_v1';

interface CustomerMobileAppProps {
  currentVermiPricePerKg?: number;
  currentUser: UserAccount | null;
  onUserChange: (user: UserAccount | null) => void;
  onOpenAdminPanel?: () => void;
  onOpenInstallModal?: () => void;
  isMobilePreview?: boolean;
  onToggleMobilePreview?: () => void;
  isDark?: boolean;
  themeMode?: 'system' | 'light' | 'dark';
  onToggleTheme?: () => void;
  onChangeThemeMode?: (mode: 'system' | 'light' | 'dark') => void;
}

export function CustomerMobileApp({
  currentVermiPricePerKg = 24000,
  currentUser,
  onUserChange,
  onOpenAdminPanel,
  onOpenInstallModal,
  isMobilePreview = false,
  onToggleMobilePreview,
  isDark = false,
  themeMode = 'system',
  onToggleTheme,
  onChangeThemeMode,
}: CustomerMobileAppProps) {
  // Storefront navigation tab: 'catalog' | 'calculator' | 'tips' | 'weather' | 'cart' | 'orders' | 'club' | 'profile'
  const [mobileTab, setMobileTab] = useState<CustomerTabId>(() => {
    const parsed = parseHashRoute();
    if (parsed?.kind === 'tab') return parsed.tab;
    return resolveTelegramOrUrlLaunchTarget().tab || 'catalog';
  });
  const [activeLegalPage, setActiveLegalPage] = useState<LegalPageKey | null>(() => {
    const parsed = parseHashRoute();
    return parsed?.kind === 'legal' ? parsed.page : null;
  });
  const [activeBlogState, setActiveBlogState] = useState<{ open: boolean; slug: string | null }>(() => {
    const parsed = parseHashRoute();
    return parsed?.kind === 'blog' ? { open: true, slug: parsed.articleSlug || null } : { open: false, slug: null };
  });
  const [paymentMethod, setPaymentMethod] = useState<'proforma_invoice' | 'zarinpal' | 'idpay'>('proforma_invoice');
  const [drawerActiveImageIdx, setDrawerActiveImageIdx] = useState<number>(0);
  const deviceClock = useDeviceClock(1000);
  const { isOnline } = useOnlineStatus();
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    const parsed = parseHashRoute();
    return parsed?.kind === 'tab' && parsed.categorySlug ? parsed.categorySlug : 'all';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [catalogSort, setCatalogSort] = useState<'default' | 'price_asc' | 'price_desc'>('default');
  const [copiedPaymentField, setCopiedPaymentField] = useState<'card' | 'iban' | null>(null);
  const [copiedTrackingOrd, setCopiedTrackingOrd] = useState<string | null>(null);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>('');
  const [guestOrderLookupInput, setGuestOrderLookupInput] = useState<string>('');
  const [guestOrderPhoneInput, setGuestOrderPhoneInput] = useState<string>('');
  const [guestOrderLookupQuery, setGuestOrderLookupQuery] = useState<string>('');
  const [guestTrackedOrder, setGuestTrackedOrder] = useState<CustomerOrder | null>(null);
  const [guestTrackLoading, setGuestTrackLoading] = useState<boolean>(false);
  const [guestTrackError, setGuestTrackError] = useState<string | null>(null);
  const [offlineMeta, setOfflineMeta] = useState<OfflineCatalogSnapshotMeta>(() => readOfflineCatalogMeta());
  const [isRefreshingOfflineCache, setIsRefreshingOfflineCache] = useState<boolean>(false);
  const [liveBotUsername, setLiveBotUsername] = useState<string>('');
  const [copiedBotUsername, setCopiedBotUsername] = useState<boolean>(false);

  // Loyalty Club, Promo Coupons & Customer Reviews State
  const [couponInput, setCouponInput] = useState<string>('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string>('');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [galleryOnlyPhotos, setGalleryOnlyPhotos] = useState<boolean>(false);
  const [reviewName, setReviewName] = useState<string>(currentUser?.fullName || '');
  const [reviewCity, setReviewCity] = useState<string>(
    currentUser?.role === 'customer' ? [currentUser.province, currentUser.city].filter(Boolean).join(' - ') : ''
  );
  const [reviewProductId, setReviewProductId] = useState<string>('');
  const [reviewCropName, setReviewCropName] = useState<string>('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewPhotoDataUrl, setReviewPhotoDataUrl] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewSubmitNotice, setReviewSubmitNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(resolveApiUrl('/api/telegram/status'))
      .then((res) => (res.ok ? parseJsonResponseSafe(res) : null))
      .then((data: any) => {
        if (!active || !data?.status?.botUsername) return;
        setLiveBotUsername(String(data.status.botUsername).replace(/^@+/, '').trim());
      })
      .catch(() => {
        // fallback cleanly to storeSettings.telegramBotUsername
      });
    return () => {
      active = false;
    };
  }, []);

  // Golden Tips Page, FAQ & Customer Question Submission State (Zero-Wipe synced with Telegram DB)
  const [goldenTips, setGoldenTips] = useState<GoldenTipItem[]>(() => loadGoldenTips());
  const [tipCategory, setTipCategory] = useState<'all' | TipCategory>('all');
  const [tipSearchQuery, setTipSearchQuery] = useState<string>('');
  const [expandedTipId, setExpandedTipId] = useState<string | null>(() => loadGoldenTips()[0]?.id || null);

  const faqSectionRef = useRef<HTMLDivElement | null>(null);
  const goldenTipsSectionRef = useRef<HTMLDivElement | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [tipsSectionFocus, setTipsSectionFocus] = useState<'all' | 'faq_ask' | 'golden_tips'>('all');
  const [faqCategoryFilter, setFaqCategoryFilter] = useState<ConsultantFaqCategory>('all');
  const [faqSearchQuery, setFaqSearchQuery] = useState<string>('');
  const [selectedFaqId, setSelectedFaqId] = useState<string>(CONSULTANT_FAQ_ITEMS[0]?.id || '');

  // Customer Question Submission state
  const [askCustomerName, setAskCustomerName] = useState<string>(
    currentUser?.role === 'customer' ? currentUser.fullName : ''
  );
  const [askCategory, setAskCategory] = useState<Exclude<ConsultantFaqCategory, 'all'> | 'general'>('general');
  const [askQuestionText, setAskQuestionText] = useState<string>('');
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState<boolean>(false);
  const [questionSubmitNotice, setQuestionSubmitNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [localSubmittedQuestions, setLocalSubmittedQuestions] = useState<CustomerQuestionItem[]>([]);

  // Reactive store settings, products, and customer orders
  const [storeSettings, setStoreSettings] = useState<WorkshopStoreSettings>(() => loadStoreSettings());
  const activeStoreName = resolveStoreName(storeSettings);
  const [productOverrides, setProductOverrides] = useState<Record<string, Partial<StoreProduct>>>(() => loadProductOverrides());
  const [allOrders, setAllOrders] = useState<CustomerOrder[]>(() => loadCustomerOrders());

  interface UnifiedFaqEntry {
    id: string;
    category: string;
    categoryLabel: string;
    question: string;
    advisorAnswer: string;
    dosageHighlight?: string;
    cautionNote?: string;
    recommendedProductId?: string;
    recommendedProductName?: string;
    isAdminAnswered?: boolean;
    answeredBy?: string;
    answeredAt?: string;
    customerName?: string;
  }

  const unifiedFaqItems = useMemo<UnifiedFaqEntry[]>(() => {
    const adminAnswered: UnifiedFaqEntry[] = (storeSettings.customerQuestions || [])
      .filter((q) => q && q.status === 'answered' && q.showInFaq !== false && String(q.answer || '').trim())
      .map((q) => ({
        id: q.id,
        category: q.category || 'general',
        categoryLabel: q.categoryLabel || 'پرسش و پاسخ مشتریان',
        question: q.question,
        advisorAnswer: String(q.answer || ''),
        isAdminAnswered: true,
        answeredBy: q.answeredBy || activeStoreName,
        answeredAt: q.answeredAt || q.createdAt,
        customerName: q.customerName,
      }));

    const builtIn: UnifiedFaqEntry[] = CONSULTANT_FAQ_ITEMS.map((item) => ({
      ...item,
      advisorAnswer: item.advisorAnswer
        .replace(/کارگاه مرکزی مهندس صفری/g, activeStoreName)
        .replace(/مهندس صفری/g, activeStoreName),
      recommendedProductName: item.recommendedProductName
        ? item.recommendedProductName.replace(/مهندس صفری/g, activeStoreName)
        : undefined,
    }));

    return [...adminAnswered, ...builtIn];
  }, [storeSettings.customerQuestions, activeStoreName]);

  const filteredFaqItems = useMemo(() => {
    const q = faqSearchQuery.trim().toLowerCase();
    return unifiedFaqItems.filter((item) => {
      if (faqCategoryFilter !== 'all' && item.category !== faqCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.advisorAnswer.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [unifiedFaqItems, faqCategoryFilter, faqSearchQuery]);

  const selectedFaqItem = useMemo(() => {
    return (
      filteredFaqItems.find((item) => item.id === selectedFaqId) ||
      filteredFaqItems[0] ||
      unifiedFaqItems[0]
    );
  }, [filteredFaqItems, selectedFaqId, unifiedFaqItems]);

  useEffect(() => {
    if (filteredFaqItems.length > 0 && !filteredFaqItems.some((item) => item.id === selectedFaqId)) {
      setSelectedFaqId(filteredFaqItems[0].id);
    }
  }, [filteredFaqItems, selectedFaqId]);

  useEffect(() => {
    markDeviceCompletedInitialPreload(storeSettings.coreAppVersion || CORE_APP_VERSION);
  }, [storeSettings.coreAppVersion]);

  const handleCopyPaymentField = (field: 'card' | 'iban', value: string) => {
    const cleaned = value.trim();
    if (!cleaned) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(cleaned).catch(() => {});
    }
    triggerTelegramHaptic('light');
    setCopiedPaymentField(field);
    setTimeout(() => setCopiedPaymentField((prev) => (prev === field ? null : prev)), 2200);
  };
  
  // Unified persistent Cart state (collects all chosen products into a single order)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOMER_CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [];
  });
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMER_CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  // Omnipresent Admin Live Storefront Editor state
  const [adminLiveEditMode, setAdminLiveEditMode] = useState<boolean>(true);
  const [adminEditTarget, setAdminEditTarget] = useState<AdminEditTargetContext | null>(null);
  const isAdminStaff = currentUser?.role === 'admin' || currentUser?.role === 'operator';
  const isAdminLiveEditActive = Boolean(isAdminStaff && adminLiveEditMode);

  // Modals & Sliding Product Drawer
  const [detailProduct, setDetailProduct] = useState<StoreProduct | null>(null);
  const [isDrawerVisible, setIsDrawerVisible] = useState<boolean>(false);
  const drawerCloseTimerRef = useRef<number | null>(null);
  const [drawerQuickBuyOpen, setDrawerQuickBuyOpen] = useState<boolean>(false);
  const [drawerQuickQty, setDrawerQuickQty] = useState<number>(1);
  const [drawerQuickSubmitting, setDrawerQuickSubmitting] = useState<boolean>(false);
  const [drawerQuickError, setDrawerQuickError] = useState<string | null>(null);
  const [drawerQuickOrderResult, setDrawerQuickOrderResult] = useState<CustomerOrder | null>(null);
  const [drawerRequestingTgPhone, setDrawerRequestingTgPhone] = useState<boolean>(false);
  const drawerQuickFormRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (!detailProduct) {
      setIsDrawerVisible(false);
      return;
    }
    const raf1 = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsDrawerVisible(true);
      });
    });
    return () => window.cancelAnimationFrame(raf1);
  }, [detailProduct?.id]);

  useEffect(() => {
    return () => {
      if (drawerCloseTimerRef.current) {
        window.clearTimeout(drawerCloseTimerRef.current);
      }
    };
  }, []);

  const openProductDrawer = (prod: StoreProduct, quickBuy = false) => {
    if (drawerCloseTimerRef.current) {
      window.clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    if (!detailProduct) {
      setIsDrawerVisible(false);
    }
    markProductOpened(prod.id);
    triggerTelegramHaptic('light');
    setDetailProduct(prod);
    setDrawerActiveImageIdx(0);
    setDrawerQuickQty(1);
    setDrawerQuickError(null);
    setDrawerQuickOrderResult(null);
    setDrawerQuickBuyOpen(quickBuy);
    const firstPrice = prod.packagingOptions?.[0]?.priceToman || prod.baseUnitPriceToman || 0;
    trackViewItem({
      id: prod.id,
      name: prod.name,
      category: prod.categoryLabel || prod.category,
      price: firstPrice,
    });
    const hasCustomPricing =
      Boolean(prod.unitPricingConfig?.enabled) && prod.unitPricingConfig?.pricingMode !== 'fixed_packages';
    if (hasCustomPricing) {
      const cfg = normalizeUnitPricingConfig(
        prod.unitPricingConfig,
        resolveProductBaseUnitPrice(prod),
        prod.baseUnitLabel || (prod.category === 'liquid' ? 'لیتر' : 'کیلوگرم')
      );
      setDrawerPurchaseMode('custom');
      setDrawerCustomQty(customQtyMap[prod.id] ?? cfg.minQuantity);
    } else {
      setDrawerPurchaseMode('package');
      setDrawerCustomQty(100);
    }
    void preloadProductVoiceInBackground(prod);
  };

  const closeProductDrawer = () => {
    setIsDrawerVisible(false);
    if (drawerCloseTimerRef.current) {
      window.clearTimeout(drawerCloseTimerRef.current);
    }
    drawerCloseTimerRef.current = window.setTimeout(() => {
      drawerCloseTimerRef.current = null;
      setDetailProduct(null);
      setDrawerQuickBuyOpen(false);
      setDrawerQuickError(null);
    }, 300);
  };

  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [submittedOrder, setSubmittedOrder] = useState<CustomerOrder | null>(null);
  const [viewingOrderReceipt, setViewingOrderReceipt] = useState<CustomerOrder | null>(null);

  const openAuthModal = (mode: 'login' | 'register' = 'login') => {
    setAuthInitialMode(mode);
    setIsAuthModalOpen(true);
  };

  // Hydrate authenticated customer orders securely from backend
  useEffect(() => {
    let active = true;
    const hasToken = Boolean(getAdminSessionToken() || getCustomerSessionToken());
    if (!currentUser || !hasToken) return;
    fetchMyCustomerOrders()
      .then((res) => {
        if (!active || !res.ok || !Array.isArray(res.orders)) return;
        setAllOrders((prev) => {
          const map = new Map<string, CustomerOrder>();
          for (const ord of res.orders) {
            map.set(ord.orderNumber, ord);
          }
          for (const ord of prev) {
            if (!map.has(ord.orderNumber)) {
              map.set(ord.orderNumber, ord);
            }
          }
          return Array.from(map.values()).sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id, mobileTab]);

  // Listen for real-time DB sync events triggered when the manager updates products, stock, orders, or users
  useEffect(() => {
    const handleDbSync = () => {
      setStoreSettings(loadStoreSettings());
      setProductOverrides(loadProductOverrides());
      const localStored = loadCustomerOrders();
      if (localStored.length > 0) {
        setAllOrders(localStored);
      }
      if (!currentUser && isInsideTelegramWebApp()) {
        const tgProfile = getTelegramCustomerProfile();
        const tgCachedPhone = canonicalizePhoneNumber(getCachedTelegramPhone());
        const users = loadUserAccounts();
        const matched = users.find((u) => {
          if (u.role !== 'customer') return false;
          if (tgProfile?.id && u.telegramUserId === String(tgProfile.id)) return true;
          if (tgCachedPhone && canonicalizePhoneNumber(u.phoneNumber) === tgCachedPhone) return true;
          return false;
        });
        if (matched) {
          setCurrentUser(matched);
          onUserChange(matched);
        }
      }
    };
    window.addEventListener(DB_SYNC_EVENT, handleDbSync);
    return () => window.removeEventListener(DB_SYNC_EVENT, handleDbSync);
  }, [currentUser, onUserChange]);

  // Selected packaging per product (map of productId -> packageId)
  const [selectedPackageMap, setSelectedPackageMap] = useState<Record<string, string>>({});
  // Card quantity stepper state per product & 60% upgrade dismissal maps
  const [cardQtyMap, setCardQtyMap] = useState<Record<string, number>>({});
  const [customQtyMap, setCustomQtyMap] = useState<Record<string, number>>({});
  const [drawerPurchaseMode, setDrawerPurchaseMode] = useState<'package' | 'custom'>('package');
  const [drawerCustomQty, setDrawerCustomQty] = useState<number>(100);
  const [dismissedCatalogUpgrade, setDismissedCatalogUpgrade] = useState<Record<string, string>>({});
  const [dismissedCartUpgrade, setDismissedCartUpgrade] = useState<Record<string, number>>({});
  const [compareProductIds, setCompareProductIds] = useState<string[]>([]);
  const [isCompareDrawerOpen, setIsCompareDrawerOpen] = useState<boolean>(false);
  const [isConsultantsModalOpen, setIsConsultantsModalOpen] = useState<boolean>(false);
  const compareSectionRef = useRef<HTMLElement | null>(null);

  const activeWorkshopConsultants = useMemo(
    () =>
      (storeSettings.workshopConsultants || []).filter(
        (c) => c && c.isActive !== false && (c.name.trim() || c.phone.trim())
      ),
    [storeSettings.workshopConsultants]
  );

  const toggleCompareProduct = (productId: string) => {
    setCompareProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  // Product & Golden Tips Persian Male Intro Audio Player State (synchronized globally)
  const globalAudio = useGlobalAudioState();
  const [voiceLoadingProductId, setVoiceLoadingProductId] = useState<string | null>(null);
  const [voiceTranscriptMap, setVoiceTranscriptMap] = useState<Record<string, string>>({});
  const [voiceErrorMap, setVoiceErrorMap] = useState<Record<string, string>>({});
  const [voicePreparedUrlMap, setVoicePreparedUrlMap] = useState<Record<string, string>>({});
  const [voiceTapToPlayMap, setVoiceTapToPlayMap] = useState<Record<string, boolean>>({});
  const [tipVoiceLoadingId, setTipVoiceLoadingId] = useState<string | null>(null);
  const [tipVoiceErrorMap, setTipVoiceErrorMap] = useState<Record<string, string>>({});
  const [tipPreparedUrlMap, setTipPreparedUrlMap] = useState<Record<string, string>>({});
  const [readyVoiceClips, setReadyVoiceClips] = useState<
    Record<string, { kind: 'product' | 'tip' | 'weather'; targetId: string; scriptText: string; updatedAt: string }>
  >({});

  const voiceCacheRef = useRef<Map<string, { audioUrl: string; scriptText: string }>>(new Map());

  const activeTipVoiceId = useMemo(() => {
    if (!globalAudio.clipId || globalAudio.isExternalSession || !globalAudio.isPlaying) return null;
    const matched = goldenTips.find((t) => buildTipVoiceClipId(t.id) === globalAudio.clipId);
    return matched ? matched.id : null;
  }, [globalAudio.clipId, globalAudio.isExternalSession, globalAudio.isPlaying, goldenTips]);

  const loadedTipVoiceId = useMemo(() => {
    if (
      !globalAudio.clipId ||
      globalAudio.isExternalSession ||
      (!globalAudio.isPlaying && !globalAudio.isPaused)
    ) {
      return null;
    }
    const matched = goldenTips.find((t) => buildTipVoiceClipId(t.id) === globalAudio.clipId);
    return matched ? matched.id : null;
  }, [globalAudio.clipId, globalAudio.isExternalSession, globalAudio.isPlaying, globalAudio.isPaused, goldenTips]);

  useEffect(() => {
    const refreshLocalVoiceIndex = () => {
      const idx = readLocalReadyVoiceClipIndex();
      setReadyVoiceClips(idx);
      const hasTips = Object.values(idx).some((v) => v?.kind === 'tip');
      if (!hasTips) {
        void fetchReadyVoiceClipIndex(false).then((remoteIdx) => {
          if (Object.keys(remoteIdx).length > 0) {
            setReadyVoiceClips(remoteIdx);
          }
        });
      }
    };
    const refreshGoldenTips = () => {
      setGoldenTips(loadGoldenTips());
    };
    const cacheMap = voiceCacheRef.current;
    const handleVoiceClipUpdated = () => {
      stopGlobalAudio();
      cacheMap.forEach((entry) => {
        try {
          URL.revokeObjectURL(entry.audioUrl);
        } catch {
          // ignore
        }
      });
      cacheMap.clear();
      setVoicePreparedUrlMap({});
      setTipPreparedUrlMap({});
      refreshLocalVoiceIndex();
      refreshGoldenTips();
    };
    refreshLocalVoiceIndex();
    refreshGoldenTips();
    window.addEventListener(VOICE_CLIP_UPDATED_EVENT, handleVoiceClipUpdated);
    window.addEventListener(DB_SYNC_EVENT, refreshGoldenTips);

    return () => {
      window.removeEventListener(VOICE_CLIP_UPDATED_EVENT, handleVoiceClipUpdated);
      window.removeEventListener(DB_SYNC_EVENT, refreshGoldenTips);
      stopGlobalAudio();
      cacheMap.forEach((entry) => {
        try {
          URL.revokeObjectURL(entry.audioUrl);
        } catch {
          // ignore
        }
      });
      cacheMap.clear();
    };
  }, []);

  const stopActiveVoice = () => {
    stopGlobalAudio();
  };

  const preloadProductVoiceInBackground = async (
    prod: StoreProduct
  ): Promise<{ audioUrl: string; scriptText: string } | null> => {
    const specificScript = buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName);
    const clipId = buildProductVoiceClipId(prod.id);
    const expectedUpdatedAt = readyVoiceClips[clipId]?.updatedAt || prod.voiceUpdatedAt || '';
    const cacheKey = `prod:${prod.id}|${expectedUpdatedAt}|${specificScript}`;
    const cached = voiceCacheRef.current.get(cacheKey);
    if (cached) {
      setVoicePreparedUrlMap((prev) => (prev[prod.id] === cached.audioUrl ? prev : { ...prev, [prod.id]: cached.audioUrl }));
      return cached;
    }

    try {
      const preGenerated = await resolvePreGeneratedVoiceClip(clipId, expectedUpdatedAt || undefined);
      if (preGenerated && preGenerated.audioBase64) {
        const audioUrl = base64AudioToBlobUrl(
          preGenerated.audioBase64,
          preGenerated.mimeType || 'audio/mpeg'
        );
        const clipScript = preGenerated.scriptText?.trim() || specificScript;
        const entry = { audioUrl, scriptText: clipScript };
        voiceCacheRef.current.set(cacheKey, entry);
        setVoiceTranscriptMap((prev) => ({ ...prev, [prod.id]: clipScript }));
        setVoicePreparedUrlMap((prev) => ({ ...prev, [prod.id]: audioUrl }));
        return entry;
      }
    } catch {
      // background preload failure is non-fatal
    }
    return null;
  };

  const handleToggleProductVoice = async (prod: StoreProduct) => {
    const clipId = buildProductVoiceClipId(prod.id);
    markProductOpened(prod.id);
    setVoiceTapToPlayMap((prev) => {
      if (!prev[prod.id]) return prev;
      const next = { ...prev };
      delete next[prod.id];
      return next;
    });
    setVoiceErrorMap((prev) => {
      if (!prev[prod.id]) return prev;
      const next = { ...prev };
      delete next[prod.id];
      return next;
    });

    const specificScript = buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName);
    setVoiceTranscriptMap((prev) => ({ ...prev, [prod.id]: specificScript }));

    const expectedUpdatedAt = readyVoiceClips[clipId]?.updatedAt || prod.voiceUpdatedAt || '';
    const cacheKey = `prod:${prod.id}|${expectedUpdatedAt}|${specificScript}`;
    const cached = voiceCacheRef.current.get(cacheKey);

    const toggleViaGlobal = async (audioUrl: string, scriptText: string) => {
      if (scriptText) {
        setVoiceTranscriptMap((prev) => ({ ...prev, [prod.id]: scriptText }));
      }
      setVoicePreparedUrlMap((prev) => ({ ...prev, [prod.id]: audioUrl }));
      const res = await toggleGlobalAudioClip({
        clipId,
        url: audioUrl,
        title: prod.name,
        kind: 'product',
      });
      if (!res.ok) {
        if (res.notAllowed) {
          setVoiceTapToPlayMap((prev) => ({ ...prev, [prod.id]: true }));
          return;
        }
        throw new Error(res.error || 'پخش صوت در مرورگر با خطا مواجه شد.');
      }
    };

    const existingUrl = cached?.audioUrl || voicePreparedUrlMap[prod.id];
    if (existingUrl) {
      try {
        await toggleViaGlobal(existingUrl, cached?.scriptText || specificScript);
        return;
      } catch (err) {
        setVoiceErrorMap((prev) => ({
          ...prev,
          [prod.id]: err instanceof Error ? err.message : 'پخش صوت در مرورگر با خطا مواجه شد.',
        }));
        return;
      }
    }

    setVoiceLoadingProductId(prod.id);
    try {
      const prepared = await preloadProductVoiceInBackground(prod);
      if (prepared) {
        await toggleViaGlobal(prepared.audioUrl, prepared.scriptText);
        return;
      }

      // Playback-only in Customer Panel: never send audio files or synthesize on customer side
      throw new Error('فایل صوتی معرفی این محصول هنوز توسط مدیر در سیستم ثبت نشده است.');
    } catch (err) {
      setVoiceErrorMap((prev) => ({
        ...prev,
        [prod.id]: err instanceof Error ? err.message : 'خطا در دریافت فایل صوتی محصول از پایگاه داده',
      }));
    } finally {
      setVoiceLoadingProductId((prev) => (prev === prod.id ? null : prev));
    }
  };

  const handleToggleTipVoice = async (tip: GoldenTipItem) => {
    const clipId = buildTipVoiceClipId(tip.id);
    setTipVoiceErrorMap((prev) => {
      if (!prev[tip.id]) return prev;
      const next = { ...prev };
      delete next[tip.id];
      return next;
    });

    const tipScript = buildTipVoiceScript(tip, activeStoreName);
    const expectedUpdatedAt = readyVoiceClips[clipId]?.updatedAt || '';
    const cacheKey = `tip:${tip.id}|${expectedUpdatedAt}`;
    const cached = voiceCacheRef.current.get(cacheKey);

    const toggleTipViaGlobal = async (audioUrl: string) => {
      setTipPreparedUrlMap((prev) => ({ ...prev, [tip.id]: audioUrl }));
      const res = await toggleGlobalAudioClip({
        clipId,
        url: audioUrl,
        title: tip.title,
        kind: 'tip',
      });
      if (!res.ok && !res.notAllowed) {
        throw new Error(res.error || 'پخش صوت با خطا مواجه شد.');
      }
    };

    const existingTipUrl = cached?.audioUrl || tipPreparedUrlMap[tip.id];
    if (existingTipUrl) {
      try {
        await toggleTipViaGlobal(existingTipUrl);
        return;
      } catch (err) {
        setTipVoiceErrorMap((prev) => ({
          ...prev,
          [tip.id]: err instanceof Error ? err.message : 'پخش صوت با خطا مواجه شد.',
        }));
        return;
      }
    }

    setTipVoiceLoadingId(tip.id);
    try {
      const preGenerated = await resolvePreGeneratedVoiceClip(clipId, expectedUpdatedAt || undefined);
      if (preGenerated && preGenerated.audioBase64) {
        const audioUrl = base64AudioToBlobUrl(
          preGenerated.audioBase64,
          preGenerated.mimeType || 'audio/mpeg'
        );
        voiceCacheRef.current.set(cacheKey, {
          audioUrl,
          scriptText: preGenerated.scriptText || tipScript,
        });
        await toggleTipViaGlobal(audioUrl);
        return;
      }

      // Playback-only in Customer Panel: never synthesize/generate voice on the customer side
      throw new Error('فایل صوتی این نکته هنوز توسط مدیر تولید و در پایگاه داده ثبت نشده است.');
    } catch (err) {
      setTipVoiceErrorMap((prev) => ({
        ...prev,
        [tip.id]: err instanceof Error ? err.message : 'خطا در دریافت فایل صوتی نکته از پایگاه داده',
      }));
    } finally {
      setTipVoiceLoadingId((prev) => (prev === tip.id ? null : prev));
    }
  };

  // Checkout & Customer Location fields (never inherit Admin's workshop city such as Firoozkooh)
  const initialCustomerProvince =
    currentUser?.role === 'customer' && currentUser.province?.trim()
      ? currentUser.province.trim()
      : 'تهران';
  const initialCustomerCity =
    currentUser?.role === 'customer' && currentUser.city?.trim()
      ? currentUser.city.trim()
      : 'تهران';

  const [checkoutName, setCheckoutName] = useState(
    () =>
      currentUser?.role === 'customer'
        ? currentUser.fullName || ''
        : getTelegramCustomerProfile()?.fullName || ''
  );
  const [checkoutPhone, setCheckoutPhone] = useState(
    () =>
      currentUser?.role === 'customer'
        ? currentUser.phoneNumber || ''
        : getCachedTelegramPhone() || ''
  );
  const [checkoutProvince, setCheckoutProvince] = useState(initialCustomerProvince);
  const [checkoutCity, setCheckoutCity] = useState(initialCustomerCity);
  const [checkoutAddress, setCheckoutAddress] = useState(
    currentUser?.role === 'customer' ? currentUser.address || '' : ''
  );
  const [checkoutFarmingType, setCheckoutFarmingType] = useState<CustomerOrder['farmingType']>('orchard');
  const [checkoutDeliveryMethod, setCheckoutDeliveryMethod] = useState<CustomerOrder['deliveryMethod']>('freight_terminal');
  const [userManuallyPickedShipping, setUserManuallyPickedShipping] = useState(false);
  const [checkoutNotes, setCheckoutNotes] = useState('');

  // Resolve verified Telegram phone early on Mini App mount so Login/Register and Checkout prefill instantaneously,
  // and if customer is already logged in via Telegram, link their Telegram profile to Firestore automatically
  useEffect(() => {
    if (!isInsideTelegramWebApp()) return;
    let cancelled = false;
    const tgProfile = getTelegramCustomerProfile();

    if (currentUser?.role === 'customer') {
      const needsTelegramLink =
        !currentUser.telegramLinked ||
        (tgProfile?.id && currentUser.telegramUserId !== String(tgProfile.id)) ||
        (tgProfile?.username && currentUser.telegramUsername !== tgProfile.username);

      if (needsTelegramLink) {
        const updatedUser: UserAccount = {
          ...currentUser,
          telegramLinked: true,
          ...(tgProfile?.id ? { telegramUserId: String(tgProfile.id) } : {}),
          ...(tgProfile?.username ? { telegramUsername: tgProfile.username } : {}),
          ...(tgProfile?.fullName ? { telegramFullName: tgProfile.fullName } : {}),
        };
        setCurrentUser(updatedUser);
        onUserChange(updatedUser);
        void saveUserAccount(updatedUser);
      }
      if (currentUser.phoneNumber) {
        void syncTelegramPhoneToServer(currentUser.phoneNumber, currentUser.fullName, tgProfile?.username);
      }
      return;
    }

    void resolveTelegramUserPhoneFromServer().then((resolved) => {
      if (cancelled) return;
      const resolvedPhone = resolved.phoneNumber ? canonicalizePhoneNumber(resolved.phoneNumber) : '';
      if (resolved.phoneNumber) {
        setCheckoutPhone((prev) => (prev.trim() ? prev : resolved.phoneNumber));
      }
      if (resolved.fullName) {
        setCheckoutName((prev) => (prev.trim() ? prev : resolved.fullName));
      }

      // Auto-sign-in customer if they already registered/ordered via Telegram Bot using this Telegram ID or phone
      const users = loadUserAccounts();
      const matchedAccount = users.find((u) => {
        if (u.role !== 'customer') return false;
        if (tgProfile?.id && u.telegramUserId === String(tgProfile.id)) return true;
        if (resolvedPhone && canonicalizePhoneNumber(u.phoneNumber) === resolvedPhone) return true;
        return false;
      });
      if (matchedAccount) {
        setCurrentUser(matchedAccount);
        onUserChange(matchedAccount);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser, onUserChange]);

  // Auto-sync checkout & weather location strictly from registered CUSTOMER account (never Admin's Firoozkooh)
  useEffect(() => {
    if (!currentUser) return;
    setCheckoutError(null);
    if (currentUser.role === 'customer') {
      if (currentUser.fullName) setCheckoutName(currentUser.fullName);
      if (currentUser.phoneNumber) setCheckoutPhone(currentUser.phoneNumber);
      if (currentUser.province?.trim()) setCheckoutProvince(currentUser.province.trim());
      if (currentUser.city?.trim()) setCheckoutCity(currentUser.city.trim());
      if (currentUser.address?.trim()) setCheckoutAddress(currentUser.address.trim());
      if (
        currentUser.farmingType &&
        ['orchard', 'houseplants', 'greenhouse', 'farming', 'industrial'].includes(currentUser.farmingType)
      ) {
        setCheckoutFarmingType(currentUser.farmingType as CustomerOrder['farmingType']);
      }
    }
  }, [currentUser]);

  const adminResolvedLocation = useMemo(
    () => resolveManagerProvinceCity(storeSettings, currentUser),
    [storeSettings, currentUser]
  );

  const customerWeatherProvince = useMemo(() => {
    if (currentUser?.role === 'admin') {
      return adminResolvedLocation.province;
    }
    if (currentUser?.role === 'customer' && currentUser.province?.trim()) {
      return currentUser.province.trim();
    }
    return checkoutProvince || 'تهران';
  }, [currentUser, adminResolvedLocation.province, checkoutProvince]);

  const customerWeatherCity = useMemo(() => {
    if (currentUser?.role === 'admin') {
      return adminResolvedLocation.city;
    }
    if (currentUser?.role === 'customer' && currentUser.city?.trim()) {
      return currentUser.city.trim();
    }
    return checkoutCity || 'تهران';
  }, [currentUser, adminResolvedLocation.city, checkoutCity]);

  const openFaqAndAskSection = (focusAskInput = true) => {
    setMobileTab('tips');
    setTipsSectionFocus('faq_ask');
    setTimeout(() => {
      faqSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (focusAskInput) {
        questionInputRef.current?.focus();
      }
    }, 120);
  };

  // Dynamic app branding & feature flags from Admin Settings
  const appLogoSrc = resolveAssetOrApiUrl(storeSettings.appLogoDataUrl, 'pwa-512x512.png');
  const activePublicSiteUrl =
    normalizeBaseUrl(storeSettings.telegramWebAppUrl) ||
    (storeSettings.githubPagesEnabled
      ? buildGithubPagesUrl({
          owner: storeSettings.githubOwner,
          repo: storeSettings.githubRepo,
          customDomain: storeSettings.githubCustomDomain,
        })
      : '') ||
    (typeof window !== 'undefined' && window.location.origin.startsWith('https://')
      ? window.location.origin
      : '');
  const executedPageUrl = getExecutedPageUrl() || activePublicSiteUrl;
  const calculatorEnabled = storeSettings.enableCalculator ?? true;
  const showStockCount = storeSettings.showStockCountToCustomers ?? true;

  useEffect(() => {
    if (!calculatorEnabled && mobileTab === 'calculator') {
      setMobileTab('catalog');
    }
  }, [calculatorEnabled, mobileTab]);

  // ===================== ADVANCED CALCULATOR STATE =====================
  const [calcPlantCategory, setCalcPlantCategory] = useState<string>('all');
  const [calcSearchQuery, setCalcSearchQuery] = useState<string>('');
  const [selectedPlantId, setSelectedPlantId] = useState<string>('tree-pistachio');
  // Keep raw string input so deleting digits yields "0" instead of snapping back to "1"
  const [calcUnitsInput, setCalcUnitsInput] = useState<string>('100');
  const [calcTreeAgeInput, setCalcTreeAgeInput] = useState<string>('5');
  const [calcStrategy, setCalcStrategy] = useState<'smart_auto' | 'combo' | 'vermi_only' | 'trio_houseplant'>('smart_auto');
  const [calcGrowthStage, setCalcGrowthStage] = useState<'young' | 'mature' | 'veteran'>('mature');
  const [calcSoilCondition, setCalcSoilCondition] = useState<'normal' | 'saline_heavy'>('normal');

  const calcUnitsCount = useMemo(() => {
    const cleaned = normalizeDigits(calcUnitsInput).replace(/[^\d]/g, '');
    if (!cleaned) return 0;
    const parsed = parseInt(cleaned, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [calcUnitsInput]);

  const handleCalcUnitsChange = (rawValue: string) => {
    const cleaned = normalizeDigits(rawValue).replace(/[^\d]/g, '');
    if (cleaned === '') {
      setCalcUnitsInput('0');
      return;
    }
    const stripped = cleaned.replace(/^0+(?=\d)/, '');
    setCalcUnitsInput(stripped || '0');
  };

  const calcTreeAgeYears = useMemo(() => {
    const cleaned = normalizeDigits(calcTreeAgeInput).replace(/[^\d]/g, '');
    if (!cleaned) return 0;
    const parsed = parseInt(cleaned, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(120, parsed) : 0;
  }, [calcTreeAgeInput]);

  const handleCalcTreeAgeChange = (rawValue: string) => {
    const cleaned = normalizeDigits(rawValue).replace(/[^\d]/g, '');
    if (cleaned === '') {
      setCalcTreeAgeInput('0');
      return;
    }
    const stripped = cleaned.replace(/^0+(?=\d)/, '');
    setCalcTreeAgeInput(stripped || '0');
  };

  // Matching plants from comprehensive library
  const matchedPlants = useMemo(() => {
    return searchPlantProfiles(calcSearchQuery, calcPlantCategory);
  }, [calcSearchQuery, calcPlantCategory]);

  // Keep selectedPlantId synced when category or search filters change
  useEffect(() => {
    if (matchedPlants.length > 0 && !matchedPlants.some(p => p.id === selectedPlantId)) {
      setSelectedPlantId(matchedPlants[0].id);
    }
  }, [matchedPlants, selectedPlantId]);

  // Currently selected plant
  const currentPlant = useMemo(() => {
    return COMPREHENSIVE_PLANT_PROFILES.find(p => p.id === selectedPlantId) || matchedPlants[0] || COMPREHENSIVE_PLANT_PROFILES[0];
  }, [selectedPlantId, matchedPlants]);

  // Auto-update recommended strategy when customer changes tree/plant selection
  useEffect(() => {
    setCalcStrategy('smart_auto');
  }, [currentPlant.id]);

  // Load products merged with any overrides & custom catalog items from admin panel
  const products = useMemo(() => {
    return mergeProductsWithOverrides(getStoreProducts(currentVermiPricePerKg), productOverrides, {
      storeName: activeStoreName,
    });
  }, [currentVermiPricePerKg, productOverrides, activeStoreName]);

  const activeVoiceProductId = useMemo(() => {
    if (!globalAudio.clipId || globalAudio.isExternalSession || !globalAudio.isPlaying) return null;
    const matched = products.find((p) => buildProductVoiceClipId(p.id) === globalAudio.clipId);
    return matched ? matched.id : null;
  }, [globalAudio.clipId, globalAudio.isExternalSession, globalAudio.isPlaying, products]);

  const loadedVoiceProductId = useMemo(() => {
    if (
      !globalAudio.clipId ||
      globalAudio.isExternalSession ||
      (!globalAudio.isPlaying && !globalAudio.isPaused)
    ) {
      return null;
    }
    const matched = products.find((p) => buildProductVoiceClipId(p.id) === globalAudio.clipId);
    return matched ? matched.id : null;
  }, [globalAudio.clipId, globalAudio.isExternalSession, globalAudio.isPlaying, globalAudio.isPaused, products]);

  // Keep open product detail modal live-synced whenever product prices/stock update
  const activeDetailProduct = useMemo(() => {
    if (!detailProduct) return null;
    return products.find((p) => p.id === detailProduct.id) || detailProduct;
  }, [detailProduct, products]);

  // Warm PWA offline caches for ALL product primary + gallery images & record every visited tab/product view
  useEffect(() => {
    if (!isOnline || products.length === 0) return;
    let active = true;
    void warmCacheCatalogAssets(products, {
      dbVersionMs: getStoredTelegramDbVersionMs(),
      extraUrls: [
        storeSettings.appLogoDataUrl,
        storeSettings.pwaAppIconDataUrl,
        storeSettings.trustBadgeImageDataUrl,
      ],
    }).then((meta) => {
      if (active && meta) setOfflineMeta(meta);
    });
    return () => {
      active = false;
    };
  }, [
    products,
    isOnline,
    storeSettings.appLogoDataUrl,
    storeSettings.pwaAppIconDataUrl,
    storeSettings.trustBadgeImageDataUrl,
  ]);

  useEffect(() => {
    let active = true;
    void recordOfflineVisitedPage(mobileTab, activeDetailProduct?.id).then((meta) => {
      if (active && meta) setOfflineMeta(meta);
    });
    return () => {
      active = false;
    };
  }, [mobileTab, activeDetailProduct?.id]);

  // Keep existing cart item prices & package metadata automatically aligned with latest catalog updates
  useEffect(() => {
    setCart((prev) => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((item) => {
        const latestProd = products.find((p) => p.id === item.product.id);
        if (!latestProd) return item;
        const latestPkg = latestProd.packagingOptions.find((pkg) => pkg.id === item.selectedPackage.id);
        if (!latestPkg) return item;
        const nextUnitPrice = latestPkg.priceToman;
        const nextTotalPrice = nextUnitPrice * item.quantity;
        if (
          item.unitPrice !== nextUnitPrice ||
          item.totalPrice !== nextTotalPrice ||
          item.selectedPackage.title !== latestPkg.title ||
          item.selectedPackage.weightOrVolume !== latestPkg.weightOrVolume ||
          item.selectedPackage.isOutOfStock !== latestPkg.isOutOfStock ||
          item.product.name !== latestProd.name ||
          item.product.inStock !== latestProd.inStock
        ) {
          changed = true;
          return {
            ...item,
            product: latestProd,
            selectedPackage: latestPkg,
            unitPrice: nextUnitPrice,
            totalPrice: nextTotalPrice,
          };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [products]);

  // Dynamic catalog category pills synchronized with admin product categories
  const catalogCategories = useMemo(() => {
    const catMap = new Map<string, string>();
    products.forEach((p) => {
      if (p.category && !catMap.has(p.category)) {
        catMap.set(p.category, p.categoryLabel || p.category);
      }
    });
    return [
      { id: 'all', label: 'همه محصولات' },
      ...Array.from(catMap.entries()).map(([id, label]) => ({ id, label })),
    ];
  }, [products]);

  // Load orders for current customer (or verified guest lookup match from server)
  const customerOrders = useMemo(() => {
    if (currentUser) {
      if (currentUser.role === 'admin') {
        return allOrders;
      }
      const userCanonPhone = canonicalizePhoneNumber(currentUser.phoneNumber);
      const matched = allOrders.filter(
        (o) =>
          o.customerId === currentUser.id ||
          (userCanonPhone.length >= 9 && canonicalizePhoneNumber(o.phoneNumber) === userCanonPhone)
      );
      if (submittedOrder && !matched.some((o) => o.orderNumber === submittedOrder.orderNumber)) {
        return [submittedOrder, ...matched];
      }
      return matched;
    }

    const guestResults: CustomerOrder[] = [];
    if (guestTrackedOrder) {
      guestResults.push(guestTrackedOrder);
    }
    if (submittedOrder && !guestResults.some((o) => o.orderNumber === submittedOrder.orderNumber)) {
      guestResults.push(submittedOrder);
    }
    if (guestResults.length > 0) return guestResults;

    const q = guestOrderLookupQuery.trim();
    const p = canonicalizePhoneNumber(guestOrderPhoneInput);
    if (!q || p.length < 9) return [];
    const upperQ = normalizeDigits(q).toUpperCase();
    return allOrders.filter(
      (o) =>
        canonicalizePhoneNumber(o.phoneNumber) === p &&
        o.orderNumber.toUpperCase() === upperQ
    );
  }, [currentUser, allOrders, submittedOrder, guestOrderLookupQuery, guestOrderPhoneInput, guestTrackedOrder]);

  const handleSubmitCustomerQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedQ = askQuestionText.trim();
    if (!cleanedQ || cleanedQ.length < 4 || isSubmittingQuestion) return;

    setIsSubmittingQuestion(true);
    setQuestionSubmitNotice(null);
    const catMeta = CONSULTANT_FAQ_CATEGORIES.find((c) => c.id === askCategory);
    const catLabel = catMeta?.label || 'پرسش عمومی و باغبانی';
    const senderName =
      askCustomerName.trim() ||
      (currentUser?.role === 'customer' ? currentUser.fullName : '') ||
      'مشتری گرامی';

    const res = await submitCustomerQuestionToServer({
      customerName: senderName,
      category: askCategory,
      categoryLabel: catLabel,
      question: cleanedQ,
    });

    if (res.ok && res.question) {
      setLocalSubmittedQuestions((prev) => [res.question!, ...prev]);
      setAskQuestionText('');
      setQuestionSubmitNotice({
        ok: true,
        text: 'سوال شما با موفقیت ثبت و برای مدیریت ارسال شد. پس از ثبت پاسخ در پنل مدیر، در بخش سوالات پرتکرار نمایش داده می‌شود.',
      });
    } else {
      setQuestionSubmitNotice({
        ok: false,
        text: res.error || 'خطا در ثبت سوال. لطفاً دوباره تلاش کنید.',
      });
    }
    setIsSubmittingQuestion(false);
  };

  // Loyalty Club tier & discount summary for current customer
  const customerLoyalty = useMemo(
    () =>
      computeCustomerLoyaltySummary({
        orders: allOrders,
        phoneNumber: currentUser?.phoneNumber || checkoutPhone,
        customerId: currentUser?.id,
        clubConfig: storeSettings.loyaltyClubConfig,
      }),
    [allOrders, currentUser?.phoneNumber, currentUser?.id, checkoutPhone, storeSettings.loyaltyClubConfig]
  );

  // Calculate cart totals (non-double-subtracting unit-price-based discounts + loyalty/coupon + configurable shipping)
  const cartTotals = useMemo(() => {
    const totalItemsCount = cart.reduce((acc, it) => acc + it.quantity, 0);
    const totalWeightKg = cart.reduce((acc, it) => acc + (it.selectedPackage.nominalWeightKg * it.quantity), 0);
    const subtotalToman = cart.reduce((acc, it) => acc + it.totalPrice, 0);

    const originalSubtotalToman = cart.reduce((acc, it) => {
      const baseUnit = resolveProductBaseUnitPrice(it.product);
      const refFromUnit =
        baseUnit > 0 && it.selectedPackage.nominalWeightKg > 0
          ? Math.round(baseUnit * it.selectedPackage.nominalWeightKg)
          : 0;
      const origPerPkg = Math.max(
        it.unitPrice,
        it.selectedPackage.originalPriceToman || refFromUnit || (it.unitPrice + (it.selectedPackage.discountToman || 0))
      );
      return acc + origPerPkg * it.quantity;
    }, 0);

    const totalDiscountToman = Math.max(0, originalSubtotalToman - subtotalToman);

    const loyaltyDiscountPercent =
      customerLoyalty.enabled && customerLoyalty.discountPercent > 0 ? customerLoyalty.discountPercent : 0;
    const loyaltyDiscountToman =
      loyaltyDiscountPercent > 0 ? Math.round((subtotalToman * loyaltyDiscountPercent) / 100) : 0;

    const afterLoyaltyToman = Math.max(0, subtotalToman - loyaltyDiscountToman);
    const couponEval = appliedCouponCode
      ? evaluateCouponCode({
          code: appliedCouponCode,
          subtotalToman: afterLoyaltyToman,
          coupons: storeSettings.couponCodes,
          customerOrdersCount: customerLoyalty.qualifyingOrdersCount,
        })
      : { valid: false, discountToman: 0, message: '' };
    const couponDiscountToman = couponEval.valid ? couponEval.discountToman : 0;
    const activeCouponCode = couponEval.valid && couponEval.coupon ? couponEval.coupon.code : undefined;

    // Smart freight & volume/tonnage + road-distance shipping evaluation
    const smartShipping = evaluateSmartShipping({
      items: cart,
      totalWeightKg,
      subtotalToman: Math.max(0, afterLoyaltyToman - couponDiscountToman),
      selectedMethod:
        storeSettings.autoRecommendShipping !== false && !userManuallyPickedShipping
          ? undefined
          : checkoutDeliveryMethod,
      destinationProvince: checkoutProvince,
      destinationCity: checkoutCity,
      settings: storeSettings,
    });

    const netCommodityPayableToman = Math.max(0, afterLoyaltyToman - couponDiscountToman);
    const finalPayableToman = Math.max(0, netCommodityPayableToman + smartShipping.shippingEstimate);
    const ratePoints = Math.max(0, storeSettings.loyaltyClubConfig?.pointsPerTenThousandToman ?? 1);
    const unitToman = Math.max(1000, storeSettings.loyaltyClubConfig?.pointsUnitToman || 10000);
    const expectedEarnedPoints = storeSettings.loyaltyClubConfig?.enabled !== false
      ? Math.floor((netCommodityPayableToman / unitToman) * ratePoints)
      : 0;

    return {
      totalItemsCount,
      totalWeightKg: smartShipping.dimensions.actualWeightKg,
      originalSubtotalToman,
      subtotalToman,
      totalDiscountToman,
      loyaltyDiscountPercent,
      loyaltyDiscountToman,
      couponDiscountToman,
      activeCouponCode,
      couponEvalMessage: couponEval.message,
      expectedEarnedPoints,
      shippingEstimate: smartShipping.shippingEstimate,
      freeShippingApplied: smartShipping.freeShippingApplied,
      distanceKm: smartShipping.distanceKm,
      distanceOriginLabel: smartShipping.distanceOriginLabel,
      distanceNoteFa: smartShipping.distanceNoteFa,
      dimensions: smartShipping.dimensions,
      recommendedMethod: smartShipping.recommendedMethod,
      recommendedOption: smartShipping.recommendedOption,
      selectedShippingOption: smartShipping.selectedOption,
      shippingOptions: smartShipping.options,
      finalPayableToman,
    };
  }, [
    cart,
    checkoutDeliveryMethod,
    storeSettings,
    userManuallyPickedShipping,
    checkoutProvince,
    checkoutCity,
    customerLoyalty.enabled,
    customerLoyalty.discountPercent,
    appliedCouponCode,
  ]);

  // Auto-select optimal shipping vehicle/method based on cart weight & volume unless user manually picked one
  useEffect(() => {
    if (
      storeSettings.autoRecommendShipping !== false &&
      !userManuallyPickedShipping &&
      cart.length > 0 &&
      cartTotals.recommendedMethod !== checkoutDeliveryMethod
    ) {
      setCheckoutDeliveryMethod(cartTotals.recommendedMethod);
    }
  }, [
    cartTotals.recommendedMethod,
    cart.length,
    storeSettings.autoRecommendShipping,
    userManuallyPickedShipping,
    checkoutDeliveryMethod,
  ]);

  // Handle packaging selection (prefer available packages when auto-picking default; returns undefined if admin removed all packages)
  const getSelectedPackage = (prod: StoreProduct): PackageOption | undefined => {
    if (!prod.packagingOptions || prod.packagingOptions.length === 0) {
      return undefined;
    }
    const chosenId = selectedPackageMap[prod.id];
    if (chosenId) {
      const found = prod.packagingOptions.find(p => p.id === chosenId);
      if (found) return found;
    }
    const availPop = prod.packagingOptions.find(p => !p.isOutOfStock && p.isPopular);
    const firstAvail = prod.packagingOptions.find(p => !p.isOutOfStock);
    const pop = prod.packagingOptions.find(p => p.isPopular);
    return availPop || firstAvail || pop || prod.packagingOptions[0];
  };

  const handleSelectPackage = (productId: string, packageId: string) => {
    setSelectedPackageMap(prev => ({ ...prev, [productId]: packageId }));
  };

  // Smart 60% Next-Weight Tier Upgrade Helper
  const getNextPackageUpgradeSuggestion = (
    product: StoreProduct,
    currentPkg: PackageOption,
    quantity: number
  ) => {
    const currentDivisor = getPackagePricingDivisor(product, currentPkg);
    if (!currentPkg || currentDivisor <= 0 || quantity <= 0) return null;
    const availablePkgs = product.packagingOptions
      .filter((p) => !p.isOutOfStock && getPackagePricingDivisor(product, p) > 0)
      .sort((a, b) => getPackagePricingDivisor(product, a) - getPackagePricingDivisor(product, b));
    const nextPkg = availablePkgs.find((p) => getPackagePricingDivisor(product, p) > currentDivisor);
    if (!nextPkg) return null;
    const nextDivisor = getPackagePricingDivisor(product, nextPkg);

    const requestedWeight = Math.round(quantity * currentDivisor * 100) / 100;
    if (requestedWeight < nextDivisor * 0.6) return null;

    const reachPercent = Math.round((requestedWeight / nextDivisor) * 100);
    const currentUnitCost = currentPkg.priceToman / currentDivisor;
    const nextUnitCost = nextPkg.priceToman / nextDivisor;
    const unitSavingToman = Math.max(0, Math.round(currentUnitCost - nextUnitCost));
    const unitSavingPercent =
      currentUnitCost > 0 && nextUnitCost < currentUnitCost
        ? Math.round(((currentUnitCost - nextUnitCost) / currentUnitCost) * 100)
        : 0;
    const suggestedNextQty =
      requestedWeight <= nextDivisor
        ? 1
        : Math.ceil(requestedWeight / nextDivisor);
    const upgradedWeight = Math.round(suggestedNextQty * nextDivisor * 100) / 100;
    const upgradedTotalPrice = suggestedNextQty * nextPkg.priceToman;
    const equivalentAtSmallRate = Math.round(upgradedWeight * currentUnitCost);
    const totalExtraProfitToman = Math.max(0, equivalentAtSmallRate - upgradedTotalPrice);

    return {
      nextPkg,
      requestedWeight,
      reachPercent,
      suggestedNextQty,
      upgradedWeight,
      upgradedTotalPrice,
      unitSavingToman,
      unitSavingPercent,
      totalExtraProfitToman,
    };
  };

  // Add to cart (guards both whole-product stock & per-package rate stock)
  const handleAddToCart = (product: StoreProduct, pkg?: PackageOption, qty = 1) => {
    if (!product.inStock || product.stockQuantity <= 0) {
      setCartNotice(`«${product.name}» در حال حاضر در انبار کارگاه ناموجود است.`);
      setTimeout(() => setCartNotice(null), 3000);
      return;
    }
    const chosenPackage = pkg || getSelectedPackage(product);
    if (!chosenPackage) {
      setCartNotice(`لطفاً مقدار دلخواه یا بسته‌بندی معتبر برای «${product.name}» انتخاب کنید.`);
      setTimeout(() => setCartNotice(null), 3000);
      return;
    }
    if (chosenPackage.isOutOfStock) {
      setCartNotice(`نرخ و بسته «${chosenPackage.title || chosenPackage.weightOrVolume}» در حال حاضر ناموجود است.`);
      setTimeout(() => setCartNotice(null), 3000);
      return;
    }
    const cartItemId = `${product.id}-${chosenPackage.id}`;
    triggerTelegramHaptic('light');

    setCart(prev => {
      const existing = prev.find(it => it.id === cartItemId);
      if (existing) {
        return prev.map(it => it.id === cartItemId 
          ? { ...it, quantity: it.quantity + qty, totalPrice: (it.quantity + qty) * it.unitPrice }
          : it
        );
      } else {
        return [
          ...prev,
          {
            id: cartItemId,
            product,
            selectedPackage: chosenPackage,
            quantity: qty,
            unitPrice: chosenPackage.priceToman,
            totalPrice: chosenPackage.priceToman * qty,
          }
        ];
      }
    });

    trackAddToCart({
      id: product.id,
      name: product.name,
      variant: chosenPackage.title || chosenPackage.weightOrVolume,
      quantity: qty,
      priceToman: chosenPackage.priceToman,
    });

    setCartNotice(`«${chosenPackage.title}» (×${toFa(qty)}) به سبد خرید اضافه شد`);
    setTimeout(() => setCartNotice(null), 2500);
  };

  // Upgrade an existing cart item from smaller package to next larger weight package
  const handleUpgradeCartItemPackage = (oldItemId: string, nextPkg: PackageOption, nextQty: number) => {
    setCart((prev) => {
      const oldItem = prev.find((it) => it.id === oldItemId);
      if (!oldItem) return prev;
      const newCartId = `${oldItem.product.id}-${nextPkg.id}`;
      const filtered = prev.filter((it) => it.id !== oldItemId);
      const existingTarget = filtered.find((it) => it.id === newCartId);
      if (existingTarget) {
        return filtered.map((it) =>
          it.id === newCartId
            ? {
                ...it,
                quantity: it.quantity + nextQty,
                totalPrice: (it.quantity + nextQty) * nextPkg.priceToman,
              }
            : it
        );
      }
      return [
        ...filtered,
        {
          id: newCartId,
          product: oldItem.product,
          selectedPackage: nextPkg,
          quantity: nextQty,
          unitPrice: nextPkg.priceToman,
          totalPrice: nextPkg.priceToman * nextQty,
        },
      ];
    });
    setCartNotice(`با سود بیشتر به «${nextPkg.title || nextPkg.weightOrVolume}» (×${nextQty}) ارتقاء یافت ✓`);
    setTimeout(() => setCartNotice(null), 3000);
  };

  // Cart quantity controls
  const handleUpdateCartQty = (itemId: string, newQty: number) => {
    if (newQty <= 0) {
      setCart(prev => prev.filter(it => it.id !== itemId));
    } else {
      setCart(prev => prev.map(it => it.id === itemId 
        ? { ...it, quantity: newQty, totalPrice: newQty * it.unitPrice }
        : it
      ));
    }
  };

  const handleClearCustomerCart = () => {
    triggerTelegramHaptic('light');
    setCart([]);
    try {
      localStorage.setItem(CUSTOMER_CART_STORAGE_KEY, '[]');
    } catch {
      // ignore storage errors
    }
    setCartNotice('سبد خرید شما خالی شد ✓');
    setTimeout(() => setCartNotice(null), 2200);
  };

  // ===================== LIVE INVENTORY-AWARE SCIENTIFIC DOSAGE =====================
  const dosageResult = useMemo(() => {
    const dose = currentPlant.scientificDose;
    const isHouseplant = currentPlant.category === 'houseplants';
    const isGreenhouse = currentPlant.category === 'greenhouse';
    const isOrchard = currentPlant.category === 'orchard';

    // Tree-age-aware & stage multiplier
    const getOrchardAgeProfile = (age: number) => {
      if (age <= 0) return { mult: 0.35, label: 'کاشت نهال جدید (چاله‌نهال ۰ ساله)' };
      if (age === 1) return { mult: 0.45, label: 'نهال ۱ ساله (در حال استقرار ریشه)' };
      if (age === 2) return { mult: 0.55, label: 'نهال ۲ ساله' };
      if (age <= 4) return { mult: 0.75, label: `درخت جوان ${age.toLocaleString('fa-IR')} ساله (پیش‌باردهی)` };
      if (age <= 7) return { mult: 1.0, label: `درخت بالغ ${age.toLocaleString('fa-IR')} ساله (باردهی استاندارد)` };
      if (age <= 12) return { mult: 1.25, label: `درخت تنومند ${age.toLocaleString('fa-IR')} ساله (اوج باردهی)` };
      if (age <= 19) return { mult: 1.45, label: `درخت مسن ${age.toLocaleString('fa-IR')} ساله` };
      return { mult: 1.65, label: `درخت کهنسال ${age.toLocaleString('fa-IR')} ساله (تغذیه تقویتی سنگین)` };
    };

    const orchardAgeProfile = getOrchardAgeProfile(calcTreeAgeYears);

    const stageMultiplier = isOrchard
      ? orchardAgeProfile.mult
      : calcGrowthStage === 'young'
      ? isHouseplant ? 0.65 : 0.6
      : calcGrowthStage === 'veteran'
      ? isHouseplant ? 1.4 : 1.3
      : 1.0;

    // Salinity / heavy clay soil adjustment (boosts zeolite + organic buffer)
    const soilVermiFactor = calcSoilCondition === 'saline_heavy' ? 1.15 : 1.0;
    const soilZeoliteFactor = calcSoilCondition === 'saline_heavy' ? 1.5 : 1.0;

    // Live storefront inventory lookup (with category fallback for renamed/custom products)
    const findProd = (primaryId: string, fallbackCat: string) =>
      products.find(p => p.id === primaryId) ||
      products.find(p => p.category === fallbackCat && p.inStock && p.stockQuantity > 0) ||
      products.find(p => p.category === fallbackCat);

    const vermiProduct = findProd('prod-vermicompost-grade-a', 'vermicompost');
    const compostProduct = findProd('prod-traditional-compost', 'compost');
    const zeoliteProduct = findProd('prod-zeolite-sugar-mesh', 'mineral');
    const teaProduct = findProd('prod-worm-tea-liquid', 'liquid');
    const substrateProduct = findProd('prod-coffee-substrate', 'substrate');

    const isProdAvailable = (p?: StoreProduct) => Boolean(p && p.inStock && p.stockQuantity > 0);
    const vermiAvail = isProdAvailable(vermiProduct);
    const compostAvail = isProdAvailable(compostProduct);
    const zeoliteAvail = isProdAvailable(zeoliteProduct);
    const teaAvail = isProdAvailable(teaProduct);
    const substrateAvail = isProdAvailable(substrateProduct);

    // 1. Determine base scientific requirement per unit (kg / L)
    let perUnitVermiKg = 0;
    let perUnitCompostKg = 0;
    let perUnitZeoliteKg = 0;
    let perUnitLiquidL = 0;
    let perUnitSubstrateKg = 0;

    const effectiveStrategy =
      calcStrategy === 'smart_auto'
        ? isHouseplant
          ? 'trio_houseplant'
          : dose.comboStrategy === 'vermi_only'
          ? 'vermi_only'
          : 'combo'
        : calcStrategy;

    if (effectiveStrategy === 'vermi_only') {
      const pureMult = isHouseplant ? 1.2 : 1.45;
      perUnitVermiKg = (dose.vermiKgPerUnit || 5) * pureMult * stageMultiplier * soilVermiFactor;
      if (dose.zeoliteKgPerUnit || calcSoilCondition === 'saline_heavy') {
        perUnitZeoliteKg = (dose.zeoliteKgPerUnit || (isHouseplant ? 0.15 : 1.2)) * stageMultiplier * soilZeoliteFactor;
      }
      perUnitLiquidL = (dose.liquidTeaLiterPerUnit || 0) * stageMultiplier;
    } else if (effectiveStrategy === 'trio_houseplant' || (isHouseplant && effectiveStrategy === 'combo')) {
      perUnitVermiKg = (dose.vermiKgPerUnit || 0.25) * stageMultiplier * soilVermiFactor;
      perUnitSubstrateKg = (dose.substrateKgPerUnit || 0.5) * stageMultiplier;
      perUnitLiquidL = (dose.liquidTeaLiterPerUnit || 0.05) * stageMultiplier;
      if (calcSoilCondition === 'saline_heavy') {
        perUnitZeoliteKg = (dose.zeoliteKgPerUnit || 0.15) * stageMultiplier;
      }
    } else {
      perUnitVermiKg = (dose.vermiKgPerUnit || 4) * stageMultiplier * soilVermiFactor;
      perUnitCompostKg = (dose.compostKgPerUnit || (isGreenhouse ? 4 : 8)) * stageMultiplier;
      perUnitZeoliteKg = (dose.zeoliteKgPerUnit || 1.2) * stageMultiplier * soilZeoliteFactor;
      perUnitLiquidL = (dose.liquidTeaLiterPerUnit || 0.15) * stageMultiplier;
      if (dose.substrateKgPerUnit) {
        perUnitSubstrateKg = dose.substrateKgPerUnit * stageMultiplier;
      }
    }

    // 2. Smart Inventory-Aware Adaptation & Scientific Substitutions
    const adaptationNotes: string[] = [];

    if (perUnitCompostKg > 0 && !compostAvail) {
      if (vermiAvail) {
        const compensatedVermi = perUnitCompostKg * 0.42;
        perUnitVermiKg += compensatedVermi;
        if (zeoliteAvail) perUnitZeoliteKg += perUnitCompostKg * 0.12;
        adaptationNotes.push(
          'کود کمپوست سنتی در انبار ناموجود است؛ سهم ماده آلی آن با افزایش دوز ورمیکمپوست درجه ۱ (+۴۲٪ معادل) و زئولیت جایگزین شد.'
        );
      } else {
        adaptationNotes.push('کود کمپوست سنتی در حال حاضر ناموجود است.');
      }
      perUnitCompostKg = 0;
    }

    if (perUnitSubstrateKg > 0 && !substrateAvail) {
      if (vermiAvail || zeoliteAvail) {
        if (vermiAvail) perUnitVermiKg += perUnitSubstrateKg * 0.55;
        if (zeoliteAvail) perUnitZeoliteKg += perUnitSubstrateKg * 0.45;
        adaptationNotes.push(
          'بستر تفاله قهوه در انبار ناموجود است؛ فرمول تخلخل و تغذیه با ترکیب ورمیکمپوست + زئولیت شکری بازتنظیم شد.'
        );
      } else {
        adaptationNotes.push('بستر تخصصی تفاله قهوه در حال حاضر ناموجود است.');
      }
      perUnitSubstrateKg = 0;
    }

    if (perUnitZeoliteKg > 0 && !zeoliteAvail) {
      if (vermiAvail) {
        perUnitVermiKg += perUnitZeoliteKg * 0.25;
        adaptationNotes.push(
          'زئولیت شکری ناموجود است؛ جهت حفظ ظرفیت نگهداری رطوبت و تعدیل شوری، دوز ورمیکمپوست بافرشده افزایش یافت.'
        );
      } else {
        adaptationNotes.push('زئولیت کشاورزی در حال حاضر ناموجود است.');
      }
      perUnitZeoliteKg = 0;
    }

    if (perUnitVermiKg > 0 && !vermiAvail) {
      if (compostAvail || teaAvail) {
        if (compostAvail) perUnitCompostKg += perUnitVermiKg * 1.75;
        if (teaAvail) perUnitLiquidL += Math.max(0.15, perUnitVermiKg * 0.08);
        adaptationNotes.push(
          'ورمیکمپوست درجه ۱ موقتاً ناموجود است؛ برنامه تغذیه جایگزین با کمپوست سنتی غنی‌شده + ورمی‌تی مایع محاسبه شد.'
        );
      } else {
        adaptationNotes.push('ورمیکمپوست درجه ۱ در انبار کارگاه ناموجود است.');
      }
      perUnitVermiKg = 0;
    }

    if (perUnitLiquidL > 0 && !teaAvail) {
      if (vermiAvail) {
        perUnitVermiKg += perUnitLiquidL * 1.5;
        adaptationNotes.push(
          'عصاره ورمی‌تی مایع ناموجود است؛ مقدار جبرانی در فرم جامد ورمیکمپوست اعمال شد (می‌توانید بخش سطحی را با آب خیس‌خورده تهیه کنید).'
        );
      } else {
        adaptationNotes.push('عصاره ورمی‌تی مایع در حال حاضر ناموجود است.');
      }
      perUnitLiquidL = 0;
    }

    // 3. Total volumes for calcUnitsCount
    const totalVermiKg = Math.round(perUnitVermiKg * calcUnitsCount * 10) / 10;
    const totalCompostKg = Math.round(perUnitCompostKg * calcUnitsCount * 10) / 10;
    const totalZeoliteKg = Math.round(perUnitZeoliteKg * calcUnitsCount * 10) / 10;
    const totalLiquidLiters = Math.round(perUnitLiquidL * calcUnitsCount * 10) / 10;
    const totalSubstrateKg = Math.round(perUnitSubstrateKg * calcUnitsCount * 10) / 10;

    // 4. Select best matching storefront package & verify live stock quantity
    interface RecommendedPackLine {
      key: string;
      product: StoreProduct;
      selectedPkg: PackageOption;
      pkgSize: number;
      requiredUnits: number;
      orderableUnits: number;
      totalAmount: number;
      amountUnitLabel: string;
      perUnitDoseLabel: string;
      stockStatus: 'ok' | 'partial' | 'out';
      linePriceToman: number;
      formulaSharePercent: number;
    }

    const totalSolidKg = totalVermiKg + totalCompostKg + totalZeoliteKg + totalSubstrateKg;

    const pickPackage = (prod: StoreProduct, neededAmount: number, kind: 'vermi' | 'compost' | 'zeolite' | 'tea' | 'substrate'): { pkg: PackageOption; pkgSize: number; allRatesOut: boolean } => {
      const availOpts = (prod.packagingOptions || []).filter(o => !o.isOutOfStock);
      const allRatesOut = (prod.packagingOptions || []).length > 0 && availOpts.length === 0;
      const opts = availOpts.length > 0 ? availOpts : (prod.packagingOptions || []);
      if (opts.length === 0) {
        const dynamicBuilt = buildCustomWeightPackageOption(prod, Math.max(1, Math.ceil(neededAmount)));
        return {
          pkg: dynamicBuilt.packageOption,
          pkgSize: Math.max(1, dynamicBuilt.packageOption.nominalWeightKg || Math.ceil(neededAmount)),
          allRatesOut: false,
        };
      }

      if (kind === 'vermi') {
        if (neededAmount >= 950) {
          const jumbo = opts.find(o => o.id === 'vermi-pkg-1ton-jumbo' || o.nominalWeightKg >= 900);
          if (jumbo) return { pkg: jumbo, pkgSize: jumbo.nominalWeightKg || 1000, allRatesOut };
        }
        if (neededAmount >= 90) {
          const p50 = opts.find(o => o.id === 'vermi-pkg-50kg' || o.nominalWeightKg === 50);
          if (p50) return { pkg: p50, pkgSize: p50.nominalWeightKg || 50, allRatesOut };
        }
        const p25 = opts.find(o => o.id === 'vermi-pkg-25kg' || o.nominalWeightKg === 25) || opts[0];
        return { pkg: p25, pkgSize: p25.nominalWeightKg || 25, allRatesOut };
      }
      if (kind === 'compost') {
        if (neededAmount >= 950) {
          const jumbo = opts.find(o => o.id === 'compost-pkg-1ton' || o.nominalWeightKg >= 900);
          if (jumbo) return { pkg: jumbo, pkgSize: jumbo.nominalWeightKg || 1000, allRatesOut };
        }
        const p30 = opts.find(o => o.id === 'compost-pkg-30kg') || opts[0];
        return { pkg: p30, pkgSize: p30.nominalWeightKg || 30, allRatesOut };
      }
      if (kind === 'zeolite') {
        if (neededAmount >= 950) {
          const jumbo = opts.find(o => o.id === 'zeo-pkg-1ton' || o.nominalWeightKg >= 900);
          if (jumbo) return { pkg: jumbo, pkgSize: jumbo.nominalWeightKg || 1000, allRatesOut };
        }
        if (neededAmount >= 90) {
          const p50 = opts.find(o => o.id === 'zeo-pkg-50kg' || o.nominalWeightKg === 50);
          if (p50) return { pkg: p50, pkgSize: p50.nominalWeightKg || 50, allRatesOut };
        }
        const p25 = opts.find(o => o.id === 'zeo-pkg-25kg') || opts[0];
        return { pkg: p25, pkgSize: p25.nominalWeightKg || 25, allRatesOut };
      }
      if (kind === 'tea') {
        if (neededAmount >= 18) {
          const p20 = opts.find(o => o.id === 'tea-pkg-20liter');
          if (p20) return { pkg: p20, pkgSize: 20, allRatesOut };
        }
        if (neededAmount >= 7) {
          const p10 = opts.find(o => o.id === 'tea-pkg-10liter');
          if (p10) return { pkg: p10, pkgSize: 10, allRatesOut };
        }
        const p4 = opts.find(o => o.id === 'tea-pkg-4liter') || opts[0];
        const liters = p4.id.includes('20') ? 20 : p4.id.includes('10') ? 10 : 4;
        return { pkg: p4, pkgSize: liters, allRatesOut };
      }
      const subPkg = opts[0];
      return { pkg: subPkg, pkgSize: subPkg.nominalWeightKg || 20, allRatesOut };
    };

    const formatPerUnit = (val: number, unit: 'kg' | 'L') => {
      if (val <= 0) return '۰';
      if (unit === 'kg') {
        return val < 1 ? `${Math.round(val * 1000)} گرم` : `${Math.round(val * 100) / 100} کیلوگرم`;
      }
      return val < 1 ? `${Math.round(val * 1000)} سی‌سی (ml)` : `${Math.round(val * 100) / 100} لیتر`;
    };

    const lines: RecommendedPackLine[] = [];

    const tryBuildLine = (
      key: 'vermi' | 'compost' | 'zeolite' | 'substrate' | 'tea',
      prod: StoreProduct | undefined,
      totalAmt: number,
      perUnitAmt: number,
      amtUnit: 'kg' | 'L'
    ) => {
      if (!prod || totalAmt <= 0 || calcUnitsCount <= 0) return;
      const { pkg, pkgSize, allRatesOut } = pickPackage(prod, totalAmt, key);
      const requiredUnits = Math.max(1, Math.ceil(totalAmt / pkgSize));
      const stdSize = key === 'compost' ? 30 : key === 'substrate' ? 20 : key === 'tea' ? 10 : 25;
      const maxUnitsByStock = prod.inStock && !allRatesOut
        ? Math.max(0, Math.floor((prod.stockQuantity * stdSize) / pkgSize))
        : 0;
      const orderableUnits = Math.min(requiredUnits, maxUnitsByStock);
      const stockStatus: 'ok' | 'partial' | 'out' =
        !prod.inStock || allRatesOut || maxUnitsByStock <= 0
          ? 'out'
          : requiredUnits <= maxUnitsByStock
          ? 'ok'
          : 'partial';

      lines.push({
        key,
        product: prod,
        selectedPkg: pkg,
        pkgSize,
        requiredUnits,
        orderableUnits,
        totalAmount: totalAmt,
        amountUnitLabel: amtUnit === 'kg' ? 'کیلوگرم' : 'لیتر',
        perUnitDoseLabel: formatPerUnit(perUnitAmt, amtUnit),
        stockStatus,
        linePriceToman: orderableUnits * pkg.priceToman,
        formulaSharePercent: amtUnit === 'kg' && totalSolidKg > 0 ? Math.round((totalAmt / totalSolidKg) * 100) : 0,
      });
    };

    tryBuildLine('vermi', vermiProduct, totalVermiKg, perUnitVermiKg, 'kg');
    tryBuildLine('compost', compostProduct, totalCompostKg, perUnitCompostKg, 'kg');
    tryBuildLine('zeolite', zeoliteProduct, totalZeoliteKg, perUnitZeoliteKg, 'kg');
    tryBuildLine('substrate', substrateProduct, totalSubstrateKg, perUnitSubstrateKg, 'kg');
    tryBuildLine('tea', teaProduct, totalLiquidLiters, perUnitLiquidL, 'L');

    // 5. Generate Customer-Specific Step-by-Step Application Protocol ("طریقه مصرف تخصصی")
    const applicationSteps: string[] = [];
    if (isOrchard) {
      if (calcTreeAgeYears <= 0) {
        applicationSteps.push(
          `۱. گودال کاشت نهال (سن ۰ سال): قبل از کاشت نهال، چاله‌ای به ابعاد ۵۰×۵۰ سانتی‌متر حفر کرده و کودهای این فرمول را با خاک رویی ته چاله مخلوط و لایه ۵ سانتی خاک تمیز روی آن بریزید تا ریشه مستقیماً با کود خام تماس نداشته باشد.`
        );
      } else {
        const trunkDistance =
          calcTreeAgeYears <= 2
            ? '۳۵ تا ۵۰ سانتی‌متری نهال'
            : calcTreeAgeYears <= 6
            ? '۶۵ تا ۹۵ سانتی‌متری تنه درخت'
            : '۱۰۰ تا ۱۴۰ سانتی‌متری سایه‌انداز تاج درخت';
        const holeCount =
          calcTreeAgeYears <= 2
            ? '۲ چاله'
            : calcTreeAgeYears <= 10
            ? '۳ تا ۴ چاله'
            : '۴ تا ۶ چاله';
        applicationSteps.push(
          `۱. آماده‌سازی چالکود متناسب با سن ${calcTreeAgeYears.toLocaleString('fa-IR')} سال: در محدوده سایه‌انداز تاج درخت (فاصله ${trunkDistance})، ${holeCount} به عمق ۳۰ تا ۴۵ سانتی‌متر حفر کنید.`
        );
      }
      applicationSteps.push(
        `۲. فرمول اختلاط در هر ${dose.unitLabel} (${orchardAgeProfile.label}): ${perUnitVermiKg > 0 ? `${formatPerUnit(perUnitVermiKg, 'kg')} ورمیکمپوست` : ''}${perUnitCompostKg > 0 ? ` + ${formatPerUnit(perUnitCompostKg, 'kg')} کمپوست سنتی` : ''}${perUnitZeoliteKg > 0 ? ` + ${formatPerUnit(perUnitZeoliteKg, 'kg')} زئولیت شکری` : ''} را با ۵۰٪ خاک برگشتی سطحی چاله مخلوط و با خاک روی آن را بپوشانید.`
      );
      if (perUnitLiquidL > 0) {
        const diluteWater = Math.max(10, Math.round(perUnitLiquidL * 60));
        applicationSteps.push(
          `۳. تغذیه مایع و آبیاری: پس از چالکود، آبیاری سنگین زمستانه انجام دهید. در شروع بیداری بهاره، ${formatPerUnit(perUnitLiquidL, 'L')} ورمی‌تی را در ${diluteWater.toLocaleString('fa-IR')} لیتر آب رقیق کرده و پای طوقه یا در تانک کود آبیاری قطره‌ای تزریق نمایید.`
        );
      }
    } else if (isHouseplant) {
      applicationSteps.push(
        `۱. دوز جایگذاری خاک در هر ${dose.unitLabel}: ${perUnitVermiKg > 0 ? `${formatPerUnit(perUnitVermiKg, 'kg')} ورمیکمپوست بدون بو` : ''}${perUnitSubstrateKg > 0 ? ` و ${formatPerUnit(perUnitSubstrateKg, 'kg')} بستر تفاله قهوه` : ''}${perUnitZeoliteKg > 0 ? ` همراه با ${formatPerUnit(perUnitZeoliteKg, 'kg')} زئولیت` : ''} را به صورت یکنواخت با سطح خاک گلدان (عمق ۳ سانتی‌متر بدون آسیب به ریشه) یا بستر تعویض گلدان ترکیب کنید.`
      );
      if (perUnitLiquidL > 0) {
        applicationSteps.push(
          `۲. محلول‌پاشی و آبیاری دوره‌ای: هر ۲۱ روز یک‌بار، ۱۰ تا ۱۵ سی‌سی عصاره ورمی‌تی را در ۱ لیتر آب بدون کلر (مانده ۲۴ ساعته) حل کرده و هم به صورت آبیاری و هم غبارپاشی زیر برگ‌ها مصرف کنید.`
        );
      }
      applicationSteps.push(
        `۳. احتیاط مهم: پس از کوددهی، بلافاصله گلدان را به مقدار متعادل آبیاری کنید تا اسید هیومیک و میکروارگانیسم‌های مفید در ناحیه ریشه فعال شوند.`
      );
    } else {
      applicationSteps.push(
        `۱. آماده‌سازی بستر به ازای هر ${dose.unitLabel}: ${perUnitVermiKg > 0 ? `${formatPerUnit(perUnitVermiKg, 'kg')} ورمیکمپوست` : ''}${perUnitCompostKg > 0 ? ` + ${formatPerUnit(perUnitCompostKg, 'kg')} کمپوست پاستوریزه` : ''}${perUnitSubstrateKg > 0 ? ` + ${formatPerUnit(perUnitSubstrateKg, 'kg')} بستر قهوه` : ''}${perUnitZeoliteKg > 0 ? ` + ${formatPerUnit(perUnitZeoliteKg, 'kg')} زئولیت` : ''} را قبل از کاشت یا در شیارهای بین ردیفی با خاک رویی مخلوط کنید.`
      );
      if (perUnitLiquidL > 0) {
        applicationSteps.push(
          `۲. تزریق در سیستم آبیاری / محلول‌پاشی: ${formatPerUnit(perUnitLiquidL, 'L')} عصاره ورمی‌تی در هر ${dose.unitLabel} را با نسبت ۱ به ۸۰ در آب رقیق کرده و در مراحل گل‌دهی و پر شدن میوه به صورت سرک تزریق کنید.`
        );
      }
    }

    if (calcSoilCondition === 'saline_heavy') {
      applicationSteps.push(
        '🛡️ اصلاح شوری/خاک سنگین: با توجه به انتخاب خاک شور یا رسی، زئولیت کلینوپتیلولیت سدیم اضافی آب آبیاری را تله‌اندازی کرده و مانع سوختگی حاشیه برگ‌ها می‌شود.'
      );
    }

    const totalPriceToman = lines.reduce((sum, l) => sum + l.linePriceToman, 0);
    const allOutOfStock = calcUnitsCount > 0 && lines.every(l => l.stockStatus === 'out');

    return {
      plantName: currentPlant.name,
      categoryLabel: currentPlant.categoryLabel,
      unitLabel: dose.unitLabel,
      instructions: dose.instructions,
      bestMonths: dose.bestMonthsFa,
      ageStageLabel: isOrchard ? orchardAgeProfile.label : undefined,
      isHouseplant,
      isGreenhouse,
      isOrchard,
      totalVermiKg,
      totalCompostKg,
      totalZeoliteKg,
      totalLiquidLiters,
      totalSubstrateKg,
      lines,
      adaptationNotes,
      applicationSteps,
      totalPriceToman,
      allOutOfStock,
    };
  }, [currentPlant, calcUnitsCount, calcTreeAgeYears, calcStrategy, calcGrowthStage, calcSoilCondition, products]);

  // 1-Click add available dosage pack to shopping cart (stock-safe)
  const handleAddCalculatedPackToCart = () => {
    if (calcUnitsCount <= 0) {
      setCartNotice('لطفاً ابتدا تعداد واحد یا متراژ را بزرگ‌تر از صفر وارد کنید.');
      setTimeout(() => setCartNotice(null), 3000);
      return;
    }

    let addedCount = 0;
    let skippedOutOfStock = 0;

    dosageResult.lines.forEach(line => {
      if (line.orderableUnits > 0 && line.product.inStock) {
        handleAddToCart(line.product, line.selectedPkg, line.orderableUnits);
        addedCount++;
      } else {
        skippedOutOfStock++;
      }
    });

    if (addedCount > 0) {
      setCartNotice(
        skippedOutOfStock > 0
          ? `${addedCount} قلم موجود به سبد اضافه شد (${skippedOutOfStock} قلم ناموجود لحاظ نشد).`
          : `پکیج تخصصی ${dosageResult.plantName} با موجودی تاییدشده به سبد اضافه شد.`
      );
      setTimeout(() => setCartNotice(null), 3500);
      setMobileTab('cart');
    } else {
      setCartNotice('اقلام این فرمول در حال حاضر در انبار موجود نیستند. لطفاً با مشاور کارگاه تماس بگیرید.');
      setTimeout(() => setCartNotice(null), 3500);
    }
  };

  // Submit single unified order with all collected cart items (Registered Customers Only)
  const handleFinalizeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!currentUser) {
      setCheckoutError('ثبت نهایی سفارش فقط برای مشتریان ثبت‌نام‌شده امکان‌پذیر است. لطفاً ابتدا ثبت‌نام کنید یا وارد حساب خود شوید.');
      openAuthModal('register');
      return;
    }

    if (cart.length === 0) {
      setCheckoutError('سبد خرید شما خالی است. لطفاً ابتدا کالاهای مورد نیاز را به سبد خرید اضافه کنید.');
      return;
    }

    if (!checkoutName.trim() || !checkoutPhone.trim() || !checkoutAddress.trim()) {
      setCheckoutError('لطفاً نام خریدار، شماره تماس و آدرس دقیق تحویل را وارد فرمایید.');
      return;
    }

    const todayCompact = getCurrentPersianDate().replace(/\//g, '');
    const todayPersianDisplay = formatDeviceDate(new Date());

    const lightweightItems: CartItem[] = cart.map(it => ({
      ...it,
      product: {
        ...it.product,
        imageUrl: it.product.imageUrl?.startsWith('data:') ? '' : (it.product.imageUrl || ''),
      },
    }));

    const newOrder: CustomerOrder = {
      orderNumber: `ORD-${todayCompact}-${Math.floor(1000 + Math.random() * 9000)}`,
      orderDate: todayPersianDisplay,
      customerId: currentUser?.id,
      customerName: checkoutName.trim(),
      phoneNumber: normalizeDigits(checkoutPhone.trim()),
      province: checkoutProvince,
      city: checkoutCity.trim() || 'نامشخص',
      deliveryAddress: checkoutAddress.trim(),
      farmingType: checkoutFarmingType,
      deliveryMethod: checkoutDeliveryMethod,
      items: lightweightItems,
      totalWeightKg: cartTotals.totalWeightKg,
      subtotalToman: cartTotals.subtotalToman,
      discountToman: cartTotals.totalDiscountToman,
      couponCode: cartTotals.activeCouponCode,
      couponDiscountToman: cartTotals.couponDiscountToman || undefined,
      loyaltyDiscountToman: cartTotals.loyaltyDiscountToman || undefined,
      loyaltyDiscountPercent: cartTotals.loyaltyDiscountPercent || undefined,
      earnedPoints: cartTotals.expectedEarnedPoints || undefined,
      shippingEstimateToman: cartTotals.shippingEstimate,
      distanceKm: cartTotals.distanceKm,
      originCityLabel: cartTotals.distanceOriginLabel,
      finalPayableToman: cartTotals.finalPayableToman,
      orderNotes: checkoutNotes.trim(),
      status: 'registered',
      paymentMethod,
      statusHistory: [
        {
          status: 'registered',
          timestamp: `${todayPersianDisplay} - ${deviceClock.timeStr}`,
          note:
            paymentMethod === 'proforma_invoice'
              ? 'ثبت اولیه سفارش توسط مشتری (پیش‌فاکتور)'
              : `ثبت سفارش با انتخاب پرداخت آنلاین (${paymentMethod === 'zarinpal' ? 'زرین‌پال' : 'آیدی‌پی'})`,
        },
      ],
      updatedAt: todayPersianDisplay,
    };

    await saveCustomerOrder(newOrder);
    triggerTelegramHaptic('success');
    trackPurchase({
      orderNumber: newOrder.orderNumber,
      totalToman: newOrder.finalPayableToman,
      shippingToman: newOrder.shippingEstimateToman,
      paymentMethod,
    });
    void notifyServerTelegramNewOrder(newOrder);

    if (paymentMethod === 'zarinpal' || paymentMethod === 'idpay') {
      try {
        const payRes = await fetch(resolveApiUrl('/api/payments/initiate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gateway: paymentMethod,
            amountToman: newOrder.finalPayableToman,
            orderNumber: newOrder.orderNumber,
            mobile: newOrder.phoneNumber,
            description: `سفارش ${newOrder.orderNumber} - ${activeStoreName}`,
          }),
        });
        const payData: any = await payRes.json().catch(() => ({}));
        if (payRes.ok && payData?.configured && payData?.paymentUrl) {
          window.location.href = payData.paymentUrl;
          return;
        }
        if (payData?.message) {
          setCartNotice(payData.message);
          setTimeout(() => setCartNotice(null), 4500);
        }
      } catch {
        // graceful proforma fallback
      }
    }

    setAppliedCouponCode('');
    setCouponInput('');
    setCouponFeedback(null);
    setSubmittedOrder(newOrder);
    setCart([]);
    setMobileTab('orders');
  };

  // In-Drawer 1-Step Quick Buy Submission (without leaving Telegram; auto-registers customer & syncs realtime)
  const handleDrawerQuickBuySubmit = async (e: React.FormEvent, prod: StoreProduct, chosenPkg: PackageOption) => {
    e.preventDefault();
    setDrawerQuickError(null);

    if (!prod.inStock || prod.stockQuantity <= 0 || chosenPkg.isOutOfStock) {
      setDrawerQuickError('متاسفانه این بسته‌بندی در حال حاضر ناموجود است.');
      return;
    }

    const qty = Math.max(1, Math.min(999, Math.round(drawerQuickQty)));
    const canonPhone = canonicalizePhoneNumber(checkoutPhone);
    if (!checkoutName.trim()) {
      setDrawerQuickError('لطفاً نام و نام خانوادگی خریدار را وارد کنید.');
      return;
    }
    if (canonPhone.length < 10) {
      setDrawerQuickError('لطفاً شماره موبایل معتبر (مثلاً ۰۹۱۲۳۴۵۶۷۸۹) وارد فرمایید.');
      return;
    }
    if (checkoutDeliveryMethod !== 'pickup_factory' && !checkoutAddress.trim()) {
      setDrawerQuickError('لطفاً آدرس تحویل کالا را وارد کنید.');
      return;
    }

    setDrawerQuickSubmitting(true);
    try {
      const todayCompact = getCurrentPersianDate().replace(/\//g, '');
      const todayPersianDisplay = formatDeviceDate(new Date());
      const tgProfile = getTelegramCustomerProfile();

      // Auto-register or link customer account cleanly in realtime so Admin & customer Orders stay synced
      let effectiveCustomerId = currentUser?.id;
      if (!currentUser) {
        const existingUsers = loadUserAccounts();
        const existingMatched = existingUsers.find(
          (u) =>
            u.role === 'customer' &&
            (canonicalizePhoneNumber(u.phoneNumber) === canonPhone ||
              (tgProfile?.id && u.telegramUserId === String(tgProfile.id)))
        );

        if (existingMatched) {
          const updatedExisting: UserAccount = {
            ...existingMatched,
            phoneNumber: canonPhone,
            fullName: existingMatched.fullName || checkoutName.trim(),
            province: checkoutProvince || existingMatched.province,
            city: checkoutCity.trim() || existingMatched.city,
            address: checkoutAddress.trim() || existingMatched.address,
            farmingType: checkoutFarmingType || existingMatched.farmingType,
            ...(tgProfile?.id
              ? {
                  telegramLinked: true,
                  telegramUserId: String(tgProfile.id),
                  telegramUsername: tgProfile.username || existingMatched.telegramUsername,
                  telegramFullName: tgProfile.fullName || existingMatched.telegramFullName,
                }
              : {}),
          };
          await saveUserAccount(updatedExisting);
          setCurrentUser(updatedExisting);
          onUserChange(updatedExisting);
          effectiveCustomerId = updatedExisting.id;
        } else {
          const autoRegisteredCustomer: UserAccount = {
            id: `usr-cust-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            username: tgProfile?.username || undefined,
            phoneNumber: canonPhone,
            password: `tg-${canonPhone.slice(-4) || '1234'}-${Math.floor(100 + Math.random() * 900)}`,
            fullName: checkoutName.trim(),
            role: 'customer',
            province: checkoutProvince,
            city: checkoutCity.trim() || 'نامشخص',
            address: checkoutAddress.trim() || 'تحویل حضوری درب کارگاه',
            farmingType: checkoutFarmingType,
            createdAt: todayPersianDisplay,
            ...(tgProfile?.id
              ? {
                  telegramLinked: true,
                  telegramUserId: String(tgProfile.id),
                  telegramUsername: tgProfile.username,
                  telegramFullName: tgProfile.fullName,
                }
              : {}),
          };
          await saveUserAccount(autoRegisteredCustomer);
          setCurrentUser(autoRegisteredCustomer);
          onUserChange(autoRegisteredCustomer);
          effectiveCustomerId = autoRegisteredCustomer.id;
        }
      }

      if (isInsideTelegramWebApp() && canonPhone) {
        void syncTelegramPhoneToServer(canonPhone, checkoutName.trim(), tgProfile?.username);
      }

      const subtotalToman = chosenPkg.priceToman * qty;
      const totalWeightKg = Math.round(chosenPkg.nominalWeightKg * qty * 100) / 100;
      const baseUnit = resolveProductBaseUnitPrice(prod);
      const refFromUnit =
        baseUnit > 0 && chosenPkg.nominalWeightKg > 0
          ? Math.round(baseUnit * chosenPkg.nominalWeightKg)
          : 0;
      const origPerPkg = Math.max(
        chosenPkg.priceToman,
        chosenPkg.originalPriceToman || refFromUnit || (chosenPkg.priceToman + (chosenPkg.discountToman || 0))
      );
      const discountToman = Math.max(0, origPerPkg * qty - subtotalToman);
      const quickItem: CartItem = {
        id: `${prod.id}-${chosenPkg.id}`,
        product: {
          ...prod,
          imageUrl: prod.imageUrl?.startsWith('data:') ? '' : (prod.imageUrl || ''),
        },
        selectedPackage: chosenPkg,
        quantity: qty,
        unitPrice: chosenPkg.priceToman,
        totalPrice: subtotalToman,
      };
      const quickSmart = evaluateSmartShipping({
        items: [quickItem],
        totalWeightKg,
        subtotalToman,
        selectedMethod:
          storeSettings.autoRecommendShipping !== false && !userManuallyPickedShipping
            ? undefined
            : checkoutDeliveryMethod,
        destinationProvince: checkoutProvince,
        destinationCity: checkoutCity,
        settings: storeSettings,
      });
      const quickLoyaltyPct = customerLoyalty.enabled ? customerLoyalty.discountPercent : 0;
      const quickLoyaltyDiscount =
        quickLoyaltyPct > 0 ? Math.round((subtotalToman * quickLoyaltyPct) / 100) : 0;
      const quickAfterLoyalty = Math.max(0, subtotalToman - quickLoyaltyDiscount);
      const shippingEstimate = quickSmart.shippingEstimate;
      const finalPayableToman = Math.max(0, quickAfterLoyalty + shippingEstimate);
      const ratePoints = Math.max(0, storeSettings.loyaltyClubConfig?.pointsPerTenThousandToman ?? 1);
      const unitToman = Math.max(1000, storeSettings.loyaltyClubConfig?.pointsUnitToman || 10000);
      const quickEarnedPoints = storeSettings.loyaltyClubConfig?.enabled !== false
        ? Math.floor((quickAfterLoyalty / unitToman) * ratePoints)
        : 0;

      const newOrder: CustomerOrder = {
        orderNumber: `ORD-${todayCompact}-${Math.floor(1000 + Math.random() * 9000)}`,
        orderDate: todayPersianDisplay,
        customerId: effectiveCustomerId,
        customerName: checkoutName.trim(),
        phoneNumber: canonPhone,
        province: checkoutProvince,
        city: checkoutCity.trim() || 'نامشخص',
        deliveryAddress: checkoutAddress.trim() || 'تحویل حضوری درب کارگاه',
        farmingType: checkoutFarmingType,
        deliveryMethod: quickSmart.selectedOption.method,
        items: [quickItem],
        totalWeightKg,
        subtotalToman,
        discountToman,
        loyaltyDiscountToman: quickLoyaltyDiscount || undefined,
        loyaltyDiscountPercent: quickLoyaltyPct || undefined,
        earnedPoints: quickEarnedPoints || undefined,
        shippingEstimateToman: shippingEstimate,
        distanceKm: quickSmart.distanceKm,
        originCityLabel: quickSmart.distanceOriginLabel,
        finalPayableToman,
        paymentMethod,
        orderNotes: checkoutNotes.trim() || 'ثبت شده از طریق خرید سریع داخل صفحه محصول',
        status: 'registered',
        statusHistory: [
          {
            status: 'registered',
            timestamp: `${todayPersianDisplay} - ${deviceClock.timeStr}`,
            note:
              paymentMethod === 'proforma_invoice'
                ? 'ثبت فوری سفارش در صفحه محصول (پیش‌فاکتور)'
                : `ثبت فوری سفارش با انتخاب پرداخت آنلاین (${paymentMethod === 'zarinpal' ? 'زرین‌پال' : 'آیدی‌پی'})`,
          },
        ],
        updatedAt: todayPersianDisplay,
      };

      await saveCustomerOrder(newOrder);
      triggerTelegramHaptic('success');
      trackPurchase({
        orderNumber: newOrder.orderNumber,
        totalToman: newOrder.finalPayableToman,
        shippingToman: newOrder.shippingEstimateToman,
        paymentMethod,
      });
      void notifyServerTelegramNewOrder(newOrder);

      if (paymentMethod === 'zarinpal' || paymentMethod === 'idpay') {
        try {
          const payRes = await fetch(resolveApiUrl('/api/payments/initiate'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gateway: paymentMethod,
              amountToman: newOrder.finalPayableToman,
              orderNumber: newOrder.orderNumber,
              mobile: newOrder.phoneNumber,
              description: `سفارش ${newOrder.orderNumber} - ${activeStoreName}`,
            }),
          });
          const payData: any = await payRes.json().catch(() => ({}));
          if (payRes.ok && payData?.configured && payData?.paymentUrl) {
            window.location.href = payData.paymentUrl;
            return;
          }
          if (payData?.message) {
            setCartNotice(payData.message);
            setTimeout(() => setCartNotice(null), 4500);
          }
        } catch {
          // graceful proforma fallback
        }
      }

      setDrawerQuickOrderResult(newOrder);
      setSubmittedOrder(newOrder);
      setDrawerQuickBuyOpen(false);
    } catch (err) {
      setDrawerQuickError(err instanceof Error ? err.message : 'خطا در ثبت سریع سفارش');
    } finally {
      setDrawerQuickSubmitting(false);
    }
  };

  // Auto-open sliding product Drawer if launched from Telegram Bot inline button OR URL hash (#/product/<slug>)
  const launchProductAppliedRef = useRef(false);
  useEffect(() => {
    if (launchProductAppliedRef.current || products.length === 0) return;
    const launchTarget = resolveTelegramOrUrlLaunchTarget();
    const parsedHash = parseHashRoute();
    const targetIdFromHash =
      parsedHash?.kind === 'tab' && parsedHash.productSlug
        ? getProductIdBySlug(parsedHash.productSlug)
        : null;
    const targetId = launchTarget.productId || targetIdFromHash;
    if (targetId) {
      const matched = products.find((p) => p.id === targetId);
      if (matched) {
        launchProductAppliedRef.current = true;
        openProductDrawer(matched, Boolean(launchTarget.quickBuy));
        if (launchTarget.autoplayVoice) {
          setTimeout(() => {
            void handleToggleProductVoice(matched);
          }, 140);
        }
      }
    }
  }, [products]);

  // Listen to browser hashchange for bidirectional navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      if (!parsed) return;
      if (parsed.kind === 'legal') {
        setActiveLegalPage(parsed.page);
        setActiveBlogState({ open: false, slug: null });
        setDetailProduct(null);
        return;
      }
      if (parsed.kind === 'blog') {
        setActiveBlogState({ open: true, slug: parsed.articleSlug || null });
        setActiveLegalPage(null);
        setDetailProduct(null);
        return;
      }
      setActiveLegalPage(null);
      setActiveBlogState({ open: false, slug: null });
      setMobileTab(parsed.tab);
      if (parsed.categorySlug) {
        setSelectedCategory(parsed.categorySlug);
      } else if (parsed.tab === 'catalog' && !parsed.productSlug) {
        setSelectedCategory('all');
      }
      if (parsed.productSlug) {
        const pid = getProductIdBySlug(parsed.productSlug);
        const matched = pid ? products.find((p) => p.id === pid) : undefined;
        if (matched && detailProduct?.id !== matched.id) {
          openProductDrawer(matched, false);
        }
      } else {
        setDetailProduct(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, [products, detailProduct]);

  // Sync active view state back to URL hash + fire page_view analytics
  useEffect(() => {
    const nextHash = buildHashFromRouteState({
      tab: mobileTab,
      activeCategory: selectedCategory,
      openProduct: detailProduct,
      legalPage: activeLegalPage,
      blogOpen: activeBlogState.open,
      blogArticleSlug: activeBlogState.slug,
    });
    syncBrowserHash(nextHash, false);
    trackPageView(nextHash);
  }, [mobileTab, selectedCategory, detailProduct, activeLegalPage, activeBlogState]);

  // Track begin_checkout when user navigates to non-empty Cart
  useEffect(() => {
    if (mobileTab === 'cart' && !activeLegalPage && !activeBlogState.open && cart.length > 0) {
      trackBeginCheckout(cartTotals.finalPayableToman, cart.length);
    }
  }, [mobileTab, activeLegalPage, activeBlogState.open, cart.length]);

  useEffect(() => {
    if (selectedCategory !== 'all' && !catalogCategories.some(c => c.id === selectedCategory)) {
      setSelectedCategory('all');
    }
  }, [catalogCategories, selectedCategory]);

  // Filter & sort products for Catalog
  const filteredProducts = useMemo(() => {
    const getMinPrice = (p: StoreProduct) => {
      const prices = (p.packagingOptions || []).map((pk) => pk.priceToman).filter((v) => v > 0);
      return prices.length > 0 ? Math.min(...prices) : 0;
    };

    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (p.isDisabled) return false;
      if (inStockOnly && !isProductAvailableForSale(p)) return false;
      const matchCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    if (catalogSort === 'price_asc') {
      return [...list].sort((a, b) => getMinPrice(a) - getMinPrice(b));
    }
    if (catalogSort === 'price_desc') {
      return [...list].sort((a, b) => getMinPrice(b) - getMinPrice(a));
    }
    return list;
  }, [products, selectedCategory, searchQuery, inStockOnly, catalogSort]);

  const scrollPageTop = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Scroll to top whenever main route/tab/legal/blog view changes
  const isFirstNavRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstNavRenderRef.current) {
      isFirstNavRenderRef.current = false;
      return;
    }
    scrollPageTop();
  }, [mobileTab, activeLegalPage, activeBlogState.open, activeBlogState.slug]);

  const handleSpaLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    action();
  };

  const navigateCustomerTab = (tab: CustomerTabId) => {
    setActiveLegalPage(null);
    setActiveBlogState({ open: false, slug: null });
    setMobileTab(tab);
    scrollPageTop();
  };

  const openLegalView = (page: LegalPageKey) => {
    setActiveBlogState({ open: false, slug: null });
    setActiveLegalPage(page);
    scrollPageTop();
  };

  const openBlogView = (slug: string | null = null) => {
    setActiveLegalPage(null);
    setActiveBlogState({ open: true, slug });
    scrollPageTop();
  };

  const storeFaqSchemaItems = useMemo(
    () =>
      goldenTips.slice(0, 6).map((tip) => ({
        question: tip.title,
        answer: `${tip.summary} ${tip.goldenTrick}`.trim(),
      })),
    [goldenTips]
  );

  return (
    <div
      className={`w-full min-h-screen bg-[#f5f0e3]/65 dark:bg-[#06130e] text-stone-900 dark:text-[#f3efe2] flex flex-col font-sans pb-10 relative ${
        isMobilePreview ? 'max-w-md mx-auto shadow-2xl border-x border-[#d4af37]/25 dark:border-[#1a382b]' : ''
      }`}
      dir="rtl"
    >
      <SeoHeadManager
        activeTab={mobileTab}
        activeCategory={selectedCategory}
        selectedProduct={activeDetailProduct}
        legalPage={activeLegalPage}
        blogOpen={activeBlogState.open}
        blogArticleSlug={activeBlogState.slug}
        storeSettings={storeSettings}
        products={products}
        faqItems={storeFaqSchemaItems}
        reviews={(storeSettings.customerReviews || []).filter((r) => r.approved)}
      />
      {/* Sticky Top Storefront Header + Integrated Royal Emerald & Gold Navigation */}
      <header className="sticky top-[var(--global-header-h,0px)] z-40 bg-gradient-to-l from-[#032317] via-[#063b27] to-[#04291b] text-[#faf8f2] border-b border-[#d4af37]/40 shadow-md no-print">
        <div className={`${isMobilePreview ? 'px-3 py-2.5' : 'w-full px-3 sm:px-6 lg:px-8 py-2.5'} flex items-center justify-between gap-2`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={appLogoSrc}
              alt={activeStoreName}
              onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-[#d4af37]/60 bg-[#04291b] shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold leading-tight truncate text-[#f5e7b2]">{activeStoreName}</h1>
              <p className="text-[10px] sm:text-[11px] text-[#cfe0d6]/85 truncate">
                {storeSettings.appTagline || 'کود ارگانیک طبیعی و محصولات زیست‌فناوری خاک'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className="hidden sm:flex px-2.5 py-1.5 rounded-lg bg-[#032317]/80 border border-[#d4af37]/30 text-[#f0d788] font-mono tabular-nums text-[10.5px] font-bold items-center gap-1 whitespace-nowrap shrink-0"
              title={`ساعت و تاریخ دستگاه شما: ${deviceClock.weekdayDateStr}`}
            >
              <span>🕒</span>
              <span>{deviceClock.timeStr}</span>
            </div>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 flex items-center justify-center text-xs transition-colors shrink-0"
                title={
                  themeMode === 'system'
                    ? `هماهنگ با دستگاه (${isDark ? 'تیره' : 'روشن'}) · تغییر دستی تم`
                    : isDark
                    ? 'تغییر به حالت روشن'
                    : 'تغییر به حالت تیره'
                }
              >
                <span>{isDark ? '☀️' : '🌙'}</span>
              </button>
            )}

            {onToggleMobilePreview && (
              <button
                type="button"
                onClick={onToggleMobilePreview}
                className="hidden md:inline-flex whitespace-nowrap shrink-0 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-emerald-100 rounded-xl text-[10.5px] font-semibold items-center gap-1 transition-colors"
                title={isMobilePreview ? 'بازگشت به نمای تمام‌صفحه وب‌سایت' : 'پیش‌نمایش قاب موبایل'}
              >
                <span>{isMobilePreview ? '💻' : '📱'}</span>
                <span>{isMobilePreview ? 'تمام‌صفحه' : 'نمای موبایل'}</span>
              </button>
            )}

            <AdminSectionEditButton
              visible={isAdminLiveEditActive}
              variant="dark-surface"
              label="ویرایش هدر"
              onEdit={() => setAdminEditTarget({ section: 'header_brand' })}
            />

            {currentUser?.role === 'admin' && onOpenAdminPanel && (
              <button
                onClick={onOpenAdminPanel}
                className="whitespace-nowrap shrink-0 min-h-[38px] px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl text-[10.5px] sm:text-[11px] transition-colors flex items-center gap-1"
                title="ورود به پنل مدیریت کارگاه و سفارشات"
              >
                <span>👑</span>
                <span>پنل مدیریت</span>
              </button>
            )}

            {currentUser ? (
              <button
                onClick={() => navigateCustomerTab('profile')}
                className="min-h-[40px] sm:min-h-[36px] px-2.5 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/70 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0"
                title={currentUser.fullName}
              >
                <span>{currentUser.fullName.slice(0, 1)}</span>
                <span className="hidden sm:inline text-[11px] font-semibold max-w-[110px] truncate">{currentUser.fullName}</span>
              </button>
            ) : (
              <button
                onClick={() => openAuthModal('login')}
                className="min-h-[40px] sm:min-h-[36px] px-2.5 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <span>👤</span>
                <span>ورود / عضویت</span>
              </button>
            )}

            <button
              onClick={() => navigateCustomerTab('cart')}
              className="relative min-w-[42px] min-h-[40px] sm:min-w-[38px] sm:min-h-[36px] rounded-xl bg-emerald-900/75 hover:bg-emerald-900 border border-emerald-700/60 flex items-center justify-center text-white transition-colors shrink-0"
              title="سبد خرید"
              aria-label="مشاهده سبد خرید"
            >
              <span>🛒</span>
              {cartTotals.totalItemsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-amber-400 text-stone-950 font-bold text-[10px] min-w-[18px] h-[18px] px-1 rounded-md flex items-center justify-center font-mono tabular-nums">
                  {toFa(cartTotals.totalItemsCount)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Integrated Single-Row Royal Emerald & Antique Gold Navigation Bar */}
        <nav
          aria-label="ناوبری اصلی فروشگاه"
          className="bg-[#032116]/90 border-t border-[#d4af37]/20"
        >
          <div
            className={`${
              isMobilePreview ? 'px-2 py-1.5' : 'w-full px-3 sm:px-6 lg:px-8 py-1.5'
            } flex items-center justify-start sm:justify-center gap-1 sm:gap-1.5 overflow-x-auto scrollbar-none`}
          >
            <a
              href="#/products"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('catalog'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'catalog'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>🌿</span>
              <span>محصولات</span>
            </a>

            {calculatorEnabled && (
              <a
                href="#/calculator"
                onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('calculator'))}
                className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                  !activeLegalPage && !activeBlogState.open && mobileTab === 'calculator'
                    ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                    : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
                }`}
              >
                <span>🧮</span>
                <span>محاسبه کود</span>
              </a>
            )}

            <a
              href="#/tips"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('tips'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'tips'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>✨</span>
              <span>نکات طلایی</span>
            </a>

            <a
              href="#/weather"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('weather'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'weather'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>🌤️</span>
              <span>هواشناسی</span>
            </a>

            <a
              href="#/cart"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('cart'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'cart'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>🛒</span>
              <span>سبد خرید</span>
              {cartTotals.totalItemsCount > 0 && (
                <span className="bg-[#f0d788] text-[#042418] font-mono tabular-nums font-extrabold text-[10px] px-1.5 py-0.5 rounded">
                  {toFa(cartTotals.totalItemsCount)}
                </span>
              )}
            </a>

            <a
              href="#/orders"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('orders'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'orders'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>📦</span>
              <span>سفارشات</span>
            </a>

            <a
              href="#/club"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('club'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'club'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>🎁</span>
              <span>باشگاه و گالری</span>
            </a>

            <a
              href="#/blog"
              onClick={(e) => handleSpaLinkClick(e, () => openBlogView(null))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                activeBlogState.open
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>📰</span>
              <span>دانشنامه</span>
            </a>

            <a
              href="#/profile"
              onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('profile'))}
              className={`whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] sm:text-xs transition-colors ${
                !activeLegalPage && !activeBlogState.open && mobileTab === 'profile'
                  ? 'bg-gradient-to-l from-[#f0d788] via-[#d4af37] to-[#c49736] text-[#042418] font-extrabold shadow-xs'
                  : 'text-[#e3e9e4]/90 hover:bg-white/10 hover:text-[#f5e7b2] font-semibold'
              }`}
            >
              <span>👤</span>
              <span>{currentUser ? 'پروفایل' : 'ورود'}</span>
            </a>
          </div>
        </nav>

        {/* Admin Live-Edit Control Strip (only shown when Manager/Operator is signed in) */}
        {isAdminStaff && (
          <div className="bg-amber-950 text-amber-100 border-t border-amber-500/40 px-3 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] no-print">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setAdminLiveEditMode((v) => !v)}
                className={`px-2.5 py-1 rounded-lg font-extrabold transition-colors cursor-pointer ${
                  adminLiveEditMode
                    ? 'bg-amber-400 text-stone-950'
                    : 'bg-white/10 text-amber-200 hover:bg-white/20'
                }`}
              >
                {adminLiveEditMode ? '✏️ حالت ویرایش زنده: فعال' : '👁️ پیش‌نمایش مشتری (نمایش آیکون‌های ویرایش)'}
              </button>
              <span className="hidden sm:inline text-amber-200/85">
                روی آیکون «ویرایش» هر بخش یا محصول کلیک کنید تا مستقیماً همان قسمت ویرایش و اعمال شود.
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="پرش سریع به ویرایش بخش"
                value=""
                onChange={(e) => {
                  const val = e.target.value as keyof typeof ADMIN_SECTION_REGISTRY;
                  if (val) setAdminEditTarget({ section: val });
                }}
                className="px-2.5 py-1 rounded-lg bg-stone-900 border border-amber-500/40 text-amber-100 font-semibold text-[11px]"
              >
                <option value="">پرش سریع به ویرایش بخش...</option>
                {Object.values(ADMIN_SECTION_REGISTRY).map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Live Cart Added Toast */}
        {cartNotice && (
          <div className="bg-amber-400 text-stone-900 text-xs py-1.5 px-4 text-center font-bold shadow-md animate-fade-in">
            ✓ {cartNotice}
          </div>
        )}
      </header>

      {/* Main View Area based on active tab */}
      <div className={`flex-1 w-full ${isMobilePreview ? 'px-3.5 py-3.5' : 'w-full px-3.5 sm:px-6 lg:px-8 py-5'} space-y-5 ${viewingOrderReceipt ? 'no-print' : ''}`}>
        
        {/* ===================== TAB 1: CATALOG ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'catalog' && (
          <>
            {/* Flagship 3D Royal Emerald & Antique Gold Packaging Hero */}
            <section className="rostar-hero-surface rostar-gold-double-border text-[#faf8f2] rounded-3xl p-5 sm:p-7 lg:p-9 shadow-xl relative overflow-hidden">
              {/* Subtle Botanical Gold Corner Flourishes (echoing packaging corners) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 80 80"
                className="pointer-events-none absolute top-2.5 right-2.5 w-12 h-12 sm:w-16 sm:h-16 text-[#d4af37]/40"
                fill="none"
              >
                <path d="M74 6C50 8 28 18 16 38C10 48 7 60 6 74" stroke="currentColor" strokeWidth="1.4" />
                <path d="M62 6C42 12 28 24 20 42" stroke="currentColor" strokeWidth="1" opacity="0.7" />
                <path d="M74 18C58 22 44 30 34 44" stroke="currentColor" strokeWidth="1" opacity="0.7" />
                <circle cx="14" cy="14" r="2.2" fill="currentColor" opacity="0.8" />
                <path d="M52 14C44 12 40 20 48 22C54 23 58 16 52 14Z" fill="currentColor" opacity="0.35" />
                <path d="M18 46C15 38 24 36 25 44C26 50 20 52 18 46Z" fill="currentColor" opacity="0.35" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 80 80"
                className="pointer-events-none absolute top-2.5 left-2.5 w-12 h-12 sm:w-16 sm:h-16 text-[#d4af37]/40 -scale-x-100"
                fill="none"
              >
                <path d="M74 6C50 8 28 18 16 38C10 48 7 60 6 74" stroke="currentColor" strokeWidth="1.4" />
                <path d="M62 6C42 12 28 24 20 42" stroke="currentColor" strokeWidth="1" opacity="0.7" />
                <path d="M74 18C58 22 44 30 34 44" stroke="currentColor" strokeWidth="1" opacity="0.7" />
                <circle cx="14" cy="14" r="2.2" fill="currentColor" opacity="0.8" />
                <path d="M52 14C44 12 40 20 48 22C54 23 58 16 52 14Z" fill="currentColor" opacity="0.35" />
                <path d="M18 46C15 38 24 36 25 44C26 50 20 52 18 46Z" fill="currentColor" opacity="0.35" />
              </svg>

              <div
                className={`relative z-10 ${
                  isMobilePreview
                    ? 'flex flex-col gap-5'
                    : 'grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center'
                }`}
              >
                {/* Right Column: Editorial Brand Story, Real Specs & Actions */}
                <div className={`${isMobilePreview ? 'space-y-4 text-center' : 'lg:col-span-7 space-y-5 text-right'}`}>
                  <div className={`flex flex-wrap items-center gap-2 ${isMobilePreview ? 'justify-center' : 'justify-start'}`}>
                    <span className="border-b border-[#d4af37]/75 pb-1 text-[11px] sm:text-xs font-bold text-[#f0d788]">
                      {(() => {
                        const showIsiri = isIsiriStandardVisible(storeSettings);
                        const rawHero = storeSettings.storeHeroBadgeText?.trim() || '';
                        if (rawHero) {
                          return showIsiri ? rawHero : rawHero.replace(/تولید استاندارد\s*ISIRI\s*·\s*/gi, '').trim();
                        }
                        return showIsiri
                          ? `کود ارگانیک طبیعی · تولید استاندارد ISIRI · ${activeStoreName}`
                          : `کود ارگانیک طبیعی · عرضه مستقیم از ${activeStoreName}`;
                      })()}
                    </span>
                    {isIsiriStandardVisible(storeSettings) && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#dbe8e1]">
                        <span aria-hidden="true" className="text-[#d4af37]">·</span>
                        <ShieldCheck className="w-3.5 h-3.5 text-[#f0d788]" />
                        <span>{toFa(storeSettings.isiriStandardCode || 'ISIRI 13724')}</span>
                      </span>
                    )}
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      variant="dark-surface"
                      label="ویرایش بنر هیرو"
                      onEdit={() => setAdminEditTarget({ section: 'hero_banner' })}
                    />
                  </div>

                  <div className="space-y-2.5">
                    <h2
                      className={`font-extrabold text-[#faf8f2] leading-[1.35] ${
                        isMobilePreview ? 'text-xl' : 'text-2xl sm:text-3xl lg:text-[2.15rem]'
                      }`}
                      style={{ textWrap: 'balance' }}
                    >
                      {storeSettings.qualityGuaranteeTitle?.trim() ||
                        'ورمی‌کمپوست خالص درجه‌یک، غنی‌شده با عناصر میکرو و ماکرو'}
                    </h2>
                    <p
                      className={`text-[#d9e7df]/90 leading-relaxed ${
                        isMobilePreview ? 'text-xs' : 'text-xs sm:text-sm max-w-2xl'
                      }`}
                    >
                      {storeSettings.qualityGuaranteeSubtitle?.trim() ||
                        'محصول کاملاً طبیعی و ارگانیک برای باغبانی، گلکاری، گلخانه‌ها و مزارع؛ بهبوددهنده ساختار و فعال‌کننده بیولوژیک خاک با تضمین آنالیز آزمایشگاهی.'}
                    </p>
                  </div>

                  {/* Unboxed Real Chemistry Spec Strip (from packaging artwork) */}
                  <div
                    className={`grid ${
                      isMobilePreview ? 'grid-cols-2 gap-2' : 'grid-cols-2 sm:grid-cols-4 gap-3'
                    } pt-2 pb-1 border-y border-[#d4af37]/25 text-center sm:text-right`}
                  >
                    {[
                      { label: 'ماده آلی کل', value: '۴۵٪' },
                      { label: 'کربن آلی', value: '۳۰٪' },
                      { label: 'NPK (نیتروژن/فسفر/پتاس)', value: '۲ / ۱.۵ / ۱.۸' },
                      { label: 'اسیدیته (pH)', value: '۷.۲ خنثی' },
                    ].map((spec) => (
                      <div key={spec.label} className="py-1.5">
                        <div className="text-sm sm:text-base font-extrabold text-[#f0d788] tabular-nums">
                          {spec.value}
                        </div>
                        <div className="text-[10.5px] text-[#cfe0d6]/85 mt-0.5">{spec.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Primary & Secondary Actions */}
                  <div className={`flex flex-wrap items-center gap-2.5 pt-1 ${isMobilePreview ? 'justify-center' : 'justify-start'}`}>
                    <button
                      type="button"
                      onClick={() => {
                        const flagship =
                          products.find((p) => p.id === 'prod-vermicompost-grade-a') || products[0];
                        if (flagship) openProductDrawer(flagship, false);
                      }}
                      className="rostar-gold-cta whitespace-nowrap shrink-0 px-5 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>خرید ورمی‌کمپوست رُستار</span>
                    </button>

                    {calculatorEnabled && (
                      <button
                        type="button"
                        onClick={() => navigateCustomerTab('calculator')}
                        className="whitespace-nowrap shrink-0 px-4 py-2.5 bg-[#0a5437]/80 hover:bg-[#0f6b47] text-[#faf8f2] border border-[#d4af37]/40 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>🧮</span>
                        <span>محاسبه‌گر کود</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => navigateCustomerTab('tips')}
                      className="whitespace-nowrap shrink-0 px-3.5 py-2.5 bg-white/8 hover:bg-white/14 text-[#e9dec0] border border-white/15 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>✨</span>
                      <span>نکات طلایی</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateCustomerTab('weather')}
                      className="whitespace-nowrap shrink-0 px-3.5 py-2.5 bg-white/8 hover:bg-white/14 text-[#e9dec0] border border-white/15 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>🌤️</span>
                      <span>هواشناسی</span>
                    </button>

                    {activeWorkshopConsultants.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setIsConsultantsModalOpen(true)}
                        className="whitespace-nowrap shrink-0 px-3.5 py-2.5 bg-white/8 hover:bg-white/14 text-[#e9dec0] border border-white/15 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>📞</span>
                        <span>مشاوره ({toFa(activeWorkshopConsultants.length + 1)})</span>
                      </button>
                    ) : (
                      <a
                        href={`tel:${normalizeDigits(storeSettings.agronomistPhone || storeSettings.supportPhone).replace(/[^\d+]/g, '') || '09151182490'}`}
                        className="whitespace-nowrap shrink-0 px-3.5 py-2.5 bg-white/8 hover:bg-white/14 text-[#e9dec0] border border-white/15 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
                      >
                        <span>📞</span>
                        <span>مشاوره</span>
                      </a>
                    )}
                  </div>

                  {/* Subtle Heritage Provenance Line */}
                  <div
                    className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#e7d8ad]/85 ${
                      isMobilePreview ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    <span>۱۰۰٪ ارگانیک</span>
                    <span aria-hidden="true" className="text-[#d4af37]/60">·</span>
                    <span>فعال‌کننده بیولوژیک خاک</span>
                    <span aria-hidden="true" className="text-[#d4af37]/60">·</span>
                    <span className="tabular-nums">پروانه تولید: ۰۰/۳۸۱</span>
                  </div>
                </div>

                {/* Left Column: Interactive 3D Packaging Showcase */}
                <div className={`${isMobilePreview ? '' : 'lg:col-span-5'} flex items-center justify-center`}>
                  <RostarPackaging3D
                    storeName={activeStoreName}
                    compact={isMobilePreview}
                    onInspectProduct={() => {
                      const flagship =
                        products.find((p) => p.id === 'prod-vermicompost-grade-a') || products[0];
                      if (flagship) openProductDrawer(flagship, false);
                    }}
                  />
                </div>
              </div>
            </section>

            {/* Search, In-Stock Filter, Sort & Category Strip */}
            <div className="bg-white dark:bg-[#0b1f17] p-3 sm:p-3.5 rounded-2xl border border-[#e2d7bc] dark:border-[#1c3d2f] shadow-xs space-y-2.5">
              <div className={isMobilePreview ? 'space-y-2.5' : 'flex flex-col lg:flex-row lg:items-center justify-between gap-2.5'}>
                <div className={`relative ${isMobilePreview ? 'w-full' : 'w-full lg:w-80 shrink-0'}`}>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی محصول (ورمیکمپوست، زئولیت، ورمی‌تی...)"
                    className="w-full min-h-[40px] pl-9 pr-9 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                  <span className="absolute right-3 top-3 text-stone-400 text-xs">🔍</span>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="پاک کردن جستجو"
                      className="absolute left-3 top-2.5 w-6 h-6 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-400 text-xs flex items-center justify-center"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Category Filter Strip */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none text-[11px] font-semibold flex-1">
                  {catalogCategories.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 transition-all border ${
                        selectedCategory === cat.id
                          ? 'bg-[#063b27] text-[#f5e7b2] border-[#d4af37]/50 font-bold shadow-xs'
                          : 'bg-[#faf8f2] dark:bg-[#0f291e] text-stone-700 dark:text-[#d8e5dd] border-[#e2d7bc] dark:border-[#1f4233] hover:border-[#d4af37]/60'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sort, In-Stock Switch & Result Count Toolbar */}
              <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setInStockOnly((v) => !v)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border font-bold transition-colors flex items-center gap-1.5 ${
                      inStockOnly
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-800 dark:text-emerald-300'
                        : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-xs ${inStockOnly ? 'bg-emerald-600' : 'bg-stone-400'}`} />
                    <span>فقط کالاهای موجود</span>
                  </button>

                  <select
                    value={catalogSort}
                    onChange={(e) => setCatalogSort(e.target.value as 'default' | 'price_asc' | 'price_desc')}
                    aria-label="مرتب‌سازی محصولات"
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="default">مرتب‌سازی: پیشنهادی کارگاه</option>
                    <option value="price_asc">ارزان‌ترین بسته‌بندی</option>
                    <option value="price_desc">گران‌ترین / عمده</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setIsCompareDrawerOpen(true);
                      setTimeout(() => {
                        compareSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 40);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                      compareProductIds.length > 0 || isCompareDrawerOpen
                        ? 'bg-emerald-800 border-emerald-800 text-white'
                        : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-emerald-500'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>
                      مقایسه مشخصات و قیمت
                      {compareProductIds.length > 0
                        ? ` (${compareProductIds.length.toLocaleString('fa-IR')})`
                        : ''}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>{filteredProducts.length.toLocaleString('fa-IR')} محصول</span>
                  {!isOnline && (
                    <span className="text-amber-700 dark:text-amber-300 font-sans font-bold">
                      · آماده آفلاین
                    </span>
                  )}
                  <AdminSectionEditButton
                    visible={isAdminLiveEditActive}
                    label="مدیریت کاتالوگ / افزودن محصول"
                    onEdit={() => setAdminEditTarget({ section: 'catalog_controls' })}
                  />
                </div>
              </div>
            </div>

            {filteredProducts.length === 0 && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-8 text-center border border-stone-200 dark:border-stone-800 space-y-2">
                <p className="text-xs font-bold text-stone-700 dark:text-stone-200">
                  محصولی با فیلترهای فعلی پیدا نشد.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSearchQuery('');
                    setInStockOnly(false);
                    setCatalogSort('default');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  نمایش همه محصولات
                </button>
              </div>
            )}

            {/* Products Responsive Grid (1-col Mobile, 2-col Tablet, 3-col Desktop) */}
            <div className={isMobilePreview ? 'space-y-3.5' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'}>
              {filteredProducts.map(prod => {
                const currentPkg = getSelectedPackage(prod);
                const selectedCartQty = cart
                  .filter(it => it.product.id === prod.id)
                  .reduce((sum, it) => sum + it.quantity, 0);

                const baseUnitPrice = resolveProductBaseUnitPrice(prod);
                const baseUnitLabel = prod.baseUnitLabel || (prod.category === 'liquid' ? 'لیتر' : 'کیلوگرم');

                const computePkgPricing = (pkg?: PackageOption) => {
                  if (!pkg) {
                    return { unitPriceActual: 0, refOrig: 0, discAmt: 0, discPct: 0 };
                  }
                  const divisor = getPackagePricingDivisor(prod, pkg);
                  const unitPriceActual =
                    divisor > 0 ? Math.round(pkg.priceToman / divisor) : 0;
                  const refOrig =
                    pkg.originalPriceToman && pkg.originalPriceToman > pkg.priceToman
                      ? pkg.originalPriceToman
                      : baseUnitPrice > 0 &&
                        divisor > 0 &&
                        Math.round(baseUnitPrice * divisor) > pkg.priceToman
                      ? Math.round(baseUnitPrice * divisor)
                      : pkg.discountToman && pkg.discountToman > 0
                      ? pkg.priceToman + pkg.discountToman
                      : 0;
                  const discAmt = refOrig > pkg.priceToman ? refOrig - pkg.priceToman : (pkg.discountToman || 0);
                  const discPct =
                    pkg.discountPercent && pkg.discountPercent > 0
                      ? pkg.discountPercent
                      : refOrig > pkg.priceToman
                      ? Math.round(((refOrig - pkg.priceToman) / refOrig) * 1000) / 10
                      : 0;
                  return { unitPriceActual, refOrig, discAmt, discPct };
                };

                const activePricing = computePkgPricing(currentPkg);
                const unitPricingCfg = prod.unitPricingConfig?.enabled
                  ? normalizeUnitPricingConfig(prod.unitPricingConfig, baseUnitPrice, baseUnitLabel)
                  : null;
                const hasFixedPackages = prod.packagingOptions.length > 0 && Boolean(currentPkg);
                const showFixedPackages = hasFixedPackages && (!unitPricingCfg || unitPricingCfg.pricingMode !== 'unit_tiered');
                const showCustomUnitBox = Boolean(unitPricingCfg && unitPricingCfg.pricingMode !== 'fixed_packages');
                const customQty = unitPricingCfg ? (customQtyMap[prod.id] ?? unitPricingCfg.minQuantity) : 1;
                const customEval = unitPricingCfg ? evaluateUnitPricing(prod, customQty) : null;

                return (
                  <div
                    key={prod.id}
                    className={`group product-card-shell bg-white dark:bg-[#0b1f17] rounded-2xl overflow-hidden border flex flex-col justify-between ${
                      selectedCartQty > 0
                        ? 'border-[#d4af37] dark:border-[#d4af37]/80 ring-1 ring-[#d4af37]/30 shadow-md'
                        : 'border-[#e4dac2] dark:border-[#1a3a2c] hover:border-[#d4af37]/70 dark:hover:border-[#d4af37]/60'
                    }`}
                  >
                    <div>
                      {/* Clean 4:3 Editorial Product Photography (Max 1 Corner Badge) */}
                      <div className="relative w-full aspect-[4/3] bg-stone-100 dark:bg-stone-800 overflow-hidden border-b border-stone-100 dark:border-stone-800">
                        <CachedProductImage
                          product={prod}
                          onClick={() => openProductDrawer(prod, false)}
                          className="w-full h-full object-cover cursor-pointer product-card-media"
                        />
                        <AdminSectionEditButton
                          visible={isAdminLiveEditActive}
                          variant="overlay"
                          label="ویرایش محصول"
                          onEdit={() => setAdminEditTarget({ section: 'product_item', productId: prod.id })}
                          className="absolute top-2.5 left-2.5 z-10"
                        />
                        {selectedCartQty > 0 ? (
                          <span className="absolute bottom-2.5 right-2.5 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-800/95 text-white font-mono tabular-nums shadow">
                            ✓ {selectedCartQty.toLocaleString('fa-IR')} در سبد
                          </span>
                        ) : currentPkg && activePricing.discPct > 0 && !currentPkg.isOutOfStock && showFixedPackages ? (
                          <span className="absolute bottom-2.5 left-2.5 text-[11px] font-black px-2 py-0.5 rounded-lg bg-rose-600 text-white font-mono tabular-nums shadow-sm">
                            {activePricing.discPct.toLocaleString('fa-IR')}٪ تخفیف
                          </span>
                        ) : null}
                      </div>

                      <div className="p-4 pb-0">
                        {/* Unboxed Architectural Metadata Line Above Title */}
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-stone-500 dark:text-stone-400 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span className="font-semibold text-stone-700 dark:text-stone-300">{prod.categoryLabel}</span>
                            <span>·</span>
                            {isProductAvailableForSale(prod) && (!currentPkg || !currentPkg.isOutOfStock) ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                                {showStockCount ? `موجود (${prod.stockQuantity.toLocaleString('fa-IR')} ${prod.stockUnit})` : 'موجود در انبار'}
                              </span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">ناموجود</span>
                            )}
                          </div>
                          {prod.badge && (
                            <span className="text-[10px] font-extrabold text-rose-600 dark:text-rose-400 shrink-0">
                              {prod.badge}
                            </span>
                          )}
                        </div>

                        {/* Product Name + Male Natural Persian Intro Button */}
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            onClick={() => openProductDrawer(prod, false)}
                            className="text-[13px] font-extrabold text-stone-900 dark:text-stone-100 leading-snug flex-1 cursor-pointer hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
                          >
                            {prod.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleToggleProductVoice(prod)}
                            disabled={voiceLoadingProductId === prod.id}
                            title="گوش دادن به معرفی محصول و نکات کاربردی با صدای آقا"
                            className={`shrink-0 px-2.5 py-1 rounded-xl border text-[10px] font-bold flex items-center gap-1 transition-all shadow-2xs ${
                              activeVoiceProductId === prod.id
                                ? 'bg-amber-400 border-amber-500 text-stone-950 ring-2 ring-amber-400/40 animate-pulse'
                                : voiceLoadingProductId === prod.id
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300 cursor-wait'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                            }`}
                          >
                            {voiceLoadingProductId === prod.id ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>در حال آماده...</span>
                              </>
                            ) : activeVoiceProductId === prod.id ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>توقف معرفی</span>
                              </>
                            ) : loadedVoiceProductId === prod.id ? (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>ادامه معرفی</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>معرفی محصول</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Live Playback Timeline & Transcript / Error Feedback */}
                        {voiceErrorMap[prod.id] && (
                          <div className="mt-2 p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[10px] text-rose-700 dark:text-rose-300">
                            ⚠️ {voiceErrorMap[prod.id]}
                          </div>
                        )}
                        {loadedVoiceProductId === prod.id && (
                          <UnifiedAudioTimeline
                            clipId={buildProductVoiceClipId(prod.id)}
                            src={voicePreparedUrlMap[prod.id] || null}
                            title={prod.name}
                            kind="product"
                            compact
                            tone="emerald"
                            isLoading={voiceLoadingProductId === prod.id}
                            onRequestPlay={() => handleToggleProductVoice(prod)}
                            className="mt-2"
                          />
                        )}
                        {activeVoiceProductId === prod.id && (voiceTranscriptMap[prod.id] || prod.voiceIntroText) && (
                          <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[10.5px] text-emerald-950 dark:text-emerald-200 leading-relaxed space-y-1">
                            <div className="font-bold flex items-center gap-1 text-emerald-800 dark:text-emerald-300">
                              <span>🎙️</span>
                              <span>در حال پخش معرفی محصول (مشاور فروشگاه):</span>
                            </div>
                            <p>{voiceTranscriptMap[prod.id] || prod.voiceIntroText}</p>
                          </div>
                        )}

                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1.5 leading-relaxed line-clamp-2">
                        {prod.tagline}
                      </p>

                      {baseUnitPrice > 0 && (
                        <div className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] bg-stone-100 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 px-2 py-0.5 rounded-lg">
                          <span>نرخ مبنا هر {baseUnitLabel}:</span>
                          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">
                            {baseUnitPrice.toLocaleString('fa-IR')} تومان
                          </span>
                        </div>
                      )}

                      {/* Tiered Custom Quantity Selector Box (ON TOP for Hybrid or Unit-Tiered mode) */}
                      {showCustomUnitBox && unitPricingCfg && customEval && (
                        <div className="mt-3 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/80 space-y-2.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sky-950 dark:text-sky-200">
                              📐 خرید مقدار دلخواه ({unitPricingCfg.unitLabel}) با نرخ پلکانی
                            </span>
                            {unitPricingCfg.stepQuantity > 1 && (
                              <span className="text-[10px] font-mono text-sky-800 dark:text-sky-300">
                                گام: {unitPricingCfg.stepQuantity.toLocaleString('fa-IR')} {unitPricingCfg.unitLabel}
                              </span>
                            )}
                          </div>

                          {unitPricingCfg.tiers.length > 0 && (
                            <div className="divide-y divide-sky-200/70 dark:divide-sky-800/60 rounded-xl bg-white/80 dark:bg-stone-900/70 border border-sky-200/80 dark:border-sky-800/70 overflow-hidden">
                              {unitPricingCfg.tiers.map((tier) => {
                                const isActiveTier = customEval.activeTier?.id === tier.id;
                                const tierDiscPct = getTierDiscountPercent(
                                  tier,
                                  unitPricingCfg.baseUnitRateToman || 0
                                );
                                const rateWithPkg = tier.unitPriceToman + (unitPricingCfg.packagingFeePerUnitToman || 0);
                                return (
                                  <div
                                    key={tier.id}
                                    className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] ${
                                      isActiveTier
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 font-extrabold text-emerald-900 dark:text-emerald-200'
                                        : 'text-stone-600 dark:text-stone-300'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="truncate">
                                        {isActiveTier ? '▸ ' : ''}
                                        {tier.label?.trim() || formatTierRangeLabel(tier, unitPricingCfg.unitLabel)}
                                      </span>
                                      {tierDiscPct > 0 && (
                                        <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold text-[9px] shrink-0">
                                          {tierDiscPct}٪ تخفیف
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-left font-mono tabular-nums shrink-0">
                                      <div className="font-bold">
                                        {rateWithPkg.toLocaleString('fa-IR')} ت / {unitPricingCfg.unitLabel}
                                      </div>
                                      {(unitPricingCfg.packagingFeePerUnitToman ?? 0) > 0 && (
                                        <div className="text-[8.5px] text-stone-400">
                                          خالص {tier.unitPriceToman.toLocaleString('fa-IR')} + بسته‌بندی {(unitPricingCfg.packagingFeePerUnitToman ?? 0).toLocaleString('fa-IR')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1 bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 rounded-xl p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomQtyMap((prev) => ({
                                    ...prev,
                                    [prod.id]: snapQuantityToStep(customQty - unitPricingCfg.stepQuantity, unitPricingCfg),
                                  }))
                                }
                                className="w-8 h-8 rounded-lg bg-stone-100 dark:bg-stone-800 font-extrabold text-sm flex items-center justify-center"
                                aria-label="کاهش مقدار"
                              >
                                −
                              </button>
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={customQty}
                                onChange={(e) => {
                                  const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                  const parsed = cleaned === '' ? unitPricingCfg.minQuantity : parseFloat(cleaned);
                                  setCustomQtyMap((prev) => ({
                                    ...prev,
                                    [prod.id]: Number.isFinite(parsed) ? parsed : unitPricingCfg.minQuantity,
                                  }));
                                }}
                                onBlur={() =>
                                  setCustomQtyMap((prev) => ({
                                    ...prev,
                                    [prod.id]: snapQuantityToStep(prev[prod.id] ?? unitPricingCfg.minQuantity, unitPricingCfg),
                                  }))
                                }
                                className="w-16 text-center font-mono tabular-nums font-extrabold text-xs bg-transparent focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomQtyMap((prev) => ({
                                    ...prev,
                                    [prod.id]: snapQuantityToStep(customQty + unitPricingCfg.stepQuantity, unitPricingCfg),
                                  }))
                                }
                                className="w-8 h-8 rounded-lg bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center"
                                aria-label="افزایش مقدار"
                              >
                                +
                              </button>
                            </div>

                            <div className="text-left font-mono tabular-nums">
                              <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300 flex items-center justify-end gap-1">
                                {customEval.commodityDiscountPercent > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-bold">
                                    {customEval.commodityDiscountPercent}٪ تخفیف
                                  </span>
                                )}
                                <span>{customEval.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                              </div>
                              <div className="text-[9.5px] text-sky-800 dark:text-sky-300 font-bold">
                                نرخ با بسته‌بندی: {customEval.effectiveUnitWithPackagingToman.toLocaleString('fa-IR')} ت/{unitPricingCfg.unitLabel}
                              </div>
                              <div className="text-[9px] text-stone-500 dark:text-stone-400">
                                خالص کالا: {customEval.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {customEval.packagingTotalToman.toLocaleString('fa-IR')} ت
                              </div>
                            </div>
                          </div>

                          {customEval.nextTier && (
                            <div className="text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
                              💡 با رسیدن به {customEval.nextTier.targetMinQty.toLocaleString('fa-IR')} {unitPricingCfg.unitLabel}، نرخ هر واحد به{' '}
                              <span className="font-mono font-bold">
                                {customEval.nextTier.tier.unitPriceToman.toLocaleString('fa-IR')} تومان
                              </span>{' '}
                              کاهش می‌یابد.
                            </div>
                          )}

                          <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                            {!showFixedPackages && (
                              <button
                                type="button"
                                onClick={() => openProductDrawer(prod, false)}
                                className="min-h-[40px] px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 text-[10.5px] font-bold whitespace-nowrap"
                              >
                                مشخصات
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleCompareProduct(prod.id)}
                              className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                                compareProductIds.includes(prod.id)
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-800 dark:text-emerald-300'
                                  : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:border-emerald-500'
                              }`}
                            >
                              <GitCompare className="w-3.5 h-3.5" />
                              <span>{compareProductIds.includes(prod.id) ? 'در مقایسه' : 'مقایسه'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={!prod.inStock}
                              onClick={() => {
                                const snapped = snapQuantityToStep(customQty, unitPricingCfg);
                                setCustomQtyMap((prev) => ({ ...prev, [prod.id]: snapped }));
                                const { packageOption } = buildCustomWeightPackageOption(prod, snapped);
                                handleAddToCart(prod, packageOption, 1);
                              }}
                              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:bg-stone-300 disabled:text-stone-500 text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <span>🛒</span>
                              <span>
                                {!prod.inStock
                                  ? 'ناموجود'
                                  : `افزودن ${customEval.effectiveQty.toLocaleString('fa-IR')} ${unitPricingCfg.unitLabel} به سبد`}
                              </span>
                            </button>
                          </div>
                          {(!prod.inStock || prod.stockQuantity <= 0) && (
                            <BackInStockNotifyBox product={prod} compact />
                          )}
                        </div>
                      )}

                      {/* Package Selector (BELOW custom quantity tiered pricing) */}
                      {showFixedPackages && currentPkg && (
                        <div className="mt-3">
                          <label className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                            انتخاب بسته‌بندی / وزن:
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            {prod.packagingOptions.map(pkg => {
                              const isSelected = currentPkg.id === pkg.id;
                              const pPricing = computePkgPricing(pkg);
                              const isPkgOut = Boolean(pkg.isOutOfStock);
                              return (
                                <button
                                  key={pkg.id}
                                  type="button"
                                  onClick={() => handleSelectPackage(prod.id, pkg.id)}
                                  className={`p-2 rounded-xl text-right border text-[11px] transition-all flex flex-col justify-between ${
                                    isPkgOut
                                      ? isSelected
                                        ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-200 opacity-90'
                                        : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900 text-stone-500 dark:text-stone-400 opacity-80'
                                      : isSelected
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600 text-emerald-900 dark:text-emerald-200 font-bold'
                                      : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-1 w-full">
                                    <span className="leading-tight text-[10.5px]">
                                      {pkg.title || pkg.weightOrVolume}
                                    </span>
                                    {isPkgOut ? (
                                      <span className="text-[8.5px] bg-rose-600 text-white px-1.5 py-0.5 rounded-md font-bold shrink-0">
                                        ناموجود
                                      </span>
                                    ) : pPricing.discPct > 0 ? (
                                      <span className="text-[9px] bg-amber-400 text-stone-950 px-1.5 py-0.2 rounded-md font-bold font-mono shrink-0">
                                        {pPricing.discPct.toLocaleString('fa-IR')}٪
                                      </span>
                                    ) : pkg.badge ? (
                                      <span className="text-[8px] bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200 px-1 py-0.2 rounded font-normal shrink-0">
                                        {pkg.badge}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-1 flex items-center justify-between gap-1 flex-wrap">
                                    <span
                                      className={`text-[10px] font-mono font-bold ${
                                        isPkgOut
                                          ? 'line-through text-rose-600 dark:text-rose-400'
                                          : 'text-emerald-800 dark:text-emerald-300'
                                      }`}
                                    >
                                      {pkg.priceToman.toLocaleString('fa-IR')} ت
                                    </span>
                                    {!isPkgOut && pPricing.refOrig > pkg.priceToman && (
                                      <span className="text-[9px] font-mono line-through text-stone-400">
                                        {pPricing.refOrig.toLocaleString('fa-IR')}
                                      </span>
                                    )}
                                  </div>
                                  {pPricing.unitPriceActual > 0 && (
                                    <div className="text-[8.5px] text-stone-400 font-mono mt-0.5">
                                      فی {baseUnitLabel}: {pPricing.unitPriceActual.toLocaleString('fa-IR')} ت
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      </div>
                    </div>

                    {!showFixedPackages && !showCustomUnitBox && (
                      <div className="m-4 mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2 text-[11px] flex-wrap">
                        <span className="text-stone-500">نرخ بسته‌بندی ثبت نشده (استعلام یا جزئیات)</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleCompareProduct(prod.id)}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                              compareProductIds.includes(prod.id)
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-800 dark:text-emerald-300'
                                : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-500'
                            }`}
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                            <span>{compareProductIds.includes(prod.id) ? 'در مقایسه' : 'مقایسه'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openProductDrawer(prod, false)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-800 text-white font-bold whitespace-nowrap"
                          >
                            مشاهده مشخصات
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Smart 60% Next-Weight Tier Profit Upgrade Prompt & Standard Footer (only when fixed packages are enabled) */}
                    {showFixedPackages && currentPkg && (() => {
                      const cardQty = cardQtyMap[prod.id] ?? 1;
                      const samePkgCartQty =
                        cart.find((it) => it.id === `${prod.id}-${currentPkg.id}`)?.quantity || 0;
                      const checkQty = Math.max(cardQty, samePkgCartQty);
                      const upgradeInfo =
                        prod.inStock && !currentPkg.isOutOfStock
                          ? getNextPackageUpgradeSuggestion(prod, currentPkg, checkQty)
                          : null;
                      const dismissKey = `${currentPkg.id}-${checkQty}`;
                      const showUpgradeBox =
                        Boolean(upgradeInfo) && dismissedCatalogUpgrade[prod.id] !== dismissKey;

                      return (
                        <div className="m-4 mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
                          {showUpgradeBox && upgradeInfo && (
                            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2 text-[11px] animate-fade-in">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-1">
                                  <span>💡</span>
                                  <span>پیشنهاد سود بیشتر ({upgradeInfo.reachPercent.toLocaleString('fa-IR')}٪ وزن بعدی!)</span>
                                </span>
                                {upgradeInfo.unitSavingPercent > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-700 text-white text-[9px] font-bold font-mono">
                                    {upgradeInfo.unitSavingPercent.toLocaleString('fa-IR')}٪ ارزان‌تر در هر {baseUnitLabel}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10.5px] text-amber-900 dark:text-amber-300 leading-relaxed">
                                درخواست شما به <strong>{upgradeInfo.requestedWeight.toLocaleString('fa-IR')} {baseUnitLabel}</strong> (معادل{' '}
                                <strong>{upgradeInfo.reachPercent.toLocaleString('fa-IR')}٪</strong> وزن بسته بزرگ‌تر{' '}
                                <strong>{upgradeInfo.nextPkg.weightOrVolume}</strong>) رسیده است. با انتخاب{' '}
                                <strong>
                                  {upgradeInfo.suggestedNextQty.toLocaleString('fa-IR')} × {upgradeInfo.nextPkg.title || upgradeInfo.nextPkg.weightOrVolume}
                                </strong>
                                {upgradeInfo.totalExtraProfitToman > 0
                                  ? `، تا ${upgradeInfo.totalExtraProfitToman.toLocaleString('fa-IR')} تومان سود بیشتری می‌برید!`
                                  : ' نرخ واحد به‌صرفه‌تری دریافت می‌کنید!'}
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectPackage(prod.id, upgradeInfo.nextPkg.id);
                                    if (samePkgCartQty > 0) {
                                      handleUpgradeCartItemPackage(
                                        `${prod.id}-${currentPkg.id}`,
                                        upgradeInfo.nextPkg,
                                        upgradeInfo.suggestedNextQty
                                      );
                                    } else {
                                      handleAddToCart(prod, upgradeInfo.nextPkg, upgradeInfo.suggestedNextQty);
                                    }
                                    setCardQtyMap((prev) => ({ ...prev, [prod.id]: 1 }));
                                  }}
                                  className="py-1.5 px-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[10.5px] font-bold shadow-xs transition-colors"
                                >
                                  ✓ انتخاب {upgradeInfo.nextPkg.weightOrVolume} (سود بیشتر)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDismissedCatalogUpgrade((prev) => ({ ...prev, [prod.id]: dismissKey }));
                                    if (cardQty > samePkgCartQty) {
                                      handleAddToCart(prod, currentPkg, cardQty);
                                      setCardQtyMap((prev) => ({ ...prev, [prod.id]: 1 }));
                                    }
                                  }}
                                  className="py-1.5 px-2.5 bg-white dark:bg-stone-800 hover:bg-stone-100 text-stone-700 dark:text-stone-200 border border-stone-300 dark:border-stone-700 rounded-xl text-[10.5px] font-bold transition-colors"
                                >
                                  ادامه با همین {checkQty.toLocaleString('fa-IR')} عدد {currentPkg.weightOrVolume}
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex items-end justify-between gap-2 flex-wrap pt-1">
                            <div className="space-y-0.5">
                              {activePricing.refOrig > currentPkg.priceToman && !currentPkg.isOutOfStock && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-lg bg-rose-600 text-white font-mono">
                                    {activePricing.discPct.toLocaleString('fa-IR')}٪
                                  </span>
                                  <span className="text-[11px] line-through text-stone-400 font-mono">
                                    {activePricing.refOrig.toLocaleString('fa-IR')}
                                  </span>
                                </div>
                              )}
                              <div className="text-sm font-extrabold text-stone-900 dark:text-stone-100 font-mono flex items-baseline gap-1">
                                <span>{(currentPkg.priceToman * cardQty).toLocaleString('fa-IR')}</span>
                                <span className="text-[10.5px] font-sans font-bold text-stone-500">تومان</span>
                                {cardQty > 1 && (
                                  <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-sans mr-1">
                                    ({cardQty.toLocaleString('fa-IR')} عدد)
                                  </span>
                                )}
                              </div>
                              {activePricing.unitPriceActual > 0 && (
                                <div className="text-[9.5px] text-stone-500 dark:text-stone-400 font-mono">
                                  هر {baseUnitLabel}: {activePricing.unitPriceActual.toLocaleString('fa-IR')} ت
                                  {activePricing.discAmt > 0 && !currentPkg.isOutOfStock
                                    ? ` · سود ${activePricing.discAmt.toLocaleString('fa-IR')} ت`
                                    : ''}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {/* Quantity Stepper on Card */}
                              {prod.inStock && !currentPkg.isOutOfStock && (
                                <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCardQtyMap((prev) => ({
                                        ...prev,
                                        [prod.id]: Math.max(1, (prev[prod.id] ?? 1) - 1),
                                      }))
                                    }
                                    className="w-6 h-6 rounded-lg bg-white dark:bg-stone-700 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center shadow-2xs"
                                    title="کاهش تعداد"
                                  >
                                    -
                                  </button>
                                  <span className="w-5 text-center font-mono text-[11px] font-bold">
                                    {cardQty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCardQtyMap((prev) => ({
                                        ...prev,
                                        [prod.id]: (prev[prod.id] ?? 1) + 1,
                                      }))
                                    }
                                    className="w-6 h-6 rounded-lg bg-white dark:bg-stone-700 text-emerald-700 dark:text-emerald-400 font-bold text-xs flex items-center justify-center shadow-2xs"
                                    title="افزایش تعداد"
                                  >
                                    +
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleCompareProduct(prod.id)}
                                className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                                  compareProductIds.includes(prod.id)
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-800 dark:text-emerald-300'
                                    : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-500'
                                }`}
                              >
                                <GitCompare className="w-3.5 h-3.5" />
                                <span>{compareProductIds.includes(prod.id) ? 'در مقایسه' : 'مقایسه'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openProductDrawer(prod, false)}
                                className="min-h-[38px] px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
                              >
                                مشخصات
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  handleAddToCart(prod, currentPkg, cardQty);
                                  setCardQtyMap((prev) => ({ ...prev, [prod.id]: 1 }));
                                }}
                                disabled={!prod.inStock || Boolean(currentPkg.isOutOfStock)}
                                className={`min-h-[38px] px-3.5 py-2 rounded-xl font-bold text-[11px] shadow-sm transition-all flex items-center gap-1 ${
                                  prod.inStock && !currentPkg.isOutOfStock
                                    ? 'bg-[#063b27] hover:bg-[#0a5437] text-[#f5e7b2] border border-[#d4af37]/40'
                                    : 'bg-stone-300 dark:bg-stone-800 text-stone-500 cursor-not-allowed'
                                }`}
                              >
                                <span>🛒</span>
                                <span>
                                  {!prod.inStock
                                    ? 'ناموجود'
                                    : currentPkg.isOutOfStock
                                    ? 'نرخ ناموجود'
                                    : selectedCartQty > 0
                                    ? 'افزودن بیشتر'
                                    : 'افزودن به سبد'}
                                </span>
                              </button>
                            </div>
                          </div>
                          {(!prod.inStock || prod.stockQuantity <= 0 || currentPkg.isOutOfStock) && (
                            <BackInStockNotifyBox product={prod} packageTitle={currentPkg.title} compact />
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            <CatalogComparisonSection
              ref={compareSectionRef}
              products={products}
              filteredProducts={filteredProducts}
              selectedIds={compareProductIds}
              onToggleProduct={toggleCompareProduct}
              onSelectPresetIds={(ids) => setCompareProductIds(ids.slice(0, 4))}
              onClearSelection={() => setCompareProductIds([])}
              onOpenProduct={(prod) => openProductDrawer(prod, false)}
              onAddToCart={handleAddToCart}
              getSelectedPackage={getSelectedPackage}
              showStockCount={showStockCount}
              storeName={activeStoreName}
              isMobilePreview={isMobilePreview}
              isOpen={isCompareDrawerOpen}
              onToggleOpen={setIsCompareDrawerOpen}
            />
          </>
        )}

        {/* ===================== LEGAL / TRUST ROUTES (#/about, #/contact, ...) ===================== */}
        {activeLegalPage && (
          <LegalTrustViews
            page={activeLegalPage}
            storeSettings={storeSettings}
            onBackToStore={() => navigateCustomerTab('catalog')}
            onNavigateLegal={(page) => openLegalView(page)}
            canAdminEdit={isAdminLiveEditActive}
            onAdminEditSection={(ctx) => setAdminEditTarget(ctx)}
          />
        )}

        {/* ===================== BLOG / KNOWLEDGE BASE (#/blog, #/blog/<slug>) ===================== */}
        {!activeLegalPage && activeBlogState.open && (
          <BlogSectionView
            articleSlug={activeBlogState.slug}
            products={products}
            storeSettings={storeSettings}
            onSelectArticle={(slug) => openBlogView(slug)}
            onSelectProduct={(prod) => {
              navigateCustomerTab('catalog');
              openProductDrawer(prod, false);
            }}
            onBackToStore={() => navigateCustomerTab('catalog')}
            canAdminEdit={isAdminLiveEditActive}
            onAdminEditSection={(ctx) => setAdminEditTarget(ctx)}
          />
        )}

        {/* Digikala-Style Comprehensive Storefront Footer (shown on Catalog, Legal & Blog views) */}
        {(mobileTab === 'catalog' || Boolean(activeLegalPage) || activeBlogState.open) && (
            <footer
              aria-label="اطلاعات، امکانات و تماس فروشگاه"
              className="mt-6 bg-white dark:bg-[#0b1f17] rounded-2xl border border-[#e2d7bc] dark:border-[#1c3d2f] border-t-2 border-t-[#d4af37]/75 shadow-sm overflow-hidden"
            >
              {/* Top Row: Brand Identity, Return-to-Top, and Direct Hotline */}
              <div className="p-4 sm:p-6 border-b border-[#e9e0ca] dark:border-[#183529] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={appLogoSrc}
                      alt={storeSettings.workshopName}
                      onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
                      className="w-11 h-11 rounded-xl object-cover border border-[#d4af37]/50 bg-[#04291b] shrink-0 shadow-xs"
                    />
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">
                        {storeSettings.workshopName}
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {storeSettings.appTagline || 'عرضه مستقیم کودهای ارگانیک، ورمیکمپوست، زئولیت معدنی و مشاوره تخصصی کشاورزی'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      label="ویرایش کل فوتر"
                      onEdit={() => setAdminEditTarget({ section: 'footer_full' })}
                    />
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 hover:bg-stone-100 dark:bg-stone-800/70 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>بازگشت به بالا</span>
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Support & Working Hours Metadata Strip */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/50 px-3.5 py-2.5 rounded-xl border border-stone-200/70 dark:border-stone-800">
                  <a
                    href={`tel:${(storeSettings.supportPhone || '').replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span className="font-semibold">تلفن پشتیبانی:</span>
                    <span dir="ltr" className="font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100">
                      {storeSettings.supportPhone}
                    </span>
                  </a>
                  <span className="hidden sm:inline text-stone-300 dark:text-stone-700">|</span>
                  <div className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>{storeSettings.workingHours || 'پاسخگویی و ارسال: شنبه تا پنج‌شنبه، ۸:۰۰ تا ۱۸:۰۰'}</span>
                  </div>
                  <span className="hidden sm:inline text-stone-300 dark:text-stone-700">|</span>
                  <div className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>عرضه مستقیم از انبار کارگاه (بدون واسطه)</span>
                  </div>
                </div>
              </div>

              {/* Trust & Capabilities Highlights Strip (Digikala Icons Bar) */}
              <div className="relative border-b border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-950/40">
                {isAdminLiveEditActive && (
                  <div className="px-4 sm:px-6 pt-3 flex justify-end">
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      label="ویرایش نوار مزایا"
                      onEdit={() => setAdminEditTarget({ section: 'footer_trust_strip' })}
                    />
                  </div>
                )}
                <div
                  className={`px-4 sm:px-6 py-4 grid ${
                    isMobilePreview ? 'grid-cols-2 gap-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3'
                  }`}
                >
                  {(storeSettings.footerTrustStripItems && storeSettings.footerTrustStripItems.length > 0
                    ? storeSettings.footerTrustStripItems
                    : DEFAULT_FOOTER_TRUST_STRIP
                  ).map((item, idx) => {
                    const isAdvisor = item.id === 'advisor' || idx === 1;
                    const iconConfigs = [
                      { Icon: Truck, boxCls: 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400' },
                      { Icon: Headphones, boxCls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400' },
                      { Icon: ShieldCheck, boxCls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400' },
                      { Icon: Award, boxCls: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-400' },
                      { Icon: PackageCheck, boxCls: 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400' },
                    ];
                    const cfg = iconConfigs[idx % iconConfigs.length];
                    const IconComp = cfg.Icon;
                    const cardClass = `flex flex-col items-center text-center gap-1.5 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/70 dark:border-stone-800 ${
                      isAdvisor ? 'hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors cursor-pointer' : ''
                    } ${idx === 4 ? (isMobilePreview ? 'col-span-2' : 'col-span-2 sm:col-span-1') : ''}`;

                    const inner = (
                      <>
                        <div className={`w-10 h-10 rounded-xl ${cfg.boxCls} flex items-center justify-center`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div className="text-[11.5px] font-bold text-stone-800 dark:text-stone-100">
                          {item.title}
                        </div>
                        <div
                          className={`text-[10px] leading-relaxed ${
                            isAdvisor
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : 'text-stone-500 dark:text-stone-400'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      </>
                    );

                    return isAdvisor ? (
                      <button
                        key={item.id || idx}
                        type="button"
                        onClick={() => openFaqAndAskSection(true)}
                        className={cardClass}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div key={item.id || idx} className={cardClass}>
                        {inner}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Main 4-Column Storefront Directory, Contact & Trust Seal */}
              <div
                className={`p-4 sm:p-6 border-b border-stone-200 dark:border-stone-800 grid ${
                  isMobilePreview ? 'grid-cols-1 gap-6' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6'
                }`}
              >
                {/* Col 1: Direct Contact & Workshop Address */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      {storeSettings.footerContactHeading?.trim() || 'ارتباط مستقیم و نشانی کارگاه'}
                    </h3>
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      label="ویرایش تماس"
                      onEdit={() => setAdminEditTarget({ section: 'footer_contact' })}
                    />
                  </div>
                  <div className="space-y-2.5 text-[11.5px] text-stone-600 dark:text-stone-300">
                    {(() => {
                      const supportDigits = normalizeDigits(storeSettings.supportPhone || '').replace(/[^\d]/g, '');
                      const agroDigits = normalizeDigits(storeSettings.agronomistPhone || '').replace(/[^\d]/g, '');
                      const samePhone = Boolean(supportDigits && agroDigits && supportDigits === agroDigits);
                      const seenFooterPhones = new Set<string>();
                      if (supportDigits) seenFooterPhones.add(supportDigits);
                      if (agroDigits) seenFooterPhones.add(agroDigits);
                      const dedupConsultants = activeWorkshopConsultants.filter((cons) => {
                        const d = normalizeDigits(cons.phone || '').replace(/[^\d]/g, '');
                        if (d && seenFooterPhones.has(d)) return false;
                        if (d) seenFooterPhones.add(d);
                        return true;
                      });
                      return (
                        <>
                          <div className="flex items-start gap-2">
                            <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                            <div>
                              <div className="text-[10.5px] text-stone-500 dark:text-stone-400">
                                {samePhone
                                  ? `واحد فروش، پشتیبانی و مشاوره تخصصی (${storeSettings.salesAdvisorName || storeSettings.agronomistName || 'مهندس اصغری'}):`
                                  : `واحد فروش و پشتیبانی (مشاور: ${storeSettings.salesAdvisorName || 'مهندس اصغری'}):`}
                              </div>
                              <a
                                href={`tel:${(storeSettings.supportPhone || '').replace(/[^0-9+]/g, '')}`}
                                dir="ltr"
                                className="font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100 hover:text-emerald-700 dark:hover:text-emerald-400"
                              >
                                {storeSettings.supportPhone}
                              </a>
                            </div>
                          </div>

                          {!samePhone && storeSettings.agronomistPhone && (
                            <div className="flex items-start gap-2">
                              <Headphones className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-[10.5px] text-stone-500 dark:text-stone-400">
                                  {storeSettings.agronomistName || `کارشناس ارشد ${activeStoreName}`} ({storeSettings.agronomistTitle || 'کارشناس ارشد'}):
                                </div>
                                <a
                                  href={`tel:${(storeSettings.agronomistPhone || '').replace(/[^0-9+]/g, '')}`}
                                  dir="ltr"
                                  className="font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100 hover:text-emerald-700 dark:hover:text-emerald-400"
                                >
                                  {storeSettings.agronomistPhone}
                                </a>
                              </div>
                            </div>
                          )}

                          {dedupConsultants.map((cons) => (
                            <div key={cons.id} className="flex items-start gap-2">
                              <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-[10.5px] text-stone-500 dark:text-stone-400">
                                  {cons.name} ({cons.roleTitle || 'مشاور کارگاه'}):
                                </div>
                                <a
                                  href={`tel:${normalizeDigits(cons.phone).replace(/[^\d+]/g, '')}`}
                                  dir="ltr"
                                  className="font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100 hover:text-emerald-700 dark:hover:text-emerald-400"
                                >
                                  {cons.phone}
                                </a>
                              </div>
                            </div>
                          ))}
                        </>
                      );
                    })()}

                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                      <div className="leading-relaxed">
                        <span className="font-semibold text-stone-800 dark:text-stone-200">نشانی کارگاه: </span>
                        {storeSettings.managerAddress ||
                          storeSettings.workshopAddress ||
                          'خراسان رضوی، شهرستان گلبهار — شهرک صنعتی، واحد تولید و فرآوری ورمیکمپوست'}
                      </div>
                    </div>

                    {storeSettings.managerEmail && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <a
                          href={`mailto:${storeSettings.managerEmail}`}
                          dir="ltr"
                          className="font-mono text-[11px] hover:text-emerald-700 dark:hover:text-emerald-400 break-all"
                        >
                          {storeSettings.managerEmail}
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Col 2: Customer Services & Order Flow (Top) + Website Features & Smart Tools (Below) */}
                <div className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                      <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                        {storeSettings.footerServicesHeading?.trim() || 'خدمات مشتریان و خرید'}
                      </h3>
                      <AdminSectionEditButton
                        visible={isAdminLiveEditActive}
                        label="ویرایش لینک‌ها"
                        onEdit={() => setAdminEditTarget({ section: 'footer_links' })}
                      />
                    </div>
                    <ul className="space-y-2 text-[11.5px]">
                      <li>
                        <a
                          href="#/cart"
                          onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('cart'))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>
                            سبد خرید یکپارچه{' '}
                            {cartTotals.totalItemsCount > 0 ? `(${cartTotals.totalItemsCount} قلم)` : ''}
                          </span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#/orders"
                          onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('orders'))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>پیگیری سفارشات و مشاهده پیش‌فاکتور</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#/profile"
                          onClick={(e) =>
                            handleSpaLinkClick(e, () => {
                              if (currentUser) {
                                navigateCustomerTab('profile');
                              } else {
                                openAuthModal('login');
                              }
                            })
                          }
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>{currentUser ? 'پروفایل کاربری و نشانی ثبت‌شده' : 'ورود / عضویت و ثبت نشانی'}</span>
                        </a>
                      </li>
                      <li className="pt-1 text-[10.5px] text-stone-500 dark:text-stone-400 leading-relaxed bg-stone-50 dark:bg-stone-800/40 p-2.5 rounded-lg border border-stone-100 dark:border-stone-800">
                        <span className="font-bold text-stone-700 dark:text-stone-300 block mb-0.5">
                          شرایط ارسال و تسویه:
                        </span>
                        {storeSettings.paymentTermsNotice ||
                          'تسویه پیش‌فاکتور پیش از بارگیری؛ ارسال با باربری مجاز یا تحویل مستقیم درب کارگاه.'}
                      </li>
                    </ul>
                  </div>

                  {/* Website Features & Smart Tools (Placed Below Customer Services) */}
                  <div className="space-y-3 pt-1">
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                      {storeSettings.footerToolsHeading?.trim() || 'امکانات هوشمند فروشگاه'}
                    </h3>
                    <ul className="space-y-2 text-[11.5px]">
                      <li>
                        <a
                          href="#/products"
                          onClick={(e) =>
                            handleSpaLinkClick(e, () => {
                              setSelectedCategory('all');
                              navigateCustomerTab('catalog');
                            })
                          }
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>کاتالوگ محصولات و نرخ روز کارگاه</span>
                        </a>
                      </li>
                      {calculatorEnabled && (
                        <li>
                          <a
                            href="#/calculator"
                            onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('calculator'))}
                            className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                          >
                            <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                            <span>محاسبه‌گر تخصصی دوز مصرف کود</span>
                          </a>
                        </li>
                      )}
                      <li>
                        <a
                          href="#/tips"
                          onClick={(e) => handleSpaLinkClick(e, () => openFaqAndAskSection(true))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>سوالات پرتکرار و ثبت پرسش از {activeStoreName}</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#/tips"
                          onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('tips'))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>نکات طلایی، سمپاشی و معرفی صوتی</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#/weather"
                          onClick={(e) => handleSpaLinkClick(e, () => navigateCustomerTab('weather'))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>هواشناسی کشاورزی و هشدار یخبندان</span>
                        </a>
                      </li>
                      <li>
                        <a
                          href="#/blog"
                          onClick={(e) => handleSpaLinkClick(e, () => openBlogView(null))}
                          className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5 text-stone-400" />
                          <span>دانشنامه علمی (چالکود، خاک شور و ورمی‌تی)</span>
                        </a>
                      </li>
                    </ul>
                  </div>

                  {/* Legal & Trust Directory Links */}
                  <div className="space-y-2.5 pt-1">
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                      {storeSettings.footerLegalHeading?.trim() || 'اعتماد، راهنمای خرید و قوانین'}
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {(
                        [
                          { key: 'about', label: 'درباره کارگاه' },
                          { key: 'contact', label: 'تماس و نقشه' },
                          { key: 'shipping', label: 'شرایط ارسال' },
                          { key: 'returns', label: 'ضمانت و مرجوعی' },
                          { key: 'terms', label: 'قوانین' },
                          { key: 'privacy', label: 'حریم خصوصی' },
                        ] as { key: LegalPageKey; label: string }[]
                      ).map((item) => (
                        <a
                          key={item.key}
                          href={`#/${item.key}`}
                          onClick={(e) => handleSpaLinkClick(e, () => openLegalView(item.key))}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-stone-700 dark:text-stone-300 hover:text-emerald-800 dark:hover:text-emerald-300 font-semibold transition-colors"
                        >
                          {item.label}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Col 3: Social Networks Card */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      {storeSettings.footerSocialHeading?.trim() || 'شبکه‌های اجتماعی و ارتباط آنلاین'}
                    </h3>
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      label="ویرایش کارت"
                      onEdit={() => setAdminEditTarget({ section: 'footer_social_card' })}
                    />
                  </div>
                  {(() => {
                    const resolvedBotUser = (
                      liveBotUsername ||
                      storeSettings.telegramBotUsername ||
                      'rostarbot'
                    )
                      .replace(/^@+/, '')
                      .trim();
                    const tgBotUrl = `https://t.me/${resolvedBotUser}`;
                    const igHandle = (storeSettings.instagramUsername || 'rostar.store').replace(/^@+/, '').trim();
                    const igUrl =
                      sanitizeSafeHttpUrl(storeSettings.instagramUrl) ||
                      `https://www.instagram.com/${encodeURIComponent(igHandle)}/`;
                    const advisorDial =
                      normalizeDigits(storeSettings.agronomistPhone || storeSettings.supportPhone).replace(/[^\d+]/g, '') ||
                      '09151182490';
                    const rawAndroidUrl =
                      storeSettings.androidAppDownloadUrl !== undefined
                        ? storeSettings.androidAppDownloadUrl
                        : 'https://958qdeqf.qwenwork.page/';
                    const androidAppUrl = sanitizeSafeHttpUrl(rawAndroidUrl);
                    const androidAppLabel =
                      storeSettings.androidAppButtonLabel?.trim() || 'دانلود اپلیکیشن اندروید';
                    return (
                      <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-stone-900 to-teal-950 text-white p-4 border border-emerald-700/50 shadow-[0_18px_36px_-14px_rgba(6,78,59,0.55)] space-y-3 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <div className="w-12 h-12 rounded-2xl bg-white border border-emerald-400/60 p-0.5 shadow-md overflow-hidden">
                            <img
                              src={appLogoSrc}
                              alt={storeSettings.workshopName}
                              onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
                              className="w-full h-full object-cover rounded-xl"
                            />
                          </div>
                          <div className="text-xs font-extrabold text-white">
                            {storeSettings.workshopName}
                          </div>
                          <div className="text-[10px] text-emerald-200/90">
                            {storeSettings.footerSocialCardSubtitle?.trim() ||
                              'بیش از ۱۵ سال تجربه · ورمی‌کمپوست و کود آلی · ارسال سراسری'}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setMobileTab('catalog');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-l from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>فروشگاه اینترنتی محصولات</span>
                          </button>

                          <a
                            href={tgBotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-l from-sky-700 to-sky-600 hover:from-sky-600 hover:to-sky-500 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>ربات هوشمند تلگرام (@{resolvedBotUser})</span>
                          </a>

                          <a
                            href={igUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-l from-rose-600 via-fuchsia-600 to-amber-500 hover:brightness-110 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>پیج اینستاگرام (@{igHandle})</span>
                          </a>

                          {androidAppUrl && (
                            <a
                              href={androidAppUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-l from-lime-600 via-emerald-600 to-teal-600 hover:brightness-110 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition-all border border-lime-400/40"
                            >
                              <Smartphone className="w-3.5 h-3.5 shrink-0" />
                              <span>{androidAppLabel}</span>
                              <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                            </a>
                          )}

                          <a
                            href={`tel:${advisorDial}`}
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-amber-200 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>تماس با مشاور کارگاه</span>
                          </a>
                        </div>

                        <div className="pt-2 border-t border-white/10 text-[9.5px] text-emerald-200/75">
                          {storeSettings.footerCopyrightText?.trim() ||
                            (isWorkshopQualityVisible(storeSettings)
                              ? `© ${activeStoreName} — تضمین کیفیت 2011-2026`
                              : `© ${activeStoreName} — 2011-2026`)}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Col 4: Official Seal Badge & Instant App Install */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100 dark:border-stone-800">
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      {storeSettings.footerBadgeHeading?.trim() || 'نشان اعتبار و نصب اپلیکیشن'}
                    </h3>
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      label="ویرایش نشان"
                      onEdit={() => setAdminEditTarget({ section: 'footer_badges' })}
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 flex flex-col items-center gap-3 text-center">
                    {(storeSettings.trustBadgeMode || 'app_logo') === 'invoice_seal' ? (
                      <StoreSealBadge settings={storeSettings} appLogoSrc={appLogoSrc} size="sm" />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="w-20 h-20 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-1.5 shadow-xs flex items-center justify-center overflow-hidden">
                          <img
                            src={
                              (storeSettings.trustBadgeMode || 'app_logo') === 'custom_image' &&
                              storeSettings.trustBadgeImageDataUrl
                                ? resolveAssetOrApiUrl(storeSettings.trustBadgeImageDataUrl, 'pwa-512x512.png')
                                : appLogoSrc
                            }
                            alt={storeSettings.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه'}
                            onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
                            className="w-full h-full object-contain rounded-xl"
                          />
                        </div>
                        <span className="text-[10.5px] font-bold text-stone-700 dark:text-stone-300">
                          {storeSettings.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه'}
                        </span>
                      </div>
                    )}
                    <div className="w-full pt-2 border-t border-stone-200/80 dark:border-stone-700 space-y-2">
                      <div
                        dir="ltr"
                        className="text-[10.5px] font-mono text-stone-700 dark:text-stone-200 break-all whitespace-normal leading-relaxed select-all text-left bg-white/80 dark:bg-stone-900/80 p-2.5 rounded-lg border border-stone-200/70 dark:border-stone-700"
                      >
                        {executedPageUrl}
                      </div>
                      {onOpenInstallModal && (
                        <button
                          type="button"
                          onClick={onOpenInstallModal}
                          className="w-full py-2 px-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>نصب فوری اپلیکیشن موبایل</span>
                        </button>
                      )}
                      <div className="pt-1 flex justify-center">
                        <EnamadBadge
                          enamadId={storeSettings.enamadId}
                          enamadLinkUrl={storeSettings.enamadLinkUrl}
                          enamadShowCode={storeSettings.enamadShowCode}
                          enamadDisplayCode={storeSettings.enamadDisplayCode}
                          enamadEmbedHtml={storeSettings.enamadEmbedHtml}
                          showWorkshopQualityAssurance={storeSettings.showWorkshopQualityAssurance}
                          isiriBadgeEnabled={storeSettings.isiriBadgeEnabled}
                          compact
                        />
                      </div>
                      <NewsletterFooterForm title={storeSettings.footerNewsletterTitle} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom About Workshop & Legal Copyright Strip */}
              <div className="px-4 sm:px-6 py-4 bg-stone-50/80 dark:bg-stone-950/60 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                    <strong className="text-stone-800 dark:text-stone-200">{activeStoreName}:</strong>{' '}
                    {storeSettings.footerAboutText?.trim() ||
                      storeSettings.managerBioNote ||
                      (isIsiriStandardVisible(storeSettings) ? storeSettings.invoiceFooterNote : '') ||
                      `مرجع تخصصی تولید و عرضه مستقیم انواع ورمیکمپوست خالص، زئولیت معدنی، کود مایع ورمی‌تی و بستر کشت استاندارد با پشتیبانی فنی ${activeStoreName} و ارسال تضمینی به سراسر ایران.`}
                  </p>
                  <AdminSectionEditButton
                    visible={isAdminLiveEditActive}
                    label="ویرایش کپی‌رایت"
                    onEdit={() => setAdminEditTarget({ section: 'footer_copyright' })}
                  />
                </div>
                <div className="pt-2.5 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>
                    {storeSettings.footerBottomCopyrightText?.trim() || (
                      <>
                        تمامی حقوق مادی و معنوی این فروشگاه متعلق به{' '}
                        <strong className="text-stone-700 dark:text-stone-300">{activeStoreName}</strong> است.
                      </>
                    )}
                  </span>
                  <div className="flex items-center gap-3 font-mono tabular-nums" dir="ltr">
                    <span className="font-bold text-stone-700 dark:text-stone-300">© 2011-2026</span>
                    <span className="text-stone-300 dark:text-stone-700">|</span>
                    <span dir="rtl">{deviceClock.weekdayDateStr}</span>
                  </div>
                </div>
              </div>
            </footer>
        )}

        {/* ===================== TAB 2: ADVANCED FERTILIZER CALCULATOR ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'calculator' && (
          <div className={isMobilePreview ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'}>
            
            {/* Header Card */}
            <div className={`${isMobilePreview ? '' : 'lg:col-span-5'} bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 shadow-sm`}>
              <div className="flex items-start justify-between gap-2 mb-2 text-emerald-800 dark:text-emerald-400">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🧮</span>
                  <div>
                    <h2 className="text-xs font-bold">
                      {storeSettings.calculatorSectionTitle?.trim() ||
                        'محاسبه‌گر تخصصی فرمول دوز و طریقه مصرف (متصل به انبار)'}
                    </h2>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400">
                      {storeSettings.calculatorSectionSubtitle?.trim() ||
                        `پیشنهاد علمی ${activeStoreName} هماهنگ با موجودی لحظه‌ای فروشگاه`}
                    </p>
                  </div>
                </div>
                <AdminSectionEditButton
                  visible={isAdminLiveEditActive}
                  label="ویرایش محاسبه‌گر"
                  onEdit={() => setAdminEditTarget({ section: 'calculator_section' })}
                />
              </div>

              {/* Plant Category Filter Tabs */}
              <div className="flex gap-1 overflow-x-auto pb-1 mt-3 text-[10px] font-semibold">
                {[
                  { id: 'all', label: 'همه رسته‌ها' },
                  { id: 'orchard', label: 'باغات و میوه' },
                  { id: 'houseplants', label: 'گیاهان آپارتمانی' },
                  { id: 'greenhouse', label: 'گلخانه‌ها و صیفی' },
                  { id: 'farming', label: 'زراعت و زعفران' },
                ].map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setCalcPlantCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                      calcPlantCategory === cat.id
                        ? 'bg-emerald-800 text-white font-bold'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Search input for any plant */}
              <div className="relative mt-2.5">
                <input
                  type="text"
                  value={calcSearchQuery}
                  onChange={(e) => setCalcSearchQuery(e.target.value)}
                  placeholder="جستجوی نام هر گیاه، درخت یا گل (مثال: زاموفیلیا، پسته، زعفران، سانسوریا...)"
                  className="w-full pl-8 pr-8 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
                <span className="absolute right-2.5 top-2.5 text-stone-400 text-xs">🔍</span>
                {calcSearchQuery && (
                  <button
                    onClick={() => setCalcSearchQuery('')}
                    className="absolute left-2.5 top-2.5 text-stone-400 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Select plant dropdown */}
              <div className="mt-3">
                <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  انتخاب دقیق گیاه / درخت:
                </label>
                <select
                  value={currentPlant.id}
                  onChange={(e) => setSelectedPlantId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-900 dark:text-stone-100"
                >
                  {matchedPlants.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.categoryLabel})
                    </option>
                  ))}
                </select>
              </div>

              {/* Live Selected Tree / Plant Specifications Summary Box (Auto-updates immediately when plant changes) */}
              <div className="mt-3 rounded-xl p-3 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    🌱 مشخصات تخصصی: {currentPlant.name}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                    فصل بهینه: {currentPlant.scientificDose.bestMonthsFa}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-stone-700 dark:text-stone-300">
                  <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700">
                    واحد سنجش: {currentPlant.scientificDose.unitLabel}
                  </span>
                  {currentPlant.scientificDose.vermiKgPerUnit ? (
                    <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700">
                      دوز پایه ورمی: {currentPlant.scientificDose.vermiKgPerUnit} kg
                    </span>
                  ) : null}
                  {currentPlant.scientificDose.compostKgPerUnit ? (
                    <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700">
                      کمپوست: {currentPlant.scientificDose.compostKgPerUnit} kg
                    </span>
                  ) : null}
                  {currentPlant.scientificDose.zeoliteKgPerUnit ? (
                    <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700">
                      زئولیت: {currentPlant.scientificDose.zeoliteKgPerUnit} kg
                    </span>
                  ) : null}
                  {currentPlant.scientificDose.liquidTeaLiterPerUnit ? (
                    <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700">
                      ورمی‌تی: {currentPlant.scientificDose.liquidTeaLiterPerUnit} لیتر
                    </span>
                  ) : null}
                </div>
                <p className="text-[10.5px] text-emerald-950/90 dark:text-emerald-200/90 leading-relaxed">
                  {currentPlant.scientificDose.instructions}
                </p>
              </div>

              {/* Customer Field / Pot Profile Conditions (with Exact Tree Age for Orchards) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                {currentPlant.category === 'orchard' ? (
                  <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-stone-700 dark:text-stone-300">
                        سن دقیق درخت (سال):
                      </label>
                      <span className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400">
                        {dosageResult.ageStageLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={calcTreeAgeInput}
                        onChange={(e) => handleCalcTreeAgeChange(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        placeholder="0"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-mono font-bold text-center"
                      />
                      <span className="text-[10px] text-stone-500 shrink-0 font-semibold">سال</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { age: 0, label: '۰ کاشت' },
                        { age: 1, label: '۱ نهال' },
                        { age: 3, label: '۳ جوان' },
                        { age: 5, label: '۵ بالغ' },
                        { age: 10, label: '۱۰ بارده' },
                        { age: 20, label: '۲۰ کهنسال' },
                      ].map((preset) => (
                        <button
                          key={preset.age}
                          type="button"
                          onClick={() => setCalcTreeAgeInput(String(preset.age))}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-colors ${
                            calcTreeAgeYears === preset.age
                              ? 'bg-emerald-800 text-white border-emerald-800 font-bold'
                              : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      {currentPlant.category === 'houseplants' ? 'سایز گلدان / ریشه:' : 'شدت تغذیه و خاک:'}
                    </label>
                    <select
                      value={calcGrowthStage}
                      onChange={(e) => setCalcGrowthStage(e.target.value as any)}
                      className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px] font-semibold"
                    >
                      <option value="young">
                        {currentPlant.category === 'houseplants' ? 'گلدان کوچک / قلمه (دوز ملایم)' : 'کشت سبک / خاک حاصلخیز'}
                      </option>
                      <option value="mature">
                        {currentPlant.category === 'houseplants' ? 'گلدان متوسط استاندارد' : 'کشت استاندارد تجاری'}
                      </option>
                      <option value="veteran">
                        {currentPlant.category === 'houseplants' ? 'گلدان بزرگ / درختچه آپارتمانی' : 'خاک فقیر / برداشت سنگین'}
                      </option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                    بافت خاک / شوری آب:
                  </label>
                  <select
                    value={calcSoilCondition}
                    onChange={(e) => setCalcSoilCondition(e.target.value as any)}
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px] font-semibold"
                  >
                    <option value="normal">معمولی / شیرین و لومی</option>
                    <option value="saline_heavy">آب یا خاک شور / رسی سنگین</option>
                  </select>
                </div>
              </div>

              {/* Formulation Strategy Selector (Smart Inventory + Combo + Pure Vermi / Houseplant) */}
              <div className="mt-3">
                <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  نوع پیشنهاد فرمولاسیون کودی:
                </label>
                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setCalcStrategy('smart_auto')}
                    className={`p-2 rounded-xl text-right border transition-all ${
                      calcStrategy === 'smart_auto'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <div>✨ هوشمند انبار</div>
                    <div className="text-[9px] text-stone-500 mt-0.5">متناسب با موجودی</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCalcStrategy('combo')}
                    className={`p-2 rounded-xl text-right border transition-all ${
                      calcStrategy === 'combo'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <div>🌿 پکیج ترکیبی</div>
                    <div className="text-[9px] text-stone-500 mt-0.5">ورمی + کمپوست + زئولیت</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCalcStrategy(currentPlant.category === 'houseplants' ? 'trio_houseplant' : 'vermi_only')}
                    className={`p-2 rounded-xl text-right border transition-all ${
                      calcStrategy === 'vermi_only' || calcStrategy === 'trio_houseplant'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    <div>{currentPlant.category === 'houseplants' ? '🪴 پکیج گلدان' : '⭐ ورمی خالص'}</div>
                    <div className="text-[9px] text-stone-500 mt-0.5">
                      {currentPlant.category === 'houseplants' ? 'ورمی+قهوه+تی' : 'تک‌محصول درجه ۱'}
                    </div>
                  </button>
                </div>
              </div>

              {/* Unit quantity input (defaults cleanly to 0 when cleared!) */}
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                    مقدار / تعداد ({currentPlant.scientificDose.unitLabel}):
                  </label>
                  {calcUnitsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCalcUnitsInput('0')}
                      className="text-[10px] text-stone-400 hover:text-red-500 font-semibold"
                    >
                      صفر کردن (۰)
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={calcUnitsInput}
                    onChange={(e) => handleCalcUnitsChange(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-sm font-mono font-bold text-center focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                  <span className="text-xs text-stone-500 shrink-0 font-semibold">
                    {currentPlant.scientificDose.unitLabel}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[0, 5, 20, 50, 100, 500].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCalcUnitsInput(String(preset))}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors ${
                        calcUnitsCount === preset
                          ? 'bg-emerald-800 text-white border-emerald-800 font-bold'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      {preset.toLocaleString('fa-IR')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scientific & Stock-Aware Recommendation Result Card */}
            <div className={`${isMobilePreview ? '' : 'lg:col-span-7'} bg-gradient-to-br from-emerald-950 via-stone-900 to-emerald-900 text-white rounded-2xl p-4 sm:p-5 shadow-lg border border-emerald-700/50 space-y-3.5`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-lg bg-emerald-700/90 text-emerald-50">
                    فرمول اختصاصی برای {dosageResult.plantName}
                  </span>
                  {dosageResult.ageStageLabel && (
                    <span className="text-[10.5px] font-semibold text-amber-200">
                      · {dosageResult.ageStageLabel}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-emerald-300 font-mono">
                  زمان بهینه: {dosageResult.bestMonths}
                </span>
              </div>

              {/* Live Inventory Adaptation Notice if any item was out-of-stock and substituted */}
              {dosageResult.adaptationNotes.length > 0 && (
                <div className="bg-amber-500/15 border border-amber-400/40 rounded-xl p-2.5 text-[11px] text-amber-200 space-y-1">
                  <div className="font-bold flex items-center gap-1">
                    <span>🔄</span>
                    <span>بهینه‌سازی خودکار بر اساس موجودی انبار:</span>
                  </div>
                  {dosageResult.adaptationNotes.map((note, idx) => (
                    <p key={idx} className="leading-relaxed text-amber-100/90">• {note}</p>
                  ))}
                </div>
              )}

              {calcUnitsCount <= 0 ? (
                <div className="bg-white/10 rounded-xl p-4 text-center text-xs text-stone-200 border border-white/10">
                  مقدار فعلی <strong>۰ (صفر)</strong> است. تعداد یا متراژ مورد نظر خود را در کادر بالا وارد کنید تا فرمول دوز، بسته‌بندی متناسب با موجودی انبار و طریقه مصرف محاسبه شود.
                </div>
              ) : (
                <>
                  {/* Matched In-Stock Storefront Products & Packages */}
                  <div className="space-y-2">
                    {dosageResult.lines.map(line => (
                      <div
                        key={line.key}
                        className={`rounded-xl p-3 border text-xs ${
                          line.stockStatus === 'out'
                            ? 'bg-red-950/40 border-red-700/50'
                            : line.stockStatus === 'partial'
                            ? 'bg-amber-950/30 border-amber-600/50'
                            : 'bg-white/10 border-white/15'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-white flex items-center gap-1.5">
                              <span>{line.product.name}</span>
                              {line.formulaSharePercent > 0 && (
                                <span className="text-[9px] bg-emerald-700/80 text-emerald-100 px-1.5 py-0.5 rounded font-mono">
                                  سهم {line.formulaSharePercent}٪
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-emerald-200 mt-0.5">
                              بسته‌بندی پیشنهادی: <strong>{line.selectedPkg.title || line.selectedPkg.weightOrVolume}</strong> · دوز هر واحد: <strong className="font-mono">{line.perUnitDoseLabel}</strong>
                            </div>
                          </div>

                          <div className="text-left shrink-0">
                            <div className="text-sm font-extrabold font-mono text-amber-300">
                              {line.requiredUnits.toLocaleString('fa-IR')} عدد
                            </div>
                            {(() => {
                              const packedTotal = Math.round(line.requiredUnits * line.pkgSize * 100) / 100;
                              const isRoundedUp = packedTotal > line.totalAmount + 0.01;
                              return (
                                <>
                                  <div className="text-[9.5px] text-emerald-100 font-mono">
                                    بسته‌بندی کل: {packedTotal.toLocaleString('fa-IR')} {line.amountUnitLabel}
                                  </div>
                                  {isRoundedUp && (
                                    <div className="text-[8.5px] text-stone-300 font-mono">
                                      (نیاز دقیق: {line.totalAmount.toLocaleString('fa-IR')} {line.amountUnitLabel})
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>

                        <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[10px]">
                          {line.stockStatus === 'ok' ? (
                            <span className="text-emerald-300 font-semibold">
                              ✓ موجود در انبار{showStockCount ? ` (${line.product.stockQuantity} ${line.product.stockUnit})` : ''}
                            </span>
                          ) : line.stockStatus === 'partial' ? (
                            <span className="text-amber-300 font-semibold">
                              ⚠️ موجودی فعلی: {line.orderableUnits} بسته قابل تحویل فوری
                            </span>
                          ) : (
                            <span className="text-red-300 font-semibold">
                              ✕ در انبار ناموجود است
                            </span>
                          )}

                          {line.orderableUnits > 0 && (
                            <span className="font-mono font-bold text-stone-100">
                              {line.linePriceToman.toLocaleString('fa-IR')} تومان
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Step-by-Step Professional Application Instructions ("طریقه مصرف تخصصی") */}
                  <div className="bg-black/25 rounded-xl p-3 border border-white/10 space-y-2 text-[11px] text-stone-200">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <span>📋</span>
                      <span>فرمول اجرا و طریقه مصرف حرفه‌ای ({dosageResult.plantName}):</span>
                    </div>
                    <div className="space-y-1.5 leading-relaxed">
                      {dosageResult.applicationSteps.map((step, i) => (
                        <p key={i} className="text-stone-100">{step}</p>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-white/10 text-[10px] text-emerald-200 leading-relaxed">
                      💡 <strong>توصیه تکمیلی {activeStoreName}:</strong> {dosageResult.instructions}
                    </div>
                  </div>

                  {/* Total Estimate & 1-Click Action */}
                  {dosageResult.totalPriceToman > 0 && (
                    <div className="flex items-center justify-between px-1 text-xs">
                      <span className="text-stone-300">برآورد هزینه اقلام موجود پکیج:</span>
                      <span className="font-mono font-extrabold text-amber-300 text-sm">
                        {dosageResult.totalPriceToman.toLocaleString('fa-IR')} تومان
                      </span>
                    </div>
                  )}

                  <button
                    onClick={handleAddCalculatedPackToCart}
                    disabled={dosageResult.allOutOfStock}
                    className={`w-full py-2.5 font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-1.5 ${
                      dosageResult.allOutOfStock
                        ? 'bg-stone-600 text-stone-300 cursor-not-allowed'
                        : 'bg-amber-400 hover:bg-amber-300 text-stone-950'
                    }`}
                  >
                    <span>🛒</span>
                    <span>
                      {dosageResult.allOutOfStock
                        ? 'اقلام فرمول فعلاً در انبار ناموجود است'
                        : 'افزودن پکیج متناسب با موجودی انبار به سبد خرید'}
                    </span>
                  </button>
                </>
              )}
            </div>

            <div className={isMobilePreview ? '' : 'lg:col-span-12'}>
              <FertilizerEfficiencyChart
                plant={currentPlant}
                soilCondition={calcSoilCondition}
                strategy={calcStrategy}
                growthStage={calcGrowthStage}
                treeAgeYears={calcTreeAgeYears}
                unitsCount={calcUnitsCount}
                storeName={activeStoreName}
                isMobilePreview={isMobilePreview}
              />
            </div>
          </div>
        )}

        {/* ===================== TAB 2.5: GOLDEN GARDENING & FARMING TIPS ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'tips' && (
          <div className="space-y-4 pb-6 animate-fade-in">
            {/* Hero Banner */}
            <div className="bg-gradient-to-br from-emerald-900 via-teal-900 to-stone-900 text-white rounded-2xl p-4 sm:p-5 shadow-md border border-emerald-700/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300 border-b border-amber-400/50 pb-0.5">
                  <span>✨</span>
                  <span>دانش‌نامه کاربردی مزرعه، باغ و آپارتمان</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] text-emerald-200 font-semibold">
                    مشاور تخصصی: {storeSettings.agronomistName}
                  </span>
                  <AdminSectionEditButton
                    visible={isAdminLiveEditActive}
                    variant="dark-surface"
                    label="ویرایش نکات طلایی"
                    onEdit={() => setAdminEditTarget({ section: 'tips_section' })}
                  />
                </div>
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-white leading-snug">
                {storeSettings.tipsSectionTitle?.trim() ||
                  `سوالات پرتکرار، ثبت پرسش و نکات طلایی باغبانی ${activeStoreName}`}
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-100/90 leading-relaxed">
                {storeSettings.tipsSectionSubtitle?.trim() ||
                  `مرجع سوالات پرتکرار باغبانی، امکان ثبت سوال مستقیم برای پاسخگویی مدیریت، تقویم چهارفصل تغذیه و ${goldenTips.length.toLocaleString('fa-IR')} تکنیک اثبات‌شده برای افزایش باردهی و اصلاح خاک.`}
              </p>
            </div>

            {/* Sticky Floating Navigation Dock (2 Main Sections) */}
            <div className="sticky top-[92px] sm:top-[100px] z-20">
              <div className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-md rounded-2xl p-1.5 border border-emerald-200/90 dark:border-emerald-800/80 shadow-lg shadow-emerald-950/10 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = tipsSectionFocus === 'faq_ask' ? 'all' : 'faq_ask';
                      setTipsSectionFocus(next);
                      setTimeout(() => {
                        faqSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 40);
                    }}
                    className={`flex items-center justify-center gap-2 px-2.5 py-2.5 rounded-xl text-right transition-all border ${
                      tipsSectionFocus === 'faq_ask'
                        ? 'bg-gradient-to-l from-emerald-800 to-teal-800 text-white border-emerald-700 shadow-sm'
                        : tipsSectionFocus === 'all'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-950 dark:text-emerald-100 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-amber-400 text-stone-950 flex items-center justify-center shrink-0 shadow-2xs">
                      <HelpCircle className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] sm:text-xs font-extrabold truncate">
                        سوالات پرتکرار و ثبت سوال
                      </div>
                      <div
                        className={`text-[9.5px] truncate ${
                          tipsSectionFocus === 'faq_ask'
                            ? 'text-emerald-100'
                            : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {unifiedFaqItems.length.toLocaleString('fa-IR')} پرسش تخصصی + ثبت پرسش جدید
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = tipsSectionFocus === 'golden_tips' ? 'all' : 'golden_tips';
                      setTipsSectionFocus(next);
                      setTimeout(() => {
                        goldenTipsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 40);
                    }}
                    className={`flex items-center justify-center gap-2 px-2.5 py-2.5 rounded-xl text-right transition-all border ${
                      tipsSectionFocus === 'golden_tips'
                        ? 'bg-gradient-to-l from-amber-600 to-emerald-800 text-white border-amber-500 shadow-sm'
                        : tipsSectionFocus === 'all'
                        ? 'bg-amber-50/80 dark:bg-amber-950/30 hover:bg-amber-100/80 text-stone-900 dark:text-amber-100 border-amber-200 dark:border-amber-800/70'
                        : 'bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 text-sm shadow-2xs">
                      🌿
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] sm:text-xs font-extrabold truncate">
                        نکات طلایی و تقویم فصلی
                      </div>
                      <div
                        className={`text-[9.5px] truncate ${
                          tipsSectionFocus === 'golden_tips'
                            ? 'text-amber-100'
                            : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {goldenTips.length.toLocaleString('fa-IR')} نکته باغبانی، سمپاشی و خاک
                      </div>
                    </div>
                  </button>
                </div>

                {tipsSectionFocus !== 'all' && (
                  <div className="flex items-center justify-between px-2 py-1 rounded-xl bg-stone-100/80 dark:bg-stone-800/70 text-[10px] text-stone-600 dark:text-stone-300">
                    <span>
                      نمای فعلی:{' '}
                      <strong className="text-emerald-800 dark:text-emerald-300">
                        {tipsSectionFocus === 'faq_ask'
                          ? 'بخش ۱ (سوالات پرتکرار و ثبت پرسش از مدیریت)'
                          : 'بخش ۲ (نکات طلایی باغبانی و تقویم فصلی)'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setTipsSectionFocus('all')}
                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                    >
                      نمایش همزمان هر دو بخش ⇅
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Section 1: Frequent Questions (FAQ) + Submit New Question to Admin */}
            {(tipsSectionFocus === 'all' || tipsSectionFocus === 'faq_ask') && (
            <div
              ref={faqSectionRef}
              className="scroll-mt-36 bg-white dark:bg-stone-900 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 shadow-sm overflow-hidden"
            >
              <div className="bg-gradient-to-l from-emerald-800 via-emerald-900 to-teal-950 text-white p-3.5 sm:p-4 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-400 text-stone-950 flex items-center justify-center shadow-sm shrink-0">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-2 flex-wrap">
                      <span>سوالات پرتکرار و ثبت پرسش از {activeStoreName}</span>
                    </h3>
                    <p className="text-[10.5px] text-emerald-100/85 truncate mt-0.5">
                      پاسخ سوالات متداول کشاورزی و ثبت پرسش جدید برای دریافت پاسخ رسمی مدیریت
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-emerald-100 tabular-nums shrink-0">
                  {unifiedFaqItems.length.toLocaleString('fa-IR')} پرسش پاسخ‌داده‌شده
                </span>
              </div>

              {/* Frequent Questions Filter, Search & Dropdown Selector */}
              <div className="p-3.5 sm:p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border-b border-emerald-200/80 dark:border-emerald-900/60 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                    <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>بانک سوالات پرتکرار و پاسخ‌های رسمی مدیریت</span>
                  </div>
                  <input
                    type="search"
                    value={faqSearchQuery}
                    onChange={(e) => setFaqSearchQuery(e.target.value)}
                    placeholder="جستجو در سوالات پرتکرار..."
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs w-full sm:w-56 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>

                {/* Category Filter + Dropdown Select */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      دسته‌بندی موضوعی:
                    </label>
                    <select
                      value={faqCategoryFilter}
                      onChange={(e) => setFaqCategoryFilter(e.target.value as ConsultantFaqCategory)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-stone-800 dark:text-stone-100 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {CONSULTANT_FAQ_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-8">
                    <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      انتخاب سوال از فهرست سوالات پرتکرار ({filteredFaqItems.length.toLocaleString('fa-IR')} مورد):
                    </label>
                    <select
                      value={selectedFaqItem?.id || ''}
                      onChange={(e) => setSelectedFaqId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-400 dark:border-emerald-700 text-xs font-bold text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      {filteredFaqItems.length === 0 ? (
                        <option value="">موردی یافت نشد</option>
                      ) : (
                        filteredFaqItems.map((faq) => (
                          <option key={faq.id} value={faq.id}>
                            [{faq.categoryLabel}] {faq.question}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {/* Selected FAQ Answer Card */}
                {selectedFaqItem && (
                  <div className="bg-white dark:bg-stone-900 rounded-2xl p-3.5 sm:p-4 border border-emerald-200 dark:border-emerald-800/80 shadow-xs space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="font-extrabold text-emerald-950 dark:text-emerald-200 leading-snug">
                        ❓ {selectedFaqItem.question}
                      </div>
                      <span className="text-[10.5px] font-bold text-stone-500 dark:text-stone-400 shrink-0">
                        {selectedFaqItem.categoryLabel}
                        {selectedFaqItem.isAdminAnswered && selectedFaqItem.answeredAt
                          ? ` · پاسخ ${selectedFaqItem.answeredAt}`
                          : ''}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 space-y-1.5">
                      <div className="text-[10.5px] font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          پاسخ رسمی {selectedFaqItem.answeredBy || storeSettings.agronomistName || activeStoreName}:
                        </span>
                      </div>
                      <p className="text-[11.5px] text-stone-700 dark:text-stone-200 leading-relaxed whitespace-pre-line">
                        {selectedFaqItem.advisorAnswer}
                      </p>
                      {selectedFaqItem.customerName && (
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 pt-1 border-t border-stone-200/70 dark:border-stone-700/70">
                          پرسش‌کننده: {selectedFaqItem.customerName}
                        </div>
                      )}
                    </div>

                    {(selectedFaqItem.dosageHighlight || selectedFaqItem.cautionNote) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                        {selectedFaqItem.dosageHighlight && (
                          <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                            <div className="font-bold text-emerald-900 dark:text-emerald-300 text-[10px] mb-0.5">
                              📏 دوز و روش استاندارد مصرف:
                            </div>
                            <div className="text-stone-800 dark:text-stone-200 font-semibold leading-relaxed">
                              {selectedFaqItem.dosageHighlight}
                            </div>
                          </div>
                        )}

                        {selectedFaqItem.cautionNote && (
                          <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                            <div className="font-bold text-amber-900 dark:text-amber-300 text-[10px] mb-0.5 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>توصیه و هشدار ایمنی کارشناس:</span>
                            </div>
                            <div className="text-stone-800 dark:text-stone-200 leading-relaxed">
                              {selectedFaqItem.cautionNote}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {(selectedFaqItem.recommendedProductId || selectedFaqItem.recommendedProductName) && (
                      <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                        {(() => {
                          const matchedProduct = products.find(
                            (p) => p.id === selectedFaqItem.recommendedProductId
                          );
                          return matchedProduct ? (
                            <button
                              type="button"
                              onClick={() => openProductDrawer(matchedProduct, false)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs transition-colors"
                            >
                              🛒 مشاهده محصول پیشنهادی: {matchedProduct.name}
                            </button>
                          ) : selectedFaqItem.recommendedProductName ? (
                            <span className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                              🌿 محصول پیشنهادی: {selectedFaqItem.recommendedProductName}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Compact list of recently answered community questions */}
                {unifiedFaqItems.some((item) => item.isAdminAnswered) && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-extrabold text-stone-700 dark:text-stone-300">
                      تازه‌ترین پرسش‌های مشتریان پاسخ‌داده‌شده توسط مدیریت:
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {unifiedFaqItems
                        .filter((item) => item.isAdminAnswered)
                        .slice(0, 6)
                        .map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedFaqId(item.id)}
                            className={`text-right p-2.5 rounded-xl border transition-colors text-xs ${
                              selectedFaqItem?.id === item.id
                                ? 'bg-emerald-100/70 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700'
                                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:border-emerald-300'
                            }`}
                          >
                            <div className="font-bold text-stone-900 dark:text-stone-100 line-clamp-1">
                              ❓ {item.question}
                            </div>
                            <div className="text-[10.5px] text-stone-600 dark:text-stone-400 line-clamp-2 mt-1 leading-relaxed">
                              ✓ {item.advisorAnswer}
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Customer New Question Submission Form */}
              <form
                onSubmit={handleSubmitCustomerQuestion}
                className="p-3.5 sm:p-4 bg-white dark:bg-stone-900 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                      <MessageSquarePlus className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-stone-900 dark:text-stone-100">
                        ثبت سوال جدید از کارشناس و مدیریت {activeStoreName}
                      </h4>
                      <p className="text-[10.5px] text-stone-500 dark:text-stone-400">
                        سوال شما مستقیم به پنل مدیریت ارسال شده و پس از پاسخ کارشناس در سوالات پرتکرار منتشر می‌شود
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      نام شما (اختیاری):
                    </label>
                    <input
                      type="text"
                      value={askCustomerName}
                      onChange={(e) => setAskCustomerName(e.target.value)}
                      placeholder="نام و نام خانوادگی"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      موضوع سوال:
                    </label>
                    <select
                      value={askCategory}
                      onChange={(e) =>
                        setAskCategory(e.target.value as Exclude<ConsultantFaqCategory, 'all'> | 'general')
                      }
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                    >
                      <option value="general">پرسش عمومی کشاورزی و باغبانی</option>
                      {CONSULTANT_FAQ_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                    متن سوال شما *:
                  </label>
                  <textarea
                    ref={questionInputRef}
                    required
                    rows={3}
                    value={askQuestionText}
                    onChange={(e) => setAskQuestionText(e.target.value)}
                    placeholder="نوع درخت، گیاه یا سوال خود درباره نحوه مصرف محصولات، آبیاری و اصلاح خاک را بنویسید..."
                    className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs leading-relaxed focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    پاسخ مدیر در بخش «سوالات پرتکرار» همین صفحه ثبت و نمایش داده می‌شود.
                  </span>
                  <button
                    type="submit"
                    disabled={isSubmittingQuestion || askQuestionText.trim().length < 4}
                    className="px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    {isSubmittingQuestion ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isSubmittingQuestion ? 'در حال ثبت سوال...' : 'ثبت و ارسال سوال برای مدیریت'}</span>
                  </button>
                </div>

                {questionSubmitNotice && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-bold ${
                      questionSubmitNotice.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {questionSubmitNotice.text}
                  </div>
                )}

                {localSubmittedQuestions.length > 0 && (
                  <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-1.5">
                    <div className="text-[10.5px] font-bold text-stone-600 dark:text-stone-400">
                      سوالات ثبت‌شده اخیر شما در انتظار پاسخ مدیریت:
                    </div>
                    {localSubmittedQuestions.slice(0, 3).map((q) => (
                      <div
                        key={q.id}
                        className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-semibold text-stone-800 dark:text-stone-200 line-clamp-1">
                          {q.question}
                        </span>
                        <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                          در انتظار پاسخ مدیر
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </form>
            </div>
            )}

            {/* Section 2: Seasonal Golden Calendar + Golden Tips Knowledge Base */}
            {(tipsSectionFocus === 'all' || tipsSectionFocus === 'golden_tips') && (
            <div ref={goldenTipsSectionRef} className="space-y-4 scroll-mt-36">
              {/* Sleek Section 2 Header */}
              <div className="bg-gradient-to-l from-amber-50 via-white to-emerald-50 dark:from-amber-950/30 dark:via-stone-900 dark:to-emerald-950/30 rounded-2xl p-3.5 sm:p-4 border border-amber-200/80 dark:border-amber-800/60 shadow-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center text-base shadow-xs shrink-0">
                    🌿
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                      نکات طلایی باغبانی، سمپاشی و تقویم فصلی تغذیه
                    </h3>
                    <p className="text-[10.5px] text-stone-500 dark:text-stone-400">
                      {goldenTips.length.toLocaleString('fa-IR')} تکنیک کاربردی به همراه راهنمای صوتی و ارتباط با دوز مصرف
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTipsSectionFocus('faq_ask');
                    setTimeout(() => {
                      faqSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 40);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-800/10 hover:bg-emerald-800/20 text-emerald-800 dark:text-emerald-300 text-[10.5px] font-bold border border-emerald-300/60 dark:border-emerald-800 transition-colors"
                >
                  ❓ رفتن به بخش سوالات پرتکرار و ثبت سوال
                </button>
              </div>

            {/* Seasonal Golden Calendar Strip */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5 px-1">
                <span>🗓️</span>
                <span>تقویم طلایی تغذیه در فصول مختلف سال</span>
              </h3>
              <div className={isMobilePreview ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'}>
                {SEASONAL_GOLDEN_CALENDAR.map((seasonCard) => (
                  <div
                    key={seasonCard.season}
                    className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-3 flex items-start gap-2.5"
                  >
                    <span className="text-xl shrink-0 mt-0.5">{seasonCard.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-950 dark:text-amber-200">
                          {seasonCard.season}
                        </span>
                        <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                          {seasonCard.months}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-stone-800 dark:text-stone-200 mt-1">
                        🎯 {seasonCard.focus}
                      </div>
                      <p className="text-[10.5px] text-stone-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                        {seasonCard.dosageNote}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Search & Category Filters */}
            <div className="space-y-2.5">
              <div className="relative">
                <input
                  type="text"
                  value={tipSearchQuery}
                  onChange={(e) => setTipSearchQuery(e.target.value)}
                  placeholder="جستجو در نکات طلایی (مثلاً: چالکود، زاموفیلیا، شوری، گلخانه...)"
                  className="w-full pl-8 pr-9 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
                <span className="absolute right-3 top-2.5 text-stone-400 text-xs">🔍</span>
                {tipSearchQuery && (
                  <button
                    onClick={() => setTipSearchQuery('')}
                    className="absolute left-3 top-2.5 text-stone-400 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px] font-semibold">
                {TIP_CATEGORIES.map((cat) => {
                  const catCount =
                    cat.id === 'all'
                      ? goldenTips.length
                      : goldenTips.filter((t) => t.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setTipCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1 ${
                        tipCategory === cat.id
                          ? 'bg-emerald-800 text-white font-bold shadow-sm'
                          : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 hover:bg-stone-50'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.label}</span>
                      <span
                        className={`text-[9.5px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                          tipCategory === cat.id
                            ? 'bg-emerald-950/60 text-amber-300'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {catCount.toLocaleString('fa-IR')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Golden Tips List */}
            <div className={isMobilePreview ? 'space-y-3' : 'grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start'}>
              {goldenTips.filter((tip) => {
                const matchCat = tipCategory === 'all' || tip.category === tipCategory;
                const q = tipSearchQuery.trim();
                const matchSearch =
                  !q ||
                  tip.title.includes(q) ||
                  tip.summary.includes(q) ||
                  tip.goldenTrick.includes(q) ||
                  tip.categoryLabel.includes(q);
                return matchCat && matchSearch;
              }).map((tip, tipIdx) => {
                const isExpanded = expandedTipId === tip.id;
                const matchedProd =
                  products.find((p) => p.id === tip.recommendedProductId) || products[0];
                const isTipPlaying = activeTipVoiceId === tip.id;
                const isTipLoading = tipVoiceLoadingId === tip.id;
                const hasPreGenTipVoice = Boolean(readyVoiceClips[buildTipVoiceClipId(tip.id)]);

                return (
                  <div
                    key={tip.id}
                    className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden transition-all"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedTipId(isExpanded ? null : tip.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedTipId(isExpanded ? null : tip.id);
                        }
                      }}
                      className="w-full p-4 text-right flex items-start justify-between gap-2.5 hover:bg-stone-50/70 dark:hover:bg-stone-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-lg shrink-0">
                          {tip.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-emerald-800 text-white">
                              #{(tipIdx + 1).toLocaleString('fa-IR')}
                            </span>
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                              ⭐ {tip.badge}
                            </span>
                            <span className="text-[10px] text-stone-400">
                              · {tip.categoryLabel}
                            </span>
                          </div>
                          <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 leading-snug">
                            {tip.title}
                          </h3>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                            {tip.summary}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleTipVoice(tip);
                          }}
                          disabled={isTipLoading}
                          title={hasPreGenTipVoice ? 'پخش فوری صوتی این نکته تخصصی' : 'گوش دادن به این نکته تخصصی'}
                          className={`px-2.5 py-1 rounded-xl border text-[10px] font-bold flex items-center gap-1 transition-all ${
                            isTipPlaying
                              ? 'bg-amber-400 border-amber-500 text-stone-950 animate-pulse'
                              : isTipLoading
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300 cursor-wait'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                          }`}
                        >
                          {isTipLoading ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>در حال آماده...</span>
                            </>
                          ) : isTipPlaying ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>توقف پخش</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>پخش صوتی</span>
                            </>
                          )}
                        </button>
                        <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">
                          {isExpanded ? '▲' : '▼'}
                        </span>
                      </div>
                    </div>

                    {loadedTipVoiceId === tip.id && (
                      <div className="mx-4 mb-2.5">
                        <UnifiedAudioTimeline
                          clipId={buildTipVoiceClipId(tip.id)}
                          src={tipPreparedUrlMap[tip.id] || null}
                          title={tip.title}
                          kind="tip"
                          compact
                          tone="amber"
                          isLoading={isTipLoading}
                          onRequestPlay={() => handleToggleTipVoice(tip)}
                        />
                      </div>
                    )}

                    {tipVoiceErrorMap[tip.id] && (
                      <div className="mx-4 mb-2 p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[10px] text-rose-700 dark:text-rose-300">
                        ⚠️ {tipVoiceErrorMap[tip.id]}
                      </div>
                    )}

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 border-t border-stone-100 dark:border-stone-800 space-y-3 text-xs animate-fade-in">
                        {/* Golden Trick Callout */}
                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 leading-relaxed">
                          <div className="font-bold text-[11px] text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1">
                            <span>💡</span>
                            <span>ترفند طلایی و فرمول اجرا:</span>
                          </div>
                          <p className="text-[11px] leading-relaxed">{tip.goldenTrick}</p>
                        </div>

                        {/* Execution Steps */}
                        <div className="space-y-1.5">
                          <div className="font-bold text-[11px] text-emerald-800 dark:text-emerald-400">
                            ✅ گام‌های عملی در باغ یا منزل:
                          </div>
                          <ul className="space-y-1.5 text-[11px] text-stone-700 dark:text-stone-300">
                            {tip.steps.map((step, i) => (
                              <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                                <span className="w-4 h-4 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                  {i + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Common Mistake Warning */}
                        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-[11px] text-rose-900 dark:text-rose-200 leading-relaxed">
                          <strong>⛔ اشتباه رایج که باید پرهیز کنید:</strong> {tip.commonMistake}
                        </div>

                        <div className="flex items-center justify-between text-[10.5px] text-stone-500 pt-1">
                          <span>🕒 بهترین زمان: <strong className="text-stone-800 dark:text-stone-200">{tip.bestSeason}</strong></span>
                        </div>

                        {/* Quick Action Links to Product or Calculator */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {matchedProd && (
                            <button
                              type="button"
                              onClick={() => openProductDrawer(matchedProd, false)}
                              className="py-2 px-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                            >
                              <span>🌿</span>
                              <span className="truncate">{tip.recommendedProductLabel}</span>
                            </button>
                          )}
                          {calculatorEnabled && (
                            <button
                              type="button"
                              onClick={() => setMobileTab('calculator')}
                              className="py-2 px-2.5 bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                            >
                              <span>🧮</span>
                              <span>محاسبه دوز دقیق</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {goldenTips.filter((tip) => {
                const matchCat = tipCategory === 'all' || tip.category === tipCategory;
                const q = tipSearchQuery.trim();
                const matchSearch =
                  !q ||
                  tip.title.includes(q) ||
                  tip.summary.includes(q) ||
                  tip.goldenTrick.includes(q) ||
                  tip.categoryLabel.includes(q);
                return matchCat && matchSearch;
              }).length === 0 && (
                <div className="bg-white dark:bg-stone-900 rounded-2xl p-6 text-center border border-stone-200 dark:border-stone-800 text-xs text-stone-500">
                  موردی با عبارت جستجو شده پیدا نشد. دسته‌بندی «همه نکات طلایی» را انتخاب کنید.
                </div>
              )}
            </div>
            </div>
            )}
          </div>
        )}

        {/* ===================== TAB 2B: INDEPENDENT AGRICULTURAL WEATHER ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'weather' && (
          <div className="space-y-4 pb-6 animate-fade-in">
            <div className="bg-gradient-to-l from-sky-900 via-emerald-950 to-stone-900 text-white rounded-2xl p-4 shadow-md border border-sky-700/40 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <span>🌤️</span>
                  <span>
                    {storeSettings.weatherSectionTitle?.trim() ||
                      'سامانه مستقل هواشناسی کشاورزی و گزارش صوتی به روز'}
                  </span>
                </h2>
                <p className="text-[11px] text-sky-100/90">
                  {storeSettings.weatherSectionSubtitle?.trim() ||
                    'وضعیت لحظه‌ای آب‌وهوا، دما و رطوبت خاک، سرعت باد و توصیه‌های دقیق باغبانی مطابق شهر انتخابی شما و ساعت دقیق دستگاه.'}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-mono text-xs text-amber-200 flex items-center gap-1.5">
                  <span>🕒</span>
                  <span>{deviceClock.timeWithSecStr}</span>
                  <span className="font-sans text-[10.5px] text-sky-100">· {deviceClock.weekdayDateStr}</span>
                </div>
                <AdminSectionEditButton
                  visible={isAdminLiveEditActive}
                  variant="dark-surface"
                  label="ویرایش هواشناسی و مختصات"
                  onEdit={() => setAdminEditTarget({ section: 'weather_section' })}
                />
              </div>
            </div>

            <AgriculturalWeatherWidget
              floating={false}
              hasBottomCartBar={cart.length > 0}
              isMobilePreview={isMobilePreview}
              storeName={activeStoreName}
              defaultProvince={customerWeatherProvince}
              defaultCity={customerWeatherCity}
              locationSourceNote={
                currentUser?.role === 'admin'
                  ? `بر اساس استان و شهر استقرار مدیریت (${customerWeatherProvince} - ${customerWeatherCity})`
                  : currentUser?.role === 'customer' && currentUser.city?.trim()
                  ? `بر اساس نشانی ثبت‌شده شما (${customerWeatherProvince} - ${customerWeatherCity})`
                  : undefined
              }
              onStopOtherAudio={stopActiveVoice}
              products={products}
              onAddToCart={(prod) => {
                const pkg = getSelectedPackage(prod);
                if (pkg && !pkg.isOutOfStock) {
                  handleAddToCart(prod, pkg, 1);
                } else {
                  openProductDrawer(prod, false);
                }
              }}
              onOpenProduct={(prod) => openProductDrawer(prod, false)}
            />
          </div>
        )}

        {/* ===================== TAB 3: CART & CHECKOUT ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'cart' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <span>🛒</span>
                <span>سبد خرید یکپارچه ({cart.length} ردیف / {cartTotals.totalItemsCount} بسته)</span>
              </h2>
              <div className="flex items-center gap-3 flex-wrap">
                <AdminSectionEditButton
                  visible={isAdminLiveEditActive}
                  label="ویرایش درگاه، کارت و ارسال"
                  onEdit={() => setAdminEditTarget({ section: 'cart_checkout_section' })}
                />
                <button
                  onClick={() => setMobileTab('catalog')}
                  className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  + افزودن کالای دیگر
                </button>
                {cart.length > 0 && (
                  <button
                    onClick={handleClearCustomerCart}
                    className="text-[11px] text-red-600 hover:underline"
                  >
                    خالی کردن سبد
                  </button>
                )}
              </div>
            </div>

            {cart.length > 0 && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200">
                ✓ تمامی محصولات انتخابی شما در همین سبد خرید جمع شده‌اند و به صورت <strong>یک سفارش واحد</strong> به تاریخ امروز ثبت می‌شوند.
              </div>
            )}

            {cart.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-8 text-center border border-stone-200 dark:border-stone-800">
                <span className="text-4xl block mb-2">🧺</span>
                <p className="text-xs font-bold text-stone-700 dark:text-stone-300">سبد خرید شما خالی است</p>
                <p className="text-[11px] text-stone-400 mt-1">محصولات مورد نیاز یا سهمیه محاسبه‌شده باغ را اضافه نمایید.</p>
                <button
                  onClick={() => setMobileTab('catalog')}
                  className="mt-4 px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold hover:bg-emerald-800"
                >
                  مشاهده کاتالوگ محصولات
                </button>
              </div>
            ) : (
              <div className={isMobilePreview ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'}>
                <div className={`${isMobilePreview ? '' : 'lg:col-span-7'} space-y-4`}>
                {/* Cart Items list with 60% Next-Weight Smart Upgrade Suggestion */}
                <div className="space-y-2.5">
                  {cart.map(item => {
                    const liveProd = products.find((p) => p.id === item.product.id) || item.product;
                    const unitLabel = liveProd.baseUnitLabel || (liveProd.category === 'liquid' ? 'لیتر' : 'کیلوگرم');
                    const cartUpgrade = getNextPackageUpgradeSuggestion(
                      liveProd,
                      item.selectedPackage,
                      item.quantity
                    );
                    const showCartUpgrade =
                      Boolean(cartUpgrade) && dismissedCartUpgrade[item.id] !== item.quantity;

                    return (
                      <div key={item.id} className="space-y-1.5">
                        <div className="bg-white dark:bg-stone-900 rounded-2xl p-3 border border-stone-200 dark:border-stone-800 shadow-sm flex items-center justify-between gap-2.5">
                          <CachedProductImage
                            product={item.product}
                            className="w-12 h-9 rounded-lg object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                              {item.product.name}
                            </h4>
                            <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                              بسته: {item.selectedPackage.title || item.selectedPackage.weightOrVolume} · فی: {item.unitPrice.toLocaleString('fa-IR')} ت
                            </div>
                            {item.selectedPackage.commodityTotalToman !== undefined && (
                              <div className="text-[9.5px] text-stone-500 dark:text-stone-400 tabular-nums mt-0.5">
                                خالص کالا: {item.selectedPackage.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {(item.selectedPackage.packagingTotalToman || 0).toLocaleString('fa-IR')} ت
                              </div>
                            )}
                            <div className="text-xs font-bold text-emerald-800 dark:text-emerald-400 font-mono mt-1">
                              {item.totalPrice.toLocaleString('fa-IR')} تومان
                            </div>
                          </div>

                          {/* Quantity control */}
                          <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
                            <button
                              onClick={() => handleUpdateCartQty(item.id, item.quantity - 1)}
                              className="w-6 h-6 rounded-lg bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-200 flex items-center justify-center text-xs font-bold shadow-xs"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-bold">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => handleUpdateCartQty(item.id, item.quantity + 1)}
                              className="w-6 h-6 rounded-lg bg-white dark:bg-stone-700 text-stone-800 dark:text-stone-200 flex items-center justify-center text-xs font-bold shadow-xs"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {showCartUpgrade && cartUpgrade && (
                          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2 text-[11px] animate-fade-in">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-extrabold text-amber-950 dark:text-amber-200">
                                💡 پیشنهاد سود بیشتر ({cartUpgrade.reachPercent.toLocaleString('fa-IR')}٪ وزن {cartUpgrade.nextPkg.weightOrVolume})
                              </span>
                              {cartUpgrade.unitSavingPercent > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[9.5px] font-bold font-mono">
                                  {cartUpgrade.unitSavingPercent.toLocaleString('fa-IR')}٪ سود در فی هر {unitLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-amber-900 dark:text-amber-300 leading-relaxed">
                              جمع درخواست فعلی شما <strong>{cartUpgrade.requestedWeight.toLocaleString('fa-IR')} {unitLabel}</strong> شده که از ۶۰٪ وزن بسته بزرگ‌تر{' '}
                              <strong>{cartUpgrade.nextPkg.weightOrVolume}</strong> عبور کرده است. می‌توانید{' '}
                              <strong>
                                {cartUpgrade.suggestedNextQty.toLocaleString('fa-IR')} × {cartUpgrade.nextPkg.title || cartUpgrade.nextPkg.weightOrVolume}
                              </strong>{' '}
                              را انتخاب کنید
                              {cartUpgrade.totalExtraProfitToman > 0
                                ? ` (${cartUpgrade.totalExtraProfitToman.toLocaleString('fa-IR')} تومان سود بیشتر)`
                                : ' '}
                              یا با همین تعداد قبلی ادامه دهید.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpgradeCartItemPackage(
                                    item.id,
                                    cartUpgrade.nextPkg,
                                    cartUpgrade.suggestedNextQty
                                  )
                                }
                                className="py-1.5 px-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[10.5px] font-bold shadow-xs"
                              >
                                ✓ تبدیل به {cartUpgrade.suggestedNextQty} × {cartUpgrade.nextPkg.weightOrVolume}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDismissedCartUpgrade((prev) => ({
                                    ...prev,
                                    [item.id]: item.quantity,
                                  }))
                                }
                                className="py-1.5 px-2.5 bg-white dark:bg-stone-800 hover:bg-stone-100 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 rounded-xl text-[10.5px] font-bold"
                              >
                                ادامه با همین {item.quantity.toLocaleString('fa-IR')} عدد {item.selectedPackage.weightOrVolume}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Loyalty Club & Promo Coupon Box */}
                <div className="bg-white dark:bg-stone-900 rounded-2xl p-3.5 border border-amber-200 dark:border-amber-800/70 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-extrabold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" />
                      <span>کد تخفیف و مزایای باشگاه مشتریان</span>
                    </span>
                    {customerLoyalty.enabled && (
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200">
                        {customerLoyalty.currentTier.badgeIcon} {customerLoyalty.currentTier.name}
                        {customerLoyalty.discountPercent > 0
                          ? ` (${customerLoyalty.discountPercent}٪ تخفیف خودکار)`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="کد تخفیف (مثلاً: SAFARI5)"
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const evalRes = evaluateCouponCode({
                          code: couponInput,
                          subtotalToman: Math.max(0, cartTotals.subtotalToman - cartTotals.loyaltyDiscountToman),
                          coupons: storeSettings.couponCodes,
                          customerOrdersCount: customerLoyalty.qualifyingOrdersCount,
                        });
                        if (evalRes.valid && evalRes.coupon) {
                          setAppliedCouponCode(evalRes.coupon.code);
                          setCouponFeedback({ ok: true, text: evalRes.message });
                        } else {
                          setAppliedCouponCode('');
                          setCouponFeedback({ ok: false, text: evalRes.message });
                        }
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                    >
                      اعمال کد
                    </button>
                    {appliedCouponCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCouponCode('');
                          setCouponInput('');
                          setCouponFeedback(null);
                        }}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-rose-600 text-[11px] font-bold"
                      >
                        حذف
                      </button>
                    )}
                  </div>

                  {(storeSettings.couponCodes || []).filter((c) => c.active && c.publicVisible).length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[10px] text-stone-500">کدهای فعال:</span>
                      {(storeSettings.couponCodes || [])
                        .filter((c) => c.active && c.publicVisible)
                        .map((cpn) => (
                          <button
                            key={cpn.id}
                            type="button"
                            onClick={() => {
                              setCouponInput(cpn.code);
                              const evalRes = evaluateCouponCode({
                                code: cpn.code,
                                subtotalToman: Math.max(0, cartTotals.subtotalToman - cartTotals.loyaltyDiscountToman),
                                coupons: storeSettings.couponCodes,
                                customerOrdersCount: customerLoyalty.qualifyingOrdersCount,
                              });
                              if (evalRes.valid) {
                                setAppliedCouponCode(cpn.code);
                                setCouponFeedback({ ok: true, text: evalRes.message });
                              } else {
                                setCouponFeedback({ ok: false, text: evalRes.message });
                              }
                            }}
                            className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 font-mono text-[10px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100"
                          >
                            {cpn.code}
                          </button>
                        ))}
                    </div>
                  )}

                  {couponFeedback && (
                    <div className={`text-[11px] font-bold ${couponFeedback.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {couponFeedback.text}
                    </div>
                  )}
                </div>

                {/* Weight & Price Summary */}
                <div className="bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl p-3.5 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600 dark:text-stone-300">
                    <span>مجموع وزن بار:</span>
                    <span className="font-mono font-bold">
                      {cartTotals.totalWeightKg > 1000 
                        ? `${(cartTotals.totalWeightKg / 1000).toFixed(2)} تن (${cartTotals.totalWeightKg} kg)`
                        : `${cartTotals.totalWeightKg} کیلوگرم`}
                    </span>
                  </div>
                  {cartTotals.totalDiscountToman > 0 ? (
                    <>
                      <div className="flex justify-between text-stone-500 dark:text-stone-400">
                        <span>مبلغ کل (بر مبنای نرخ واحد):</span>
                        <span className="font-mono line-through">
                          {cartTotals.originalSubtotalToman.toLocaleString('fa-IR')} تومان
                        </span>
                      </div>
                      <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                        <span>تخفیف و سود شما از نرخ بسته‌بندی:</span>
                        <span className="font-mono">- {cartTotals.totalDiscountToman.toLocaleString('fa-IR')} تومان</span>
                      </div>
                      <div className="flex justify-between text-stone-700 dark:text-stone-200 font-semibold">
                        <span>جمع اقلام پس از تخفیف:</span>
                        <span className="font-mono">{cartTotals.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-stone-600 dark:text-stone-300">
                      <span>مبلغ اقلام:</span>
                      <span className="font-mono">{cartTotals.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                  )}
                  {cartTotals.loyaltyDiscountToman > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-bold">
                      <span>تخفیف پلکانی باشگاه ({cartTotals.loyaltyDiscountPercent}٪):</span>
                      <span className="font-mono">- {cartTotals.loyaltyDiscountToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                  )}
                  {cartTotals.couponDiscountToman > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-300 font-bold">
                      <span>کد تخفیف ({cartTotals.activeCouponCode}):</span>
                      <span className="font-mono">- {cartTotals.couponDiscountToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone-600 dark:text-stone-300">
                    <span>حجم تقریبی بار / کلاس خودرو:</span>
                    <span className="font-bold text-stone-800 dark:text-stone-200 text-[11px]">
                      {cartTotals.dimensions.estimatedVolumeM3} مترمکعب · {cartTotals.dimensions.vehicleClassLabel}
                    </span>
                  </div>
                  <div className="flex justify-between text-sky-900 dark:text-sky-300">
                    <span>مسافت مبدا تا مقصد:</span>
                    <span className="font-bold text-[11px] tabular-nums">
                      {cartTotals.distanceNoteFa}
                    </span>
                  </div>
                  <div className="flex justify-between text-stone-600 dark:text-stone-300">
                    <span>هزینه حمل ({cartTotals.selectedShippingOption.label}):</span>
                    <span className="font-mono tabular-nums">
                      {cartTotals.freeShippingApplied ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">رایگان ✓</span>
                      ) : (
                        `${cartTotals.shippingEstimate.toLocaleString('fa-IR')} تومان`
                      )}
                    </span>
                  </div>
                  <p className="text-[10px] text-emerald-900 dark:text-emerald-300 leading-relaxed font-medium">
                    📐 فرمول محاسبه (وزن + مسافت): {cartTotals.selectedShippingOption.formulaSummaryFa}
                  </p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed">
                    ⓘ پیشنهاد خودکار هوشمند بر اساس وزن، حجم و ابعاد بار انتخاب می‌شود؛ کرایه قطعی طبق بارنامه روز است.
                  </p>
                  {cartTotals.expectedEarnedPoints > 0 && (
                    <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold text-[11px]">
                      <span>🎁 امتیاز باشگاه پس از ثبت این سفارش:</span>
                      <span className="font-mono">+{cartTotals.expectedEarnedPoints.toLocaleString('fa-IR')} امتیاز</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-emerald-300 dark:border-emerald-800 flex justify-between text-emerald-900 dark:text-emerald-200 font-bold text-sm">
                    <span>مبلغ نهایی قابل پرداخت:</span>
                    <span className="font-mono">{cartTotals.finalPayableToman.toLocaleString('fa-IR')} تومان</span>
                  </div>
                </div>

                {/* Standalone Quick Shipping Estimator + Trust Badges */}
                <ShippingEstimator
                  totalWeightKg={cartTotals.totalWeightKg || 25}
                  subtotalToman={cartTotals.subtotalToman}
                  storeSettings={storeSettings}
                  defaultProvince={checkoutProvince}
                  defaultCity={checkoutCity}
                  compact
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3 text-[11px]">
                  <div className="flex flex-wrap items-center gap-3 text-stone-700 dark:text-stone-300 font-bold">
                    {isIsiriStandardVisible(storeSettings) && isWorkshopQualityVisible(storeSettings) && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-4 h-4" />
                        ضمانت آنالیز {toFa(storeSettings.isiriStandardCode || 'ISIRI 13724')}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                      <Truck className="w-4 h-4" />
                      بیمه سلامت بار تا مقصد
                    </span>
                  </div>
                  <EnamadBadge
                    enamadId={storeSettings.enamadId}
                    enamadLinkUrl={storeSettings.enamadLinkUrl}
                    enamadShowCode={storeSettings.enamadShowCode}
                    enamadDisplayCode={storeSettings.enamadDisplayCode}
                    enamadEmbedHtml={storeSettings.enamadEmbedHtml}
                    showWorkshopQualityAssurance={storeSettings.showWorkshopQualityAssurance}
                    isiriBadgeEnabled={storeSettings.isiriBadgeEnabled}
                    compact
                  />
                </div>

                </div>

                {/* Checkout Delivery Form */}
                <form onSubmit={handleFinalizeOrder} className={`${isMobilePreview ? '' : 'lg:col-span-5'} bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-3`}>
                  <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1">
                    <span>🚚</span>
                    <span>مشخصات تحویل‌گیرنده و تخلیه بار</span>
                  </h3>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      نام و نام خانوادگی خریدار
                    </label>
                    <input
                      type="text"
                      required
                      value={checkoutName}
                      onChange={(e) => setCheckoutName(e.target.value)}
                      placeholder="مثال: مهندس حسینی"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                        شماره همراه (جهت هماهنگی باربری)
                      </label>
                      <input
                        type="tel"
                        required
                        value={checkoutPhone}
                        onChange={(e) => setCheckoutPhone(e.target.value)}
                        placeholder="۰۹..."
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-mono text-left"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                        حوزه فعالیت
                      </label>
                      <select
                        value={checkoutFarmingType}
                        onChange={(e) => setCheckoutFarmingType(e.target.value as any)}
                        className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                      >
                        <option value="orchard">باغداری</option>
                        <option value="houseplants">گیاهان آپارتمانی</option>
                        <option value="greenhouse">گلخانه صیفی</option>
                        <option value="farming">زراعت و غلات</option>
                      </select>
                    </div>
                  </div>

                  {/* All 31 Provinces & Comprehensive Cities + Custom Typing */}
                  <IranLocationSelector
                    compact
                    province={checkoutProvince}
                    city={checkoutCity}
                    onProvinceChange={setCheckoutProvince}
                    onCityChange={setCheckoutCity}
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400">
                        روش حمل و ارسال بار (پیشنهاد هوشمند خودکار)
                      </label>
                      {checkoutDeliveryMethod !== cartTotals.recommendedMethod && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserManuallyPickedShipping(false);
                            setCheckoutDeliveryMethod(cartTotals.recommendedMethod);
                          }}
                          className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          ⭐ انتخاب پیشنهاد بهینه
                        </button>
                      )}
                    </div>
                    <select
                      value={checkoutDeliveryMethod}
                      onChange={(e) => {
                        setUserManuallyPickedShipping(true);
                        setCheckoutDeliveryMethod(e.target.value as any);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                    >
                      {cartTotals.shippingOptions.map((opt) => (
                        <option key={opt.method} value={opt.method}>
                          {opt.isRecommended ? '⭐ پیشنهاد هوشمند: ' : !opt.isSuitable ? '⚠️ نامتناسب: ' : ''}
                          {opt.label} · {opt.vehicleBadge} ({opt.costToman === 0 ? 'رایگان' : `${opt.costToman.toLocaleString('fa-IR')} تومان`})
                        </option>
                      ))}
                    </select>
                    <div
                      className={`p-2.5 rounded-xl border text-[10.5px] leading-relaxed ${
                        cartTotals.selectedShippingOption.isSuitable
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                      }`}
                    >
                      <div>
                        🚛 <b>پیشنهاد استاندارد ({cartTotals.dimensions.tonnage > 0 ? `${cartTotals.dimensions.tonnage} تن / ${cartTotals.dimensions.estimatedVolumeM3}m³` : `${cartTotals.dimensions.actualWeightKg}kg`}):</b>{' '}
                        {cartTotals.recommendedOption.label}
                      </div>
                      <div className="mt-0.5">
                        {cartTotals.selectedShippingOption.isSuitable ? '✓' : '⚠️'} {cartTotals.selectedShippingOption.suitabilityNote}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                      آدرس دقیق تخلیه بار
                    </label>
                    <textarea
                      required
                      value={checkoutAddress}
                      onChange={(e) => setCheckoutAddress(e.target.value)}
                      rows={2}
                      placeholder="آدرس دقیق جاده، مزرعه، نام باغ یا منزل..."
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                    />
                  </div>

                  {/* Registration-Only Order Submission Gate */}
                  {!currentUser && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2">
                        <span className="text-lg shrink-0">🔐</span>
                        <div>
                          <div className="font-bold text-amber-950 dark:text-amber-200">
                            ثبت سفارش فقط برای مشتریان عضو (ثبت‌نام‌شده) امکان‌پذیر است
                          </div>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
                            سبد خرید شما محفوظ است. لطفاً ابتدا در چند ثانیه ثبت‌نام کنید یا وارد حساب خود شوید تا پیش‌فاکتور فروش صادر و سفارش ثبت شود.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openAuthModal('register')}
                          className="py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-[11px] shadow-xs transition-colors"
                        >
                          📝 ثبت‌نام سریع مشتری
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuthModal('login')}
                          className="py-2 px-3 bg-white dark:bg-stone-800 hover:bg-stone-100 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 font-bold rounded-xl text-[11px] transition-colors"
                        >
                          🔑 ورود به حساب
                        </button>
                      </div>
                    </div>
                  )}

                  {checkoutError && (
                    <div className="p-2.5 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-800 text-[11px] font-bold text-red-700 dark:text-red-300">
                      ⚠️ {checkoutError}
                    </div>
                  )}

                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 text-[10.5px] text-emerald-900 dark:text-emerald-200 leading-relaxed space-y-2">
                    <div>
                      🛡️ <strong>شرایط پرداخت:</strong> {storeSettings.paymentTermsNotice || 'پس از ثبت سفارش یکپارچه، پیش‌فاکتور فروش صادر و توسط مسئول کارگاه جهت هماهنگی ساعت بارگیری با شما تماس گرفته می‌شود.'}
                    </div>
                    {(storeSettings.paymentCardNumber || storeSettings.paymentIban) && (
                      <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/70 space-y-1 text-[10.5px]">
                        <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                          <span>💳</span>
                          <span>اطلاعات واریز مستقیم (ارسال تصویر رسید در ربات تلگرام یا واتساپ):</span>
                        </div>
                        {storeSettings.paymentCardNumber && (
                          <div className="flex items-center justify-between gap-2 bg-white/85 dark:bg-stone-900/75 px-2.5 py-1.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                            <span className="text-stone-600 dark:text-stone-300 shrink-0">شماره کارت:</span>
                            <div className="flex items-center gap-2 min-w-0">
                              <span dir="ltr" className="font-mono tabular-nums font-extrabold text-stone-900 dark:text-white select-all truncate">
                                {storeSettings.paymentCardNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPaymentField('card', storeSettings.paymentCardNumber || '')}
                                className="px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                              >
                                {copiedPaymentField === 'card' ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>کپی شد</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>کپی</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                        {storeSettings.paymentIban && (
                          <div className="flex items-center justify-between gap-2 bg-white/85 dark:bg-stone-900/75 px-2.5 py-1.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                            <span className="text-stone-600 dark:text-stone-300 shrink-0">شماره شبا:</span>
                            <div className="flex items-center gap-2 min-w-0">
                              <span dir="ltr" className="font-mono tabular-nums font-bold text-stone-900 dark:text-white select-all truncate">
                                {storeSettings.paymentIban}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPaymentField('iban', storeSettings.paymentIban || '')}
                                className="px-2 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                              >
                                {copiedPaymentField === 'iban' ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>کپی شد</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>کپی</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                        {(storeSettings.paymentCardHolder || storeSettings.paymentBankName) && (
                          <div className="text-[10px] text-stone-600 dark:text-stone-300">
                            {storeSettings.paymentCardHolder && <span>به نام: <b>{storeSettings.paymentCardHolder}</b></span>}
                            {storeSettings.paymentCardHolder && storeSettings.paymentBankName && <span> · </span>}
                            {storeSettings.paymentBankName && <span>بانک: <b>{storeSettings.paymentBankName}</b></span>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Payment Method Selector (Proforma Default vs Retail Online Gateways) */}
                  <div className="space-y-1.5">
                    <label className="block text-[10.5px] font-extrabold text-stone-700 dark:text-stone-300">
                      انتخاب روش پرداخت:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
                      {(
                        [
                          { id: 'proforma_invoice', label: 'پیش‌فاکتور + تماس کارگاه', sub: 'ویژه تناژ و باغات' },
                          { id: 'zarinpal', label: 'پرداخت آنلاین زرین‌پال', sub: 'خرید خرده و کارت بانکی' },
                          { id: 'idpay', label: 'پرداخت آنلاین آیدی‌پی', sub: 'درگاه امن شتاب' },
                        ] as const
                      ).map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPaymentMethod(pm.id)}
                          className={`p-2 rounded-xl border text-right transition-all cursor-pointer ${
                            paymentMethod === pm.id
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-900 dark:text-emerald-200 font-extrabold'
                              : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          <div className="leading-tight">{pm.label}</div>
                          <div className="text-[9.5px] opacity-80 mt-0.5">{pm.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {currentUser ? (
                    <button
                      type="submit"
                      className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl shadow-lg shadow-rose-600/20 text-xs transition-all flex items-center justify-center gap-2"
                    >
                      <span>✓</span>
                      <span>تایید و ثبت نهایی سفارش ({cart.length.toLocaleString('fa-IR')} کالا در سبد)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutError('ثبت نهایی سفارش فقط برای مشتریان ثبت‌نام‌شده امکان‌پذیر است. لطفاً ابتدا ثبت‌نام یا ورود کنید.');
                        openAuthModal('register');
                      }}
                      className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl shadow-lg text-xs transition-all flex items-center justify-center gap-2"
                    >
                      <span>🔒</span>
                      <span>ثبت‌نام / ورود برای ثبت نهایی سفارش ({cart.length.toLocaleString('fa-IR')} کالا)</span>
                    </button>
                  )}
                </form>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 4: MY ORDERS (3D INVOICE-STAGE REDESIGN) ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'orders' && (
          <div className="space-y-5">
            {/* 3D Depth Header Summary Strip */}
            <div className="relative rounded-3xl bg-gradient-to-l from-emerald-950 via-emerald-900 to-stone-900 text-white p-5 sm:p-6 shadow-[0_18px_38px_-14px_rgba(6,78,59,0.45)] border border-emerald-700/40 overflow-hidden">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-300">
                    <PackageCheck className="w-4 h-4" />
                    <span>پیگیری هوشمند وضعیت فاکتور و ارسال</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                    {storeSettings.ordersSectionTitle?.trim() || 'سفارشات و پیش‌فاکتورهای من'}{' '}
                    {currentUser ? `— ${currentUser.fullName}` : ''}
                  </h2>
                  <p className="text-[11px] text-emerald-100/85 leading-relaxed">
                    {storeSettings.ordersSectionSubtitle?.trim() ||
                      'وضعیت هر سفارش از لحظه ثبت تا تایید پیش‌فاکتور، بارگیری در کارگاه و تحویل باربری به‌صورت لحظه‌ای به‌روزرسانی می‌شود.'}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <AdminSectionEditButton
                    visible={isAdminLiveEditActive}
                    variant="dark-surface"
                    label="ویرایش سفارشات"
                    onEdit={() => setAdminEditTarget({ section: 'orders_section' })}
                  />
                  <div className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-2.5 text-center shadow-inner">
                    <div className="text-[10px] text-emerald-200">کل سفارشات</div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-white mt-0.5">
                      {customerOrders.length.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      className="px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-extrabold shadow-lg transition-all"
                    >
                      ورود به حساب
                    </button>
                  )}
                </div>
              </div>
            </div>

            {submittedOrder && (
              <div className="rounded-3xl bg-gradient-to-l from-emerald-800 to-emerald-700 text-white p-5 shadow-[0_16px_32px_-12px_rgba(6,95,70,0.45)] border border-emerald-500/40 animate-fade-in flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-2xl shrink-0 shadow-inner">
                    🎉
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold">سفارش تاریخ {submittedOrder.orderDate} با موفقیت ثبت شد</h3>
                    <p className="text-[11px] text-emerald-100 font-mono mt-0.5">
                      کد پیگیری: {submittedOrder.orderNumber}
                    </p>
                    <p className="text-[11px] text-emerald-50/90 mt-1.5 leading-relaxed">
                      تمامی اقلام سبد خرید در یک سفارش واحد ثبت گردید و در صف صدور پیش‌فاکتور کارگاه قرار گرفت.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingOrderReceipt(submittedOrder)}
                  className="px-4 py-2.5 rounded-xl bg-white text-emerald-950 font-extrabold text-xs shadow-md hover:bg-amber-300 transition-colors shrink-0 flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>مشاهده و چاپ پیش‌فاکتور</span>
                </button>
              </div>
            )}

            {!currentUser && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ordInput = normalizeDigits(guestOrderLookupInput).trim();
                  const phoneInput = canonicalizePhoneNumber(guestOrderPhoneInput);
                  if (!ordInput || phoneInput.length < 9) {
                    setGuestTrackError('برای حفظ حریم خصوصی، وارد کردن هر دو فیلد شماره فاکتور و شماره موبایل الزامی است.');
                    return;
                  }
                  setGuestTrackError(null);
                  setGuestTrackLoading(true);
                  setGuestOrderLookupQuery(ordInput);
                  try {
                    const res = await trackGuestOrder({
                      orderNumber: ordInput,
                      phoneNumber: phoneInput,
                    });
                    if (res.ok && res.order) {
                      setGuestTrackedOrder(res.order);
                    } else {
                      setGuestTrackedOrder(null);
                      setGuestTrackError(res.error || 'سفارشی با این مشخصات یافت نشد.');
                    }
                  } finally {
                    setGuestTrackLoading(false);
                  }
                }}
                className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 shadow-xs space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      🔍 پیگیری امن سفارش ثبت‌شده در ربات تلگرام یا وب‌اپ
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      برای استعلام وضعیت سفارش و کد رهگیری بارنامه، شماره فاکتور (ORD-...) و شماره موبایل خریدار را وارد کنید:
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={guestOrderLookupInput}
                    onChange={(e) => setGuestOrderLookupInput(e.target.value)}
                    placeholder="شماره فاکتور (مثلاً ORD-1405...)"
                    className="sm:col-span-5 min-h-[44px] px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={guestOrderPhoneInput}
                    onChange={(e) => setGuestOrderPhoneInput(e.target.value)}
                    placeholder="شماره موبایل خریدار (0915...)"
                    className="sm:col-span-4 min-h-[44px] px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={guestTrackLoading}
                    className="sm:col-span-3 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
                  >
                    {guestTrackLoading ? 'در حال بررسی...' : 'مشاهده وضعیت سفارش'}
                  </button>
                </div>
                {guestTrackError && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    {guestTrackError}
                  </p>
                )}
                {(guestOrderLookupQuery || guestTrackedOrder) && (
                  <button
                    type="button"
                    onClick={() => {
                      setGuestOrderLookupInput('');
                      setGuestOrderPhoneInput('');
                      setGuestOrderLookupQuery('');
                      setGuestTrackedOrder(null);
                      setGuestTrackError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-[11px] font-bold"
                  >
                    پاک کردن جستجو
                  </button>
                )}
              </form>
            )}

            {customerOrders.length > 0 && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-3 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none text-[11px] font-bold">
                  {(
                    [
                      { id: 'all', label: 'همه سفارش‌ها' },
                      { id: 'active', label: 'در جریان' },
                      { id: 'completed', label: 'تحویل‌شده / لغو' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(tab.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                        orderStatusFilter === tab.id
                          ? 'bg-emerald-800 text-white'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    value={orderSearchQuery}
                    onChange={(e) => setOrderSearchQuery(e.target.value)}
                    placeholder="جستجو با کد سفارش یا نام محصول..."
                    className="w-full min-h-[36px] pl-8 pr-8 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                  <span className="absolute right-2.5 top-2 text-stone-400 text-xs">🔍</span>
                  {orderSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setOrderSearchQuery('')}
                      className="absolute left-2.5 top-2 text-stone-400 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

            {customerOrders.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl p-10 text-center border border-stone-200 dark:border-stone-800 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)]">
                <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center text-3xl shadow-inner">
                  📋
                </div>
                <p className="text-sm font-extrabold text-stone-800 dark:text-stone-200">
                  {guestOrderLookupQuery && !currentUser
                    ? 'سفارشی با این شماره موبایل یا کد پیگیری یافت نشد'
                    : 'سفارشی در تاریخچه یافت نشد'}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                  {!currentUser
                    ? 'با وارد کردن شماره موبایل ثبت‌شده در ربات تلگرام (یا کد رهگیری ORD-...) یا ورود به حساب، تمامی سفارش‌های شما به‌صورت زنده نمایش داده می‌شوند.'
                    : 'با ثبت اولین سفارش از فروشگاه، مراحل تایید پیش‌فاکتور، بارگیری کارگاه و کد رهگیری بارنامه در این بخش نمایش داده می‌شود.'}
                </p>
              </div>
            ) : (
              <div className={isMobilePreview ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch'}>
                {customerOrders
                  .filter((order) => {
                    const isCompleted = order.status === 'delivered' || order.status === 'cancelled';
                    if (orderStatusFilter === 'active' && isCompleted) return false;
                    if (orderStatusFilter === 'completed' && !isCompleted) return false;
                    const q = orderSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      order.orderNumber.toLowerCase().includes(q) ||
                      (order.trackingNumber || '').toLowerCase().includes(q) ||
                      order.city.toLowerCase().includes(q) ||
                      order.items.some((it) => it.product.name.toLowerCase().includes(q))
                    );
                  })
                  .map((order) => {
                  const stageMeta = getOrderStageMeta(order.status);
                  const isCancelled = order.status === 'cancelled';

                  return (
                    <div
                      key={order.orderNumber}
                      className="[perspective:1200px] h-full"
                    >
                      <article className="h-full flex flex-col rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-700/80 shadow-[0_18px_36px_-14px_rgba(6,78,59,0.16),0_6px_14px_-6px_rgba(0,0,0,0.08)] hover:shadow-[0_24px_44px_-12px_rgba(6,78,59,0.24),0_10px_20px_-8px_rgba(0,0,0,0.12)] transition-all duration-300 hover:-translate-y-1 overflow-hidden relative">
                        {/* Subtle 3D top metallic highlight edge & ambient gradient */}
                        <div className={`bg-gradient-to-l ${stageMeta.surfaceAccent} p-4 sm:p-5 border-b border-stone-100 dark:border-stone-800`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                                  سفارش تاریخ {order.orderDate}
                                </span>
                                <span className="text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400 bg-stone-100/90 dark:bg-stone-800 px-2 py-0.5 rounded-lg border border-stone-200/80 dark:border-stone-700">
                                  {order.orderNumber}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                                {stageMeta.hint}
                              </p>
                            </div>

                            <span className={`shrink-0 text-[10.5px] font-bold px-2.5 py-1 rounded-xl border shadow-2xs ${stageMeta.badgeClass}`}>
                              {stageMeta.label}
                            </span>
                          </div>

                          {/* 3D Tactile Invoice & Fulfillment Stage Stepper */}
                          {!isCancelled && (
                            <div className="mt-4 p-3 rounded-2xl bg-white/85 dark:bg-stone-950/65 border border-stone-200/80 dark:border-stone-800 shadow-[inset_0_2px_6px_rgba(0,0,0,0.04)]">
                              <div className="grid grid-cols-5 gap-1.5 items-start">
                                {ORDER_PIPELINE_STEPS.map((step, idx) => {
                                  const isDone = idx < stageMeta.stepIndex;
                                  const isCurrent = idx === stageMeta.stepIndex;
                                  return (
                                    <div key={step.status} className="flex flex-col items-center text-center relative">
                                      <div
                                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-[11px] font-extrabold font-mono transition-all ${
                                          isDone
                                            ? 'bg-emerald-700 text-white shadow-[0_4px_10px_rgba(4,120,87,0.35)]'
                                            : isCurrent
                                            ? 'bg-amber-400 text-stone-950 ring-4 ring-amber-400/25 shadow-[0_6px_14px_rgba(245,158,11,0.4)] scale-105'
                                            : 'bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-500 border border-stone-200 dark:border-stone-700'
                                        }`}
                                      >
                                        {isDone ? '✓' : (idx + 1).toLocaleString('fa-IR')}
                                      </div>
                                      <span
                                        className={`mt-1.5 text-[9.5px] leading-tight line-clamp-2 ${
                                          isCurrent
                                            ? 'font-extrabold text-stone-900 dark:text-stone-100'
                                            : isDone
                                            ? 'font-bold text-emerald-800 dark:text-emerald-400'
                                            : 'font-medium text-stone-400 dark:text-stone-500'
                                        }`}
                                      >
                                        {step.shortLabel}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Card Body: Recessed 3D Item Block & Shipping Notice */}
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-3">
                            {/* Order Items Recessed Box */}
                            <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700/80 p-3 space-y-1.5 shadow-[inset_0_2px_5px_rgba(0,0,0,0.03)]">
                              <div className="text-[10.5px] font-bold text-stone-500 dark:text-stone-400 flex items-center justify-between pb-1 border-b border-stone-200/70 dark:border-stone-700">
                                <span>اقلام پیش‌فاکتور ({order.items.length.toLocaleString('fa-IR')} ردیف)</span>
                                <span className="font-mono tabular-nums">
                                  وزن کل: {order.totalWeightKg.toLocaleString('fa-IR')} کیلوگرم
                                </span>
                              </div>
                              {order.items.map((it) => (
                                <div key={it.id} className="flex items-center justify-between gap-2 text-xs text-stone-800 dark:text-stone-200">
                                  <span className="truncate font-semibold">
                                    {it.product.name}
                                    <span className="text-[10.5px] text-stone-500 dark:text-stone-400 font-normal">
                                      {' '}({it.selectedPackage.title || it.selectedPackage.weightOrVolume})
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
                                    <span className="text-stone-500">×{it.quantity}</span>
                                    <span className="font-bold text-stone-900 dark:text-stone-100">
                                      {it.totalPrice.toLocaleString('fa-IR')} ت
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Delivery & Tracking Info Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/70 dark:border-stone-700/60 px-3 py-2">
                                <div className="text-[10px] text-stone-400">مقصد و روش ارسال</div>
                                <div className="font-bold text-stone-800 dark:text-stone-200 mt-0.5 truncate">
                                  {order.province} - {order.city} · {formatDeliveryMethodFa(order.deliveryMethod)}
                                  {order.distanceKm ? ` (~${order.distanceKm.toLocaleString('fa-IR')} کیلومتر)` : ''}
                                </div>
                              </div>
                              <div className="rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/70 dark:border-stone-700/60 px-3 py-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] text-stone-400">کد رهگیری بارنامه / راننده</div>
                                  <div className="font-mono font-bold text-emerald-800 dark:text-emerald-300 mt-0.5 truncate">
                                    {order.trackingNumber || 'پس از بارگیری درج می‌شود'}
                                  </div>
                                </div>
                                {order.trackingNumber && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      try {
                                        navigator.clipboard?.writeText(order.trackingNumber || '');
                                        setCopiedTrackingOrd(order.orderNumber);
                                        setTimeout(() => setCopiedTrackingOrd(null), 2000);
                                      } catch {
                                        // ignore clipboard
                                      }
                                    }}
                                    className="px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-[10px] font-bold flex items-center gap-1 shrink-0"
                                  >
                                    {copiedTrackingOrd === order.orderNumber ? (
                                      <Check className="w-3 h-3" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                    <span>{copiedTrackingOrd === order.orderNumber ? 'کپی' : 'کپی کد'}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Status Change History Timeline + Telegram Auto-Notification Indicator */}
                            {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
                              <div className="rounded-xl bg-stone-50/80 dark:bg-stone-800/40 border border-stone-200/70 dark:border-stone-700/60 px-3 py-2 space-y-1">
                                <div className="text-[10px] font-bold text-stone-500 flex items-center justify-between">
                                  <span>🕒 تاریخچه مراحل و اعلان تلگرام</span>
                                  <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400">اعلان خودکار فعال ✓</span>
                                </div>
                                {order.statusHistory.slice(-3).map((ev, eIdx) => (
                                  <div key={eIdx} className="text-[10px] text-stone-600 dark:text-stone-300 flex items-center justify-between gap-2">
                                    <span className="truncate font-semibold">
                                      • {getOrderStageMeta(ev.status).label}
                                      {ev.note ? ` (${ev.note})` : ''}
                                    </span>
                                    <span className="font-mono text-[9.5px] text-stone-400 shrink-0">{ev.timestamp}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Financial Breakdown with Explicit Estimated Shipping Notice */}
                            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 p-3 space-y-1.5 text-[11.5px]">
                              <div className="flex justify-between text-stone-600 dark:text-stone-300">
                                <span>جمع اقلام:</span>
                                <span className="font-mono tabular-nums font-semibold">
                                  {order.subtotalToman.toLocaleString('fa-IR')} تومان
                                </span>
                              </div>
                              {order.discountToman > 0 && (
                                <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                                  <span>تخفیف بسته‌بندی و همکاری:</span>
                                  <span className="font-mono tabular-nums">- {order.discountToman.toLocaleString('fa-IR')} تومان</span>
                                </div>
                              )}
                              {(order.adminDiscountToman || 0) > 0 && (
                                <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold">
                                  <span>
                                    تخفیف ویژه مدیریت{order.adminDiscountPercent ? ` (${order.adminDiscountPercent}٪)` : ''}
                                    {order.adminDiscountNote ? ` — ${order.adminDiscountNote}` : ''}:
                                  </span>
                                  <span className="font-mono tabular-nums">- {(order.adminDiscountToman || 0).toLocaleString('fa-IR')} تومان</span>
                                </div>
                              )}
                              <div className="flex justify-between text-stone-700 dark:text-stone-200">
                                <span className="font-semibold">هزینه حمل و باربری (قیمت تخمینی):</span>
                                <span className="font-mono tabular-nums font-bold">
                                  {order.shippingEstimateToman > 0
                                    ? `${order.shippingEstimateToman.toLocaleString('fa-IR')} تومان`
                                    : 'رایگان ✓'}
                                </span>
                              </div>
                              <div className="pt-1.5 border-t border-emerald-200/80 dark:border-emerald-800 flex justify-between items-center text-emerald-950 dark:text-emerald-200 font-extrabold text-xs">
                                <span>مبلغ کل پیش‌فاکتور:</span>
                                <span className="font-mono tabular-nums text-sm">
                                  {order.finalPayableToman.toLocaleString('fa-IR')} تومان
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* 3D Raised Action Footer */}
                          <div className="pt-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setViewingOrderReceipt(order)}
                              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-b from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white text-xs font-extrabold shadow-[0_8px_18px_-6px_rgba(6,95,70,0.55),inset_0_1px_0_rgba(255,255,255,0.25)] active:translate-y-0.5 transition-all flex items-center justify-center gap-2"
                            >
                              <FileText className="w-4 h-4" />
                              <span>مشاهده پیش‌فاکتور و چاپ با مهر کارگاه</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 4B: LOYALTY CLUB, COUPONS & CUSTOMER GALLERY ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'club' && (() => {
          const publicCoupons = (storeSettings.couponCodes || []).filter((c) => c.active && c.publicVisible);
          const approvedReviews = (storeSettings.customerReviews || []).filter((r) => r.approved);
          const displayedReviews = galleryOnlyPhotos
            ? approvedReviews.filter((r) => Boolean(r.photoDataUrl))
            : approvedReviews;
          const clubProgressPct = customerLoyalty.nextTier
            ? Math.min(
                100,
                Math.round(
                  ((customerLoyalty.totalPoints - customerLoyalty.currentTier.minPoints) /
                    Math.max(1, customerLoyalty.nextTier.minPoints - customerLoyalty.currentTier.minPoints)) *
                    100
                )
              )
            : 100;

          const handleCompressReviewPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'));
                reader.onload = () => {
                  const img = new Image();
                  img.onerror = () => reject(new Error('فرمت تصویر پشتیبانی نمی‌شود'));
                  img.onload = () => {
                    const maxDim = 960;
                    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                      resolve(String(reader.result || ''));
                      return;
                    }
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.72));
                  };
                  img.src = String(reader.result || '');
                };
                reader.readAsDataURL(file);
              });
              setReviewPhotoDataUrl(dataUrl);
            } catch {
              setReviewSubmitNotice({ ok: false, text: 'فشرده‌سازی تصویر انجام نشد. لطفاً عکس دیگری انتخاب کنید.' });
            }
          };

          const handleSubmitCustomerReview = async (e: React.FormEvent) => {
            e.preventDefault();
            setReviewSubmitNotice(null);
            if (!reviewName.trim() || !reviewComment.trim()) {
              setReviewSubmitNotice({ ok: false, text: 'لطفاً نام و متن نظر خود را وارد کنید.' });
              return;
            }
            setIsSubmittingReview(true);
            try {
              const matchedProd = products.find((p) => p.id === reviewProductId);
              const payload = {
                customerName: reviewName.trim(),
                customerPhoneMasked: currentUser?.phoneNumber
                  ? `${currentUser.phoneNumber.slice(0, 4)}***${currentUser.phoneNumber.slice(-4)}`
                  : undefined,
                provinceCity: reviewCity.trim() || undefined,
                productId: matchedProd?.id,
                productName: matchedProd?.name,
                cropOrPlantName: reviewCropName.trim() || undefined,
                rating: reviewRating,
                comment: reviewComment.trim(),
                photoDataUrl: reviewPhotoDataUrl || undefined,
              };
              const resp = await fetch(resolveApiUrl('/api/store/reviews'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              const parsed = await parseJsonResponseSafe<any>(resp);
              const data = parsed.data;
              if (resp.ok && data?.ok && data?.review) {
                const createdRev = data.review as CustomerReviewItem;
                setStoreSettings((prev) => ({
                  ...prev,
                  customerReviews: [createdRev, ...(prev.customerReviews || [])],
                }));
                setReviewComment('');
                setReviewCropName('');
                setReviewPhotoDataUrl('');
                setReviewSubmitNotice({
                  ok: true,
                  text: createdRev.approved
                    ? 'نظر و تصویر شما با موفقیت در گالری باشگاه مشتریان منتشر شد ✓'
                    : 'نظر شما ثبت شد و پس از تایید مدیریت در گالری نمایش داده می‌شود ✓',
                });
              } else {
                setReviewSubmitNotice({ ok: false, text: data?.error || parsed.errorMessage || 'ثبت نظر در سرور انجام نشد.' });
              }
            } catch {
              setReviewSubmitNotice({ ok: false, text: 'خطا در ارتباط با سرور برای ثبت نظر.' });
            } finally {
              setIsSubmittingReview(false);
            }
          };

          return (
            <div className="space-y-5 animate-fade-in">
              {/* Top Tier & Points Hero */}
              <div className="rounded-3xl bg-gradient-to-l from-amber-900 via-emerald-950 to-stone-900 text-white p-5 sm:p-6 border border-amber-600/40 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                      <Gift className="w-4 h-4" />
                      <span>
                        {storeSettings.clubSectionTitle?.trim() || `باشگاه وفاداری مشتریان و گالری ${activeStoreName}`}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-extrabold">
                      {customerLoyalty.currentTier.badgeIcon} سطح فعلی شما: {customerLoyalty.currentTier.name}
                    </h2>
                    <p className="text-xs text-emerald-100/85">
                      با هر {(storeSettings.loyaltyClubConfig?.pointsUnitToman || 10000).toLocaleString('fa-IR')} تومان خرید از {activeStoreName}{' '}
                      <strong>{(storeSettings.loyaltyClubConfig?.pointsPerTenThousandToman ?? 1).toLocaleString('fa-IR')} امتیاز</strong>{' '}
                      بگیرید، تخفیف پلکانی دائمی دریافت کنید و عکس نتیجه باغ یا گیاه خود را به اشتراک بگذارید.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <AdminSectionEditButton
                      visible={isAdminLiveEditActive}
                      variant="dark-surface"
                      label="ویرایش باشگاه و نظرات"
                      onEdit={() => setAdminEditTarget({ section: 'club_reviews_section' })}
                    />
                    <div className="flex items-center gap-3 shrink-0 bg-white/10 border border-white/15 rounded-2xl px-4 py-3">
                    <div className="text-center">
                      <div className="text-[10px] text-amber-200">امتیاز کل شما</div>
                      <div className="text-lg font-mono font-black text-white tabular-nums">
                        {customerLoyalty.totalPoints.toLocaleString('fa-IR')}
                      </div>
                    </div>
                    <div className="w-px h-8 bg-white/20" />
                    <div className="text-center">
                      <div className="text-[10px] text-emerald-200">تخفیف سطح</div>
                      <div className="text-lg font-mono font-black text-amber-300 tabular-nums">
                        {customerLoyalty.discountPercent.toLocaleString('fa-IR')}٪
                      </div>
                    </div>
                  </div>
                  </div>
                </div>

                {customerLoyalty.nextTier && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-amber-100">
                      <span>
                        تا رسیدن به <strong>{customerLoyalty.nextTier.badgeIcon} {customerLoyalty.nextTier.name}</strong> ({customerLoyalty.nextTier.discountPercent}٪ تخفیف):
                      </span>
                      <span className="font-mono font-bold">
                        {customerLoyalty.pointsToNextTier.toLocaleString('fa-IR')} امتیاز دیگر
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-amber-400 to-emerald-400 rounded-full transition-all"
                        style={{ width: `${Math.max(8, clubProgressPct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* All Tiers Overview */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {(storeSettings.loyaltyClubConfig?.tiers || []).map((t) => {
                    const isMine = t.id === customerLoyalty.currentTier.id;
                    return (
                      <div
                        key={t.id}
                        className={`p-2.5 rounded-xl border text-[11px] ${
                          isMine
                            ? 'bg-amber-400/20 border-amber-400 text-white'
                            : 'bg-white/5 border-white/10 text-emerald-100/80'
                        }`}
                      >
                        <div className="font-extrabold flex items-center justify-between">
                          <span>{t.badgeIcon} {t.name}</span>
                          <span className="font-mono text-amber-300">{t.discountPercent}٪</span>
                        </div>
                        <div className="text-[10px] opacity-85 mt-0.5 font-mono">
                          از {t.minPoints.toLocaleString('fa-IR')} امتیاز
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Public Promo Coupons */}
              {publicCoupons.length > 0 && (
                <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-3">
                  <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-amber-600" />
                    <span>کدهای تخفیف فعال {activeStoreName} برای شما</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {publicCoupons.map((cpn) => (
                      <div
                        key={cpn.id}
                        className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-extrabold text-stone-900 dark:text-stone-100 truncate">
                            {cpn.title}
                          </div>
                          <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold">
                            {cpn.discountType === 'percent'
                              ? `${cpn.discountValue.toLocaleString('fa-IR')}٪ تخفیف`
                              : `${cpn.discountValue.toLocaleString('fa-IR')} تومان تخفیف`}
                            {cpn.minOrderToman ? ` (حداقل ${cpn.minOrderToman.toLocaleString('fa-IR')} ت)` : ''}
                          </div>
                          {(() => {
                            const consistentDesc = getConsistentCouponDescription(cpn);
                            return consistentDesc ? (
                              <div className="text-[10px] text-stone-600 dark:text-stone-400 leading-relaxed">
                                {consistentDesc}
                              </div>
                            ) : null;
                          })()}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              navigator.clipboard?.writeText(cpn.code);
                            } catch {
                              // ignore
                            }
                            setCouponInput(cpn.code);
                            setCopiedCouponCode(cpn.code);
                            setTimeout(() => setCopiedCouponCode(null), 2000);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-900 text-amber-300 font-mono font-extrabold text-xs flex items-center gap-1 shrink-0"
                        >
                          {copiedCouponCode === cpn.code ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{cpn.code}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Submit Review & Crop Photo Form */}
              <form
                onSubmit={handleSubmitCustomerReview}
                className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-emerald-700" />
                      <span>ثبت تجربه مصرف و ارسال عکس باغ، مزرعه یا گیاه آپارتمانی</span>
                    </h3>
                    <p className="text-[10.5px] text-stone-500 mt-0.5">
                      عکس گیاه یا نتیجه استفاده از محصولات {activeStoreName} را با سایر باغداران و کشاورزان به اشتراک بگذارید.
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="p-1 transition-transform hover:scale-110"
                        aria-label={`امتیاز ${star} ستاره`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= reviewRating
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-stone-300 dark:text-stone-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="نام و نام خانوادگی شما *"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                  />
                  <input
                    type="text"
                    value={reviewCity}
                    onChange={(e) => setReviewCity(e.target.value)}
                    placeholder="استان و شهر (مثال: فارس - شیراز)"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                  />
                  <select
                    value={reviewProductId}
                    onChange={(e) => setReviewProductId(e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                  >
                    <option value="">انتخاب محصول خریداری‌شده (اختیاری)</option>
                    {products.filter((p) => !p.isDisabled).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={reviewCropName}
                    onChange={(e) => setReviewCropName(e.target.value)}
                    placeholder="نام گیاه / باغ (مثال: پسته، زاموفیلیا)"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                  />
                </div>

                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="تجربه خود از کیفیت محصول، نحوه بسته‌بندی، ارسال بار یا تغییر شادابی ریشه و برگ گیاه را بنویسید..."
                  className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold text-xs cursor-pointer flex items-center gap-1.5 hover:bg-stone-200 dark:hover:bg-stone-700">
                      <Camera className="w-4 h-4 text-emerald-700" />
                      <span>{reviewPhotoDataUrl ? 'تغییر عکس انتخاب‌شده' : 'انتخاب عکس باغ / گیاه (اختیاری)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCompressReviewPhoto}
                        className="hidden"
                      />
                    </label>
                    {reviewPhotoDataUrl && (
                      <div className="flex items-center gap-2">
                        <img
                          src={reviewPhotoDataUrl}
                          alt="پیش‌نمایش"
                          className="w-11 h-11 rounded-xl object-cover border border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setReviewPhotoDataUrl('')}
                          className="text-[11px] font-bold text-rose-600"
                        >
                          حذف عکس
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-sm"
                  >
                    {isSubmittingReview ? 'در حال ثبت نظر...' : '✓ ثبت نظر و ارسال به گالری'}
                  </button>
                </div>

                {reviewSubmitNotice && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-bold ${
                      reviewSubmitNotice.ok
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {reviewSubmitNotice.text}
                  </div>
                )}
              </form>

              {/* Approved Reviews & Photo Gallery */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                    📸 گالری تصاویر ارسالی و نظرات تاییدشده ({displayedReviews.length.toLocaleString('fa-IR')})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setGalleryOnlyPhotos((v) => !v)}
                    className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-bold border transition-colors ${
                      galleryOnlyPhotos
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {galleryOnlyPhotos ? '✓ فقط نظرات عکس‌دار' : '🖼️ نمایش فقط عکس‌های مشتریان'}
                  </button>
                </div>

                {displayedReviews.length === 0 ? (
                  <div className="bg-white dark:bg-stone-900 rounded-2xl p-8 text-center border border-stone-200 dark:border-stone-800 text-xs text-stone-500">
                    هنوز نظری در این بخش ثبت نشده است. اولین تجربه و عکس باغ یا گیاه خود را ثبت کنید!
                  </div>
                ) : (
                  <div className={isMobilePreview ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'}>
                    {displayedReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className={`bg-white dark:bg-stone-900 rounded-2xl overflow-hidden border flex flex-col justify-between shadow-xs ${
                          rev.featured
                            ? 'border-amber-400 ring-1 ring-amber-400/30'
                            : 'border-stone-200 dark:border-stone-800'
                        }`}
                      >
                        <div>
                          {rev.photoDataUrl && (
                            <img
                              src={resolveAssetOrApiUrl(rev.photoDataUrl, '')}
                              alt={rev.customerName}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-48 object-cover border-b border-stone-100 dark:border-stone-800"
                            />
                          )}
                          <div className="p-4 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-extrabold text-stone-900 dark:text-stone-100">
                                  {rev.customerName}
                                </div>
                                <div className="text-[10px] text-stone-500 mt-0.5">
                                  {rev.provinceCity || 'مشتری کارگاه'}
                                  {rev.cropOrPlantName ? ` · ${rev.cropOrPlantName}` : ''}
                                </div>
                              </div>
                              <div className="text-amber-400 font-mono text-xs shrink-0">
                                {'★'.repeat(rev.rating)}
                              </div>
                            </div>
                            {rev.productName && (
                              <div className="inline-block px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                                🌿 {rev.productName}
                              </div>
                            )}
                            <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                              {rev.comment}
                            </p>
                            {rev.adminReply && (
                              <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 text-[11px] text-emerald-950 dark:text-emerald-200">
                                <strong>پاسخ {activeStoreName}:</strong> {rev.adminReply}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="px-4 py-2 bg-stone-50 dark:bg-stone-800/50 border-t border-stone-100 dark:border-stone-800 text-[10px] text-stone-400 font-mono">
                          {rev.createdAt}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ===================== TAB 5: PROFILE ===================== */}
        {!activeLegalPage && !activeBlogState.open && mobileTab === 'profile' && (
          <div className="space-y-4 w-full">
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-sm text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-800 text-white text-2xl font-bold mx-auto flex items-center justify-center mb-3 shadow-md">
                {currentUser ? currentUser.fullName.slice(0, 1) : '👤'}
              </div>

              {currentUser ? (
                <>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {currentUser.fullName}
                  </h3>
                  <p className="text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400 mt-0.5">
                    {currentUser.phoneNumber}
                  </p>
                  <div className="mt-2 inline-block px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded-lg text-[10.5px] font-bold">
                    {currentUser.role === 'admin' ? '👑 مدیر کارگاه و فروشگاه' : '🌱 مشتری عضو سامانه'}
                  </div>

                  {currentUser.role === 'admin' && onOpenAdminPanel && (
                    <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-800">
                      <button
                        onClick={onOpenAdminPanel}
                        className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl text-xs shadow transition-all flex items-center justify-center gap-2"
                      >
                        <span>👑</span>
                        <span>ورود به پنل جامع مدیریت کارگاه</span>
                      </button>
                    </div>
                  )}

                  <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-800 text-right space-y-2 text-xs">
                    <div className="flex justify-between text-stone-600 dark:text-stone-400">
                      <span>استان و شهر:</span>
                      <span className="font-bold text-stone-800 dark:text-stone-200">
                        {currentUser.role === 'admin'
                          ? `${adminResolvedLocation.province} / ${adminResolvedLocation.city}`
                          : `${currentUser.province || '-'} / ${currentUser.city || '-'}`}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 text-stone-600 dark:text-stone-400">
                      <span className="shrink-0">{currentUser.role === 'admin' ? 'نشانی کارگاه:' : 'آدرس ثبت‌شده:'}</span>
                      <span className="font-bold text-stone-800 dark:text-stone-200 text-left break-words">
                        {currentUser.role === 'admin'
                          ? (storeSettings.workshopAddress || '').trim() ||
                            currentUser.address ||
                            '-'
                          : currentUser.address || '-'}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setCurrentUser(null);
                      onUserChange(null);
                    }}
                    className="w-full mt-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-red-50 text-red-600 rounded-xl text-xs font-bold transition-colors"
                  >
                    خروج از حساب کاربری
                  </button>
                </>
              ) : (
                <>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    ورود یا ثبت‌نام مشتری
                  </h3>
                  <p className="text-xs text-stone-400 mt-1">
                    ثبت نهایی سفارش و مشاهده سوابق خرید ویژه اعضای سامانه است
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <button
                      onClick={() => openAuthModal('register')}
                      className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all shadow-md"
                    >
                      📝 ثبت‌نام جدید
                    </button>
                    <button
                      onClick={() => openAuthModal('login')}
                      className="px-4 py-2.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold transition-all"
                    >
                      🔑 ورود
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Direct Factory Support Box */}
            <div className="bg-stone-50 dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={appLogoSrc}
                    alt={storeSettings.workshopName}
                    onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
                    className="w-9 h-9 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <h4 className="font-bold text-stone-800 dark:text-stone-200 truncate">
                      {storeSettings.workshopName}
                    </h4>
                    <p className="text-[10px] text-stone-500 truncate">
                      مشاوره با {storeSettings.agronomistName} ({storeSettings.agronomistTitle})
                    </p>
                  </div>
                </div>
                <AdminSectionEditButton
                  visible={isAdminLiveEditActive}
                  label="ویرایش مشخصات کارگاه"
                  onEdit={() => setAdminEditTarget({ section: 'profile_workshop_section' })}
                />
              </div>
              {storeSettings.workshopAddress?.trim() && (
                <div className="text-[10.5px] text-stone-600 dark:text-stone-400 bg-white dark:bg-stone-800/60 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 leading-relaxed">
                  📍 <strong>نشانی کارگاه:</strong> {storeSettings.workshopAddress}
                  {storeSettings.workingHours ? ` · 🕒 ${storeSettings.workingHours}` : ''}
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <div className="space-y-0.5">
                  <div className="text-[10px] text-stone-400">شماره تماس مستقیم مشاور:</div>
                  <span className="font-mono text-emerald-800 dark:text-emerald-400 font-bold" dir="ltr">
                    {storeSettings.agronomistPhone || storeSettings.supportPhone}
                  </span>
                </div>
                <a
                  href={`tel:${normalizeDigits(storeSettings.agronomistPhone || storeSettings.supportPhone).replace(/[^\d+]/g, '') || '09151182490'}`}
                  className="px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-[10px] font-bold"
                >
                  تماس با مشاور
                </a>
              </div>
              {storeSettings.supportPhone && storeSettings.supportPhone !== storeSettings.agronomistPhone && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-stone-800">
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-stone-400">پشتیبانی و پیگیری سفارشات:</div>
                    <span className="font-mono text-stone-700 dark:text-stone-300 font-bold" dir="ltr">
                      {storeSettings.supportPhone}
                    </span>
                  </div>
                  <a
                    href={`tel:${normalizeDigits(storeSettings.supportPhone).replace(/[^\d+]/g, '') || '09151182490'}`}
                    className="px-3 py-1.5 bg-stone-700 text-white rounded-lg text-[10px] font-bold"
                  >
                    تماس با پشتیبانی
                  </a>
                </div>
              )}

              {(activeWorkshopConsultants.length > 0 || isAdminLiveEditActive) && (
                <div className="pt-2.5 mt-1 border-t border-stone-200 dark:border-stone-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300">
                      مشاوران تخصصی کارگاه ({activeWorkshopConsultants.length.toLocaleString('fa-IR')})
                    </span>
                    {isAdminLiveEditActive && (
                      <button
                        type="button"
                        onClick={() => setAdminEditTarget({ section: 'profile_workshop_section' })}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold cursor-pointer"
                      >
                        + افزودن مشاور جدید
                      </button>
                    )}
                  </div>
                  {activeWorkshopConsultants.map((cons) => (
                    <div
                      key={cons.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-stone-800 dark:text-stone-100 truncate">
                          {cons.name} · <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{cons.roleTitle}</span>
                        </div>
                        {(cons.specialty || cons.workingHours) && (
                          <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                            {[cons.specialty, cons.workingHours].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        <div className="font-mono text-[10.5px] font-bold text-stone-700 dark:text-stone-300" dir="ltr">
                          {cons.phone}
                        </div>
                      </div>
                      {cons.phone && (
                        <a
                          href={`tel:${normalizeDigits(cons.phone).replace(/[^\d+]/g, '')}`}
                          className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold shrink-0"
                        >
                          تماس با مشاور
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(() => {
                const resolvedBotUser = (
                  liveBotUsername ||
                  storeSettings.telegramBotUsername ||
                  'rostarbot'
                )
                  .replace(/^@+/, '')
                  .trim();
                return (
                  <div className="pt-2.5 mt-1 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2.5 flex-wrap">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="text-[11px] font-extrabold text-sky-900 dark:text-sky-200 flex items-center gap-1">
                        <Send className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>ربات هوشمند تلگرام کارگاه</span>
                        <span className="font-mono text-[10px] text-sky-700 dark:text-sky-300" dir="ltr">
                          (@{resolvedBotUser})
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed">
                        خرید سریع، شنیدن معرفی صوتی محصولات، محاسبه دوز کود و پیگیری آنلاین سفارش‌ها در تلگرام
                      </p>
                    </div>
                    <a
                      href={`https://t.me/${resolvedBotUser}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>باز کردن ربات</span>
                    </a>
                  </div>
                );
              })()}
            </div>

            {/* Frequent Questions & Ask Expert Quick Launcher inside Profile */}
            <div className="bg-gradient-to-l from-emerald-900 to-teal-900 text-white rounded-2xl p-4 shadow-sm border border-emerald-700/50 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <h4 className="text-xs font-extrabold flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-amber-300" />
                  <span>سوالات پرتکرار و ثبت پرسش از {activeStoreName}</span>
                </h4>
                <p className="text-[10.5px] text-emerald-100/90 leading-relaxed">
                  سوالات تخصصی خود را ثبت کنید تا پس از پاسخ مدیریت در بخش سوالات پرتکرار منتشر شود.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openFaqAndAskSection(true)}
                className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold rounded-xl text-[11px] shrink-0 shadow-xs transition-colors"
              >
                ثبت سوال جدید
              </button>
            </div>

            {/* Theme Appearance Selector (Device Default / Light / Dark) */}
            {onChangeThemeMode && (
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 text-xs space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                      <span>{isDark ? '🌙' : '☀️'}</span>
                      <span>ظاهر و تم برنامه</span>
                    </h4>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                      به صورت پیش‌فرض بر اساس تم دستگاه شما تنظیم می‌شود و قابل تغییر است
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
                  {(
                    [
                      { id: 'system', label: '📱 خودکار دستگاه' },
                      { id: 'light', label: '☀️ حالت روشن' },
                      { id: 'dark', label: '🌙 حالت تیره' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeThemeMode(opt.id)}
                      className={`py-2 px-2 rounded-lg text-[10.5px] font-bold transition-all ${
                        themeMode === opt.id
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-stone-600 dark:text-stone-300 hover:bg-white/70 dark:hover:bg-stone-700/60'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Offline PWA Catalog & Page Cache Status Box */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 text-xs space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                    <WifiOff className={`w-4 h-4 ${isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}`} />
                    <span>دسترسی آفلاین کاتالوگ و صفحات</span>
                  </h4>
                  <p className="text-[10.5px] text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                    صفحات بازدیدشده و آخرین لیست محصولات و قیمت‌ها برای مشاهده بدون اینترنت روی دستگاه ذخیره می‌شود.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isOnline || isRefreshingOfflineCache}
                  onClick={async () => {
                    if (!isOnline) return;
                    setIsRefreshingOfflineCache(true);
                    try {
                      const syncRes = await syncFromTelegramCloudDb(true, { fresh: true });
                      const latestSettings = loadStoreSettings();
                      const latestProducts = mergeProductsWithOverrides(
                        getStoreProducts(currentVermiPricePerKg),
                        loadProductOverrides(),
                        { storeName: resolveStoreName(latestSettings) }
                      );
                      setStoreSettings(latestSettings);
                      setProductOverrides(loadProductOverrides());
                      const updatedMeta = await warmCacheCatalogAssets(latestProducts, {
                        dbVersionMs: syncRes.dbVersionMs || getStoredTelegramDbVersionMs(),
                        forceRefresh: true,
                        extraUrls: [
                          latestSettings.appLogoDataUrl,
                          latestSettings.pwaAppIconDataUrl,
                          latestSettings.trustBadgeImageDataUrl,
                        ],
                      });
                      setOfflineMeta(updatedMeta);
                      setCartNotice('آخرین کاتالوگ و تمام عکس‌های محصولات برای استفاده آفلاین ذخیره شد ✓');
                      setTimeout(() => setCartNotice(null), 2800);
                    } finally {
                      setIsRefreshingOfflineCache(false);
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingOfflineCache ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingOfflineCache ? 'در حال ذخیره...' : 'بروزرسانی حافظه'}</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[10.5px]">
                <div className="p-2 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/60">
                  <div className="text-stone-500 dark:text-stone-400">کالا و تصاویر ذخیره</div>
                  <div className="font-mono tabular-nums font-extrabold text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {(offlineMeta.productCount || products.length).toLocaleString('fa-IR')} کالا ·{' '}
                    {(offlineMeta.cachedImageCount || products.length).toLocaleString('fa-IR')} عکس
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/60">
                  <div className="text-stone-500 dark:text-stone-400">بخش‌های کش‌شده</div>
                  <div className="font-mono tabular-nums font-extrabold text-stone-800 dark:text-stone-200 mt-0.5">
                    {Math.max(1, offlineMeta.visitedTabs.length).toLocaleString('fa-IR')} بخش
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/60">
                  <div className="text-stone-500 dark:text-stone-400">آخرین ذخیره</div>
                  <div className="font-mono tabular-nums font-bold text-stone-700 dark:text-stone-300 mt-0.5 truncate">
                    {offlineMeta.cachedAt || 'هم‌اکنون'}
                  </div>
                </div>
              </div>
            </div>

            {/* Install App (Instant WebApp Only) Box */}
            {onOpenInstallModal && (
              <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl p-4 border border-emerald-200 dark:border-emerald-800 text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <span>📱</span>
                      <span>نصب فوری اپلیکیشن کارگاه (WebApp)</span>
                    </h4>
                    <p className="text-[10px] text-emerald-800 dark:text-emerald-400 mt-0.5">
                      نصب فوری و مستقیم روی گوشی اندروید و آیفون از روی لینک صفحه اجراشده
                    </p>
                  </div>
                  <button
                    onClick={onOpenInstallModal}
                    className="px-3 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold shrink-0 shadow-xs"
                  >
                    نصب فوری
                  </button>
                </div>
                {executedPageUrl && (
                  <div
                    dir="ltr"
                    className="w-full p-2.5 rounded-xl bg-white/85 dark:bg-stone-900/80 border border-emerald-200/80 dark:border-emerald-800/70 font-mono text-[10.5px] text-stone-800 dark:text-stone-200 break-all whitespace-normal select-all text-left leading-relaxed"
                  >
                    {executedPageUrl}
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 text-center text-[11px] font-mono text-stone-500 dark:text-stone-400" dir="ltr">
              © 2011-2026 {storeSettings.workshopName}
            </div>
          </div>
        )}

      </div>

      {/* Responsive Sliding Product Detail Drawer (Bottom Sheet on Mobile/Telegram, Side Drawer on Desktop) + Voice Intro + In-Drawer Quick Buy */}
      {activeDetailProduct && (() => {
        const selectedPkg = getSelectedPackage(activeDetailProduct);
        const drawerUnitCfg = activeDetailProduct.unitPricingConfig?.enabled
          ? normalizeUnitPricingConfig(
              activeDetailProduct.unitPricingConfig,
              resolveProductBaseUnitPrice(activeDetailProduct),
              activeDetailProduct.baseUnitLabel || (activeDetailProduct.category === 'liquid' ? 'لیتر' : 'کیلوگرم')
            )
          : null;
        const drawerSupportsCustom = Boolean(drawerUnitCfg && drawerUnitCfg.pricingMode !== 'fixed_packages');
        const drawerSupportsFixed = activeDetailProduct.packagingOptions.length > 0 && (!drawerUnitCfg || drawerUnitCfg.pricingMode !== 'unit_tiered');
        const effectiveDrawerMode: 'package' | 'custom' =
          !drawerSupportsFixed && drawerSupportsCustom
            ? 'custom'
            : !drawerSupportsCustom
            ? 'package'
            : drawerPurchaseMode;
        const customBuild =
          drawerSupportsCustom && drawerUnitCfg
            ? buildCustomWeightPackageOption(activeDetailProduct, snapQuantityToStep(drawerCustomQty, drawerUnitCfg))
            : null;
        const modalPkg = effectiveDrawerMode === 'custom' && customBuild ? customBuild.packageOption : selectedPkg;
        const isUnavailable =
          !activeDetailProduct.inStock ||
          !modalPkg ||
          (effectiveDrawerMode === 'package' && Boolean(modalPkg.isOutOfStock));
        const quickQty = effectiveDrawerMode === 'custom' ? 1 : Math.max(1, drawerQuickQty);
        const quickSubtotal = modalPkg ? modalPkg.priceToman * quickQty : 0;
        const quickWeightKg = modalPkg ? Math.round(modalPkg.nominalWeightKg * quickQty * 100) / 100 : 0;
        const quickVirtualItems: CartItem[] = modalPkg
          ? [
              {
                id: `${activeDetailProduct.id}-${modalPkg.id}`,
                product: activeDetailProduct,
                selectedPackage: modalPkg,
                quantity: quickQty,
                unitPrice: modalPkg.priceToman,
                totalPrice: quickSubtotal,
              },
            ]
          : [];
        const quickSmartShipping = evaluateSmartShipping({
          items: quickVirtualItems,
          totalWeightKg: quickWeightKg,
          subtotalToman: quickSubtotal,
          selectedMethod:
            storeSettings.autoRecommendShipping !== false && !userManuallyPickedShipping
              ? undefined
              : checkoutDeliveryMethod,
          destinationProvince: checkoutProvince,
          destinationCity: checkoutCity,
          settings: storeSettings,
        });
        const quickShipping = quickSmartShipping.shippingEstimate;
        const quickFreeShip = quickSmartShipping.freeShippingApplied;
        const quickTotalPayable = Math.max(0, quickSubtotal + quickShipping);
        const insideTg = isInsideTelegramWebApp();
        const mediaMeta = resolveProductMediaMeta(activeDetailProduct);
        const drawerGallery = resolveStorefrontGalleryItems(
          activeDetailProduct,
          getProductImageSrc(activeDetailProduct),
          getProductImageAlt(activeDetailProduct, activeStoreName),
          activeStoreName
        );
        const currentGalleryItem = drawerGallery[drawerActiveImageIdx] || drawerGallery[0];
        const productScopedReviews = (storeSettings.customerReviews || []).filter(
          (r) => r.approved && (!r.productId || r.productId === activeDetailProduct.id)
        );
        const crossSellProducts = mediaMeta.crossSellIds
          .map((id) => products.find((p) => p.id === id && !p.isDisabled))
          .filter((p): p is StoreProduct => Boolean(p));

        return (
          <div
            className={`fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs text-right no-print product-drawer-backdrop ${
              isDrawerVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            dir="rtl"
            onClick={closeProductDrawer}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={activeDetailProduct.name}
              onClick={(e) => e.stopPropagation()}
              className={`fixed inset-x-0 bottom-0 lg:inset-y-0 lg:right-0 lg:left-auto lg:top-0 lg:bottom-0 w-full lg:max-w-xl max-h-[92dvh] lg:max-h-none bg-white dark:bg-stone-900 rounded-t-3xl lg:rounded-none lg:rounded-l-3xl border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden product-drawer-panel ${
                isDrawerVisible
                  ? 'translate-y-0 lg:translate-x-0 opacity-100'
                  : 'translate-y-full lg:translate-y-0 lg:translate-x-8 opacity-0'
              }`}
            >
              {/* Mobile Drag Handle */}
              <div className="lg:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <span className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-stone-700" />
              </div>

              {/* Sticky Drawer Header */}
              <div className="px-4 sm:px-6 py-3 border-b border-stone-100 dark:border-stone-800 flex items-start justify-between gap-3 shrink-0 bg-white/95 dark:bg-stone-900/95 backdrop-blur-xs">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    <span className="font-bold text-emerald-800 dark:text-emerald-400">
                      {activeDetailProduct.categoryLabel}
                    </span>
                    <span className="text-stone-300 dark:text-stone-700">·</span>
                    <span
                      className={`font-bold tabular-nums ${
                        activeDetailProduct.inStock
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {activeDetailProduct.inStock
                        ? showStockCount
                          ? `موجود (${toFa(activeDetailProduct.stockQuantity.toLocaleString('fa-IR'))} ${activeDetailProduct.stockUnit})`
                          : 'موجود در انبار'
                        : 'ناموجود'}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100 mt-0.5 leading-snug">
                    {activeDetailProduct.name}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <AdminSectionEditButton
                    visible={isAdminLiveEditActive}
                    label="ویرایش عکس، فیلم و مشخصات"
                    onEdit={() => setAdminEditTarget({ section: 'product_item', productId: activeDetailProduct.id })}
                  />
                  <button
                    type="button"
                    onClick={closeProductDrawer}
                    aria-label="بستن پنجره محصول"
                    className="min-w-[44px] min-h-[44px] rounded-2xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
                {/* 4:3 Multi-Image Product Photography Gallery */}
                <div className="space-y-2">
                  <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 aspect-[4/3] bg-stone-100 dark:bg-stone-800 relative product-drawer-media-frame">
                    {currentGalleryItem ? (
                      <CachedGalleryImage
                        src={currentGalleryItem.src}
                        alt={currentGalleryItem.alt}
                        fallbackProduct={activeDetailProduct}
                        width={800}
                        height={600}
                        loading="lazy"
                        className="w-full h-full object-cover product-drawer-image"
                      />
                    ) : (
                      <CachedProductImage
                        product={activeDetailProduct}
                        className="w-full h-full object-cover product-drawer-image"
                      />
                    )}
                    {modalPkg && !modalPkg.isOutOfStock && (
                      <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-stone-950/80 text-white backdrop-blur-xs text-xs font-extrabold font-mono tabular-nums shadow">
                        {formatPriceFa(modalPkg.priceToman)}
                      </div>
                    )}
                  </div>
                  {currentGalleryItem?.caption && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {currentGalleryItem.caption}
                    </p>
                  )}
                  {drawerGallery.length > 1 && (
                    <div className="grid grid-cols-4 gap-2">
                      {drawerGallery.map((gItem, idx) => (
                        <button
                          key={`${gItem.src}-${idx}`}
                          type="button"
                          onClick={() => setDrawerActiveImageIdx(idx)}
                          aria-label={`نمایش تصویر ${toFa(idx + 1)}: ${gItem.alt}`}
                          className={`aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                            drawerActiveImageIdx === idx
                              ? 'border-emerald-600 shadow-xs'
                              : 'border-stone-200 dark:border-stone-700 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <CachedGalleryImage
                            src={gItem.src}
                            alt={gItem.alt}
                            fallbackProduct={activeDetailProduct}
                            width={200}
                            height={150}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Uploaded / Linked Product Video Showcase */}
                {activeDetailProduct.videoUrl?.trim() && (
                  <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3 space-y-2">
                    <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center justify-between gap-2">
                      <span>🎬 {activeDetailProduct.videoTitle?.trim() || `ویدیو معرفی ${activeDetailProduct.name}`}</span>
                    </div>
                    {/^(\/|data:video|https?:\/\/.+\.(mp4|webm|mov|m4v)(\?|$))/i.test(activeDetailProduct.videoUrl.trim()) ? (
                      <video
                        controls
                        preload="metadata"
                        playsInline
                        src={resolveAssetOrApiUrl(activeDetailProduct.videoUrl.trim())}
                        className="w-full max-h-64 rounded-xl bg-black border border-stone-200 dark:border-stone-700"
                      />
                    ) : (
                      <a
                        href={activeDetailProduct.videoUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>مشاهده ویدیو محصول در تب جدید</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Dedicated Voice Intro Card */}
                <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                        🎙️ معرفی صوتی تخصصی محصول
                      </div>
                      <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85 mt-0.5">
                        توضیحات فنی، مزایا و نحوه مصرف این محصول را با صدای راهنما بشنوید
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleProductVoice(activeDetailProduct)}
                      disabled={voiceLoadingProductId === activeDetailProduct.id}
                      className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 shrink-0 transition-all shadow-xs ${
                        activeVoiceProductId === activeDetailProduct.id
                          ? 'bg-amber-400 border-amber-500 text-stone-950'
                          : 'bg-emerald-800 hover:bg-emerald-700 border-emerald-800 text-white'
                      }`}
                    >
                      {voiceLoadingProductId === activeDetailProduct.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>در حال دریافت...</span>
                        </>
                      ) : activeVoiceProductId === activeDetailProduct.id ? (
                        <>
                          <Square className="w-4 h-4 fill-current" />
                          <span>توقف پخش</span>
                        </>
                      ) : loadedVoiceProductId === activeDetailProduct.id ? (
                        <>
                          <Volume2 className="w-4 h-4" />
                          <span>ادامه پخش معرفی</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4" />
                          <span>پخش معرفی صوتی</span>
                        </>
                      )}
                    </button>
                  </div>

                  {voiceTapToPlayMap[activeDetailProduct.id] && !voiceErrorMap[activeDetailProduct.id] && (
                    <div className="p-2.5 rounded-xl bg-emerald-100/90 dark:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-2">
                      <span>✓ فایل صوتی در پس‌زمینه آماده شد — برای شنیدن دکمه پخش را بزنید</span>
                      <button
                        type="button"
                        onClick={() => handleToggleProductVoice(activeDetailProduct)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-800 text-white text-[10.5px] font-bold shrink-0"
                      >
                        ▶️ پخش فوری
                      </button>
                    </div>
                  )}
                  {(voicePreparedUrlMap[activeDetailProduct.id] ||
                    loadedVoiceProductId === activeDetailProduct.id) && (
                    <div className="pt-1">
                      <UnifiedAudioTimeline
                        clipId={buildProductVoiceClipId(activeDetailProduct.id)}
                        src={voicePreparedUrlMap[activeDetailProduct.id] || null}
                        title={activeDetailProduct.name}
                        kind="product"
                        tone="emerald"
                        isLoading={voiceLoadingProductId === activeDetailProduct.id}
                        onRequestPlay={() => handleToggleProductVoice(activeDetailProduct)}
                      />
                    </div>
                  )}
                  {(voiceTranscriptMap[activeDetailProduct.id] || activeDetailProduct.voiceIntroText) &&
                    (loadedVoiceProductId === activeDetailProduct.id || voiceTapToPlayMap[activeDetailProduct.id]) && (
                      <div className="p-2.5 rounded-xl bg-white/90 dark:bg-stone-900/80 border border-amber-300 dark:border-amber-800 text-[11.5px] text-stone-800 dark:text-stone-200 leading-relaxed">
                        {voiceTranscriptMap[activeDetailProduct.id] || activeDetailProduct.voiceIntroText}
                      </div>
                    )}
                  {voiceErrorMap[activeDetailProduct.id] && (
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      ⚠️ {voiceErrorMap[activeDetailProduct.id]}
                    </div>
                  )}
                </div>

                {/* Tiered Custom Quantity Selector (TOP) + Fixed Packaging Selector (BELOW) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                      انتخاب نوع خرید و مقدار:
                    </div>
                    {drawerSupportsCustom && drawerSupportsFixed && (
                      <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-800 p-0.5 border border-stone-200 dark:border-stone-700 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerPurchaseMode('custom');
                            if (drawerUnitCfg) {
                              setDrawerCustomQty(customQtyMap[activeDetailProduct.id] ?? drawerUnitCfg.minQuantity);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg transition-colors ${
                            effectiveDrawerMode === 'custom'
                              ? 'bg-emerald-800 text-white'
                              : 'text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          مقدار دلخواه پلکانی
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerPurchaseMode('package')}
                          className={`px-3 py-1.5 rounded-lg transition-colors ${
                            effectiveDrawerMode === 'package'
                              ? 'bg-emerald-800 text-white'
                              : 'text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          بسته‌های آماده
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 1. Custom Tiered Quantity (ALWAYS TOP when supported) */}
                  {drawerSupportsCustom && drawerUnitCfg && customBuild && (
                    <div
                      onClick={() => {
                        if (effectiveDrawerMode !== 'custom') setDrawerPurchaseMode('custom');
                      }}
                      className={`p-3.5 rounded-2xl space-y-2.5 text-xs transition-all ${
                        effectiveDrawerMode === 'custom'
                          ? 'bg-sky-50/80 dark:bg-sky-950/35 border-2 border-sky-600 shadow-xs'
                          : 'bg-sky-50/40 dark:bg-sky-950/15 border border-sky-200 dark:border-sky-800/70 opacity-85 hover:opacity-100 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sky-950 dark:text-sky-200">
                          📐 خرید مقدار دلخواه ({drawerUnitCfg.unitLabel}) با نرخ پلکانی
                        </span>
                        {effectiveDrawerMode === 'custom' && drawerSupportsFixed && (
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            انتخاب فعال ✓
                          </span>
                        )}
                      </div>

                      {drawerUnitCfg.tiers.length > 0 && (
                        <div className="divide-y divide-sky-200/70 dark:divide-sky-800/60 rounded-xl bg-white/90 dark:bg-stone-900/80 border border-sky-200 dark:border-sky-800 overflow-hidden">
                          {drawerUnitCfg.tiers.map((tier) => {
                            const isActive = customBuild.evaluation.activeTier?.id === tier.id;
                            const tierDiscPct = getTierDiscountPercent(
                              tier,
                              drawerUnitCfg.baseUnitRateToman || 0
                            );
                            const rateWithPkg = tier.unitPriceToman + (drawerUnitCfg.packagingFeePerUnitToman || 0);
                            return (
                              <div
                                key={tier.id}
                                className={`px-3 py-2 flex items-center justify-between gap-2 text-[11px] ${
                                  isActive
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 font-extrabold text-emerald-900 dark:text-emerald-200'
                                    : 'text-stone-600 dark:text-stone-300'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="truncate">
                                    {isActive ? '▸ ' : ''}
                                    {tier.label?.trim() || formatTierRangeLabel(tier, drawerUnitCfg.unitLabel)}
                                  </span>
                                  {tierDiscPct > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold text-[9.5px] shrink-0">
                                      {tierDiscPct}٪ تخفیف
                                    </span>
                                  )}
                                </div>
                                <div className="text-left font-mono tabular-nums shrink-0">
                                  <div className="font-bold">
                                    {rateWithPkg.toLocaleString('fa-IR')} تومان / {drawerUnitCfg.unitLabel}
                                  </div>
                                  {(drawerUnitCfg.packagingFeePerUnitToman ?? 0) > 0 && (
                                    <div className="text-[9px] text-stone-400">
                                      خالص کالا: {tier.unitPriceToman.toLocaleString('fa-IR')} + بسته‌بندی: {(drawerUnitCfg.packagingFeePerUnitToman ?? 0).toLocaleString('fa-IR')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerPurchaseMode('custom');
                              setDrawerCustomQty((q) => snapQuantityToStep(q - drawerUnitCfg.stepQuantity, drawerUnitCfg));
                            }}
                            className="w-9 h-9 rounded-lg bg-stone-100 dark:bg-stone-800 font-extrabold text-sm flex items-center justify-center"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            value={drawerCustomQty}
                            onFocus={() => setDrawerPurchaseMode('custom')}
                            onChange={(e) => {
                              setDrawerPurchaseMode('custom');
                              const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                              const parsed = cleaned === '' ? drawerUnitCfg.minQuantity : parseFloat(cleaned);
                              setDrawerCustomQty(Number.isFinite(parsed) ? parsed : drawerUnitCfg.minQuantity);
                            }}
                            onBlur={() => setDrawerCustomQty((q) => snapQuantityToStep(q, drawerUnitCfg))}
                            className="w-20 text-center font-mono tabular-nums font-extrabold text-xs bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerPurchaseMode('custom');
                              setDrawerCustomQty((q) => snapQuantityToStep(q + drawerUnitCfg.stepQuantity, drawerUnitCfg));
                            }}
                            className="w-9 h-9 rounded-lg bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center"
                          >
                            +
                          </button>
                        </div>

                        <div className="text-left font-mono tabular-nums">
                          <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-300 flex items-center justify-end gap-1.5">
                            {customBuild.evaluation.commodityDiscountPercent > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9.5px] font-bold">
                                {customBuild.evaluation.commodityDiscountPercent}٪ تخفیف
                              </span>
                            )}
                            <span>{customBuild.evaluation.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                          </div>
                          <div className="text-[10.5px] text-sky-800 dark:text-sky-300 font-bold">
                            نرخ با بسته‌بندی: {customBuild.evaluation.effectiveUnitWithPackagingToman.toLocaleString('fa-IR')} ت/{drawerUnitCfg.unitLabel}
                          </div>
                          <div className="text-[10px] text-stone-500">
                            خالص کالا: {customBuild.evaluation.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {customBuild.evaluation.packagingTotalToman.toLocaleString('fa-IR')} ت
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 2. Fixed Packaging Selector (ALWAYS BELOW custom tiered quantity) */}
                  {drawerSupportsFixed && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-400">
                        <span>انتخاب بسته‌بندی / وزن آماده:</span>
                        {effectiveDrawerMode === 'package' && drawerSupportsCustom && (
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-300">انتخاب فعال ✓</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {activeDetailProduct.packagingOptions.map((pkg) => {
                          const isSel = effectiveDrawerMode === 'package' && selectedPkg?.id === pkg.id;
                          const isOut = Boolean(pkg.isOutOfStock);
                          return (
                            <button
                              key={pkg.id}
                              type="button"
                              onClick={() => {
                                setDrawerPurchaseMode('package');
                                handleSelectPackage(activeDetailProduct.id, pkg.id);
                              }}
                              className={`min-h-[52px] p-2.5 rounded-2xl border text-right text-xs transition-all ${
                                isOut
                                  ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900 text-stone-400'
                                  : isSel
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-700 text-emerald-950 dark:text-emerald-100 font-bold shadow-xs'
                                  : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-400'
                              }`}
                            >
                              <div className="truncate font-bold">{pkg.title || pkg.weightOrVolume}</div>
                              <div className="font-mono tabular-nums font-extrabold text-emerald-800 dark:text-emerald-300 mt-0.5">
                                {isOut ? 'ناموجود' : `${pkg.priceToman.toLocaleString('fa-IR')} تومان`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline Quick Buy Order Success Card inside Drawer */}
                {drawerQuickOrderResult && (
                  <div className="rounded-2xl bg-emerald-800 text-white p-4 space-y-3 shadow-lg border border-emerald-600">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold">
                          سفارش شما با موفقیت ثبت و به‌صورت ریل‌تایم برای کارگاه ارسال شد ✓
                        </div>
                        <div className="text-xs font-mono tabular-nums text-amber-200 mt-1">
                          کد پیگیری: {drawerQuickOrderResult.orderNumber}
                        </div>
                        <p className="text-[11px] text-emerald-100 mt-1 leading-relaxed">
                          اطلاعات سفارش و حساب کاربری شما در سامانه ثبت شد و در بخش «سفارشات من» نیز قابل مشاهده است.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingOrderReceipt(drawerQuickOrderResult)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-white text-emerald-950 font-extrabold text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <Printer className="w-4 h-4" />
                        <span>مشاهده و چاپ پیش‌فاکتور</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeProductDrawer();
                          setMobileTab('orders');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-extrabold text-xs"
                      >
                        پیگیری در «سفارشات من»
                      </button>
                    </div>
                  </div>
                )}

                {/* Back-In-Stock Notify Box when product or package is out of stock */}
                {isUnavailable && (
                  <BackInStockNotifyBox product={activeDetailProduct} packageTitle={modalPkg?.title} />
                )}

                {/* Quick Buy & Add to Cart Toggle Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => {
                      setDrawerQuickError(null);
                      setDrawerQuickOrderResult(null);
                      setDrawerQuickBuyOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          setTimeout(() => {
                            drawerQuickFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }, 80);
                        }
                        return next;
                      });
                    }}
                    className={`min-h-[46px] px-4 py-2.5 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                      isUnavailable
                        ? 'bg-stone-200 dark:bg-stone-800 text-stone-400 cursor-not-allowed'
                        : drawerQuickBuyOpen
                        ? 'bg-amber-400 text-stone-950 border-2 border-amber-500'
                        : 'bg-emerald-800 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <span>⚡</span>
                    <span>خرید سریع در همین صفحه (بدون خروج)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => {
                      handleAddToCart(activeDetailProduct, modalPkg, quickQty);
                      closeProductDrawer();
                    }}
                    className={`min-h-[46px] px-4 py-2.5 rounded-2xl text-xs font-extrabold border transition-all flex items-center justify-center gap-1.5 ${
                      isUnavailable
                        ? 'bg-stone-100 dark:bg-stone-800 border-stone-200 text-stone-400 cursor-not-allowed'
                        : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100'
                    }`}
                  >
                    <span>🧺</span>
                    <span>افزودن به سبد خرید</span>
                  </button>
                </div>

                {/* Inline 1-Step Quick Buy Form Inside Drawer */}
                {drawerQuickBuyOpen && modalPkg && !isUnavailable && (
                  <form
                    ref={drawerQuickFormRef}
                    onSubmit={(e) => {
                      if (effectiveDrawerMode === 'custom') {
                        setDrawerQuickQty(1);
                      }
                      void handleDrawerQuickBuySubmit(e, activeDetailProduct, modalPkg);
                    }}
                    className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-emerald-600/40 p-4 space-y-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-700">
                      <span className="font-extrabold text-stone-900 dark:text-stone-100">
                        ⚡ ثبت سریع سفارش (همگام‌سازی خودکار با کارگاه)
                      </span>
                      {effectiveDrawerMode === 'custom' && customBuild ? (
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-mono font-bold text-[11px]">
                          {customBuild.evaluation.effectiveQty.toLocaleString('fa-IR')} {drawerUnitCfg?.unitLabel}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => setDrawerQuickQty((q) => Math.max(1, q - 1))}
                            className="w-9 h-9 rounded-lg bg-stone-100 dark:bg-stone-800 font-extrabold text-sm flex items-center justify-center"
                            aria-label="کاهش تعداد"
                          >
                            −
                          </button>
                          <span className="w-8 text-center font-mono tabular-nums font-extrabold">
                            {quickQty.toLocaleString('fa-IR')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDrawerQuickQty((q) => Math.min(999, q + 1))}
                            className="w-9 h-9 rounded-lg bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center"
                            aria-label="افزایش تعداد"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300">
                          نام و نام خانوادگی خریدار:
                        </label>
                        <input
                          type="text"
                          required
                          value={checkoutName}
                          onChange={(e) => setCheckoutName(e.target.value)}
                          placeholder="مثال: علی رضایی"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300">
                            شماره موبایل (جهت پیگیری و ثبت حساب):
                          </label>
                          {insideTg && !checkoutPhone.trim() && canRequestTelegramMiniAppContact() && (
                            <button
                              type="button"
                              disabled={drawerRequestingTgPhone}
                              onClick={async () => {
                                setDrawerRequestingTgPhone(true);
                                try {
                                  const phone = await requestTelegramMiniAppContact();
                                  if (phone) setCheckoutPhone(phone);
                                } finally {
                                  setDrawerRequestingTgPhone(false);
                                }
                              }}
                              className="text-[10px] font-bold text-sky-700 dark:text-sky-300 hover:underline"
                            >
                              {drawerRequestingTgPhone ? 'در حال دریافت...' : '📱 دریافت از تلگرام'}
                            </button>
                          )}
                        </div>
                        <input
                          type="tel"
                          required
                          dir="ltr"
                          value={checkoutPhone}
                          onChange={(e) => setCheckoutPhone(e.target.value)}
                          placeholder="09123456789"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
                        />
                      </div>
                    </div>

                    <IranLocationSelector
                      province={checkoutProvince}
                      city={checkoutCity}
                      onProvinceChange={setCheckoutProvince}
                      onCityChange={setCheckoutCity}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300">
                            نحوه ارسال (انتخاب بهینه):
                          </label>
                          {quickSmartShipping.selectedOption.method !== quickSmartShipping.recommendedMethod && (
                            <button
                              type="button"
                              onClick={() => {
                                setUserManuallyPickedShipping(false);
                                setCheckoutDeliveryMethod(quickSmartShipping.recommendedMethod);
                              }}
                              className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              ⭐ بهینه
                            </button>
                          )}
                        </div>
                        <select
                          value={quickSmartShipping.selectedOption.method}
                          onChange={(e) => {
                            setUserManuallyPickedShipping(true);
                            setCheckoutDeliveryMethod(e.target.value as CustomerOrder['deliveryMethod']);
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                        >
                          {quickSmartShipping.options.map((opt) => (
                            <option key={opt.method} value={opt.method}>
                              {opt.isRecommended ? '⭐ پیشنهاد هوشمند: ' : !opt.isSuitable ? '⚠️ نامتناسب: ' : ''}
                              {opt.label} ({opt.costToman === 0 ? 'رایگان' : `${opt.costToman.toLocaleString('fa-IR')} ت`})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300">
                          آدرس دقیق تحویل:
                        </label>
                        <input
                          type="text"
                          required={quickSmartShipping.selectedOption.method !== 'pickup_factory'}
                          value={checkoutAddress}
                          onChange={(e) => setCheckoutAddress(e.target.value)}
                          placeholder="شهر، خیابان، پلاک یا ترمینال باربری"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                        />
                      </div>
                    </div>

                    {/* Live Cost Summary */}
                    <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-3 space-y-1.5 text-[11.5px]">
                      <div className="flex justify-between text-stone-600 dark:text-stone-300">
                        <span>قیمت کالا ({quickQty.toLocaleString('fa-IR')} × {modalPkg.weightOrVolume}):</span>
                        <span className="font-mono tabular-nums font-bold">
                          {quickSubtotal.toLocaleString('fa-IR')} تومان
                        </span>
                      </div>
                      <div className="flex justify-between text-stone-600 dark:text-stone-300">
                        <span>وزن / حجم / کلاس خودرو:</span>
                        <span className="font-bold text-[11px]">
                          {quickWeightKg.toLocaleString('fa-IR')}kg · {quickSmartShipping.dimensions.estimatedVolumeM3}m³ ({quickSmartShipping.dimensions.vehicleClassLabel})
                        </span>
                      </div>
                      <div className="flex justify-between text-sky-800 dark:text-sky-300">
                        <span>مسافت برآوردی مسیر:</span>
                        <span className="font-bold text-[11px] tabular-nums">{quickSmartShipping.distanceNoteFa}</span>
                      </div>
                      <div className="flex justify-between text-stone-600 dark:text-stone-300">
                        <span>برآورد ارسال ({quickSmartShipping.selectedOption.label}):</span>
                        <span className="font-mono tabular-nums font-bold">
                          {quickShipping > 0
                            ? `${quickShipping.toLocaleString('fa-IR')} تومان`
                            : quickFreeShip
                            ? 'رایگان ✓'
                            : '۰ تومان (حضوری)'}
                        </span>
                      </div>
                      <div
                        className={`text-[10.5px] leading-relaxed ${
                          quickSmartShipping.selectedOption.isSuitable
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-amber-700 dark:text-amber-300 font-bold'
                        }`}
                      >
                        {quickSmartShipping.selectedOption.isSuitable ? '📐 ' : '⚠️ '}
                        {quickSmartShipping.selectedOption.suitabilityNote} · {quickSmartShipping.selectedOption.formulaSummaryFa}
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-stone-200 dark:border-stone-700 font-extrabold text-emerald-900 dark:text-emerald-300 text-xs">
                        <span>جمع کل پیش‌فاکتور:</span>
                        <span className="font-mono tabular-nums">
                          {quickTotalPayable.toLocaleString('fa-IR')} تومان
                        </span>
                      </div>
                    </div>

                    {storeSettings.paymentCardNumber && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-950 dark:text-amber-200 space-y-1">
                        <div className="font-bold">💳 شماره کارت واریز ({storeSettings.paymentBankName || 'بانک عامل'}):</div>
                        <div className="font-mono tabular-nums font-extrabold text-xs" dir="ltr">
                          {storeSettings.paymentCardNumber}
                        </div>
                        {storeSettings.paymentCardHolder && <div>به‌نام: {storeSettings.paymentCardHolder}</div>}
                      </div>
                    )}

                    {drawerQuickError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                        ⚠️ {drawerQuickError}
                      </div>
                    )}

                    {/* Payment Method Selector inside Drawer */}
                    <div className="space-y-1.5">
                      <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300">
                        نحوه تسویه / پرداخت:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10.5px]">
                        {(
                          [
                            { id: 'proforma_invoice', label: 'پیش‌فاکتور + تماس' },
                            { id: 'zarinpal', label: 'پرداخت آنلاین زرین‌پال' },
                            { id: 'idpay', label: 'پرداخت آنلاین آیدی‌پی' },
                          ] as const
                        ).map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`px-2.5 py-2 rounded-xl border font-bold transition-all cursor-pointer ${
                              paymentMethod === pm.id
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-900 dark:text-emerald-200'
                                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {pm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={drawerQuickSubmitting}
                      className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-md transition-all"
                    >
                      {drawerQuickSubmitting
                        ? 'در حال ثبت و همگام‌سازی آنی...'
                        : `✅ تایید و ثبت قطعی سفارش (${formatPriceFa(quickTotalPayable)})`}
                    </button>
                  </form>
                )}

                {/* Product Description, Highlights & Lab Specs */}
                <div className="space-y-4 pt-1">
                  <p className="text-xs sm:text-[13px] text-stone-700 dark:text-stone-300 leading-relaxed">
                    {activeDetailProduct.description}
                  </p>

                  <div>
                    <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 mb-2">
                      ویژگی‌های کلیدی و مزایا:
                    </h4>
                    <ul className="space-y-1.5 text-xs text-stone-600 dark:text-stone-300">
                      {activeDetailProduct.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-3">
                    <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                      آنالیز آزمایشگاهی و مشخصات فنی:
                    </h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {activeDetailProduct.specs.map((s, i) => (
                        <div
                          key={i}
                          className="bg-stone-50 dark:bg-stone-800/60 p-2.5 rounded-xl border border-stone-200/70 dark:border-stone-700/70"
                        >
                          <div className="text-[10.5px] text-stone-500 dark:text-stone-400">{s.label}</div>
                          <div className="font-bold font-mono tabular-nums text-stone-800 dark:text-stone-200 mt-0.5">
                            {toFa(s.value)}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* COA / ISIRI 13724 Official PDF Download */}
                    {activeDetailProduct.showLabCertificate !== false &&
                      isIsiriStandardVisible(storeSettings) && (
                      <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 p-3 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span>برگه آنالیز آزمایشگاهی و استاندارد (COA)</span>
                          </div>
                          <div className="text-[10.5px] text-emerald-800/85 dark:text-emerald-300/85 mt-0.5">
                            {activeDetailProduct.coaStandard || mediaMeta.coaStandard} · کد بچ:{' '}
                            {activeDetailProduct.coaBatchCode || mediaMeta.coaBatchCode}
                          </div>
                        </div>
                        <a
                          href={getPublicProductImageUrl(mediaMeta.coaPdfPath)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>دانلود PDF آنالیز</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Inline Smart Shipping Estimator inside Product Drawer */}
                  <ShippingEstimator
                    totalWeightKg={quickWeightKg || 25}
                    subtotalToman={quickSubtotal || 500000}
                    storeSettings={storeSettings}
                    defaultProvince={checkoutProvince}
                    defaultCity={checkoutCity}
                    compact
                  />

                  {/* Product-Scoped Verified Customer Reviews */}
                  <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                        <span>دیدگاه خریداران این محصول ({toFa(productScopedReviews.length)})</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          closeProductDrawer();
                          navigateCustomerTab('club');
                        }}
                        className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        + ثبت نظر در باشگاه
                      </button>
                    </div>
                    {productScopedReviews.length > 0 ? (
                      <div className="space-y-2">
                        {productScopedReviews.slice(0, 3).map((rev) => (
                          <div
                            key={rev.id}
                            className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/70 text-[11px] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-stone-900 dark:text-stone-100">
                                {rev.customerName} {rev.provinceCity ? `(${rev.provinceCity})` : ''}
                              </span>
                              <span className="text-amber-500 font-bold">
                                {'★'.repeat(Math.max(1, Math.min(5, Math.round(rev.rating || 5))))} ({toFa(rev.rating || 5)})
                              </span>
                            </div>
                            <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{rev.comment}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        اولین نظر تجربی خود درباره بازدهی این محصول را در باشگاه مشتریان ثبت کنید.
                      </p>
                    )}
                  </div>

                  {/* Cross-Sell Complementary Products */}
                  {crossSellProducts.length > 0 && (
                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2.5">
                      <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                        تکمیل برنامه تغذیه خاک با محصولات مکمل:
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {crossSellProducts.map((csProd) => (
                          <button
                            key={csProd.id}
                            type="button"
                            onClick={() => openProductDrawer(csProd, false)}
                            className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 hover:border-emerald-500 border border-stone-200 dark:border-stone-700 flex items-center gap-2.5 text-right transition-colors cursor-pointer"
                          >
                            <img
                              src={getProductImageSrc(csProd)}
                              alt={getProductImageAlt(csProd, activeStoreName)}
                              width={64}
                              height={48}
                              loading="lazy"
                              onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(csProd))}
                              className="w-12 h-10 rounded-lg object-cover shrink-0 border border-stone-200 dark:border-stone-700"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-extrabold text-stone-900 dark:text-white truncate">
                                {csProd.name}
                              </div>
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                                مشاهده جزئیات و نرخ
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Print-Ready Formal Customer Proforma / Order Receipt Modal */}
      {viewingOrderReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-stone-950/75 backdrop-blur-xs text-right animate-fade-in printable-modal-backdrop overflow-y-auto"
          dir="rtl"
        >
          <div className="bg-white text-stone-900 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 border border-stone-300 shadow-2xl space-y-5 relative my-auto printable-invoice-sheet">
            {/* Screen-Only Modal Action Toolbar */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200 no-print">
              <div className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>پیش‌نمایش چاپی پیش‌فاکتور فروش (قطع A4)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ / ذخیره PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOrderReceipt(null)}
                  className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center"
                  aria-label="بستن پیش‌فاکتور"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Formal Invoice Header with Workshop Logo & Metadata */}
            <div className="border-b-2 border-stone-900 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 print-break-avoid">
              <div className="flex items-start gap-3.5">
                <img
                  src={appLogoSrc}
                  alt={storeSettings.workshopName}
                  onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-800/30 bg-white shrink-0 shadow-xs"
                />
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold text-emerald-800">
                    پیش‌فاکتور فروش و بارگیری کالا
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-stone-950 leading-snug">
                    {storeSettings.workshopName}
                  </h3>
                  <p className="text-[11px] text-stone-600">
                    {storeSettings.appTagline || 'واحد تخصصی تولید و فرآوری ورمیکمپوست و نهاده‌های زیستی'}
                  </p>
                </div>
              </div>

              <div className="sm:text-left text-xs space-y-1 bg-stone-50 border border-stone-200 rounded-2xl px-3.5 py-2.5 shrink-0">
                <div>
                  <span className="text-stone-500">شماره فاکتور: </span>
                  <strong className="font-mono tabular-nums text-stone-950">{viewingOrderReceipt.orderNumber}</strong>
                </div>
                <div>
                  <span className="text-stone-500">تاریخ ثبت: </span>
                  <strong className="font-mono tabular-nums text-stone-950">{viewingOrderReceipt.orderDate}</strong>
                </div>
                <div>
                  <span className="text-stone-500">مرحله سفارش: </span>
                  <strong className="text-emerald-900">{getOrderStageMeta(viewingOrderReceipt.status).label}</strong>
                </div>
              </div>
            </div>

            {/* Buyer & Destination Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-stone-50 border border-stone-200 p-4 rounded-2xl text-xs print-break-avoid">
              <div className="space-y-1.5">
                <div className="font-extrabold text-stone-900 border-b border-stone-200 pb-1 mb-1">
                  مشخصات خریدار
                </div>
                <div>
                  <span className="text-stone-500">نام خریدار: </span>
                  <strong className="text-stone-900">{viewingOrderReceipt.customerName}</strong>
                </div>
                <div>
                  <span className="text-stone-500">شماره تماس: </span>
                  <strong className="font-mono tabular-nums text-stone-900" dir="ltr">{viewingOrderReceipt.phoneNumber}</strong>
                </div>
                <div>
                  <span className="text-stone-500">مقصد ارسال: </span>
                  <strong className="text-stone-900">{viewingOrderReceipt.province} - {viewingOrderReceipt.city}</strong>
                </div>
                {viewingOrderReceipt.distanceKm ? (
                  <div>
                    <span className="text-stone-500">مسافت مسیر: </span>
                    <strong className="text-sky-900 tabular-nums">حدود {viewingOrderReceipt.distanceKm.toLocaleString('fa-IR')} کیلومتر</strong>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="font-extrabold text-stone-900 border-b border-stone-200 pb-1 mb-1">
                  اطلاعات حمل و بارگیری
                </div>
                <div>
                  <span className="text-stone-500">روش ارسال: </span>
                  <strong className="text-stone-900">{formatDeliveryMethodFa(viewingOrderReceipt.deliveryMethod)}</strong>
                </div>
                <div>
                  <span className="text-stone-500">کد رهگیری بارنامه: </span>
                  <strong className="font-mono text-emerald-900">{viewingOrderReceipt.trackingNumber || 'در انتظار بارگیری'}</strong>
                </div>
                <div>
                  <span className="text-stone-500">نشانی تخلیه: </span>
                  <span className="text-stone-800">{viewingOrderReceipt.deliveryAddress}</span>
                </div>
              </div>
            </div>

            {/* Structured Itemized Table */}
            <div className="overflow-x-auto rounded-2xl border border-stone-300">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="bg-stone-100 border-b border-stone-300 text-stone-900 font-extrabold">
                    <th className="p-2.5 text-center w-10">ردیف</th>
                    <th className="p-2.5">شرح کالا</th>
                    <th className="p-2.5">بسته‌بندی</th>
                    <th className="p-2.5 text-center">تعداد</th>
                    <th className="p-2.5 text-left">فی واحد (تومان)</th>
                    <th className="p-2.5 text-left">جمع کل (تومان)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {viewingOrderReceipt.items.map((it, idx) => (
                    <tr key={it.id} className="bg-white">
                      <td className="p-2.5 text-center font-mono tabular-nums text-stone-500">
                        {(idx + 1).toLocaleString('fa-IR')}
                      </td>
                      <td className="p-2.5 font-bold text-stone-900">
                        <div>{it.product.name}</div>
                        {it.selectedPackage.commodityTotalToman !== undefined && (
                          <div className="text-[10px] font-normal text-stone-500 mt-0.5 tabular-nums">
                            خالص کالا: {it.selectedPackage.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {(it.selectedPackage.packagingTotalToman || 0).toLocaleString('fa-IR')} ت
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 text-stone-700">
                        {it.selectedPackage.title || it.selectedPackage.weightOrVolume}
                      </td>
                      <td className="p-2.5 text-center font-mono tabular-nums font-bold">
                        {it.quantity.toLocaleString('fa-IR')}
                      </td>
                      <td className="p-2.5 text-left font-mono tabular-nums text-stone-700">
                        {it.unitPrice.toLocaleString('fa-IR')}
                      </td>
                      <td className="p-2.5 text-left font-mono tabular-nums font-bold text-stone-950">
                        {it.totalPrice.toLocaleString('fa-IR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Financial Totals & Estimated Freight Notice */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print-break-avoid">
              <div className="flex-1 text-[10.5px] text-stone-600 bg-amber-50/70 border border-amber-200 rounded-2xl p-3 leading-relaxed">
                <strong className="text-amber-950 block mb-0.5">توجه درباره کرایه باربری:</strong>
                هزینه حمل و باربری درج‌شده در این پیش‌فاکتور <strong>«قیمت تخمینی»</strong> بر مبنای وزن تقریبی ({viewingOrderReceipt.totalWeightKg.toLocaleString('fa-IR')} کیلوگرم)
                {viewingOrderReceipt.distanceKm ? ` و مسافت حدود ${viewingOrderReceipt.distanceKm.toLocaleString('fa-IR')} کیلومتر` : ''} است و کرایه قطعی طبق نرخ روز باربری محاسبه می‌گردد.
              </div>

              <div className="w-full sm:w-72 bg-stone-50 border border-stone-200 rounded-2xl p-3.5 space-y-2 text-xs shrink-0">
                <div className="flex justify-between text-stone-700">
                  <span>جمع کل اقلام:</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {viewingOrderReceipt.subtotalToman.toLocaleString('fa-IR')} تومان
                  </span>
                </div>
                {viewingOrderReceipt.discountToman > 0 && (
                  <div className="flex justify-between text-amber-800 font-semibold">
                    <span>تخفیف بسته‌بندی و همکاری:</span>
                    <span className="font-mono tabular-nums">
                      - {viewingOrderReceipt.discountToman.toLocaleString('fa-IR')} تومان
                    </span>
                  </div>
                )}
                {(viewingOrderReceipt.adminDiscountToman || 0) > 0 && (
                  <div className="flex justify-between text-amber-800 font-bold">
                    <span>
                      تخفیف ویژه مدیریت{viewingOrderReceipt.adminDiscountPercent ? ` (${viewingOrderReceipt.adminDiscountPercent}٪)` : ''}
                      {viewingOrderReceipt.adminDiscountNote ? ` (${viewingOrderReceipt.adminDiscountNote})` : ''}:
                    </span>
                    <span className="font-mono tabular-nums">
                      - {(viewingOrderReceipt.adminDiscountToman || 0).toLocaleString('fa-IR')} تومان
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-stone-700">
                  <span>هزینه حمل و باربری (قیمت تخمینی):</span>
                  <span className="font-mono tabular-nums font-bold">
                    {viewingOrderReceipt.shippingEstimateToman > 0
                      ? `${viewingOrderReceipt.shippingEstimateToman.toLocaleString('fa-IR')} تومان`
                      : 'رایگان ✓'}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-sm pt-2 border-t-2 border-stone-900 text-emerald-900">
                  <span>مبلغ نهایی قابل پرداخت:</span>
                  <span className="font-mono tabular-nums">
                    {viewingOrderReceipt.finalPayableToman.toLocaleString('fa-IR')} تومان
                  </span>
                </div>
              </div>
            </div>

            {/* Official Workshop Stamp / Seal & Manager Signature */}
            <div className="pt-4 border-t border-stone-300 flex flex-col sm:flex-row items-center justify-between gap-4 print-break-avoid">
              <div className="text-[11px] text-stone-600 space-y-1 flex-1">
                <div className="font-extrabold text-stone-900">
                  تایید مدیریت کارگاه: {storeSettings.managerFullName || 'مهندس علی وفایی'}
                </div>
                {storeSettings.managerTitle && (
                  <div className="text-stone-700">{storeSettings.managerTitle}</div>
                )}
                <div className="text-[10.5px] text-stone-600">
                  📍 نشانی کارگاه: {(storeSettings.workshopAddress || storeSettings.managerAddress || 'خراسان رضوی، شهرستان گلبهار').trim()}
                </div>
                {storeSettings.supportPhone && (
                  <div className="text-[10.5px] font-mono tabular-nums text-stone-700" dir="ltr">
                    Tel: {storeSettings.supportPhone}
                  </div>
                )}
                {storeSettings.invoiceFooterNote && (
                  <div className="text-[10px] text-stone-500 pt-1">
                    {isIsiriStandardVisible(storeSettings)
                      ? storeSettings.invoiceFooterNote
                      : storeSettings.invoiceFooterNote
                          .replace(/شماره استاندارد ملی\s*ISIRI\s*13724\s*·?\s*/gi, '')
                          .replace(/ISIRI\s*13724\s*·?\s*/gi, '')
                          .trim()}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <StoreSealBadge
                  settings={storeSettings}
                  appLogoSrc={appLogoSrc}
                  size="lg"
                />
                <span className="text-[10px] font-bold text-stone-600">
                  مهر معتبر تایید فروش کارگاه
                </span>
              </div>
            </div>

            {/* Bottom Screen-Only Print Button */}
            <div className="pt-2 flex items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setViewingOrderReceipt(null)}
                className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs"
              >
                بستن
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 sm:flex-none px-6 py-2.5 bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs shadow flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ پیش‌فاکتور / ذخیره PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Unified Cart Quick Summary Bar */}
      {cart.length > 0 && mobileTab !== 'cart' && (
        <div
          className={`fixed bottom-4 z-30 pointer-events-none no-print ${
            isMobilePreview
              ? 'left-0 right-0 max-w-md mx-auto px-3'
              : 'left-4 right-4 sm:left-6 sm:right-auto sm:w-96'
          }`}
        >
          <button
            onClick={() => setMobileTab('cart')}
            className="pointer-events-auto w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-700 text-white rounded-2xl shadow-xl border border-emerald-600/60 flex items-center justify-between text-xs font-bold transition-all"
          >
            <div className="flex items-center gap-2">
              <span className="bg-amber-400 text-stone-950 font-mono font-extrabold px-2 py-0.5 rounded-lg text-[11px]">
                {cartTotals.totalItemsCount}
              </span>
              <span>سبد خرید واحد ({cart.length} نوع کالا)</span>
            </div>
            <span className="text-amber-300 font-bold flex items-center gap-1">
              <span>{cartTotals.finalPayableToman.toLocaleString('fa-IR')} ت</span>
              <span>· تکمیل سفارش ←</span>
            </span>
          </button>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialMode={authInitialMode}
        appLogoSrc={appLogoSrc}
        workshopName={storeSettings.workshopName}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={(user) => {
          onUserChange(user);
          if (user.role === 'admin' && onOpenAdminPanel) {
            onOpenAdminPanel();
          }
        }}
      />

      {/* Omnipresent Admin Live Storefront Editor Modal */}
      <AdminStorefrontLiveEditorModal
        target={adminEditTarget}
        storeSettings={storeSettings}
        products={products}
        onClose={() => setAdminEditTarget(null)}
        onApplied={(msg) => {
          setStoreSettings(loadStoreSettings());
          setProductOverrides(loadProductOverrides());
          setCartNotice(msg);
          window.setTimeout(() => {
            setCartNotice((prev) => (prev === msg ? null : prev));
          }, 4000);
        }}
      />

      {isConsultantsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setIsConsultantsModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl p-4 sm:p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-800">
              <div>
                <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  مشاوران تخصصی کارگاه {activeStoreName}
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  برای ارتباط مستقیم و مشاوره رایگان با کارشناس موردنظر تماس بگیرید
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsConsultantsModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-500 hover:text-stone-900 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 max-h-[60vh] overflow-y-auto">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-extrabold text-stone-900 dark:text-stone-100">
                    {storeSettings.agronomistName || `کارشناس ارشد ${activeStoreName}`}
                  </div>
                  <div className="text-[10.5px] text-emerald-800 dark:text-emerald-300">
                    {storeSettings.agronomistTitle || 'مشاور ارشد باغبانی و تغذیه خاک'}
                  </div>
                  <div className="font-mono text-[10.5px] text-stone-600 dark:text-stone-300 mt-0.5" dir="ltr">
                    {storeSettings.agronomistPhone || storeSettings.supportPhone}
                  </div>
                </div>
                <a
                  href={`tel:${normalizeDigits(storeSettings.agronomistPhone || storeSettings.supportPhone).replace(/[^\d+]/g, '') || '09151182490'}`}
                  className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[11px] shrink-0"
                >
                  تماس
                </a>
              </div>

              {activeWorkshopConsultants.map((cons) => (
                <div
                  key={cons.id}
                  className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-stone-900 dark:text-stone-100">{cons.name}</div>
                    <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400">
                      {cons.roleTitle}
                      {cons.specialty ? ` · ${cons.specialty}` : ''}
                    </div>
                    {cons.workingHours && (
                      <div className="text-[10px] text-stone-500 dark:text-stone-400">{cons.workingHours}</div>
                    )}
                    <div className="font-mono text-[10.5px] text-stone-600 dark:text-stone-300 mt-0.5" dir="ltr">
                      {cons.phone}
                    </div>
                  </div>
                  {cons.phone && (
                    <a
                      href={`tel:${normalizeDigits(cons.phone).replace(/[^\d+]/g, '')}`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[11px] shrink-0"
                    >
                      تماس
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
