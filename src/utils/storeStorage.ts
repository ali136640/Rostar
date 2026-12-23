import {
  AuditLogEntry,
  ContactLeadItem,
  CustomerOrder,
  NewsletterSubscriberItem,
  StockNotificationItem,
  StoreProduct,
  UserAccount,
  OrderStatus,
  WorkshopStoreSettings,
  PendingCloudSyncFlags,
  CouponCodeItem,
  LoyaltyClubConfig,
  LoyaltyClubTier,
  CustomerReviewItem,
  CustomerQuestionItem,
  WorkshopConsultantItem,
} from '../types/storefront';
import { formatWorkingHoursFa } from './formatFa';
import { getPackagePricingDivisor } from './pricingEngine';
import { notifyServerTelegramOrderStatus } from './telegramWebApp';
import {
  loadWorkshopData,
  saveWorkshopData,
  normalizeWorkshopState,
  getLastWorkshopWriteMs,
  setLastWorkshopWriteMs,
} from './storage';
import {
  buildClientTelegramFileStamp,
  formatClientBackupDateTimeLabel,
} from './deviceTime';
import { writeVoiceClipIndexFromBootstrap, VoiceClipIndexEntry } from './voiceClipStorage';
import { WorkshopAppState } from '../types/vermicompost';
import {
  resolveApiUrl,
  normalizeBaseUrl,
  sanitizeSafeHttpUrl,
  isStaticHostingEnvironment,
  resolveGithubOwnerRepoFromLocation,
  getApiBaseUrl,
  setRuntimeApiBaseUrl,
} from './apiBase';
import { DEFAULT_CUSTOMER_REVIEWS } from '../data/defaultCustomerReviews';
import { localizeLegacyCustomerReviewsToKhorasan } from '../utils/customerReviewsMigration';
import { GoldenTipItem } from '../data/agriculturalGoldenTips';
import { mergeGoldenTipsZeroWipe } from './goldenTipsHelper';
import { readOfflineCatalogMeta, warmCacheCatalogAssets } from './offlineCatalogCache';
import { getStoreProducts } from '../data/storefrontProducts';
import {
  setAdminSessionToken,
  getAdminSessionToken,
  clearAdminSessionToken,
  getAdminAuthHeaders,
  setCustomerSessionToken,
  getCustomerSessionToken,
  clearCustomerSessionToken,
  getCustomerAuthHeaders,
  getBestAvailableAuthHeaders,
} from './sessionTokenStore';

export {
  setAdminSessionToken,
  getAdminSessionToken,
  clearAdminSessionToken,
  getAdminAuthHeaders,
  setCustomerSessionToken,
  getCustomerSessionToken,
  clearCustomerSessionToken,
  getCustomerAuthHeaders,
  getBestAvailableAuthHeaders,
};

const USERS_STORAGE_KEY = 'safari_store_users_v3';
const CURRENT_USER_KEY = 'safari_store_current_user_v3';
const ORDERS_STORAGE_KEY = 'safari_store_orders_v3';
const ORDERS_SEEDED_KEY = 'safari_orders_seeded_v3';
const PRODUCTS_OVERRIDE_KEY = 'safari_store_products_override_v3';
const SETTINGS_STORAGE_KEY = 'safari_store_settings_v3';
const GOLDEN_TIPS_STORAGE_KEY = 'safari_golden_tips_v1';
const LAST_SYNC_TIMESTAMP_KEY = 'safari_store_last_sync_ts_v3';
const LAST_DB_VERSION_MS_KEY = 'safari_telegram_db_version_ms_v1';
const PENDING_CLOUD_SYNC_KEY = 'safari_pending_cloud_sync_v1';
const LEGACY_SAMPLE_ORDER_NUMBER = 'ORD-1403-1082';

export function loadGoldenTips(): GoldenTipItem[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(GOLDEN_TIPS_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return mergeGoldenTipsZeroWipe({ existingTips: parsed });
      }
    }
  } catch {
    // ignore storage errors
  }
  return mergeGoldenTipsZeroWipe({});
}

function mergeAndCacheGoldenTips(
  incomingTips?: GoldenTipItem[],
  voiceIndex?: Record<string, VoiceClipIndexEntry>
): GoldenTipItem[] {
  const existingTips = loadGoldenTips();
  const merged = mergeGoldenTipsZeroWipe({
    existingTips,
    incomingTips,
    voiceRecords: voiceIndex,
  });
  try {
    if (typeof localStorage !== 'undefined') {
      writeLocalStorageSafe(GOLDEN_TIPS_STORAGE_KEY, JSON.stringify(merged));
    }
  } catch {
    // ignore quota errors
  }
  return merged;
}

export const DEFAULT_BRAND_NAME = 'رُستار';

const LEGACY_WORKSHOP_NAME_RE =
  /^(?:گروه\s*(?:تولیدی\s*(?:و\s*)?)?زیست[\u200c\s]*فناوری\s*(?:مهندس\s*)?صفری|گروه\s*مهندس\s*صفری|کارگاه\s*(?:مرکزی\s*)?(?:مهندس\s*)?صفری|فروشگاه\s*(?:کود\s*)?(?:مهندس\s*)?صفری|گروه\s*تولیدی\s*و\s*زیست[\u200c\s]*فناوری)$/;

export function applyDynamicStoreBrand(
  text: string,
  brandName?: string | null
): string {
  const input = String(text ?? '');
  if (!input) return input;
  const brand = String(brandName || DEFAULT_BRAND_NAME).trim() || DEFAULT_BRAND_NAME;
  return input
    .replace(/گروه\s*تولیدی\s*و\s*زیست[\u200c\s]*فناوری\s*(?:مهندس\s*)?صفری/g, brand)
    .replace(/کارگاه\s*تولیدی\s*و\s*زیست[\u200c\s]*فناوری\s*(?:مهندس\s*)?صفری/g, `کارگاه ${brand}`)
    .replace(/گروه\s*زیست[\u200c\s]*فناوری\s*(?:مهندس\s*)?صفری/g, brand)
    .replace(/کارگاه\s*(?:مرکزی\s*)?زیست[\u200c\s]*فناوری\s*(?:مهندس\s*)?صفری/g, `کارگاه ${brand}`)
    .replace(/مجتمع\s*زیست[\u200c\s]*فناوری\s*و\s*تولیدی\s*صفری/g, `مجتمع تولیدی ${brand}`)
    .replace(/گروه\s*تولیدی\s*(?:مهندس\s*)?صفری/g, brand)
    .replace(/کارگاه\s*(?:مرکزی\s*)?(?:مهندس\s*)?صفری/g, `کارگاه ${brand}`)
    .replace(/فروشگاه\s*(?:کود\s*)?(?:مهندس\s*)?صفری/g, `فروشگاه ${brand}`)
    .replace(/گروه\s*مهندس\s*صفری/g, brand)
    .replace(/مجموعه\s*«?(?:مهندس\s*)?صفری»?/g, `مجموعه «${brand}»`)
    .replace(/سامانه\s*(?:فروشگاه\s*)?(?:مهندس\s*)?صفری/g, `سامانه ${brand}`)
    .replace(/سیستم\s*صفری/g, `سیستم ${brand}`)
    .replace(/بستر\s*مهندس\s*صفری/g, `بستر ${brand}`)
    .replace(/مهندس\s*علی\s*صفری/g, `تحریریه علمی ${brand}`)
    .replace(/مهندس\s*صفری/g, brand)
    .replace(/ورمیکمپوست\s*صفری/g, `ورمیکمپوست ${brand}`)
    .replace(/کود\s*ارگانیک\s*صفری/g, `کود ارگانیک ${brand}`)
    .replace(/(?:آزمایشگاهی|تضمینی|کیفیت|کارگاه|فروشگاه|صادراتی)\s+صفری/g, (m) =>
      m.replace('صفری', brand)
    )
    .replace(/روستار/g, 'رُستار')
    .replace(/(کارگاه|فروشگاه)\s+\1\s+/g, '$1 ');
}

export const DEFAULT_STORE_SETTINGS: WorkshopStoreSettings = {
  storeName: DEFAULT_BRAND_NAME,
  workshopName: DEFAULT_BRAND_NAME,
  appTagline: 'سامانه جامع فروشگاه و کارگاه زیست‌فناوری',
  appLogoDataUrl: '',
  pwaAppName: `فروشگاه ${DEFAULT_BRAND_NAME}`,
  pwaAppIconDataUrl: '',
  useLogoAsInvoiceSeal: false,
  enableInvoiceSeal: true,
  invoiceSealMode: 'text_stamp',
  invoiceSealImageDataUrl: '',
  invoiceSealTitle: DEFAULT_BRAND_NAME,
  invoiceSealSubtitle: 'مهر معتبر تایید فروش و بارگیری',
  invoiceSealCode: 'پروانه جهاد کشاورزی · ISIRI 13724',
  invoiceSealColor: '#065f46',
  trustBadgeMode: 'app_logo',
  trustBadgeImageDataUrl: '',
  trustBadgeTitle: 'نشان اعتبار و اصالت فروشگاه',
  managerFullName: 'مهندس علی وفایی',
  managerTitle: 'مدیریت کل مجموعه، نظارت کیفی و فروش',
  managerPhone: '۰۹۱۵۱۱۸۲۴۹۰',
  managerEmail: 'vafaii.ali@gmail.com',
  managerLicenseCode: 'جهاد کشاورزی · ISIRI 13724',
  managerProvince: 'خراسان رضوی',
  managerCity: 'گلبهار',
  managerProvinceCity: 'خراسان رضوی / گلبهار',
  managerAddress: 'خراسان رضوی، شهرستان گلبهار، شهرک صنعتی و محور مشهد-چناران',
  managerBioNote: 'تضمین اصالت، آنالیز آزمایشگاهی و ارسال مستقیم از کارگاه',
  workshopLat: 36.5644,
  workshopLng: 59.1705,
  qualityGuaranteeTitle: 'تضمین ۱۰۰٪ اصالت، خلوص و کیفیت آزمایشگاهی',
  qualityGuaranteeSubtitle: 'ارسال مستقیم از کارگاه گلبهار خراسان رضوی همراه برگه آنالیز معتبر COA و ضمانت بازگشت در صورت عدم تطابق',
  isiriStandardCode: 'ISIRI 13724',
  isiriBadgeEnabled: true,
  showWorkshopQualityAssurance: true,
  supportPhone: '۰۹۱۵۱۱۸۲۴۹۰',
  salesAdvisorName: 'مهندس اصغری',
  agronomistName: `کارشناس ارشد ${DEFAULT_BRAND_NAME}`,
  agronomistPhone: '۰۹۱۵۱۱۸۲۴۹۰',
  agronomistTitle: 'مشاور ارشد باغبانی و تغذیه خاک',
  workshopConsultants: [],
  workshopAddress: `خراسان رضوی، کیلومتر ۲۵ جاده مشهد-چناران، محدوده کارگاهی گلبهار، مجتمع تولیدی ${DEFAULT_BRAND_NAME}`,
  workingHours: 'شنبه تا پنجشنبه، ۰۸:۰۰ الی ۱۸:۰۰',
  adminUsername: 'Vafaii',
  adminPassword: '',
  minOrderNotice: 'امکان ارسال مستقیم از کارگاه با باربری بین‌شهری و وانت اختصاصی به سراسر کشور',
  storeHeroBadgeText: 'تولید استاندارد ISIRI · ارسال مستقیم از کارگاه',
  paymentCardNumber: '',
  paymentIban: '',
  paymentCardHolder: '',
  paymentBankName: '',
  paymentTermsNotice: 'پس از ثبت سفارش یکپارچه، پیش‌فاکتور فروش صادر و توسط مسئول کارگاه جهت هماهنگی ساعت بارگیری با شما تماس گرفته می‌شود.',
  invoiceFooterNote: 'شماره استاندارد ملی ISIRI 13724 · پروانه بهره‌برداری جهاد کشاورزی · تضمین کیفیت ۱۰۰٪',
  shippingSmallFee: 240000,
  shippingLightPickupFee: 650000,
  shippingHeavyPickupFee: 1150000,
  shippingMediumBaseFee: 600000,
  shippingTonFee: 1950000,
  shippingKhavarBaseFee: 2450000,
  shippingTruckBaseFee: 4200000,
  shippingTrailerBaseFee: 6800000,
  shippingPerKgMediumRate: 550,
  shippingBulkTonDiscountPercent: 12,
  shippingBaseDistanceKm: 50,
  shippingPerKmPickupRate: 9500,
  shippingPerKmHeavyPickupRate: 13500,
  shippingPerKmPerTonRate: 2400,
  freeShippingThresholdToman: 0,
  autoRecommendShipping: true,
  enableCalculator: true,
  showStockCountToCustomers: true,
  coreAppVersion: '2.5.0',
  coreUpdateSummary: '',
  githubPagesEnabled: false,
  githubOwner: '',
  githubRepo: '',
  githubBranch: 'main',
  githubCustomDomain: '',
  githubApiBaseUrl: '',
  githubOneWaySourcePushEnabled: false,
  telegramMenuOpenUrl: '',
  telegramWebAppUrl: '',
  telegramShareBaseUrl: '',
  telegramBotUsername: 'rostarbot',
  telegramChannelId: '',
  telegramChannelUrl: '',
  instagramUsername: 'rostar.store',
  instagramUrl: 'https://www.instagram.com/rostar.store/',
  androidAppDownloadUrl: 'https://958qdeqf.qwenwork.page/',
  androidAppButtonLabel: 'دانلود اپلیکیشن اندروید',
  seoTitleTemplate: '',
  seoDefaultDescription: '',
  seoKeywords: '',
  seoOgImageUrl: '',
  analyticsGa4Id: '',
  analyticsMatomoUrl: '',
  analyticsMatomoSiteId: '',
  analyticsMetaPixelId: '',
  admin2faEnabled: false,
  admin2faMethod: 'totp',
  encyclopediaArticles: [],
  customerQuestions: [],
  smartAutoResponder: {
    enabled: true,
    reviewAutoSuggest: true,
    reviewAutoPublish: false,
    instagramCommentAutoReply: true,
    instagramDmAutoReply: true,
    instagramAutoPublishMode: 'queue',
    agronomistPersona:
      `کارشناس ارشد تغذیه خاک و تولید کودهای آلی استاندارد ${DEFAULT_BRAND_NAME} با بیش از ۱۵ سال تجربه عملی در گلبهار خراسان رضوی`,
    useLiveProductCatalog: true,
    welcomeDmTemplate:
      `سلام و درود بر شما 🌱 برای دریافت مشاوره دوز دقیق مصرف یا لیست قیمت روز کارگاه ${DEFAULT_BRAND_NAME}، نوع محصول یا کشت خود را بفرمایید.`,
    cooldownMinutes: 15,
    maxRepliesPerHour: 25,
    keywordRules: [
      {
        id: 'rule-chalkood',
        keywords: ['چالکود', 'درخت', 'پسته', 'گردو', 'باغ', 'سیب', 'انار'],
        replyTemplate: `برای چالکود پاییزه و زمستانه درختان بالغ، ترکیب ۵ الی ۸ کیلوگرم ورمیکمپوست درجه ۱ ${DEFAULT_BRAND_NAME} + ۱.۵ کیلوگرم زئولیت شکری در یک‌سوم بیرونی سایه‌انداز درخت بالاترین جذب ریشه‌ای و کاهش شوری خاک را ایجاد می‌کند.`,
        sendDm: true,
        dmTemplate: 'درود 🌱 برای محاسبه دقیق میزان چالکود و برآورد کرایه تا شهر شما، بخش «محاسبه کود» فروشگاه را ببینید یا تعداد درختان را بفرمایید.',
        enabled: true,
      },
      {
        id: 'rule-houseplant',
        keywords: ['آپارتمانی', 'گلدان', 'پتوس', 'سانسوریا', 'زاموفیلیا', 'فیکوس', 'قلمه'],
        replyTemplate: 'برای گیاهان آپارتمانی از بستر سبک تفاله قهوه فرآوری‌شده و زئولیت همراه با ۱۵ تا ۲۰ درصد ورمیکمپوست سرند ۳ میلی‌متر و محلول‌پاشی/آبیاری هر ۲۱ روز با ورمی‌تی رقیق‌شده (۲۰ سی‌سی در ۱ لیتر آب بدون کلر) استفاده کنید.',
        sendDm: true,
        dmTemplate: 'سلام 🌿 بسته‌های ویژه گیاهان آپارتمانی و ورمی‌تی غلیظ کارگاه گلبهار با ارسال فوری آماده ثبت سفارش است.',
        enabled: true,
      },
      {
        id: 'rule-saline',
        keywords: ['شوری', 'EC', 'قلیایی', 'کم‌آبی', 'خشکی', 'زئولیت'],
        replyTemplate: 'برای کنترل شوری آب و خاک (EC بالا) و افزایش ۳۰ درصدی نگهداری رطوبت در منطقه ریشه، مخلوط ۱ قسمت زئولیت شکری کلینوپتیلولیت با ۳ قسمت ورمیکمپوست درجه ۱ توصیه می‌شود.',
        sendDm: true,
        dmTemplate: 'سلام 🌾 برای دریافت آنالیز آزمایشگاهی زئولیت و ورمیکمپوست استاندارد ISIRI 13724 با شماره ۰۹۱۵۱۱۸۲۴۹۰ تماس بگیرید یا در سایت ثبت سفارش کنید.',
        enabled: true,
      },
    ],
  },
  couponCodes: [
    {
      id: 'cpn-welcome10',
      code: 'SAFARI5',
      title: 'تخفیف آشنایی مشتریان جدید',
      discountType: 'percent',
      discountValue: 5,
      minOrderToman: 500000,
      maxDiscountToman: 1500000,
      active: true,
      publicVisible: true,
      firstOrderOnly: false,
      description: '۵٪ تخفیف ویژه برای اولین سفارش بالای ۵۰۰ هزار تومان',
    },
  ],
  loyaltyClubConfig: {
    enabled: true,
    pointsPerTenThousandToman: 1,
    pointsUnitToman: 10000,
    autoApproveReviews: true,
    welcomeBonusPoints: 25,
    tiers: [
      { id: 'tier-bronze', name: 'عضو برنزی', minPoints: 0, discountPercent: 0, badgeIcon: '🥉', perks: 'دریافت امتیاز خرید و دسترسی به کدهای تخفیف' },
      { id: 'tier-silver', name: 'عضو نقره‌ای', minPoints: 100, discountPercent: 3, badgeIcon: '🥈', perks: '۳٪ تخفیف دائمی باشگاه + اولویت بسته‌بندی' },
      { id: 'tier-gold', name: 'عضو طلایی', minPoints: 300, discountPercent: 6, badgeIcon: '🥇', perks: '۶٪ تخفیف دائمی باشگاه + مشاوره تغذیه رایگان' },
      { id: 'tier-diamond', name: 'عضو الماس (همکار ویژه)', minPoints: 700, discountPercent: 10, badgeIcon: '💎', perks: '۱۰٪ تخفیف دائمی پلکانی + اولویت بارگیری و ارسال' },
    ],
  },
  customerReviews: DEFAULT_CUSTOMER_REVIEWS,
  lastSyncedAt: new Date().toLocaleDateString('fa-IR'),
  autoRealtimeSync: true,
};

export const DEFAULT_ADMIN_USER: UserAccount = {
  id: 'usr-admin-vafaii',
  username: 'Vafaii',
  phoneNumber: '09151182490',
  password: '',
  fullName: `مدیریت کارگاه و فروشگاه ${DEFAULT_BRAND_NAME} (مهندس وفایی)`,
  role: 'admin',
  province: 'خراسان رضوی',
  city: 'گلبهار',
  address: `خراسان رضوی، کیلومتر ۲۵ جاده مشهد-چناران، محدوده کارگاهی گلبهار، مجتمع تولیدی ${DEFAULT_BRAND_NAME}`,
  createdAt: '۱۴۰۳/۰۱/۰۱',
};

export const INITIAL_ORDERS: CustomerOrder[] = [];

function filterOutLegacySampleOrders(orders: CustomerOrder[]): {
  cleaned: CustomerOrder[];
  hadLegacy: boolean;
} {
  let hadLegacy = false;
  const cleaned = orders.filter((o) => {
    const isLegacy =
      o.orderNumber === LEGACY_SAMPLE_ORDER_NUMBER ||
      (o.customerName === 'حاج رضا کریمی' && o.phoneNumber === '09123456789');
    if (isLegacy) hadLegacy = true;
    return !isLegacy;
  });
  return { cleaned, hadLegacy };
}

// =========================================================================
// UNIFIED CLOUD DB SYNC STATUS & MONOTONIC WRITE ENGINE
// Single Source of Truth: Telegram Cloud DB (localStorage acts solely as fast offline cache)
// =========================================================================

export type CloudSyncStatus = 'connecting' | 'synced' | 'syncing' | 'error' | 'offline';

export interface CloudSyncState {
  status: CloudSyncStatus;
  projectId: string;
  databaseId: string;
  lastSyncedAt: string | null;
  lastSyncedMs: number;
  errorMessage?: string;
  activeListeners: number;
  pendingDomains?: PendingCloudSyncFlags;
}

export const DB_SYNC_EVENT = 'safari_biotech_db_synced';
export const SYNC_STATUS_EVENT = 'safari_biotech_cloud_sync_status';
export const WORKSHOP_SYNC_EVENT = 'safari_biotech_workshop_synced';

export function getPendingCloudSyncState(): PendingCloudSyncFlags {
  try {
    const raw = localStorage.getItem(PENDING_CLOUD_SYNC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        settings: Boolean(parsed?.settings),
        products: Boolean(parsed?.products),
        workshop: Boolean(parsed?.workshop),
        lastModifiedFa: parsed?.lastModifiedFa,
      };
    }
  } catch {
    // ignore
  }
  return { settings: false, products: false, workshop: false };
}

export function hasAnyPendingCloudSync(): boolean {
  const p = getPendingCloudSyncState();
  return p.settings || p.products || p.workshop;
}

let currentSyncState: CloudSyncState = {
  status: 'connecting',
  projectId: 'Telegram Cloud DB',
  databaseId: 'telegram-bot-master',
  lastSyncedAt: getLastSyncTimestamp(),
  lastSyncedMs: 0,
  activeListeners: 0,
  pendingDomains: { settings: false, products: false, workshop: false },
};

// Monotonic write timestamps prevent stale in-flight snapshots from reverting new manager edits
const lastLocalWriteMs: Record<'settings' | 'products' | 'orders' | 'users' | 'workshop', number> = {
  settings: 0,
  products: 0,
  orders: 0,
  users: 0,
  workshop: 0,
};

// Serial write queues prevent out-of-order commits during rapid edits
const writeQueues: Record<'settings' | 'products' | 'orders' | 'users' | 'workshop', Promise<void>> = {
  settings: Promise.resolve(),
  products: Promise.resolve(),
  orders: Promise.resolve(),
  users: Promise.resolve(),
  workshop: Promise.resolve(),
};

function nextMonotonicMs(domain: keyof typeof lastLocalWriteMs): number {
  const ts = Math.max(Date.now(), lastLocalWriteMs[domain] + 1);
  lastLocalWriteMs[domain] = ts;
  return ts;
}

function enqueueWrite(
  domain: keyof typeof writeQueues,
  task: () => Promise<void>
): Promise<void> {
  const next = writeQueues[domain].then(task, task);
  writeQueues[domain] = next.catch(() => {});
  return next;
}

function updateSyncState(patch: Partial<CloudSyncState>) {
  currentSyncState = {
    ...currentSyncState,
    ...patch,
    pendingDomains: patch.pendingDomains ?? getPendingCloudSyncState(),
  };
  if (patch.status === 'synced') {
    const nowTime =
      new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) +
      ' - ' +
      new Date().toLocaleDateString('fa-IR');
    currentSyncState.lastSyncedAt = patch.lastSyncedAt || nowTime;
    currentSyncState.lastSyncedMs = Date.now();
    currentSyncState.errorMessage = undefined;
    try {
      localStorage.setItem(LAST_SYNC_TIMESTAMP_KEY, currentSyncState.lastSyncedAt);
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_STATUS_EVENT, { detail: currentSyncState }));
  }
}

export function markPendingCloudSync(
  domain: 'settings' | 'products' | 'workshop'
): PendingCloudSyncFlags {
  const curr = getPendingCloudSyncState();
  const next: PendingCloudSyncFlags = {
    ...curr,
    [domain]: true,
    lastModifiedFa: new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  };
  try {
    localStorage.setItem(PENDING_CLOUD_SYNC_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  updateSyncState({ pendingDomains: next });
  return next;
}

export function clearPendingCloudDomain(
  domain: 'settings' | 'products' | 'workshop'
): PendingCloudSyncFlags {
  const curr = getPendingCloudSyncState();
  const next: PendingCloudSyncFlags = {
    ...curr,
    [domain]: false,
  };
  try {
    localStorage.setItem(PENDING_CLOUD_SYNC_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  updateSyncState({ pendingDomains: next });
  return next;
}

export function clearPendingCloudSync(): PendingCloudSyncFlags {
  const cleared: PendingCloudSyncFlags = { settings: false, products: false, workshop: false };
  try {
    localStorage.setItem(PENDING_CLOUD_SYNC_KEY, JSON.stringify(cleared));
  } catch {
    // ignore
  }
  updateSyncState({ pendingDomains: cleared });
  return cleared;
}

export function getCloudSyncState(): CloudSyncState {
  return currentSyncState;
}

function notifyDbUpdated(source: string = 'local') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DB_SYNC_EVENT, { detail: { timestamp: Date.now(), source } }));
  }
}

function notifyWorkshopUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSHOP_SYNC_EVENT, { detail: { timestamp: Date.now() } }));
  }
}

export function getLastSyncTimestamp(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_TIMESTAMP_KEY);
  } catch {
    return null;
  }
}

// =========================================================================
// UNIFIED REALTIME TELEGRAM CLOUD DATABASE INITIALIZATION & SSE STREAM
// =========================================================================

let telegramSseSource: EventSource | null = null;
let networkListenersBound = false;
let telegramPollTimer: ReturnType<typeof setInterval> | null = null;
let telegramFocusBound = false;
let lastTelegramDbVersionMs = (() => {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const hasCore =
      Boolean(localStorage.getItem(SETTINGS_STORAGE_KEY)) ||
      Boolean(localStorage.getItem(PRODUCTS_OVERRIDE_KEY));
    if (!hasCore) return 0;
    return Number(localStorage.getItem(LAST_DB_VERSION_MS_KEY) || 0) || 0;
  } catch {
    return 0;
  }
})();
let lastAppliedRestoreMs = 0;
let telegramCloudOnline = false;

export function getStoredTelegramDbVersionMs(): number {
  return lastTelegramDbVersionMs;
}

function setAndPersistTelegramDbVersionMs(ver: number): void {
  if (!Number.isFinite(ver) || ver <= 0) return;
  lastTelegramDbVersionMs = ver;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_DB_VERSION_MS_KEY, String(ver));
    }
  } catch {
    // ignore storage errors
  }
}

const NETWORK_OFFLINE_MSG =
  'ارتباط با اینترنت موقتاً برقرار نشد؛ برنامه با حافظه کش محلی در حال اجرا است.';

function mergeOrdersUnion(
  localOrders: CustomerOrder[],
  remoteOrders: CustomerOrder[],
  deletedOrderNumbers: string[] = []
): CustomerOrder[] {
  const deletedSet = new Set(deletedOrderNumbers || []);
  const byNum = new Map<string, CustomerOrder>();
  for (const o of localOrders) {
    if (!o?.orderNumber || deletedSet.has(o.orderNumber)) continue;
    byNum.set(o.orderNumber, o);
  }
  for (const o of remoteOrders) {
    if (!o?.orderNumber || deletedSet.has(o.orderNumber)) continue;
    const existing = byNum.get(o.orderNumber);
    if (!existing || Number(o.updatedAtMs || 0) >= Number(existing.updatedAtMs || 0)) {
      byNum.set(o.orderNumber, o);
    }
  }
  return filterOutLegacySampleOrders(Array.from(byNum.values())).cleaned.sort(
    (a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0)
  );
}

function mergeUsersUnion(
  localUsers: UserAccount[],
  remoteUsers: UserAccount[],
  deletedUserIds: string[] = []
): UserAccount[] {
  const deletedSet = new Set(
    (deletedUserIds || []).flatMap((d) => {
      const s = String(d || '').trim();
      const n = normalizeDigits(s);
      return n ? [s, n] : [s];
    })
  );
  const isDeleted = (u: UserAccount) => {
    const p = normalizeDigits(u.phoneNumber || '');
    return deletedSet.has(u.id) || (p ? deletedSet.has(p) : false);
  };

  const byKey = new Map<string, UserAccount>();
  const keyOf = (u: UserAccount) =>
    normalizeDigits(u.phoneNumber || '') || u.username?.toLowerCase() || u.id;
  for (const u of localUsers) {
    if (!u || isDeleted(u)) continue;
    const k = keyOf(u);
    if (k) byKey.set(k, u);
  }
  for (const u of remoteUsers) {
    if (!u || isDeleted(u)) continue;
    const k = keyOf(u);
    if (!k) continue;
    const prev = byKey.get(k);
    if (!prev || Number(u.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
      byKey.set(k, {
        ...prev,
        ...u,
        password: u.password || prev?.password || '',
        telegramLinked: u.telegramLinked || prev?.telegramLinked,
        telegramUserId: u.telegramUserId || prev?.telegramUserId,
        telegramUsername: u.telegramUsername || prev?.telegramUsername,
        telegramFullName: u.telegramFullName || prev?.telegramFullName,
      });
    }
  }
  const list = Array.from(byKey.values());
  const settings = loadStoreSettings();
  const hasAdmin = list.some((u) => u.role === 'admin');
  const normalized = hasAdmin ? list : [DEFAULT_ADMIN_USER, ...list];
  const adminIdx = normalized.findIndex((u) => u.role === 'admin');
  if (adminIdx >= 0) {
    normalized[adminIdx] = {
      ...normalized[adminIdx],
      username: settings.adminUsername || 'Vafaii',
      password: '',
    };
  }
  return normalized;
}

async function hydrateFromPublicGithubLiveDb(
  forceFull = false
): Promise<{
  ok: boolean;
  hasData?: boolean;
  changed?: boolean;
  dbVersionMs?: number;
}> {
  const currentSettings = loadStoreSettings();
  const locRepo = resolveGithubOwnerRepoFromLocation();
  const owner = currentSettings.githubOwner || locRepo?.owner || 'ali136640';
  const repo = currentSettings.githubRepo || locRepo?.repo || 'Rostar';
  const altRepo =
    repo.toLowerCase() === 'rostar' && repo !== 'Rostar'
      ? 'Rostar'
      : repo === 'Rostar'
        ? 'rostar'
        : '';

  const candidates = [
    `./live-db.json?_t=${Date.now()}`,
    `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/gh-pages/live-db.json?_t=${Date.now()}`,
    ...(altRepo
      ? [`https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(altRepo)}/gh-pages/live-db.json?_t=${Date.now()}`]
      : []),
  ];

  for (const feedUrl of candidates) {
    try {
      const resp = await fetch(feedUrl, { cache: 'no-store' });
      if (!resp.ok) continue;
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        hasData?: boolean;
        dbVersionMs?: number;
        vermiPricePerKg?: number;
        settings?: Partial<WorkshopStoreSettings>;
        productOverrides?: Record<string, Partial<StoreProduct>>;
        voiceIndex?: Record<string, VoiceClipIndexEntry>;
        goldenTips?: GoldenTipItem[];
      } | null;
      if (!data || !data.ok) continue;

      const hadApiBaseBefore = Boolean(getApiBaseUrl());
      const discoveredApiBase = normalizeBaseUrl(data.settings?.githubApiBaseUrl);
      if (
        discoveredApiBase &&
        typeof window !== 'undefined' &&
        discoveredApiBase !== normalizeBaseUrl(window.location.origin)
      ) {
        setRuntimeApiBaseUrl(discoveredApiBase);
      }

      const remoteVer = Number(data.dbVersionMs || 0);
      if (!forceFull && remoteVer > 0 && remoteVer <= lastTelegramDbVersionMs) {
        updateSyncState({ status: 'synced' });
        if (!hadApiBaseBefore && isStaticHostingEnvironment() && getApiBaseUrl()) {
          setTimeout(() => {
            startUnifiedCloudSync();
          }, 50);
        }
        return { ok: true, hasData: Boolean(data.hasData), changed: false, dbVersionMs: remoteVer };
      }

      if (remoteVer > 0) {
        setAndPersistTelegramDbVersionMs(remoteVer);
      }

      if (data.settings && Object.keys(data.settings).length > 0) {
        const merged = sanitizeStoreSettings({
          ...DEFAULT_STORE_SETTINGS,
          ...currentSettings,
          ...data.settings,
          adminPassword: '',
        });
        writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      }

      if (data.productOverrides && typeof data.productOverrides === 'object') {
        writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify(data.productOverrides));
      }

      if (typeof data.vermiPricePerKg === 'number' && data.vermiPricePerKg > 0) {
        const ws = loadWorkshopData();
        if (ws.config.sellingPricePerKg !== data.vermiPricePerKg) {
          saveWorkshopData({
            ...ws,
            config: {
              ...ws.config,
              sellingPricePerKg: data.vermiPricePerKg,
            },
          });
          notifyWorkshopUpdated();
        }
      }

      if (data.voiceIndex && typeof data.voiceIndex === 'object') {
        writeVoiceClipIndexFromBootstrap(data.voiceIndex);
      }
      if ((data.goldenTips && Array.isArray(data.goldenTips)) || (data.voiceIndex && typeof data.voiceIndex === 'object')) {
        mergeAndCacheGoldenTips(data.goldenTips, data.voiceIndex);
      }

      telegramCloudOnline = true;
      updateSyncState({ status: 'synced', errorMessage: undefined });
      notifyDbUpdated('github-live-db');
      try {
        const latestSettings = loadStoreSettings();
        void warmCacheCatalogAssets(
          mergeProductsWithOverrides(getStoreProducts(), loadProductOverrides()),
          {
            dbVersionMs: remoteVer || lastTelegramDbVersionMs,
            extraUrls: [
              latestSettings.appLogoDataUrl,
              latestSettings.pwaAppIconDataUrl,
              latestSettings.trustBadgeImageDataUrl,
            ],
          }
        );
      } catch {
        // ignore offline warm errors
      }

      // Once static host discovers live backend URL, seamlessly switch into live SSE/API sync mode
      if (!hadApiBaseBefore && isStaticHostingEnvironment() && getApiBaseUrl()) {
        setTimeout(() => {
          startUnifiedCloudSync();
        }, 50);
      }

      return { ok: true, hasData: Boolean(data.hasData), changed: true, dbVersionMs: remoteVer };
    } catch {
      // try next candidate
    }
  }
  return { ok: false };
}

export async function syncFromTelegramCloudDb(
  forceFull = false,
  options?: { fresh?: boolean }
): Promise<{
  ok: boolean;
  hasData?: boolean;
  changed?: boolean;
  dbVersionMs?: number;
}> {
  if (isStaticHostingEnvironment() && !getApiBaseUrl()) {
    return hydrateFromPublicGithubLiveDb(forceFull);
  }

  try {
    const since = forceFull ? 0 : lastTelegramDbVersionMs;
    const freshParam = options?.fresh ? '&fresh=1' : '';
    const hasAdminToken = Boolean(getAdminSessionToken());
    const bootstrapEndpoint = hasAdminToken
      ? `/api/admin/bootstrap?since=${since}${freshParam}&_t=${Date.now()}`
      : `/api/telegram/db/bootstrap?since=${since}${freshParam}&_t=${Date.now()}`;
    const resp = await fetch(resolveApiUrl(bootstrapEndpoint), {
      cache: 'no-store',
      headers: {
        ...(hasAdminToken ? getAdminAuthHeaders() : {}),
        'Cache-Control': 'no-cache, no-store',
        Pragma: 'no-cache',
      },
    });
    const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || !contentType.includes('application/json')) {
      if (isStaticHostingEnvironment()) {
        return hydrateFromPublicGithubLiveDb(forceFull);
      }
      return { ok: false };
    }
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      unchanged?: boolean;
      hasData?: boolean;
      dbVersionMs?: number;
      restoredAtMs?: number;
      settings?: Partial<WorkshopStoreSettings>;
      productOverrides?: Record<string, Partial<StoreProduct>>;
      orders?: CustomerOrder[];
      deletedOrderNumbers?: string[];
      users?: UserAccount[];
      deletedUserIds?: string[];
      workshop?: WorkshopAppState | null;
      goldenTips?: GoldenTipItem[];
      voiceIndex?: Record<string, VoiceClipIndexEntry>;
    } | null;

    if (!data || !data.ok) {
      if (isStaticHostingEnvironment()) {
        return hydrateFromPublicGithubLiveDb(forceFull);
      }
      return { ok: false };
    }

    telegramCloudOnline = true;
    const dbVersionMs = Number(data.dbVersionMs || 0);
    const restoredAtMs = Number(data.restoredAtMs || 0);
    const isAuthoritativeRestore = restoredAtMs > 0 && restoredAtMs > lastAppliedRestoreMs;

    if (data.unchanged && !isAuthoritativeRestore) {
      if (data.hasData) {
        updateSyncState({ status: 'synced' });
        const offlineMetaNow = readOfflineCatalogMeta();
        if (dbVersionMs > 0 && offlineMetaNow.syncedDbVersionMs !== dbVersionMs) {
          try {
            const latestSettings = loadStoreSettings();
            void warmCacheCatalogAssets(
              mergeProductsWithOverrides(getStoreProducts(), loadProductOverrides()),
              {
                dbVersionMs,
                extraUrls: [
                  latestSettings.appLogoDataUrl,
                  latestSettings.pwaAppIconDataUrl,
                  latestSettings.trustBadgeImageDataUrl,
                ],
              }
            );
          } catch {
            // ignore offline cache warming errors
          }
        }
      }
      return { ok: true, hasData: Boolean(data.hasData), changed: false, dbVersionMs };
    }

    setAndPersistTelegramDbVersionMs(dbVersionMs);
    if (isAuthoritativeRestore) {
      applyRestoredBootstrapPayload(data);
      return { ok: true, hasData: true, changed: true, dbVersionMs };
    }

    if (!data.hasData) {
      const localOrders = loadCustomerOrders();
      const localOverrides = loadProductOverrides();
      const localSettings = loadStoreSettings();
      const hasMeaningfulLocal =
        Object.keys(localOverrides).length > 0 ||
        localOrders.length > 0 ||
        Boolean(localSettings.appLogoDataUrl) ||
        Boolean(localSettings.pwaAppIconDataUrl);
      if (hasMeaningfulLocal && getAdminSessionToken()) {
        const { adminPassword: _omitPw, ...safeSettings } = localSettings;
        await fetch(resolveApiUrl('/api/telegram/db/state'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            settings: safeSettings,
            productOverrides: localOverrides,
            orders: localOrders,
            users: loadUserAccounts().filter((u) => u.role !== 'admin'),
            workshop: loadWorkshopData(),
            pushNow: false,
          }),
        }).catch(() => null);
      }
      return { ok: true, hasData: false, changed: false, dbVersionMs };
    }

    if (data.settings && Object.keys(data.settings).length > 0) {
      const remoteMs = Number(data.settings.updatedAtMs || 0);
      if (!(lastLocalWriteMs.settings > 0 && remoteMs > 0 && remoteMs < lastLocalWriteMs.settings)) {
        const current = loadStoreSettings();
        const merged = sanitizeStoreSettings({
          ...DEFAULT_STORE_SETTINGS,
          ...current,
          ...data.settings,
          adminPassword: '',
        });
        writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
        syncAdminCredentialsInLocalUsers(merged);
      }
    }

    if (data.productOverrides && typeof data.productOverrides === 'object') {
      writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify(data.productOverrides));
    }

    if (Array.isArray(data.orders)) {
      const mergedOrders = mergeOrdersUnion(
        loadCustomerOrders(),
        data.orders,
        data.deletedOrderNumbers || []
      );
      localStorage.setItem(ORDERS_SEEDED_KEY, 'true');
      writeLocalStorageSafe(ORDERS_STORAGE_KEY, JSON.stringify(mergedOrders));
    }

    if (Array.isArray(data.users)) {
      const mergedUsers = mergeUsersUnion(
        loadUserAccounts(),
        data.users,
        data.deletedUserIds || []
      );
      writeLocalStorageSafe(USERS_STORAGE_KEY, JSON.stringify(mergedUsers));
    }

    if (data.workshop && typeof data.workshop === 'object') {
      const recentLocalWrite = Date.now() - getLastWorkshopWriteMs() < 20000;
      const localWs = loadWorkshopData();
      const localTs = Date.parse(localWs.lastUpdated || '') || 0;
      const remoteTs = Date.parse((data.workshop as any).lastUpdated || '') || 0;
      const remoteIsNewer = remoteTs > localTs + 500 || (localTs === 0 && remoteTs > 0);
      if (!recentLocalWrite && (forceFull || remoteIsNewer || localTs === 0)) {
        const normalizedWorkshop = normalizeWorkshopState(data.workshop);
        saveWorkshopData(normalizedWorkshop);
        notifyWorkshopUpdated();
      }
    }

    if (data.voiceIndex && typeof data.voiceIndex === 'object') {
      writeVoiceClipIndexFromBootstrap(data.voiceIndex);
    }

    if ((Array.isArray(data.goldenTips) && data.goldenTips.length > 0) || (data.voiceIndex && typeof data.voiceIndex === 'object')) {
      mergeAndCacheGoldenTips(data.goldenTips, data.voiceIndex);
    }

    updateSyncState({ status: 'synced' });
    notifyDbUpdated('telegram-cloud-db');
    try {
      const latestSettings = loadStoreSettings();
      void warmCacheCatalogAssets(
        mergeProductsWithOverrides(getStoreProducts(), loadProductOverrides()),
        {
          dbVersionMs,
          forceRefresh: forceFull,
          extraUrls: [
            latestSettings.appLogoDataUrl,
            latestSettings.pwaAppIconDataUrl,
            latestSettings.trustBadgeImageDataUrl,
          ],
        }
      );
    } catch {
      // ignore offline cache warming errors
    }
    return { ok: true, hasData: true, changed: true, dbVersionMs };
  } catch {
    if (isStaticHostingEnvironment()) {
      return hydrateFromPublicGithubLiveDb(forceFull);
    }
    telegramCloudOnline = false;
    updateSyncState({
      status: 'offline',
      errorMessage:
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'اتصال اینترنت برقرار نیست؛ در حال نمایش کاتالوگ و صفحات ذخیره‌شده.'
          : 'ارتباط لحظه‌ای با سرور برقرار نشد؛ نسخه آفلاین فعال است.',
    });
    return { ok: false };
  }
}

async function postOrderToTelegramDb(params: {
  action: 'upsert' | 'delete';
  order?: CustomerOrder;
  orderNumber?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/order'), {
      method: 'POST',
      headers: getBestAvailableAuthHeaders(),
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      telegramCloudOnline = true;
      if (typeof data.dbVersionMs === 'number') {
        lastTelegramDbVersionMs = Math.max(lastTelegramDbVersionMs, data.dbVersionMs);
      }
      return { ok: true };
    }
    return { ok: false, error: data?.error || 'خطا در ثبت سفارش روی سرور' };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

async function postUserToTelegramDb(
  user: UserAccount
): Promise<{ ok: boolean; error?: string; networkFailed?: boolean }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/user'), {
      method: 'POST',
      headers: getBestAvailableAuthHeaders(),
      body: JSON.stringify({ user }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      telegramCloudOnline = true;
      if (data.customerToken) {
        setCustomerSessionToken(String(data.customerToken));
      }
      if (typeof data.dbVersionMs === 'number') {
        lastTelegramDbVersionMs = Math.max(lastTelegramDbVersionMs, data.dbVersionMs);
      }
      return { ok: true };
    }
    return { ok: false, error: data?.error || 'ثبت یا ویرایش حساب کاربری تایید نشد.' };
  } catch {
    return { ok: false, networkFailed: true, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

async function postStateToTelegramDb(input: {
  settings?: WorkshopStoreSettings;
  productOverrides?: Record<string, Partial<StoreProduct>>;
  orders?: CustomerOrder[];
  users?: UserAccount[];
  workshop?: WorkshopAppState;
  pushNow?: boolean;
}): Promise<{
  ok: boolean;
  dbVersionMs?: number;
  settings?: WorkshopStoreSettings;
  productOverrides?: Record<string, Partial<StoreProduct>>;
  uploadedMediaCount?: number;
  jsonOnlyBackup?: boolean;
  error?: string;
}> {
  try {
    const now = new Date();
    const resp = await fetch(resolveApiUrl('/api/telegram/db/state'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        ...input,
        clientFileStamp: buildClientTelegramFileStamp(now),
        clientDateTimeLabel: formatClientBackupDateTimeLabel(now),
      }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'خطا در همگام‌سازی با پایگاه داده تلگرام' };
    }
    telegramCloudOnline = true;
    if (typeof data.dbVersionMs === 'number') {
      setAndPersistTelegramDbVersionMs(Math.max(lastTelegramDbVersionMs, data.dbVersionMs));
    }
    if (data.settings && Object.keys(data.settings).length > 0 && input.settings) {
      const merged = sanitizeStoreSettings({
        ...DEFAULT_STORE_SETTINGS,
        ...input.settings,
        ...data.settings,
      });
      writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    }
    if (data.productOverrides && input.productOverrides) {
      writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify(data.productOverrides));
    }
    const uploadedMediaCount = Number(data.uploadedMediaCount || 0);
    return {
      ok: true,
      dbVersionMs: data.dbVersionMs,
      settings: data.settings,
      productOverrides: data.productOverrides,
      uploadedMediaCount,
      jsonOnlyBackup: uploadedMediaCount === 0,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور تلگرام' };
  }
}

export function startUnifiedCloudSync(): () => void {
  // Tear down any previous SSE / poll subscriptions cleanly before re-attaching
  stopUnifiedCloudSync();

  const staticWithoutDirectApi = isStaticHostingEnvironment() && !getApiBaseUrl();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    updateSyncState({
      status: 'offline',
      errorMessage: NETWORK_OFFLINE_MSG,
    });
  } else {
    updateSyncState({ status: telegramCloudOnline ? 'synced' : 'connecting', errorMessage: undefined });
  }

  // Initial immediate hydration (Telegram Cloud DB or GitHub Pages live-db.json feed)
  void syncFromTelegramCloudDb(true);

  if (typeof window !== 'undefined') {
    if (!staticWithoutDirectApi && typeof EventSource !== 'undefined') {
      try {
        const es = new EventSource(resolveApiUrl('/api/telegram/db/events'));
        telegramSseSource = es;

        es.addEventListener('connected', (ev: MessageEvent) => {
          telegramCloudOnline = true;
          updateSyncState({ status: 'synced', activeListeners: 1, errorMessage: undefined });
          try {
            const payload = JSON.parse(String(ev.data || '{}'));
            const remoteVersion = Number(payload?.dbVersionMs || 0);
            if (remoteVersion > lastTelegramDbVersionMs) {
              void syncFromTelegramCloudDb(false, { fresh: true });
            }
          } catch {
            void syncFromTelegramCloudDb(false);
          }
        });

        es.addEventListener('db_update', (ev: MessageEvent) => {
          try {
            const payload = JSON.parse(String(ev.data || '{}'));
            const remoteVersion = Number(payload?.dbVersionMs || 0);
            const remoteRestored = Number(payload?.restoredAtMs || 0);
            const isRestoreEvent =
              (Array.isArray(payload?.domains) && payload.domains.includes('restored')) ||
              remoteRestored > lastAppliedRestoreMs;
            if (isRestoreEvent) {
              void syncFromTelegramCloudDb(true, { fresh: true });
            } else if (remoteVersion > lastTelegramDbVersionMs) {
              void syncFromTelegramCloudDb(false);
            }
          } catch {
            void syncFromTelegramCloudDb(false);
          }
        });

        es.onerror = () => {
          updateSyncState({ activeListeners: 0 });
        };
      } catch {
        // Fallback safety poll covers environments without EventSource
      }
    }

    const pollIntervalMs = staticWithoutDirectApi ? 12000 : 5000;
    telegramPollTimer = setInterval(() => {
      if (navigator.onLine !== false) {
        void syncFromTelegramCloudDb(false);
      }
    }, pollIntervalMs);

    if (!telegramFocusBound) {
      telegramFocusBound = true;
      const triggerResumeSync = () => {
        if (navigator.onLine !== false) {
          void syncFromTelegramCloudDb(false, { fresh: true });
        }
      };
      window.addEventListener('focus', triggerResumeSync);
      window.addEventListener('pageshow', triggerResumeSync);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerResumeSync();
        }
      });
      try {
        (window as any).Telegram?.WebApp?.onEvent?.('activated', triggerResumeSync);
      } catch {
        // ignore if outside Telegram WebApp
      }
    }

    if (!networkListenersBound) {
      networkListenersBound = true;
      window.addEventListener('offline', () => {
        stopUnifiedCloudSync();
        updateSyncState({
          status: 'offline',
          errorMessage: 'اتصال اینترنت برقرار نیست؛ برنامه در حالت آفلاین با کش محلی فعال است.',
        });
      });
      window.addEventListener('online', () => {
        startUnifiedCloudSync();
      });
    }
  }

  return stopUnifiedCloudSync;
}

export function stopUnifiedCloudSync(): void {
  if (telegramSseSource) {
    try {
      telegramSseSource.close();
    } catch {
      // ignore
    }
    telegramSseSource = null;
  }
  if (telegramPollTimer) {
    clearInterval(telegramPollTimer);
    telegramPollTimer = null;
  }
  updateSyncState({ activeListeners: 0 });
}

/**
 * Full Cloud Sync Exclusively via Telegram Cloud Database (Real-Time, Unlimited)
 */
export async function syncAllToCloudDb(): Promise<{
  ok: boolean;
  uploadedMediaCount?: number;
  jsonOnlyBackup?: boolean;
  error?: string;
}> {
  updateSyncState({ status: 'syncing', errorMessage: undefined });

  const settings = loadStoreSettings();
  const overrides = loadProductOverrides();
  const orders = loadCustomerOrders();
  const users = loadUserAccounts();
  const workshop = loadWorkshopData();

  const tgRes = await postStateToTelegramDb({
    settings,
    productOverrides: overrides,
    orders,
    users,
    workshop,
    pushNow: true,
  });

  if (tgRes.ok) {
    clearPendingCloudSync();
    updateSyncState({ status: 'synced', errorMessage: undefined });
    notifyDbUpdated('telegram-cloud-manual-sync');
    return {
      ok: true,
      uploadedMediaCount: tgRes.uploadedMediaCount ?? 0,
      jsonOnlyBackup: tgRes.jsonOnlyBackup ?? ((tgRes.uploadedMediaCount ?? 0) === 0),
    };
  }

  const errMsg = tgRes.error || 'خطا در همگام‌سازی با پایگاه داده تلگرام';
  updateSyncState({ status: 'error', errorMessage: errMsg });
  return { ok: false, error: errMsg };
}

/**
 * Explicit manual publish: pins the staged snapshot to Telegram Cloud DB on demand.
 */
export async function publishPendingUpdatesToTelegram(): Promise<{
  ok: boolean;
  error?: string;
}> {
  updateSyncState({ status: 'syncing', errorMessage: undefined });
  try {
    const now = new Date();
    const resp = await fetch(resolveApiUrl('/api/telegram/db/pin-master'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        clientFileStamp: buildClientTelegramFileStamp(now),
        clientDateTimeLabel: formatClientBackupDateTimeLabel(now),
      }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      telegramCloudOnline = true;
      clearPendingCloudSync();
      updateSyncState({ status: 'synced', errorMessage: undefined });
      notifyDbUpdated('telegram-cloud-manual-publish');
      return { ok: true };
    }
    const errMsg = data?.error || 'خطا در انتشار تغییرات در تلگرام';
    updateSyncState({ status: 'error', errorMessage: errMsg });
    return { ok: false, error: errMsg };
  } catch (err: any) {
    const errMsg = err?.message || 'ارتباط با سرور برای انتشار برقرار نشد.';
    updateSyncState({ status: 'error', errorMessage: errMsg });
    return { ok: false, error: errMsg };
  }
}

/**
 * Unified upload-once media helper: hashes/deduplicates and stores images via Telegram Media DB
 * with seamless compressed data-URL fallback when offline.
 */
export async function uploadMediaUnifiedToTelegram(input: {
  dataUrl: string;
  filenameHint?: string;
  prefix?: string;
  caption?: string;
}): Promise<{
  ok: boolean;
  url: string;
  deduplicated?: boolean;
  telegramSynced?: boolean;
  offlineFallback?: boolean;
  warning?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/media-upload'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify(input),
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok && typeof json.url === 'string') {
      return {
        ok: true,
        url: json.url,
        deduplicated: Boolean(json.deduplicated),
        telegramSynced: Boolean(json.telegramSynced),
      };
    }
    if (resp.status === 401 || resp.status === 403 || resp.status === 400) {
      return {
        ok: false,
        url: '',
        error: json?.error || 'آپلود تصویر رد شد.',
      };
    }
  } catch {
    // Offline or static hosting — fall back to compressed dataUrl for later sync
  }
  if (input.dataUrl.startsWith('data:image/')) {
    return {
      ok: true,
      url: input.dataUrl,
      offlineFallback: true,
      warning: 'سرور در دسترس نیست؛ تصویر در حافظه محلی ذخیره شد و پس از انتشار به تلگرام منتقل می‌شود.',
    };
  }
  return {
    ok: false,
    url: '',
    error: 'ارتباط با سرور برای آپلود فایل برقرار نشد.',
  };
}

// Stage workshop formulation state locally & on server; push to Telegram only when pushNow is true
export async function syncWorkshopStateToCloud(
  state: WorkshopAppState,
  options?: { pushNow?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  nextMonotonicMs('workshop');
  setLastWorkshopWriteMs(Date.now());
  saveWorkshopData(state);
  const shouldPushNow = Boolean(options?.pushNow);
  updateSyncState({ status: 'syncing' });
  const tgRes = await postStateToTelegramDb({
    workshop: state,
    pushNow: shouldPushNow,
  });
  if (tgRes.ok) {
    if (shouldPushNow) {
      clearPendingCloudDomain('workshop');
    } else {
      markPendingCloudSync('workshop');
    }
    updateSyncState({ status: 'synced', errorMessage: undefined });
    return { ok: true };
  }
  markPendingCloudSync('workshop');
  const errMsg = tgRes.error || 'خطا در همگام‌سازی اطلاعات کارگاه با تلگرام';
  updateSyncState({
    status: 'error',
    errorMessage: errMsg,
  });
  return { ok: false, error: errMsg };
}

// =========================================================================
// SETTINGS PERSISTENCE (TELEGRAM-CLOUD-AUTHORITATIVE)
// =========================================================================

function syncAdminCredentialsInLocalUsers(settings: WorkshopStoreSettings) {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const adminIndex = parsed.findIndex((u: UserAccount) => u.role === 'admin');
        if (adminIndex >= 0) {
          parsed[adminIndex].username = settings.adminUsername || 'Vafaii';
          parsed[adminIndex].password = '';
          if (settings.managerFullName) {
            parsed[adminIndex].fullName = settings.managerFullName;
          }
          if (settings.managerPhone) {
            parsed[adminIndex].phoneNumber = normalizeDigits(settings.managerPhone) || parsed[adminIndex].phoneNumber;
          }
          if (settings.managerAddress || settings.workshopAddress) {
            parsed[adminIndex].address = settings.managerAddress || settings.workshopAddress;
          }
          localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    }

    // Keep currently signed-in admin session profile details updated without logging them out
    const rawCurrent = localStorage.getItem(CURRENT_USER_KEY);
    if (rawCurrent) {
      const curr = JSON.parse(rawCurrent) as UserAccount;
      if (curr?.role === 'admin') {
        const updatedCurr: UserAccount = {
          ...curr,
          username: settings.adminUsername || curr.username,
          password: '',
          fullName: settings.managerFullName || curr.fullName,
          phoneNumber: settings.managerPhone ? normalizeDigits(settings.managerPhone) : curr.phoneNumber,
          address: settings.managerAddress || settings.workshopAddress || curr.address,
        };
        localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updatedCurr));
      }
    }
  } catch {
    // ignore
  }
}

function cleanLegacyTermsInText(val?: string): string | undefined {
  if (typeof val !== 'string') return val;
  return val
    .replace(/پیش[\u200c\s]*فاکتور\s*رسمی/g, 'پیش‌فاکتور فروش')
    .replace(/مهر\s*رسمی/g, 'مهر معتبر')
    .replace(/لوگوی\s*رسمی/g, 'لوگوی اصلی')
    .replace(/کارخانه‌ای/g, 'کارگاهی')
    .replace(/درب\s*کارخانه/g, 'درب کارگاه')
    .replace(/از\s*کارخانه/g, 'از کارگاه')
    .replace(/کل\s*کارخانه/g, 'کل مجموعه')
    .replace(/کارخانه/g, 'کارگاه')
    .replace(/روستار/g, 'رُستار')
    .replace(/\s*رسمی\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function resolveStoreName(settings?: Partial<WorkshopStoreSettings> | null): string {
  const rawStore = String(settings?.storeName || '').trim();
  const rawWorkshop = String(settings?.workshopName || '').trim();
  const cleanBrand = (val: string) =>
    !val || LEGACY_WORKSHOP_NAME_RE.test(val) ? '' : val;
  return (
    cleanBrand(rawStore) ||
    cleanBrand(rawWorkshop) ||
    DEFAULT_BRAND_NAME
  );
}

export function sanitizeStoreSettings(input: WorkshopStoreSettings): WorkshopStoreSettings {
  const cleanedStoreName = cleanLegacyTermsInText(input.storeName);
  const cleanedWorkshopName = cleanLegacyTermsInText(input.workshopName);
  const normalizedStoreBrand =
    cleanedStoreName && !LEGACY_WORKSHOP_NAME_RE.test(cleanedStoreName) ? cleanedStoreName : '';
  const normalizedWorkshopBrand =
    cleanedWorkshopName && !LEGACY_WORKSHOP_NAME_RE.test(cleanedWorkshopName) ? cleanedWorkshopName : '';
  const effectiveBrandName = normalizedStoreBrand || normalizedWorkshopBrand || DEFAULT_BRAND_NAME;

  const rawSealTitle = cleanLegacyTermsInText(input.invoiceSealTitle);
  const effectiveSealTitle =
    rawSealTitle && !LEGACY_WORKSHOP_NAME_RE.test(rawSealTitle)
      ? applyDynamicStoreBrand(rawSealTitle, effectiveBrandName)
      : effectiveBrandName;

  const rawPwaName = typeof input.pwaAppName === 'string' ? input.pwaAppName.trim() : '';
  const effectivePwaName =
    rawPwaName && !LEGACY_WORKSHOP_NAME_RE.test(rawPwaName) && rawPwaName !== 'ورمیکمپوست صفری'
      ? applyDynamicStoreBrand(rawPwaName, effectiveBrandName)
      : `فروشگاه ${effectiveBrandName}`;

  const rawManagerFull = typeof input.managerFullName === 'string' ? input.managerFullName.trim() : '';
  const effectiveManagerFull =
    !rawManagerFull || rawManagerFull === 'مهندس علی وفایی / مهندس صفری'
      ? DEFAULT_STORE_SETTINGS.managerFullName
      : applyDynamicStoreBrand(rawManagerFull, effectiveBrandName);

  const rawAgronomist = typeof input.agronomistName === 'string' ? input.agronomistName.trim() : '';
  const effectiveAgronomist =
    !rawAgronomist || rawAgronomist === 'مهندس صفری'
      ? `کارشناس ارشد ${effectiveBrandName}`
      : applyDynamicStoreBrand(rawAgronomist, effectiveBrandName);

  const rawWorkshopAddress = typeof input.workshopAddress === 'string' ? input.workshopAddress : '';

  return {
    ...input,
    storeName: effectiveBrandName,
    workshopName: normalizedWorkshopBrand || effectiveBrandName,
    pwaAppName: effectivePwaName,
    appTagline: cleanLegacyTermsInText(input.appTagline),
    invoiceSealTitle: effectiveSealTitle,
    invoiceSealSubtitle: cleanLegacyTermsInText(input.invoiceSealSubtitle),
    trustBadgeTitle: cleanLegacyTermsInText(input.trustBadgeTitle),
    managerFullName: effectiveManagerFull,
    managerTitle: cleanLegacyTermsInText(input.managerTitle),
    managerBioNote: cleanLegacyTermsInText(input.managerBioNote),
    agronomistName: effectiveAgronomist,
    minOrderNotice: cleanLegacyTermsInText(input.minOrderNotice) || DEFAULT_STORE_SETTINGS.minOrderNotice,
    storeHeroBadgeText: cleanLegacyTermsInText(input.storeHeroBadgeText),
    paymentCardNumber: normalizeDigits(String(input.paymentCardNumber || '')).trim(),
    paymentIban: normalizeDigits(String(input.paymentIban || '')).toUpperCase().trim(),
    paymentCardHolder: cleanLegacyTermsInText(input.paymentCardHolder) || '',
    paymentBankName: cleanLegacyTermsInText(input.paymentBankName) || '',
    paymentTermsNotice: cleanLegacyTermsInText(input.paymentTermsNotice),
    invoiceFooterNote: cleanLegacyTermsInText(input.invoiceFooterNote),
    githubPagesEnabled: Boolean(input.githubPagesEnabled),
    githubOwner: String(input.githubOwner || '').trim().replace(/[^a-zA-Z0-9._-]/g, ''),
    githubRepo: (() => {
      const cleaned = String(input.githubRepo || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
      return cleaned.toLowerCase() === 'fertilierstore' ? 'rostar' : cleaned;
    })(),
    githubBranch: String(input.githubBranch || 'main').trim().replace(/[^a-zA-Z0-9._/-]/g, '') || 'main',
    githubCustomDomain: String(input.githubCustomDomain || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, ''),
    githubApiBaseUrl: normalizeBaseUrl(input.githubApiBaseUrl),
    githubOneWaySourcePushEnabled: Boolean(input.githubOneWaySourcePushEnabled),
    telegramMenuOpenUrl: (() => {
      const raw = String(input.telegramMenuOpenUrl || '').trim();
      if (!raw) return '';
      if (/^https?:\/\/ali136640\.github\.io\/(?:fertilierstore|rostar)\/?$/i.test(raw)) {
        return 'https://ali136640.github.io/Rostar/';
      }
      if (/^https?:\/\/[^/]+\.github\.io\/[^/?#]+$/i.test(raw)) {
        return `${raw}/`;
      }
      const normalized = sanitizeSafeHttpUrl(raw);
      return normalized || normalizeBaseUrl(raw);
    })(),
    telegramWebAppUrl: (() => {
      const clean = normalizeBaseUrl(input.telegramWebAppUrl);
      return /^https?:\/\/ali136640\.github\.io\/fertilierstore$/i.test(clean)
        ? 'https://ali136640.github.io/Rostar'
        : clean;
    })(),
    telegramShareBaseUrl: (() => {
      const clean = normalizeBaseUrl(input.telegramShareBaseUrl);
      return /^https?:\/\/ali136640\.github\.io\/fertilierstore$/i.test(clean)
        ? 'https://ali136640.github.io/Rostar'
        : clean;
    })(),
    telegramBotUsername: (() => {
      const cleaned = String(input.telegramBotUsername || DEFAULT_STORE_SETTINGS.telegramBotUsername || 'rostarbot')
        .trim()
        .replace(/^@+/, '');
      return cleaned.toLowerCase() === 'fertilierstorebot' ? 'rostarbot' : cleaned;
    })(),
    instagramUsername: (() => {
      const cleaned = String(input.instagramUsername || DEFAULT_STORE_SETTINGS.instagramUsername || 'rostar.store')
        .trim()
        .replace(/^@+/, '');
      return /^fertilier\.?store$/i.test(cleaned) ? 'rostar.store' : cleaned;
    })(),
    workshopAddress: applyDynamicStoreBrand(rawWorkshopAddress, effectiveBrandName),
    workingHours: formatWorkingHoursFa(input.workingHours || DEFAULT_STORE_SETTINGS.workingHours),
    instagramUrl: (() => {
      const normalizedIgUrl = normalizeBaseUrl(input.instagramUrl) || DEFAULT_STORE_SETTINGS.instagramUrl || '';
      return /instagram\.com\/fertilier\.?store\/?$/i.test(normalizedIgUrl)
        ? 'https://www.instagram.com/rostar.store/'
        : normalizedIgUrl;
    })(),
    androidAppDownloadUrl:
      typeof input.androidAppDownloadUrl === 'string'
        ? input.androidAppDownloadUrl.trim() === ''
          ? ''
          : sanitizeSafeHttpUrl(input.androidAppDownloadUrl)
        : DEFAULT_STORE_SETTINGS.androidAppDownloadUrl,
    androidAppButtonLabel:
      typeof input.androidAppButtonLabel === 'string'
        ? input.androidAppButtonLabel.trim().slice(0, 80)
        : DEFAULT_STORE_SETTINGS.androidAppButtonLabel,
    telegramChannelId: String(input.telegramChannelId || '').trim(),
    telegramChannelUrl: normalizeBaseUrl(input.telegramChannelUrl),
    seoTitleTemplate: typeof input.seoTitleTemplate === 'string' ? input.seoTitleTemplate.trim() : '',
    seoDefaultDescription: typeof input.seoDefaultDescription === 'string' ? input.seoDefaultDescription.trim() : '',
    seoKeywords: typeof input.seoKeywords === 'string' ? input.seoKeywords.trim() : '',
    seoOgImageUrl: normalizeBaseUrl(input.seoOgImageUrl),
    analyticsGa4Id: String(input.analyticsGa4Id || '').trim(),
    analyticsMatomoUrl: normalizeBaseUrl(input.analyticsMatomoUrl),
    analyticsMatomoSiteId: String(input.analyticsMatomoSiteId || '').trim(),
    analyticsMetaPixelId: String(input.analyticsMetaPixelId || '').trim(),
    admin2faEnabled: Boolean(input.admin2faEnabled),
    admin2faMethod:
      input.admin2faMethod === 'telegram' || input.admin2faMethod === 'both' ? input.admin2faMethod : 'totp',
    workshopLat:
      typeof input.workshopLat === 'number' && Number.isFinite(input.workshopLat)
        ? input.workshopLat
        : DEFAULT_STORE_SETTINGS.workshopLat,
    workshopLng:
      typeof input.workshopLng === 'number' && Number.isFinite(input.workshopLng)
        ? input.workshopLng
        : DEFAULT_STORE_SETTINGS.workshopLng,
    qualityGuaranteeTitle:
      typeof input.qualityGuaranteeTitle === 'string' && input.qualityGuaranteeTitle.trim()
        ? input.qualityGuaranteeTitle.trim()
        : DEFAULT_STORE_SETTINGS.qualityGuaranteeTitle,
    qualityGuaranteeSubtitle:
      typeof input.qualityGuaranteeSubtitle === 'string' && input.qualityGuaranteeSubtitle.trim()
        ? input.qualityGuaranteeSubtitle.trim()
        : DEFAULT_STORE_SETTINGS.qualityGuaranteeSubtitle,
    isiriStandardCode:
      typeof input.isiriStandardCode === 'string' && input.isiriStandardCode.trim()
        ? input.isiriStandardCode.trim()
        : DEFAULT_STORE_SETTINGS.isiriStandardCode,
    isiriBadgeEnabled: input.isiriBadgeEnabled !== false,
    showWorkshopQualityAssurance: input.showWorkshopQualityAssurance !== false,
    enamadId: typeof input.enamadId === 'string' ? input.enamadId.trim().slice(0, 64) : '',
    enamadLinkUrl:
      typeof input.enamadLinkUrl === 'string' && input.enamadLinkUrl.trim()
        ? normalizeBaseUrl(input.enamadLinkUrl)
        : '',
    enamadShowCode: input.enamadShowCode !== false,
    enamadDisplayCode:
      typeof input.enamadDisplayCode === 'string'
        ? input.enamadDisplayCode.trim().slice(0, 120)
        : '',
    enamadEmbedHtml:
      typeof input.enamadEmbedHtml === 'string'
        ? input.enamadEmbedHtml.trim().slice(0, 2000)
        : '',
    encyclopediaArticles: Array.isArray(input.encyclopediaArticles) ? input.encyclopediaArticles : [],
    smartAutoResponder: input.smartAutoResponder
      ? {
          ...DEFAULT_STORE_SETTINGS.smartAutoResponder!,
          ...input.smartAutoResponder,
          agronomistPersona: applyDynamicStoreBrand(
            input.smartAutoResponder.agronomistPersona || DEFAULT_STORE_SETTINGS.smartAutoResponder!.agronomistPersona,
            effectiveBrandName
          ),
          welcomeDmTemplate: applyDynamicStoreBrand(
            input.smartAutoResponder.welcomeDmTemplate || DEFAULT_STORE_SETTINGS.smartAutoResponder!.welcomeDmTemplate,
            effectiveBrandName
          ),
          keywordRules: Array.isArray(input.smartAutoResponder.keywordRules)
            ? input.smartAutoResponder.keywordRules.map((kr) => ({
                ...kr,
                replyTemplate: applyDynamicStoreBrand(kr.replyTemplate || '', effectiveBrandName),
                dmTemplate: kr.dmTemplate ? applyDynamicStoreBrand(kr.dmTemplate, effectiveBrandName) : kr.dmTemplate,
              }))
            : DEFAULT_STORE_SETTINGS.smartAutoResponder!.keywordRules,
        }
      : DEFAULT_STORE_SETTINGS.smartAutoResponder,
    couponCodes: Array.isArray(input.couponCodes) ? input.couponCodes : DEFAULT_STORE_SETTINGS.couponCodes,
    loyaltyClubConfig: input.loyaltyClubConfig
      ? {
          ...DEFAULT_STORE_SETTINGS.loyaltyClubConfig!,
          ...input.loyaltyClubConfig,
          pointsUnitToman: Math.max(
            1000,
            Number(input.loyaltyClubConfig.pointsUnitToman) ||
              DEFAULT_STORE_SETTINGS.loyaltyClubConfig!.pointsUnitToman ||
              10000
          ),
          tiers:
            Array.isArray(input.loyaltyClubConfig.tiers) && input.loyaltyClubConfig.tiers.length > 0
              ? input.loyaltyClubConfig.tiers
              : DEFAULT_STORE_SETTINGS.loyaltyClubConfig!.tiers,
        }
      : DEFAULT_STORE_SETTINGS.loyaltyClubConfig,
    customerReviews:
      Array.isArray(input.customerReviews) && input.customerReviews.length > 0
        ? localizeLegacyCustomerReviewsToKhorasan(input.customerReviews).reviews
        : DEFAULT_CUSTOMER_REVIEWS,
    customerQuestions: Array.isArray(input.customerQuestions)
      ? input.customerQuestions
          .filter((q) => q && typeof q.id === 'string' && typeof q.question === 'string' && q.question.trim())
          .slice(0, 300)
      : [],
    footerCopyrightText: typeof input.footerCopyrightText === 'string' ? input.footerCopyrightText.trim() : input.footerCopyrightText,
    footerBottomCopyrightText: typeof input.footerBottomCopyrightText === 'string' ? input.footerBottomCopyrightText.trim() : input.footerBottomCopyrightText,
    footerAboutText: typeof input.footerAboutText === 'string' ? input.footerAboutText.trim() : input.footerAboutText,
    footerContactHeading: typeof input.footerContactHeading === 'string' ? input.footerContactHeading.trim() : input.footerContactHeading,
    footerServicesHeading: typeof input.footerServicesHeading === 'string' ? input.footerServicesHeading.trim() : input.footerServicesHeading,
    footerToolsHeading: typeof input.footerToolsHeading === 'string' ? input.footerToolsHeading.trim() : input.footerToolsHeading,
    footerLegalHeading: typeof input.footerLegalHeading === 'string' ? input.footerLegalHeading.trim() : input.footerLegalHeading,
    footerSocialHeading: typeof input.footerSocialHeading === 'string' ? input.footerSocialHeading.trim() : input.footerSocialHeading,
    footerBadgeHeading: typeof input.footerBadgeHeading === 'string' ? input.footerBadgeHeading.trim() : input.footerBadgeHeading,
    footerNewsletterTitle: typeof input.footerNewsletterTitle === 'string' ? input.footerNewsletterTitle.trim() : input.footerNewsletterTitle,
    footerSocialCardSubtitle: typeof input.footerSocialCardSubtitle === 'string' ? input.footerSocialCardSubtitle.trim() : input.footerSocialCardSubtitle,
    footerTrustStripItems: Array.isArray(input.footerTrustStripItems)
      ? input.footerTrustStripItems
          .filter((item) => item && (item.title || item.subtitle))
          .map((item, idx) => ({
            id: String(item.id || `trust-${idx + 1}`),
            title: String(item.title || '').trim(),
            subtitle: String(item.subtitle || '').trim(),
          }))
      : input.footerTrustStripItems,
    workshopConsultants: Array.isArray(input.workshopConsultants)
      ? input.workshopConsultants
          .filter((c): c is WorkshopConsultantItem => Boolean(c && typeof c === 'object'))
          .map((c, idx): WorkshopConsultantItem => ({
            id: String(c.id || `consultant-${idx + 1}`).trim(),
            name: applyDynamicStoreBrand(String(c.name || '').trim(), effectiveBrandName).slice(0, 100),
            roleTitle: (cleanLegacyTermsInText(String(c.roleTitle || 'مشاور تخصصی کارگاه').trim()) || 'مشاور تخصصی کارگاه').slice(0, 120),
            specialty: c.specialty ? (cleanLegacyTermsInText(String(c.specialty).trim()) || '').slice(0, 160) : '',
            phone: normalizeDigits(String(c.phone || '')).trim().slice(0, 32),
            workingHours: c.workingHours ? formatWorkingHoursFa(String(c.workingHours).trim()).slice(0, 100) : '',
            isActive: c.isActive !== false,
          }))
          .filter((c) => Boolean(c.name || c.phone))
          .slice(0, 30)
      : [],
  };
}

function writeLocalStorageSafe(key: string, serialized: string): void {
  try {
    localStorage.setItem(key, serialized);
  } catch (err) {
    // If localStorage is near capacity due to backup vault copies, trim local vault copy (IndexedDB retains full history) and retry
    try {
      const vaultRaw = localStorage.getItem('safari_full_app_backups_v1');
      if (vaultRaw) {
        localStorage.removeItem('safari_full_app_backups_v1');
        localStorage.setItem(key, serialized);
        return;
      }
    } catch {
      // fall through
    }
    throw err;
  }
}

export function loadStoreSettings(): WorkshopStoreSettings {
  const locRepo = resolveGithubOwnerRepoFromLocation();
  const autoGhDefaults: Partial<WorkshopStoreSettings> = locRepo
    ? {
        githubPagesEnabled: true,
        githubOwner: locRepo.owner,
        githubRepo: locRepo.repo,
      }
    : {};

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const { databaseFilePath: _removed, ...clean } = parsed;
      return sanitizeStoreSettings({
        ...DEFAULT_STORE_SETTINGS,
        ...clean,
        githubPagesEnabled: Boolean(clean.githubPagesEnabled ?? autoGhDefaults.githubPagesEnabled),
        githubOwner: clean.githubOwner || autoGhDefaults.githubOwner || '',
        githubRepo: clean.githubRepo || autoGhDefaults.githubRepo || '',
      });
    }
  } catch (err) {
    console.warn('Error loading store settings:', err);
  }
  return sanitizeStoreSettings({
    ...DEFAULT_STORE_SETTINGS,
    ...autoGhDefaults,
  });
}

export async function saveStoreSettings(
  settings: Partial<WorkshopStoreSettings>,
  options?: { syncNow?: boolean }
): Promise<{ ok: boolean; settings: WorkshopStoreSettings; uploadedMediaCount?: number; error?: string }> {
  const current = loadStoreSettings();
  const ts = nextMonotonicMs('settings');
  const nowStr =
    new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }) +
    ' - ' +
    new Date().toLocaleDateString('fa-IR');

  const { adminPassword: _omitPw, ...incomingSafe } = settings;
  const updated: WorkshopStoreSettings = sanitizeStoreSettings({
    ...current,
    ...incomingSafe,
    adminPassword: '',
    lastSyncedAt: nowStr,
    updatedAt: new Date().toISOString(),
    updatedAtMs: ts,
  });

  try {
    writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    syncAdminCredentialsInLocalUsers(updated);
    notifyDbUpdated('local-settings');
  } catch (err) {
    console.error('Error caching settings locally:', err);
  }

  const shouldSyncNow = Boolean(options?.syncNow);
  updateSyncState({ status: 'syncing' });
  let pushOk = false;
  let pushError: string | undefined;
  let uploadedMediaCount = 0;

  await enqueueWrite('settings', async () => {
    const res = await postStateToTelegramDb({ settings: updated, pushNow: shouldSyncNow });
    pushOk = res.ok;
    pushError = res.error;
    uploadedMediaCount = Number(res.uploadedMediaCount || 0);
    if (res.ok) {
      if (shouldSyncNow) {
        clearPendingCloudDomain('settings');
      } else {
        markPendingCloudSync('settings');
      }
      updateSyncState({ status: 'synced', lastSyncedAt: nowStr, errorMessage: undefined });
    } else {
      markPendingCloudSync('settings');
      updateSyncState({ status: 'error', errorMessage: res.error || 'خطا در همگام‌سازی تنظیمات با تلگرام' });
    }
  });

  return { ok: pushOk, settings: loadStoreSettings(), uploadedMediaCount, error: pushError };
}

// =========================================================================
// USERS & AUTHENTICATION
// =========================================================================

export function loadUserAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const settings = loadStoreSettings();
        const adminIndex = parsed.findIndex((u) => u.role === 'admin');
        if (adminIndex >= 0) {
          parsed[adminIndex].username = settings.adminUsername || 'Vafaii';
          parsed[adminIndex].password = '';
        } else {
          parsed.push(DEFAULT_ADMIN_USER);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error loading users:', err);
  }
  const defaultList = [DEFAULT_ADMIN_USER];
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(defaultList));
  return defaultList;
}

export async function saveUserAccount(user: UserAccount): Promise<{ ok: boolean; error?: string }> {
  const ts = nextMonotonicMs('users');
  const stampedUser: UserAccount = { ...user, updatedAtMs: ts };
  const safeLocalUser: UserAccount = { ...stampedUser, password: '' };

  updateSyncState({ status: 'syncing' });
  const tgRes = await postUserToTelegramDb(stampedUser);
  if (!tgRes.ok && !tgRes.networkFailed) {
    updateSyncState({ status: 'error', errorMessage: tgRes.error });
    return { ok: false, error: tgRes.error || 'خطا در ثبت اطلاعات کاربر' };
  }

  try {
    const users = loadUserAccounts();
    const existingIndex = users.findIndex(
      (u) =>
        (safeLocalUser.id && u.id === safeLocalUser.id) ||
        normalizeDigits(u.phoneNumber) === normalizeDigits(safeLocalUser.phoneNumber) ||
        (safeLocalUser.username && u.username === safeLocalUser.username)
    );
    if (existingIndex >= 0) {
      users[existingIndex] = { ...users[existingIndex], ...safeLocalUser };
    } else {
      users.push(safeLocalUser);
    }
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    notifyDbUpdated('local-users');
  } catch (err) {
    console.error('Error saving user locally:', err);
  }

  if (tgRes.ok) {
    updateSyncState({ status: 'synced' });
  }
  return { ok: true };
}

export async function fetchAdminBootstrap(): Promise<{ ok: boolean; error?: string }> {
  if (!getAdminSessionToken()) {
    return { ok: false, error: 'توکن نشست مدیریت فعال نیست.' };
  }
  const syncRes = await syncFromTelegramCloudDb(true, { fresh: true });
  return { ok: syncRes.ok };
}

export async function fetchMyCustomerOrders(): Promise<{
  ok: boolean;
  orders: CustomerOrder[];
  error?: string;
}> {
  const token = getAdminSessionToken() || getCustomerSessionToken();
  if (!token) {
    return { ok: false, orders: [], error: 'نشست کاربری معتبر نیست.' };
  }
  try {
    const resp = await fetch(resolveApiUrl(`/api/store/my-orders?_t=${Date.now()}`), {
      headers: getBestAvailableAuthHeaders(),
      cache: 'no-store',
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && Array.isArray(data.orders)) {
      return { ok: true, orders: filterOutLegacySampleOrders(data.orders).cleaned };
    }
    return { ok: false, orders: [], error: data?.error || 'خطا در دریافت سوابق سفارش' };
  } catch {
    return { ok: false, orders: [], error: 'ارتباط با سرور برقرار نشد.' };
  }
}

export async function trackGuestOrder(params: {
  orderNumber: string;
  phoneNumber: string;
}): Promise<{ ok: boolean; order?: CustomerOrder; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/store/orders/track'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && data?.order) {
      return { ok: true, order: data.order as CustomerOrder };
    }
    return { ok: false, error: data?.error || 'سفارش با این شماره فاکتور و شماره تماس یافت نشد.' };
  } catch {
    return { ok: false, error: 'ارتباط با سرور پیگیری سفارش برقرار نشد.' };
  }
}

export async function fetchAdminAuthStatus(): Promise<{
  ok: boolean;
  isConfigured?: boolean;
  hasEnvPasscode?: boolean;
  adminUsername?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/auth-status'), { cache: 'no-store' });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      return {
        ok: true,
        isConfigured: Boolean(data.isConfigured),
        hasEnvPasscode: Boolean(data.hasEnvPasscode),
        adminUsername: String(data.adminUsername || 'Vafaii'),
      };
    }
  } catch {
    // offline or unavailable
  }
  return { ok: false };
}

export async function claimAdminAccountWithServer(params: {
  username: string;
  password: string;
}): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/claim'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok || !data?.user) {
      return { ok: false, error: data?.error || 'خطا در راه‌اندازی اولیه حساب مدیریت' };
    }
    if (data.token) {
      setAdminSessionToken(String(data.token));
      void fetchAdminBootstrap();
    }
    const currSettings = loadStoreSettings();
    const updatedSettings = sanitizeStoreSettings({
      ...currSettings,
      adminUsername: data.user.username || params.username,
      adminPassword: '',
    });
    writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(updatedSettings));
    syncAdminCredentialsInLocalUsers(updatedSettings);
    return { ok: true, user: data.user as UserAccount };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور' };
  }
}

export async function loginAdminWithServer(
  identifier: string,
  password: string,
  otpCode?: string
): Promise<{
  ok: boolean;
  user?: UserAccount;
  requires2fa?: boolean;
  method?: 'totp' | 'telegram' | 'both';
  otpDispatched?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, ...(otpCode ? { otpCode } : {}) }),
    });
    const data = await resp.json().catch(() => null);
    if (data?.requires2fa) {
      return {
        ok: false,
        requires2fa: true,
        method: data.method || 'totp',
        otpDispatched: Boolean(data.otpDispatched),
        message: data.message,
        error: data.error,
      };
    }
    if (!resp.ok || !data?.ok || !data?.user) {
      return { ok: false, error: data?.error || 'نام کاربری یا رمز عبور مدیریت اشتباه است.' };
    }
    if (data.token) {
      setAdminSessionToken(String(data.token));
      void fetchAdminBootstrap();
    }
    return { ok: true, user: data.user as UserAccount };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور احراز هویت' };
  }
}

export async function requestAdmin2faTelegramOtp(
  identifier: string,
  password: string
): Promise<{ ok: boolean; expiresInSec?: number; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/2fa/send-otp'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      return { ok: true, expiresInSec: data.expiresInSec };
    }
    return { ok: false, error: data?.error || 'ارسال کد دو‌مرحله‌ای تلگرام ناموفق بود.' };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور' };
  }
}

export async function fetchAdmin2faStatus(): Promise<{
  ok: boolean;
  enabled?: boolean;
  method?: 'totp' | 'telegram' | 'both';
  hasTotpSecret?: boolean;
  hasTelegramBot?: boolean;
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/2fa/status'), {
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) return data;
    return { ok: false, error: data?.error || 'خطا در دریافت وضعیت ورود دو‌مرحله‌ای' };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

export async function setupAdmin2fa(method: 'totp' | 'telegram' | 'both'): Promise<{
  ok: boolean;
  method?: 'totp' | 'telegram' | 'both';
  totpSecret?: string;
  otpauthUri?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/2fa/setup'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ method }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) return data;
    return { ok: false, error: data?.error || 'خطا در آماده‌سازی ورود دو‌مرحله‌ای' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور' };
  }
}

export async function enableAdmin2fa(
  method: 'totp' | 'telegram' | 'both',
  code: string
): Promise<{ ok: boolean; enabled?: boolean; method?: 'totp' | 'telegram' | 'both'; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/2fa/enable'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ method, code }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      const curr = loadStoreSettings();
      writeLocalStorageSafe(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(sanitizeStoreSettings({ ...curr, admin2faEnabled: true, admin2faMethod: method }))
      );
      return data;
    }
    return { ok: false, error: data?.error || 'کد تایید معتبر نیست.' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور' };
  }
}

export async function disableAdmin2fa(): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/2fa/disable'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      const curr = loadStoreSettings();
      writeLocalStorageSafe(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(sanitizeStoreSettings({ ...curr, admin2faEnabled: false }))
      );
      return { ok: true };
    }
    return { ok: false, error: data?.error || 'خطا در غیرفعال‌سازی ورود دو‌مرحله‌ای' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور' };
  }
}

export async function fetchAdminAuditLogs(limit = 150): Promise<{
  ok: boolean;
  logs: AuditLogEntry[];
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl(`/api/admin/audit-logs?limit=${limit}`), {
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && Array.isArray(data.logs)) {
      return { ok: true, logs: data.logs };
    }
    return { ok: false, logs: [], error: data?.error || 'عدم دسترسی به تاریخچه تغییرات' };
  } catch {
    return { ok: false, logs: [], error: 'خطا در دریافت تاریخچه تغییرات' };
  }
}

export async function recordAdminAuditLog(params: {
  action: string;
  entityType: AuditLogEntry['entityType'];
  entityId?: string;
  summary: string;
}): Promise<void> {
  if (!getAdminSessionToken()) return;
  try {
    await fetch(resolveApiUrl('/api/admin/audit-logs'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify(params),
    });
  } catch {
    // non-fatal audit log dispatch
  }
}

export async function fetchAdminLeadsSummary(): Promise<{
  ok: boolean;
  leads: ContactLeadItem[];
  stockNotifications: StockNotificationItem[];
  newsletterSubscribers: NewsletterSubscriberItem[];
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/leads'), {
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      return {
        ok: true,
        leads: Array.isArray(data.leads) ? data.leads : [],
        stockNotifications: Array.isArray(data.stockNotifications) ? data.stockNotifications : [],
        newsletterSubscribers: Array.isArray(data.newsletterSubscribers) ? data.newsletterSubscribers : [],
      };
    }
    return {
      ok: false,
      leads: [],
      stockNotifications: [],
      newsletterSubscribers: [],
      error: data?.error || 'خطا در دریافت لیست پیام‌ها',
    };
  } catch {
    return {
      ok: false,
      leads: [],
      stockNotifications: [],
      newsletterSubscribers: [],
      error: 'ارتباط با سرور برقرار نشد.',
    };
  }
}

export async function submitContactLeadToTelegramDb(payload: {
  fullName: string;
  phoneNumber: string;
  provinceCity?: string;
  subject?: string;
  message: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(resolveApiUrl('/api/telegram/db/lead'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'ثبت پیام در پایگاه داده تلگرام انجام نشد.');
  }
  return { ok: true };
}

export async function submitStockNotificationToTelegramDb(payload: {
  productId: string;
  productName: string;
  packageTitle?: string;
  contact: string;
  customerName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(resolveApiUrl('/api/telegram/db/stock-notify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'ثبت درخواست اطلاع‌رسانی موجودی انجام نشد.');
  }
  return { ok: true };
}

export async function submitNewsletterToTelegramDb(payload: {
  contact: string;
  source?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('safari_newsletter_subscribed_v1', payload.contact.trim());
    }
  } catch {
    // ignore storage quota
  }
  const resp = await fetch(resolveApiUrl('/api/telegram/db/newsletter'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'ثبت عضویت خبرنامه انجام نشد.');
  }
  return { ok: true };
}

export async function initiatePaymentGateway(payload: {
  gateway: 'zarinpal' | 'idpay';
  amountToman: number;
  orderNumber: string;
  mobile?: string;
  description?: string;
}): Promise<{
  ok: boolean;
  configured?: boolean;
  paymentUrl?: string;
  authority?: string;
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/payments/initiate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      return data;
    }
    return { ok: false, error: data?.error || 'خطا در اتصال به درگاه پرداخت' };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور پرداخت' };
  }
}

export async function logoutAdminFromServer(): Promise<void> {
  try {
    if (getAdminSessionToken()) {
      await fetch(resolveApiUrl('/api/admin/logout'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
      }).catch(() => null);
    }
  } finally {
    clearAdminSessionToken();
    clearCustomerSessionToken();
  }
}

export async function loginCustomerWithServer(
  identifier: string,
  password: string
): Promise<{ ok: boolean; user?: UserAccount; error?: string; networkFailed?: boolean }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/auth'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && data?.user) {
      if (data.customerToken) {
        setCustomerSessionToken(String(data.customerToken));
      }
      return { ok: true, user: data.user as UserAccount };
    }
    return { ok: false, error: data?.error || 'اطلاعات ورود اشتباه است.' };
  } catch {
    return { ok: false, networkFailed: true, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

export async function updateAdminCredentialsAdmin(params: {
  username?: string;
  password?: string;
}): Promise<{ ok: boolean; username?: string; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/credentials'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify(params),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || (resp.status === 401 ? 'نشست مدیریت منقضی شده است؛ لطفاً مجدداً رمز مدیریت را وارد کنید.' : 'خطا در تغییر اطلاعات مدیریت'),
      };
    }
    const curr = loadStoreSettings();
    const nextSettings = sanitizeStoreSettings({
      ...curr,
      adminUsername: data.username || params.username || curr.adminUsername,
      adminPassword: '',
    });
    writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
    syncAdminCredentialsInLocalUsers(nextSettings);
    notifyDbUpdated('admin-credentials');
    return { ok: true, username: data.username };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور' };
  }
}

export async function saveUserAccountAdmin(
  user: UserAccount
): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
  try {
    const targetRole = user.role === 'operator' ? 'operator' : 'customer';
    const resp = await fetch(resolveApiUrl('/api/admin/users'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ user: { ...user, role: targetRole } }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || (resp.status === 401 ? 'نشست مدیریت منقضی شده است؛ لطفاً مجدداً وارد شوید.' : 'خطا در ذخیره اطلاعات کاربر'),
      };
    }
    const savedUser: UserAccount = { ...(data.user || user), password: '' };
    const users = loadUserAccounts();
    const norm = normalizeDigits(savedUser.phoneNumber);
    const idx = users.findIndex((u) => u.id === savedUser.id || (norm && normalizeDigits(u.phoneNumber) === norm));
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...savedUser };
    } else {
      users.push(savedUser);
    }
    writeLocalStorageSafe(USERS_STORAGE_KEY, JSON.stringify(users));
    if (typeof data.dbVersionMs === 'number') {
      lastTelegramDbVersionMs = Math.max(lastTelegramDbVersionMs, data.dbVersionMs);
    }
    notifyDbUpdated('admin-users');
    return { ok: true, user: savedUser };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور' };
  }
}

export async function deleteUserAccountAdmin(
  userIdOrPhone: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/users/delete'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ userId: userIdOrPhone, phoneNumber: userIdOrPhone }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || (resp.status === 401 ? 'نشست مدیریت منقضی شده است؛ لطفاً مجدداً وارد شوید.' : 'خطا در حذف کاربر'),
      };
    }
    const norm = normalizeDigits(userIdOrPhone);
    const filtered = loadUserAccounts().filter(
      (u) => u.role === 'admin' || (u.id !== userIdOrPhone && (!norm || normalizeDigits(u.phoneNumber) !== norm))
    );
    writeLocalStorageSafe(USERS_STORAGE_KEY, JSON.stringify(filtered));
    if (typeof data.dbVersionMs === 'number') {
      lastTelegramDbVersionMs = Math.max(lastTelegramDbVersionMs, data.dbVersionMs);
    }
    notifyDbUpdated('admin-users-delete');
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در ارتباط با سرور' };
  }
}

export function normalizeDigits(str: string): string {
  if (!str) return '';
  return str
    .replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1776 + 48))
    .replace(/[٠-٩]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1632 + 48))
    .trim();
}

export function authenticateUser(identifier: string, password: string): UserAccount | null {
  const cleanId = normalizeDigits(identifier.trim());
  const cleanPass = normalizeDigits(password.trim());
  const rawId = identifier.trim();
  const rawPass = password.trim();
  if (!cleanId || !rawPass) return null;

  const users = loadUserAccounts();
  const found = users.find((u) => {
    if (u.role === 'admin') return false;
    const uPhoneNorm = normalizeDigits(u.phoneNumber);
    const matchPhone = uPhoneNorm === cleanId || u.phoneNumber.trim() === rawId;
    const matchUser =
      u.username &&
      (u.username.toLowerCase() === rawId.toLowerCase() ||
        u.username.toLowerCase() === cleanId.toLowerCase());
    const storedPass = String(u.password || '');
    if (!storedPass) return false;
    const matchPass = normalizeDigits(storedPass) === cleanPass || storedPass === rawPass;
    return (matchPhone || matchUser) && matchPass;
  });

  if (found) {
    try {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify({ ...found, password: '' }));
    } catch (e) {
      console.warn('Could not store customer in localStorage:', e);
    }
    return { ...found, password: '' };
  }

  return null;
}

export function getCurrentUser(): UserAccount | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Error loading current user:', err);
  }
  return null;
}

export function setCurrentUser(user: UserAccount | null): void {
  try {
    if (user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify({ ...user, password: '' }));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
      clearAdminSessionToken();
      clearCustomerSessionToken();
    }
    notifyDbUpdated('session');
  } catch (err) {
    console.error('Error setting current user:', err);
  }
}

// =========================================================================
// CUSTOMER ORDERS (TELEGRAM-CLOUD-AUTHORITATIVE)
// =========================================================================

export function loadCustomerOrders(): CustomerOrder[] {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const { cleaned, hadLegacy } = filterOutLegacySampleOrders(parsed);
        if (hadLegacy) {
          localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(cleaned));
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.warn('Error loading orders:', err);
  }
  localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(INITIAL_ORDERS));
  return INITIAL_ORDERS;
}

export async function saveCustomerOrder(order: CustomerOrder): Promise<{ ok: boolean; error?: string }> {
  const ts = nextMonotonicMs('orders');
  const stampedOrder: CustomerOrder = {
    ...order,
    updatedAt: order.updatedAt || new Date().toLocaleDateString('fa-IR'),
    updatedAtMs: ts,
  };

  try {
    localStorage.setItem(ORDERS_SEEDED_KEY, 'true');
    const orders = loadCustomerOrders();
    orders.unshift(stampedOrder);
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    notifyDbUpdated('local-orders');
  } catch (err) {
    console.error('Error saving order locally:', err);
  }

  updateSyncState({ status: 'syncing' });
  const tgRes = await postOrderToTelegramDb({ action: 'upsert', order: stampedOrder });
  if (tgRes.ok) {
    updateSyncState({ status: 'synced' });
  }
  return { ok: true };
}

export async function updateOrderStatus(
  orderNumber: string,
  status: OrderStatus,
  adminNotes?: string,
  trackingNumber?: string
): Promise<{ ok: boolean; error?: string }> {
  const ts = nextMonotonicMs('orders');
  let targetOrder: CustomerOrder | null = null;
  let prevStatus: OrderStatus | undefined;
  let statusChanged = false;
  let trackingChanged = false;

  try {
    const orders = loadCustomerOrders();
    const index = orders.findIndex((o) => o.orderNumber === orderNumber);
    if (index >= 0) {
      const prevOrder = orders[index];
      prevStatus = prevOrder.status;
      statusChanged = prevOrder.status !== status;
      const cleanTracking = trackingNumber !== undefined ? trackingNumber.trim() : prevOrder.trackingNumber;
      trackingChanged = Boolean(cleanTracking && cleanTracking !== (prevOrder.trackingNumber || '').trim());

      const prevHistory = Array.isArray(prevOrder.statusHistory) ? [...prevOrder.statusHistory] : [];
      if (statusChanged || prevHistory.length === 0) {
        prevHistory.push({
          status,
          timestamp: new Date().toLocaleDateString('fa-IR') + ' - ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
          note: adminNotes?.trim() || (trackingChanged ? `کد رهگیری: ${cleanTracking}` : undefined),
        });
      }

      orders[index] = {
        ...prevOrder,
        status,
        statusHistory: prevHistory,
        adminNotes: adminNotes !== undefined ? adminNotes : prevOrder.adminNotes,
        trackingNumber: trackingNumber !== undefined ? cleanTracking : prevOrder.trackingNumber,
        updatedAt: new Date().toLocaleDateString('fa-IR'),
        updatedAtMs: ts,
      };
      targetOrder = orders[index];
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
      notifyDbUpdated('local-orders');
    }
  } catch (err) {
    console.error('Error updating order locally:', err);
  }

  if (!targetOrder) {
    return { ok: false, error: 'سفارش مورد نظر یافت نشد.' };
  }

  updateSyncState({ status: 'syncing' });
  const tgRes = await postOrderToTelegramDb({ action: 'upsert', order: targetOrder });
  if (tgRes.ok) {
    updateSyncState({ status: 'synced' });
  }
  if (statusChanged || trackingChanged) {
    void notifyServerTelegramOrderStatus({
      order: targetOrder,
      previousStatus: prevStatus,
      note: adminNotes,
    });
  }
  return tgRes.ok ? { ok: true } : { ok: false, error: tgRes.error };
}

export async function updateCustomerOrderFull(
  updatedOrder: CustomerOrder
): Promise<{ ok: boolean; order?: CustomerOrder; error?: string }> {
  const ts = nextMonotonicMs('orders');
  let prevStatus: OrderStatus | undefined;
  let statusChanged = false;
  let trackingChanged = false;

  const existingOrders = loadCustomerOrders();
  const prevOrder = existingOrders.find((o) => o.orderNumber === updatedOrder.orderNumber);
  if (prevOrder) {
    prevStatus = prevOrder.status;
    statusChanged = prevOrder.status !== updatedOrder.status;
    trackingChanged = Boolean(
      updatedOrder.trackingNumber?.trim() &&
        updatedOrder.trackingNumber.trim() !== (prevOrder.trackingNumber || '').trim()
    );
  }

  const nextHistory = Array.isArray(updatedOrder.statusHistory)
    ? [...updatedOrder.statusHistory]
    : Array.isArray(prevOrder?.statusHistory)
    ? [...prevOrder!.statusHistory!]
    : [];
  if (statusChanged) {
    nextHistory.push({
      status: updatedOrder.status,
      timestamp: new Date().toLocaleDateString('fa-IR') + ' - ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      note: updatedOrder.adminNotes?.trim() || undefined,
    });
  }

  const stampedOrder: CustomerOrder = {
    ...updatedOrder,
    statusHistory: nextHistory,
    updatedAt: new Date().toLocaleDateString('fa-IR'),
    updatedAtMs: ts,
  };

  try {
    const orders = loadCustomerOrders();
    const index = orders.findIndex((o) => o.orderNumber === stampedOrder.orderNumber);
    if (index >= 0) {
      orders[index] = stampedOrder;
    } else {
      orders.unshift(stampedOrder);
    }
    localStorage.setItem(ORDERS_SEEDED_KEY, 'true');
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    notifyDbUpdated('local-orders-edit');
  } catch (err) {
    console.error('Error saving full order edit locally:', err);
    return { ok: false, error: 'خطا در ذخیره موقت فاکتور در مرورگر' };
  }

  updateSyncState({ status: 'syncing' });
  const tgRes = await postOrderToTelegramDb({ action: 'upsert', order: stampedOrder });
  if (tgRes.ok) {
    updateSyncState({ status: 'synced' });
    if (statusChanged || trackingChanged) {
      void notifyServerTelegramOrderStatus({
        order: stampedOrder,
        previousStatus: prevStatus,
        note: stampedOrder.adminNotes,
      });
    }
    return { ok: true, order: stampedOrder };
  }
  updateSyncState({ status: 'error', errorMessage: tgRes.error || 'ویرایش فاکتور روی مرورگر ذخیره شد ولی ارسال به سرور با خطا مواجه شد.' });
  return { ok: false, order: stampedOrder, error: tgRes.error || 'تغییرات فاکتور موقتاً ذخیره شد؛ همگام‌سازی ابری کامل نشد.' };
}

export function normalizeDigitsForClub(val?: string): string {
  return normalizeDigits(String(val || '')).replace(/[^\d]/g, '');
}

export function computeCustomerLoyaltySummary(params: {
  orders: CustomerOrder[];
  phoneNumber?: string;
  customerId?: string;
  clubConfig?: LoyaltyClubConfig;
}): {
  enabled: boolean;
  totalPoints: number;
  qualifyingOrdersCount: number;
  lifetimeSpendToman: number;
  currentTier: LoyaltyClubTier;
  nextTier: LoyaltyClubTier | null;
  pointsToNextTier: number;
  discountPercent: number;
} {
  const cfg = params.clubConfig || DEFAULT_STORE_SETTINGS.loyaltyClubConfig!;
  const sortedTiers = [...(cfg.tiers || DEFAULT_STORE_SETTINGS.loyaltyClubConfig!.tiers)].sort(
    (a, b) => a.minPoints - b.minPoints
  );
  const fallbackTier: LoyaltyClubTier = sortedTiers[0] || {
    id: 'tier-bronze',
    name: 'عضو برنزی',
    minPoints: 0,
    discountPercent: 0,
    badgeIcon: '🥉',
  };

  if (!cfg.enabled) {
    return {
      enabled: false,
      totalPoints: 0,
      qualifyingOrdersCount: 0,
      lifetimeSpendToman: 0,
      currentTier: fallbackTier,
      nextTier: null,
      pointsToNextTier: 0,
      discountPercent: 0,
    };
  }

  const targetPhone = normalizeDigitsForClub(params.phoneNumber).slice(-10);
  const matchingOrders = (params.orders || []).filter((o) => {
    if (o.status === 'cancelled') return false;
    if (params.customerId && o.customerId && o.customerId === params.customerId) return true;
    const ordPhone = normalizeDigitsForClub(o.phoneNumber).slice(-10);
    return targetPhone.length >= 9 && ordPhone === targetPhone;
  });

  const lifetimeSpendToman = matchingOrders.reduce(
    (sum, o) => sum + Math.max(0, Number(o.subtotalToman) || 0),
    0
  );
  const ratePoints = Math.max(0, Number(cfg.pointsPerTenThousandToman) ?? 1);
  const unitToman = Math.max(1000, Number(cfg.pointsUnitToman) || 10000);
  const orderPoints = matchingOrders.reduce((sum, o) => {
    if (typeof o.earnedPoints === 'number' && o.earnedPoints > 0) return sum + o.earnedPoints;
    return sum + Math.floor((Math.max(0, o.subtotalToman || 0) / unitToman) * ratePoints);
  }, 0);
  const welcomeBonus = params.phoneNumber || params.customerId ? Math.max(0, Number(cfg.welcomeBonusPoints) || 0) : 0;
  const totalPoints = welcomeBonus + orderPoints;

  let currentTier = fallbackTier;
  for (const tier of sortedTiers) {
    if (totalPoints >= tier.minPoints) {
      currentTier = tier;
    }
  }
  const nextTier = sortedTiers.find((t) => t.minPoints > totalPoints) || null;
  const pointsToNextTier = nextTier ? Math.max(0, nextTier.minPoints - totalPoints) : 0;

  return {
    enabled: true,
    totalPoints,
    qualifyingOrdersCount: matchingOrders.length,
    lifetimeSpendToman,
    currentTier,
    nextTier,
    pointsToNextTier,
    discountPercent: Math.max(0, Number(currentTier.discountPercent) || 0),
  };
}

export function evaluateCouponCode(params: {
  code: string;
  subtotalToman: number;
  coupons?: CouponCodeItem[];
  customerOrdersCount?: number;
}): {
  valid: boolean;
  discountToman: number;
  coupon?: CouponCodeItem;
  message: string;
} {
  const cleanCode = normalizeDigits(String(params.code || '')).trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, discountToman: 0, message: 'لطفاً کد تخفیف را وارد کنید.' };
  }
  const list = params.coupons || [];
  const found = list.find((c) => c.code.trim().toUpperCase() === cleanCode);
  if (!found) {
    return { valid: false, discountToman: 0, message: 'کد تخفیف واردشده معتبر نیست.' };
  }
  if (!found.active) {
    return { valid: false, discountToman: 0, message: 'این کد تخفیف در حال حاضر غیرفعال شده است.' };
  }
  if (found.firstOrderOnly && (params.customerOrdersCount || 0) > 0) {
    return {
      valid: false,
      discountToman: 0,
      message: 'این کد تخفیف مخصوص اولین سفارش مشتریان جدید است.',
    };
  }
  if (found.usageLimit && found.usageLimit > 0 && (found.usedCount || 0) >= found.usageLimit) {
    return { valid: false, discountToman: 0, message: 'سقف استفاده از این کد تخفیف تکمیل شده است.' };
  }
  if (found.minOrderToman && params.subtotalToman < found.minOrderToman) {
    return {
      valid: false,
      discountToman: 0,
      message: `حداقل مبلغ سبد کالا برای این کد ${found.minOrderToman.toLocaleString('fa-IR')} تومان است.`,
    };
  }

  let discountToman = 0;
  if (found.discountType === 'percent') {
    discountToman = Math.round((params.subtotalToman * Math.min(100, Math.max(0, found.discountValue))) / 100);
    if (found.maxDiscountToman && found.maxDiscountToman > 0) {
      discountToman = Math.min(discountToman, found.maxDiscountToman);
    }
  } else {
    discountToman = Math.min(params.subtotalToman, Math.max(0, Math.round(found.discountValue)));
  }

  return {
    valid: discountToman > 0,
    discountToman,
    coupon: found,
    message: `کد «${found.code}» اعمال شد: ${discountToman.toLocaleString('fa-IR')} تومان تخفیف ✓`,
  };
}

export async function deleteCustomerOrder(
  orderNumber: string
): Promise<{ ok: boolean; error?: string }> {
  nextMonotonicMs('orders');

  try {
    localStorage.setItem(ORDERS_SEEDED_KEY, 'true');
    const orders = loadCustomerOrders().filter((o) => o.orderNumber !== orderNumber);
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    notifyDbUpdated('local-orders');
  } catch (err) {
    console.error('Error deleting order locally:', err);
  }

  updateSyncState({ status: 'syncing' });
  const tgRes = await postOrderToTelegramDb({ action: 'delete', orderNumber });
  if (tgRes.ok) {
    updateSyncState({ status: 'synced' });
    return { ok: true };
  }
  return { ok: false, error: tgRes.error };
}

// =========================================================================
// PRODUCT OVERRIDES & INVENTORY REAL-TIME PERSISTENCE (TELEGRAM-AUTHORITATIVE)
// =========================================================================

export function loadProductOverrides(): Record<string, Partial<StoreProduct>> {
  try {
    const raw = localStorage.getItem(PRODUCTS_OVERRIDE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Error loading product overrides:', err);
  }
  return {};
}

export function saveProductOverridesLocalOnly(
  overrides: Record<string, Partial<StoreProduct>>
): void {
  nextMonotonicMs('products');
  try {
    localStorage.setItem(PRODUCTS_OVERRIDE_KEY, JSON.stringify(overrides));
    notifyDbUpdated('local-products');
  } catch (err) {
    console.error('Error saving product overrides locally:', err);
  }
}

export async function saveProductOverrides(
  overrides: Record<string, Partial<StoreProduct>>,
  options?: { syncNow?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  saveProductOverridesLocalOnly(overrides);
  const shouldSyncNow = Boolean(options?.syncNow);

  updateSyncState({ status: 'syncing' });
  let pushOk = false;
  let pushError: string | undefined;

  await enqueueWrite('products', async () => {
    const latestOverrides = loadProductOverrides();
    const tgRes = await postStateToTelegramDb({
      productOverrides: latestOverrides,
      pushNow: shouldSyncNow,
    });
    pushOk = tgRes.ok;
    pushError = tgRes.error;
  });

  if (pushOk) {
    if (shouldSyncNow) {
      clearPendingCloudDomain('products');
    } else {
      markPendingCloudSync('products');
    }
    updateSyncState({ status: 'synced', errorMessage: undefined });
    return { ok: true };
  }
  markPendingCloudSync('products');
  updateSyncState({ status: 'error', errorMessage: pushError });
  return { ok: false, error: pushError || 'خطا در همگام‌سازی تغییرات محصول با تلگرام' };
}

/**
 * Apply an authoritatively restored snapshot payload returned directly from Telegram Pinned DB restore
 * or SSE `restored` broadcast, resetting stale local timestamp locks and overwriting local caches cleanly.
 */
export function applyRestoredBootstrapPayload(data: {
  dbVersionMs?: number;
  restoredAtMs?: number;
  settings?: Partial<WorkshopStoreSettings>;
  productOverrides?: Record<string, Partial<StoreProduct>>;
  orders?: CustomerOrder[];
  users?: UserAccount[];
  workshop?: WorkshopAppState | null;
  goldenTips?: GoldenTipItem[];
  voiceIndex?: Record<string, VoiceClipIndexEntry>;
}): void {
  const ver = Number(data?.dbVersionMs || Date.now());
  const restoreTs = Number(data?.restoredAtMs || ver);
  lastTelegramDbVersionMs = ver;
  lastAppliedRestoreMs = Math.max(lastAppliedRestoreMs, restoreTs);

  // Clear local monotonic guards so subsequent real-time edits/syncs work seamlessly
  lastLocalWriteMs.settings = restoreTs;
  lastLocalWriteMs.products = restoreTs;
  lastLocalWriteMs.orders = restoreTs;
  lastLocalWriteMs.users = restoreTs;
  lastLocalWriteMs.workshop = restoreTs;

  if (data.settings && typeof data.settings === 'object') {
    const restoredSettings = sanitizeStoreSettings({
      ...DEFAULT_STORE_SETTINGS,
      ...data.settings,
      adminPassword: '',
      updatedAtMs: ver,
    });
    writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(restoredSettings));
  }

  if (data.productOverrides && typeof data.productOverrides === 'object') {
    writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify(data.productOverrides));
  } else {
    writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify({}));
  }

  if (Array.isArray(data.orders)) {
    const { cleaned } = filterOutLegacySampleOrders(data.orders);
    localStorage.setItem(ORDERS_SEEDED_KEY, 'true');
    writeLocalStorageSafe(ORDERS_STORAGE_KEY, JSON.stringify(cleaned));
  }

  if (Array.isArray(data.users)) {
    const settings = loadStoreSettings();
    const cleanedUsers = data.users
      .filter((u) => u && u.role !== 'admin')
      .map((u) => ({ ...u, password: '' }));
    const adminRow: UserAccount = {
      ...DEFAULT_ADMIN_USER,
      username: settings.adminUsername || 'Vafaii',
      password: '',
    };
    writeLocalStorageSafe(USERS_STORAGE_KEY, JSON.stringify([adminRow, ...cleanedUsers]));
  }

  if (data.workshop && typeof data.workshop === 'object') {
    const normalizedWorkshop = normalizeWorkshopState(data.workshop);
    saveWorkshopData(normalizedWorkshop);
    notifyWorkshopUpdated();
  }

  if (data.voiceIndex && typeof data.voiceIndex === 'object') {
    writeVoiceClipIndexFromBootstrap(data.voiceIndex);
  }

  mergeAndCacheGoldenTips(data.goldenTips, data.voiceIndex);

  clearPendingCloudSync();
  updateSyncState({ status: 'synced', errorMessage: undefined });
  notifyDbUpdated('telegram-cloud-restore');
  try {
    const latestSettings = loadStoreSettings();
    void warmCacheCatalogAssets(
      mergeProductsWithOverrides(getStoreProducts(), loadProductOverrides()),
      {
        dbVersionMs: ver,
        forceRefresh: true,
        extraUrls: [
          latestSettings.appLogoDataUrl,
          latestSettings.pwaAppIconDataUrl,
          latestSettings.trustBadgeImageDataUrl,
        ],
      }
    );
  } catch {
    // ignore warm error
  }
}

export function isWorkshopQualityVisible(settings?: Partial<WorkshopStoreSettings> | null): boolean {
  return settings?.showWorkshopQualityAssurance !== false && settings?.isiriBadgeEnabled !== false;
}

export function isIsiriStandardVisible(settings?: Partial<WorkshopStoreSettings> | null): boolean {
  if (!isWorkshopQualityVisible(settings)) return false;
  const code = String(settings?.isiriStandardCode ?? 'ISIRI 13724').trim();
  return Boolean(code && code !== '0');
}

export function restoreDomainCachesFromBackup(params: {
  settings: WorkshopStoreSettings;
  productOverrides: Record<string, Partial<StoreProduct>>;
  orders: CustomerOrder[];
  users: UserAccount[];
  workshop: WorkshopAppState;
  skipTelegramPush?: boolean;
}): { workshopState: WorkshopAppState; settings: WorkshopStoreSettings } {
  const sTs = nextMonotonicMs('settings');
  nextMonotonicMs('products');
  nextMonotonicMs('orders');
  nextMonotonicMs('users');
  nextMonotonicMs('workshop');

  const mergedSettings: WorkshopStoreSettings = sanitizeStoreSettings({
    ...DEFAULT_STORE_SETTINGS,
    ...(params.settings || {}),
    updatedAt: new Date().toISOString(),
    updatedAtMs: sTs,
  });
  writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(mergedSettings));
  syncAdminCredentialsInLocalUsers(mergedSettings);

  const safeOverrides =
    params.productOverrides && typeof params.productOverrides === 'object' && !Array.isArray(params.productOverrides)
      ? params.productOverrides
      : {};
  writeLocalStorageSafe(PRODUCTS_OVERRIDE_KEY, JSON.stringify(safeOverrides));

  const safeOrders = Array.isArray(params.orders) ? params.orders : [];
  const { cleaned: cleanedOrders } = filterOutLegacySampleOrders(safeOrders);
  writeLocalStorageSafe(ORDERS_STORAGE_KEY, JSON.stringify(cleanedOrders));

  if (Array.isArray(params.users) && params.users.length > 0) {
    writeLocalStorageSafe(USERS_STORAGE_KEY, JSON.stringify(params.users));
  }
  const normalizedWorkshop = normalizeWorkshopState(params.workshop);
  saveWorkshopData(normalizedWorkshop);

  if (!params.skipTelegramPush) {
    void postStateToTelegramDb({
      settings: mergedSettings,
      productOverrides: safeOverrides,
      orders: cleanedOrders,
      users: params.users,
      workshop: normalizedWorkshop,
      pushNow: true,
    });
  }

  notifyDbUpdated('backup-restore');
  notifyWorkshopUpdated();
  return {
    workshopState: normalizedWorkshop,
    settings: mergedSettings,
  };
}

export async function restoreBackupViaServerAndSync(
  snapshot: any,
  fallbackVoiceClips: import('../types/storefront').VoiceClip[] = []
): Promise<{
  ok: boolean;
  restoredVoicesCount: number;
  telegramSynced?: boolean;
  telegramError?: string;
  offlineFallback?: boolean;
  workshopState?: WorkshopAppState;
  settings?: WorkshopStoreSettings;
  error?: string;
}> {
  const payloadToSend = snapshot?.rawTelegramSnapshot || snapshot;
  try {
    const resp = await fetch(resolveApiUrl('/api/telegram/db/restore-backup'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        backup: payloadToSend,
        fallbackVoiceClips,
      }),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok) {
      if (data.bootstrap) {
        applyRestoredBootstrapPayload(data.bootstrap);
      }
      const hydratedWorkshop = data.bootstrap?.workshop
        ? normalizeWorkshopState(data.bootstrap.workshop)
        : undefined;
      return {
        ok: true,
        restoredVoicesCount: Number(data.restoredVoicesCount || 0),
        telegramSynced: data.telegramSync ? Boolean(data.telegramSync.ok) : true,
        telegramError: data.telegramSync?.error,
        workshopState: hydratedWorkshop,
        settings: loadStoreSettings(),
      };
    }
    return {
      ok: false,
      restoredVoicesCount: 0,
      error: data?.error || 'خطا در بازیابی نسخه پشتیبان روی سرور',
    };
  } catch {
    // Offline fallback: apply locally without losing local voice clips
    const dataSrc = snapshot?.data || snapshot;
    if (!dataSrc?.settings) {
      return { ok: false, restoredVoicesCount: 0, error: 'امکان ارتباط با سرور و ساختار محلی معتبر برقرار نشد.' };
    }
    const localRes = restoreDomainCachesFromBackup({
      settings: sanitizeStoreSettings({ ...DEFAULT_STORE_SETTINGS, ...dataSrc.settings }),
      productOverrides: dataSrc.productOverrides || {},
      orders: Array.isArray(dataSrc.orders) ? dataSrc.orders : [],
      users: Array.isArray(dataSrc.users) ? dataSrc.users : [],
      workshop: normalizeWorkshopState(dataSrc.workshopState || dataSrc.workshop),
      skipTelegramPush: true,
    });
    const inlineVoices = Array.isArray(dataSrc.voiceClips) ? dataSrc.voiceClips : fallbackVoiceClips;
    return {
      ok: true,
      restoredVoicesCount: inlineVoices.length,
      offlineFallback: true,
      workshopState: localRes.workshopState,
      settings: localRes.settings,
    };
  }
}

/**
 * Derive reference base unit price & discount percentage consistently across Admin & Customer views
 */
export function resolveProductBaseUnitPrice(product: StoreProduct): number {
  if (product.baseUnitPriceToman && product.baseUnitPriceToman > 0) {
    return product.baseUnitPriceToman;
  }
  const refPkg =
    product.packagingOptions.find((p) => p.isPopular && getPackagePricingDivisor(product, p) > 0) ||
    product.packagingOptions.find((p) => getPackagePricingDivisor(product, p) > 0);
  const divisor = getPackagePricingDivisor(product, refPkg);
  if (refPkg && divisor > 0 && refPkg.priceToman > 0) {
    return Math.round(refPkg.priceToman / divisor);
  }
  return 0;
}

export function mergeProductsWithOverrides(
  baseProducts: StoreProduct[],
  overrides: Record<string, Partial<StoreProduct>>,
  options?: { includeDisabled?: boolean; storeName?: string }
): StoreProduct[] {
  const includeDisabled = options?.includeDisabled ?? false;
  const activeBrand =
    String(options?.storeName || '').trim() ||
    (typeof localStorage !== 'undefined' ? resolveStoreName(loadStoreSettings()) : DEFAULT_BRAND_NAME);
  const brandText = (val?: string) => (val ? applyDynamicStoreBrand(val, activeBrand) : val);
  const localizeProductBrand = (p: StoreProduct): StoreProduct => ({
    ...p,
    name: applyDynamicStoreBrand(p.name, activeBrand),
    categoryLabel: applyDynamicStoreBrand(p.categoryLabel, activeBrand),
    tagline: applyDynamicStoreBrand(p.tagline, activeBrand),
    description: applyDynamicStoreBrand(p.description, activeBrand),
    badge: brandText(p.badge),
    coaStandard: brandText(p.coaStandard),
    voiceIntroText: brandText(p.voiceIntroText),
    highlights: Array.isArray(p.highlights)
      ? p.highlights.map((h) => applyDynamicStoreBrand(h, activeBrand))
      : [],
    specs: Array.isArray(p.specs)
      ? p.specs.map((s) => ({
          ...s,
          label: applyDynamicStoreBrand(s.label, activeBrand),
          value: applyDynamicStoreBrand(s.value, activeBrand),
        }))
      : [],
  });
  const baseIds = new Set(baseProducts.map((p) => p.id));

  const mergedBase = baseProducts
    .map((prod) => {
      const override = overrides[prod.id];
      let combined = prod;
      if (override && typeof override === 'object') {
        const cleanOverride: Record<string, any> = {};
        for (const [k, v] of Object.entries(override)) {
          if (v !== undefined) {
            cleanOverride[k] = v;
          }
        }
        combined = { ...prod, ...cleanOverride } as StoreProduct;
      }
      if (!combined.baseUnitPriceToman || combined.baseUnitPriceToman <= 0) {
        combined.baseUnitPriceToman = resolveProductBaseUnitPrice(combined);
      }
      if (!combined.baseUnitLabel) {
        combined.baseUnitLabel = combined.category === 'liquid' ? 'لیتر' : 'کیلوگرم';
      }
      return localizeProductBrand(combined);
    })
    .filter((p) => !p.isDeleted && (includeDisabled || !p.isDisabled));

  const customProducts: StoreProduct[] = Object.entries(overrides)
    .filter(([id, ov]) => !baseIds.has(id) && ov && !ov.isDeleted && Boolean(ov.name))
    .map(([id, ov]) => {
      const pkgs = Array.isArray(ov.packagingOptions) ? ov.packagingOptions : [];
      const draft: StoreProduct = {
        id,
        name: ov.name || 'محصول جدید',
        category: ov.category || 'vermicompost',
        categoryLabel: ov.categoryLabel || 'محصولات کارگاه',
        tagline: ov.tagline || '',
        description: ov.description || '',
        highlights: Array.isArray(ov.highlights) ? ov.highlights : [],
        specs: Array.isArray(ov.specs) ? ov.specs : [],
        packagingOptions: pkgs,
        badge: ov.badge,
        rating: ov.rating || 4.9,
        reviewCount: ov.reviewCount || 1,
        deliveryTimeDays: ov.deliveryTimeDays || '۱ الی ۳ روز کاری',
        colorScheme: ov.colorScheme || 'emerald',
        imageUrl: ov.imageUrl,
        galleryImages: Array.isArray(ov.galleryImages) ? ov.galleryImages : undefined,
        galleryCustomInitialized: ov.galleryCustomInitialized,
        showLabCertificate: ov.showLabCertificate,
        coaStandard: ov.coaStandard,
        coaBatchCode: ov.coaBatchCode,
        videoUrl: ov.videoUrl,
        videoTitle: ov.videoTitle,
        voiceIntroText: ov.voiceIntroText,
        voiceUpdatedAt: ov.voiceUpdatedAt,
        isDisabled: Boolean(ov.isDisabled),
        baseUnitPriceToman: ov.baseUnitPriceToman,
        baseUnitLabel: ov.baseUnitLabel || (ov.category === 'liquid' ? 'لیتر' : 'کیلوگرم'),
        unitPricingConfig: ov.unitPricingConfig,
        inStock: ov.inStock ?? true,
        stockQuantity: ov.stockQuantity ?? 100,
        stockUnit: ov.stockUnit || 'کیسه',
        minOrderQuantity: ov.minOrderQuantity || 1,
        isCustomProduct: true,
      };
      if (!draft.baseUnitPriceToman || draft.baseUnitPriceToman <= 0) {
        draft.baseUnitPriceToman = resolveProductBaseUnitPrice(draft);
      }
      return localizeProductBrand(draft);
    })
    .filter((p) => includeDisabled || !p.isDisabled);

  return [...mergedBase, ...customProducts];
}

// =========================================================================
// CUSTOMER QUESTIONS & ADMIN FAQ ANSWERS (GOLDEN TIPS Q&A)
// =========================================================================

export async function submitCustomerQuestionToServer(payload: {
  customerName?: string;
  category?: string;
  categoryLabel?: string;
  question: string;
}): Promise<{ ok: boolean; question?: CustomerQuestionItem; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/store/questions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok && json.question) {
      return { ok: true, question: json.question as CustomerQuestionItem };
    }
    return {
      ok: false,
      error: json?.error || 'ثبت سوال با خطا مواجه شد.',
    };
  } catch {
    return {
      ok: false,
      error: 'عدم دسترسی به سرور جهت ثبت سوال.',
    };
  }
}

export async function updateCustomerQuestionAdmin(
  id: string,
  payload: {
    answer?: string;
    answeredBy?: string;
    showInFaq?: boolean;
    status?: 'pending' | 'answered';
    question?: string;
    category?: string;
    categoryLabel?: string;
  }
): Promise<{ ok: boolean; question?: CustomerQuestionItem; customerQuestions?: CustomerQuestionItem[]; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl(`/api/admin/questions/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok) {
      if (Array.isArray(json.customerQuestions)) {
        const curr = loadStoreSettings();
        const next = sanitizeStoreSettings({ ...curr, customerQuestions: json.customerQuestions });
        writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        notifyDbUpdated('local-settings');
      }
      return {
        ok: true,
        question: json.question,
        customerQuestions: json.customerQuestions,
      };
    }
    return { ok: false, error: json?.error || 'خطا در ذخیره پاسخ سوال' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور برای ذخیره پاسخ' };
  }
}

export async function addManualFaqQuestionAdmin(payload: {
  customerName?: string;
  category?: string;
  categoryLabel?: string;
  question: string;
  answer: string;
  answeredBy?: string;
  showInFaq?: boolean;
}): Promise<{ ok: boolean; question?: CustomerQuestionItem; customerQuestions?: CustomerQuestionItem[]; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl('/api/admin/questions'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok) {
      if (Array.isArray(json.customerQuestions)) {
        const curr = loadStoreSettings();
        const next = sanitizeStoreSettings({ ...curr, customerQuestions: json.customerQuestions });
        writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        notifyDbUpdated('local-settings');
      }
      return {
        ok: true,
        question: json.question,
        customerQuestions: json.customerQuestions,
      };
    }
    return { ok: false, error: json?.error || 'خطا در ثبت پرسش و پاسخ جدید' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور' };
  }
}

export async function deleteCustomerQuestionAdmin(
  id: string
): Promise<{ ok: boolean; customerQuestions?: CustomerQuestionItem[]; error?: string }> {
  try {
    const resp = await fetch(resolveApiUrl(`/api/admin/questions/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: {
        ...getAdminAuthHeaders(),
      },
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok) {
      if (Array.isArray(json.customerQuestions)) {
        const curr = loadStoreSettings();
        const next = sanitizeStoreSettings({ ...curr, customerQuestions: json.customerQuestions });
        writeLocalStorageSafe(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        notifyDbUpdated('local-settings');
      }
      return { ok: true, customerQuestions: json.customerQuestions };
    }
    return { ok: false, error: json?.error || 'خطا در حذف سوال' };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور' };
  }
}


