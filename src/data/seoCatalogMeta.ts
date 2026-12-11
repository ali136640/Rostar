import type {
  EncyclopediaArticleItem,
  StoreProduct,
  WorkshopStoreSettings,
} from '../types/storefront.ts';
import { resolveAssetOrApiUrl, resolvePublicAssetUrl } from '../utils/apiBase.ts';
import { applyDynamicStoreBrand, DEFAULT_BRAND_NAME, resolveStoreName } from '../utils/storeStorage.ts';

export const SITE_CANONICAL_BASE = 'https://ali136640.github.io/fertilierstore';

export const PRODUCT_SLUG_TO_ID: Record<string, string> = {
  'vermicompost-grade-a': 'prod-vermicompost-grade-a',
  'thermo-compost': 'prod-traditional-compost',
  'vermi-tea-liquid': 'prod-worm-tea-liquid',
  'coffee-zeolite-substrate': 'prod-coffee-substrate',
  'agricultural-zeolite': 'prod-zeolite-sugar-mesh',
  'live-worm-starter': 'prod-live-earthworms',
};

export const PRODUCT_ID_TO_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(PRODUCT_SLUG_TO_ID).map(([slug, id]) => [id, slug])
);

export function getProductSlug(product?: { id?: string; slug?: string } | null): string {
  if (!product) return 'vermicompost-grade-a';
  const explicit = String(product.slug || '').trim();
  if (explicit) return explicit;
  const id = String(product.id || '').trim();
  if (id && PRODUCT_ID_TO_SLUG[id]) return PRODUCT_ID_TO_SLUG[id];
  return id || 'vermicompost-grade-a';
}

export function getProductIdBySlug(slug?: string | null): string | null {
  const clean = String(slug || '').trim();
  if (!clean) return null;
  if (PRODUCT_SLUG_TO_ID[clean]) return PRODUCT_SLUG_TO_ID[clean];
  if (PRODUCT_ID_TO_SLUG[clean]) return clean;
  return null;
}

export interface CategoryMetaItem {
  slug: string;
  title: string;
  description: string;
}

export const CATEGORY_META_MAP: Record<string, CategoryMetaItem> = {
  vermicompost: {
    slug: 'vermicompost',
    title: 'ورمیکمپوست درجه ۱ صادراتی و گرانوله',
    description:
      'خرید مستقیم ورمیکمپوست درجه ۱ روستار با سرند ۳ میلی‌متری، غنی‌شده با تفاله قهوه و زئولیت معدنی.',
  },
  compost: {
    slug: 'compost',
    title: 'کمپوست پوسیده حرارتی ویژه چالکود باغات',
    description:
      'کمپوست ترموفیل بدون بذر علف هرز ویژه چالکود پاییزه باغات پسته، زعفران، مرکبات و درختان میوه.',
  },
  liquid: {
    slug: 'liquid',
    title: 'عصاره مایع ورمی‌تی و کودهای آبیاری قطره‌ای',
    description:
      'خرید عصاره مایع ورمی‌تی فعال و هیومیک طبیعی فیلترشده مناسب سیستم آبیاری قطره‌ای و محلول‌پاشی.',
  },
  substrate: {
    slug: 'substrate',
    title: 'بستر کاشت تخصصی تفاله قهوه و کوکوپیت',
    description:
      'بستر کاشت پاستوریزه سبک و ضد کپک ویژه گیاهان آپارتمانی برگ‌زینتی، گلخانه و سینی نشاء.',
  },
  mineral: {
    slug: 'mineral',
    title: 'زئولیت شکری کلینوپتیلولیت و مکمل‌های معدنی خاک',
    description:
      'زئولیت طبیعی فرآوری‌شده برای اصلاح شوری خاک، نگهداری رطوبت و افزایش بازده جذب کود.',
  },
  starter: {
    slug: 'starter',
    title: 'توده زنده کرم ایزینیا فتیدا و استارتر پرورش',
    description:
      'خرید توده زنده مولد کرم خاکی ایزینیا فتیدا همراه بستر مادری و مشاوره راه‌اندازی کارگاه.',
  },
};

export type LegalMetaPageKey = 'about' | 'contact' | 'shipping' | 'returns' | 'terms' | 'privacy';

export const LEGAL_TRUST_PAGE_META: Record<
  LegalMetaPageKey,
  { title: string; heading: string; description: string }
> = {
  about: {
    title: 'درباره کارگاه و فروشگاه زیست‌فناوری روستار',
    heading: 'معرفی مجموعه تولیدی روستار و خط فرآوری زیست‌فناوری',
    description:
      'آشنایی با کارگاه تخصصی روستار تولیدکننده ورمیکمپوست درجه ۱، کمپوست ترموفیل چالکود و ورمی‌تی مایع با کنترل کیفیت آزمایشگاهی در خراسان رضوی و ارسال سراسری.',
  },
  contact: {
    title: 'تماس با کارگاه روستار و مشاوره تخصصی تغذیه گیاهی',
    heading: 'راه‌های ارتباطی و ثبت درخواست مشاوره کشاورزی',
    description:
      'شماره‌های پشتیبانی، نشانی کارگاه، ساعات پاسخگویی و فرم ثبت تماس مستقیم با کارشناسان مجموعه روستار.',
  },
  shipping: {
    title: 'شرایط ارسال سراسری و محاسبه کرایه باربری',
    heading: 'ناوگان ارسال خرده، باربری بین‌شهری و تناژ کارگاهی',
    description:
      'شیوه‌های ارسال با پیک، وانت، باربری بین‌شهری، خاور، کامیون و تریلی دربستی از مبدأ کارگاه روستار به تمام شهرهای ایران.',
  },
  returns: {
    title: 'ضمانت کیفیت آزمایشگاهی و رویه بازگشت کالا',
    heading: 'تعهد اصالت آنالیز و ضمانت سلامت محموله',
    description:
      'شرایط تطبیق بار با برگه آنالیز آزمایشگاهی، سلامت بسته‌بندی و ضمانت بازگشت یا جایگزینی محموله‌ها.',
  },
  terms: {
    title: 'قوانین و مقررات ثبت سفارش و صدور پیش‌فاکتور',
    heading: 'شرایط عمومی فروش خرده و قراردادهای عمده کارگاهی',
    description:
      'ضوابط قیمت‌گذاری پلکانی، اعتبار پیش‌فاکتورهای عمده، زمان‌بندی بارگیری و تحویل به خریدار.',
  },
  privacy: {
    title: 'حریم خصوصی مشتریان و امنیت اطلاعات سفارش',
    heading: 'حفاظت از داده‌های تماس و سوابق سفارش خریداران',
    description:
      'خط‌مشی نگهداری اطلاعات تماس، نشانی تحویل و پیش‌فاکتورهای مشتریان در سامانه فروشگاه روستار.',
  },
};

export const DEFAULT_STOREFRONT_FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'تفاوت اصلی ورمیکمپوست درجه ۱ با کمپوست سنتی پوسیده در چیست؟',
    answer:
      'ورمیکمپوست از عبور مواد آلی از دستگاه گوارش کرم ایزینیا فتیدا تولید می‌شود، دارای اسید هیومیک و فولویک فعال، آنزیم‌ها و میکروارگانیسم‌های ریشه‌زای بسیار بیشتر بوده و برای گلدان، گلخانه و باغات پربازده فوق‌العاده است؛ کمپوست حرارتی پوسیده گزینه‌ای اقتصادی و عالی برای حجم بالای چالکود پاییزه در باغات است.',
  },
  {
    question: 'آیا تفاله قهوه موجود در محصول باعث کپک زدن یا پشه قارچی در گلدان می‌شود؟',
    answer:
      'خیر؛ تفاله قهوه در کارگاه ما پیش‌کمپوست و پاستوریزه شده و همراه با زئولیت کلینوپتیلولیت و کربنات کلسیم بالانس می‌گردد تا هیچ‌گونه تخمیر اسیدی، کپک سطحی یا بوی نامطبوع در گلدان ایجاد نشود.',
  },
  {
    question: 'میزان مصرف ورمیکمپوست و زئولیت در چالکود پاییزه درختان میوه چقدر است؟',
    answer:
      'به‌طور میانگین برای هر درخت بارور (۵ سال به بالا) ۴ تا ۶ کیلوگرم ورمیکمپوست به‌همراه ۱۰ تا ۱۵ کیلوگرم کمپوست پوسیده و ۱ تا ۲ کیلوگرم زئولیت شکری در سایه‌انداز درخت توصیه می‌شود. برای محاسبه دقیق بر اساس نوع و سن درخت از بخش «محاسبه‌گر کود» استفاده کنید.',
  },
  {
    question: 'نحوه مصرف و رقیق‌سازی عصاره مایع ورمی‌تی برای آبیاری و محلول‌پاشی چگونه است؟',
    answer:
      'برای آبیاری خاکی و گلدان، نسبت ۱ به ۴۰ تا ۱ به ۵۰ (۲۰ الی ۲۵ سی‌سی در ۱ لیتر آب) و برای محلول‌پاشی برگی و آبیاری قطره‌ای نسبت ۱ به ۱۰۰ (۱۰ سی‌سی در ۱ لیتر آب بدون کلر) بهترین نتیجه را دارد.',
  },
  {
    question: 'ارسال سفارش‌های کیسه‌ای و تناژ به سایر استان‌ها چگونه انجام می‌شود؟',
    answer:
      'سفارش‌های خرده تا ۱۵۰ کیلوگرم از طریق پیک یا تیپاکس و بارهای ۲۰۰ کیلوگرم تا ۲۴ تن با باربری بین‌شهری یا خودروهای دربستی (وانت، نیسان، خاور، کامیون و تریلی) مستقیم از کارگاه به سراسر ایران ارسال می‌گردد.',
  },
];

export interface ProductMediaMeta {
  primaryImage: string;
  galleryImages: { src: string; alt: string; caption?: string }[];
  coaStandard: string;
  coaBatchCode: string;
  coaPdfPath: string;
  crossSellIds: string[];
}

const PRODUCT_MEDIA_META_BY_ID: Record<string, ProductMediaMeta> = {
  'prod-vermicompost-grade-a': {
    primaryImage: 'img/products/vermicompost-grade-a.webp',
    galleryImages: [
      {
        src: 'img/products/vermicompost-grade-a.webp',
        alt: 'ورمیکمپوست درجه ۱ صادراتی روستار — بافت گرانوله چای‌مانند',
        caption: 'بافت سرندشده مش ۳ میلی‌متر بدون کلوخه و علف هرز',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'آنالیز آزمایشگاهی و کنترل کیفی ورمیکمپوست ISIRI 13724',
        caption: 'کنترل آزمایشگاهی کربن آلی، EC و pH پیش از کیسه‌گیری',
      },
    ],
    coaStandard: 'ISIRI 13724 / آنالیز درجه ۱ صادراتی',
    coaBatchCode: 'VRM-1405-A1',
    coaPdfPath: 'docs/vermicompost-grade-a-coa.pdf',
    crossSellIds: ['prod-zeolite-sugar-mesh', 'prod-worm-tea-liquid', 'prod-traditional-compost'],
  },
  'prod-traditional-compost': {
    primaryImage: 'img/products/thermo-compost.webp',
    galleryImages: [
      {
        src: 'img/products/thermo-compost.webp',
        alt: 'کمپوست سنتی غنی‌شده پوسیده حرارتی ویژه چالکود باغات',
        caption: 'تخمیر ترموفیل بالای ۶۰ درجه و غنی‌شده با زئولیت معدنی',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'برگه کنترل کیفیت کمپوست چالکود روستار',
        caption: 'فاقد بذر علف هرز و تخم آفات خاک‌زی',
      },
    ],
    coaStandard: 'ISIRI 13724 / کمپوست پوسیده ترموفیل',
    coaBatchCode: 'CMP-1405-T2',
    coaPdfPath: 'docs/thermo-compost-coa.pdf',
    crossSellIds: ['prod-zeolite-sugar-mesh', 'prod-vermicompost-grade-a', 'prod-worm-tea-liquid'],
  },
  'prod-worm-tea-liquid': {
    primaryImage: 'img/products/vermi-tea-liquid.webp',
    galleryImages: [
      {
        src: 'img/products/vermi-tea-liquid.webp',
        alt: 'عصاره مایع ورمی‌تی فعال (چای کمپوست)',
        caption: 'فیلترشده میکرونی مناسب آبیاری قطره‌ای و محلول‌پاشی',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'آنالیز میکروبیولوژیک عصاره ورمی‌تی',
        caption: 'تراکم بالای باکتری‌های محرک رشد PGPR و اسید هیومیک',
      },
    ],
    coaStandard: 'آنالیز عصاره زیستی PGPR + هیومیک',
    coaBatchCode: 'VTL-1405-L4',
    coaPdfPath: 'docs/vermi-tea-liquid-coa.pdf',
    crossSellIds: ['prod-vermicompost-grade-a', 'prod-coffee-substrate', 'prod-zeolite-sugar-mesh'],
  },
  'prod-coffee-substrate': {
    primaryImage: 'img/products/coffee-zeolite-substrate.webp',
    galleryImages: [
      {
        src: 'img/products/coffee-zeolite-substrate.webp',
        alt: 'بستر تخصصی تفاله قهوه فرآوری‌شده و زئولیت',
        caption: 'تخلخل و زهکشی عالی بدون کپک و پشه قارچی',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'پایش EC و pH بستر کاشت آپارتمانی و نشاء',
        caption: 'شوری کنترل‌شده زیر ۱.۸ مناسب گیاهان حساس خانگی',
      },
    ],
    coaStandard: 'پاستوریزه تخصصی EC < 1.8',
    coaBatchCode: 'SUB-1405-C9',
    coaPdfPath: 'docs/coffee-zeolite-substrate-coa.pdf',
    crossSellIds: ['prod-worm-tea-liquid', 'prod-vermicompost-grade-a', 'prod-zeolite-sugar-mesh'],
  },
  'prod-zeolite-sugar-mesh': {
    primaryImage: 'img/products/agricultural-zeolite.webp',
    galleryImages: [
      {
        src: 'img/products/agricultural-zeolite.webp',
        alt: 'زئولیت شکری کلینوپتیلولیت فرآوری‌شده',
        caption: 'دانه‌بندی شکری ۱ تا ۳ میلی‌متر برای جذب شوری و ذخیره رطوبت',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'آنالیز خلوص کانی کلینوپتیلولیت زئولیت روستار',
        caption: 'ظرفیت تبادل کاتیونی بالای ۱۴۰ میلی‌اکی‌والان',
      },
    ],
    coaStandard: 'کلینوپتیلولیت خلوص ۸۶٪',
    coaBatchCode: 'ZEO-1405-M3',
    coaPdfPath: 'docs/agricultural-zeolite-coa.pdf',
    crossSellIds: ['prod-vermicompost-grade-a', 'prod-traditional-compost', 'prod-coffee-substrate'],
  },
  'prod-live-earthworms': {
    primaryImage: 'img/products/live-worm-starter.webp',
    galleryImages: [
      {
        src: 'img/products/live-worm-starter.webp',
        alt: 'توده زنده کرم خاکی ایزینیا فتیدا (استارتر پرورش)',
        caption: 'گونه مولد سالم به‌همراه کوکون و بستر رطوبتی زنده',
      },
      {
        src: 'img/products/lab-quality-analysis.webp',
        alt: 'تاییدیه سلامت زیست‌توده ایزینیا فتیدا',
        caption: 'پرورش‌یافته در رژیم بستر استاندارد عاری از فلزات سنگین',
      },
    ],
    coaStandard: 'تاییدیه زیست‌توده گونه Eisenia fetida',
    coaBatchCode: 'WRM-1405-S1',
    coaPdfPath: 'docs/live-worm-starter-coa.pdf',
    crossSellIds: ['prod-vermicompost-grade-a', 'prod-zeolite-sugar-mesh', 'prod-coffee-substrate'],
  },
};

export function resolveProductMediaMeta(product?: { id?: string; slug?: string } | null): ProductMediaMeta {
  const slug = product?.slug ? String(product.slug).trim() : '';
  const resolvedId =
    (product?.id && PRODUCT_MEDIA_META_BY_ID[product.id] ? product.id : '') ||
    (slug && PRODUCT_SLUG_TO_ID[slug] ? PRODUCT_SLUG_TO_ID[slug] : '') ||
    'prod-vermicompost-grade-a';
  return PRODUCT_MEDIA_META_BY_ID[resolvedId] || PRODUCT_MEDIA_META_BY_ID['prod-vermicompost-grade-a'];
}

export function resolveStorefrontGalleryItems(
  product: Pick<StoreProduct, 'id' | 'slug' | 'name' | 'imageUrl' | 'galleryImages' | 'galleryCustomInitialized'>,
  fallbackPrimary: string,
  fallbackAlt: string,
  storeName?: string
): { src: string; alt: string; caption?: string }[] {
  const brand = String(storeName || DEFAULT_BRAND_NAME).trim() || DEFAULT_BRAND_NAME;
  const meta = resolveProductMediaMeta(product);
  const primarySrc = String(product.imageUrl || '').trim() || fallbackPrimary || meta.primaryImage;
  const result: { src: string; alt: string; caption?: string }[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: { src: string; alt?: string; caption?: string }) => {
    const cleanSrc = String(item.src || '').trim();
    if (!cleanSrc) return;
    const key = cleanSrc.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const rawAlt = String(item.alt || '').trim() || fallbackAlt;
    const rawCaption = item.caption ? String(item.caption).trim() : undefined;
    result.push({
      src: cleanSrc,
      alt: applyDynamicStoreBrand(rawAlt, brand),
      caption: rawCaption ? applyDynamicStoreBrand(rawCaption, brand) : undefined,
    });
  };

  pushUnique({
    src: primarySrc,
    alt: fallbackAlt,
  });

  if (Array.isArray(product.galleryImages) && product.galleryImages.length > 0) {
    for (const g of product.galleryImages) {
      if (g && g.src) pushUnique(g);
    }
  } else if (!product.galleryCustomInitialized) {
    for (const g of meta.galleryImages) {
      pushUnique(g);
    }
  }

  return result;
}

export function buildEditableGalleryForProduct(
  product: Partial<StoreProduct> | null | undefined,
  fallbackPrimary?: string
): { src: string; alt: string; caption?: string }[] {
  if (!product) return [];
  if (Array.isArray(product.galleryImages) && product.galleryImages.length > 0) {
    return product.galleryImages
      .filter((g) => Boolean(g && g.src && g.src.trim()))
      .map((g) => ({
        src: g.src.trim(),
        alt: (g.alt || product.name || 'نمای محصول').trim(),
        caption: g.caption ? g.caption.trim() : undefined,
      }));
  }
  if (product.galleryCustomInitialized) return [];
  const meta = resolveProductMediaMeta(product);
  const primaryNorm = String(product.imageUrl || fallbackPrimary || meta.primaryImage || '').trim().toLowerCase();
  return meta.galleryImages
    .filter((g) => g.src.trim().toLowerCase() !== primaryNorm)
    .map((g) => ({ ...g }));
}

export function getPublicProductImageUrl(src?: string | null): string {
  const clean = String(src || '').trim();
  if (!clean) return resolvePublicAssetUrl('img/products/vermicompost-grade-a.webp');
  if (clean.startsWith('data:') || clean.startsWith('blob:') || /^https?:\/\//i.test(clean)) {
    return clean;
  }
  if (clean.startsWith('/api/') || clean.startsWith('api/')) {
    return resolveAssetOrApiUrl(clean, 'img/products/vermicompost-grade-a.webp');
  }
  return resolvePublicAssetUrl(clean);
}

export function getCanonicalBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const host = (window.location.hostname || '').toLowerCase();
    if (host.endsWith('.github.io')) {
      return SITE_CANONICAL_BASE;
    }
    return window.location.origin.replace(/\/+$/, '');
  }
  return SITE_CANONICAL_BASE;
}

export function buildCanonicalUrl(hashOrPath = '/'): string {
  const base = getCanonicalBaseUrl();
  const raw = String(hashOrPath || '/').trim();
  if (!raw || raw === '/') return `${base}/`;
  if (raw.startsWith('#')) {
    const cleanSlug = raw.replace(/^#\/?/, '');
    return `${base}/${cleanSlug}`;
  }
  if (raw.startsWith('/')) {
    return `${base}${raw}`;
  }
  return `${base}/${raw}`;
}

export const BLOG_ARTICLES: EncyclopediaArticleItem[] = [
  {
    slug: 'chalkood-baghat',
    title: 'راهنمای جامع چالکود پاییزه و زمستانه باغات پسته، زعفران و درختان میوه',
    subtitle: 'فرمولاسیون علمی نسبت ورمیکمپوست، کمپوست پوسیده و زئولیت در سایه‌انداز درخت',
    excerpt:
      'چگونه با اجرای صحیح چالکود پاییزه، جذب عناصر ریزمغذی را تا ۴۰٪ افزایش دهیم و شوری اطراف ریشه را در باغات ایران کنترل کنیم.',
    categoryLabel: 'تغذیه باغات و چالکود',
    coverImage: 'img/products/thermo-compost.webp',
    coverAlt: 'چالکود پاییزه باغات با کمپوست حرارتی و ورمیکمپوست روستار',
    publishedAt: '۱۴۰۵/۰۸/۰۱',
    publishedDateIso: '2026-10-23',
    modifiedDateIso: '2026-11-10',
    readTimeMinutes: 6,
    authorName: 'تحریریه علمی روستار',
    sources: ['استاندارد خاک و کود ایران ISIRI 13724', 'نشریه ترویجی تغذیه باغات خشک و نیمه‌خشک'],
    plainSummary: [
      'بهترین زمان چالکود از اواسط آبان تا پایان بهمن هم‌زمان با خواب درخت است.',
      'چاله در دو سوم بیرونی سایه‌انداز تاج درخت به عمق ۴۰ تا ۵۰ سانتی‌متر حفر می‌شود.',
      'ترکیب پیشنهادی برای هر درخت بالغ: ۵ کیلوگرم ورمیکمپوست + ۱۰ کیلوگرم کمپوست پوسیده + ۱.۵ کیلوگرم زئولیت شکری.',
    ],
    scientificAnalysis: [
      'در خاک‌های آهکی و قلیایی ایران با pH بالای ۷.۵، عناصر کم‌مصرف مثل آهن، روی و فسفر به سرعت تثبیت شده و از دسترس ریشه خارج می‌شوند.',
      'افزودن ورمیکمپوست سرشار از اسید هیومیک و کلات‌های طبیعی در کنار زئولیت کلینوپتیلولیت، یک بانک تغذیه پایدار با رطوبت‌نگه‌داری بالا در ناحیه ریشه ایجاد می‌کند.',
    ],
    relatedProductIds: ['prod-traditional-compost', 'prod-vermicompost-grade-a', 'prod-zeolite-sugar-mesh'],
  },
  {
    slug: 'vermicompost-vs-compost',
    title: 'مقایسه علمی ورمیکمپوست و کمپوست حرارتی: کدام‌یک برای کشت شما به‌صرفه‌تر است؟',
    subtitle: 'بررسی تفاوت زیست‌شناسی، سرعت جذب، میزان هیومیک و اقتصاد مصرف در هکتار',
    excerpt:
      'شناخت دقیق تفاوت بین فرآیند ترموفیل کمپوست و فرآیند مزوفیل دستگاه گوارش کرم ایزینیا فتیدا برای انتخاب هوشمندانه کود.',
    categoryLabel: 'مقایسه تخصصی کودها',
    coverImage: 'img/products/vermicompost-grade-a.webp',
    coverAlt: 'مقایسه بافت ورمیکمپوست گرید A و کمپوست پوسیده',
    publishedAt: '۱۴۰۵/۰۷/۱۸',
    publishedDateIso: '2026-10-10',
    modifiedDateIso: '2026-11-05',
    readTimeMinutes: 5,
    authorName: 'دکتر علی وفایی',
    sources: ['مقایسه آنالیز آزمایشگاهی هوموس و کمپوست‌های آلی'],
    plainSummary: [
      'ورمیکمپوست غلظت بالاتری از هیومیک، باکتری‌های ریشه‌زا و عناصر قابل جذب فوری دارد.',
      'کمپوست حرارتی برای حجم‌های بالا و اصلاح ساختمان فیزیکی خاک در هکتار هزینه کمتری دارد.',
      'بهترین استراتژی باغی، ترکیب ۳۰٪ ورمیکمپوست با ۷۰٪ کمپوست پوسیده است.',
    ],
    scientificAnalysis: [
      'عبور ماده آلی از روده کرم خاکی موجب خرد شدن ذرات، پوشش کلسیمی گرانول‌ها و تلقیح طبیعی باکتری‌های تثبیت‌کننده ازت و حل‌کننده فسفات می‌شود.',
    ],
    relatedProductIds: ['prod-vermicompost-grade-a', 'prod-traditional-compost'],
  },
  {
    slug: 'saline-soil-zeolite',
    title: 'اصلاح خاک‌های شور و سدیمی با زئولیت کلینوپتیلولیت و ورمیکمپوست',
    subtitle: 'کاهش تنش EC و حفظ رطوبت در مزارع کم‌آب خراسان، کرمان و یزد',
    excerpt:
      'چگونه شبکه سه‌بعدی زئولیت شکری سدیم مضر را به دام می‌اندازد و راندمان آبیاری را در اقلیم گرم و خشک افزایش می‌دهد.',
    categoryLabel: 'اصلاح خاک و کم‌آبی',
    coverImage: 'img/products/agricultural-zeolite.webp',
    coverAlt: 'زئولیت شکری کشاورزی کلینوپتیلولیت روستار',
    publishedAt: '۱۴۰۵/۰۷/۰۴',
    publishedDateIso: '2026-09-26',
    modifiedDateIso: '2026-10-20',
    readTimeMinutes: 5,
    authorName: 'تحریریه علمی روستار',
    sources: ['تحقیقات کاربرد کانی‌های زئولیتی در مدیریت شوری خاک'],
    plainSummary: [
      'زئولیت با ظرفیت تبادل کاتیونی بالای ۱۴۰، یون‌های آمونیوم و پتاسیم را ذخیره می‌کند.',
      'مصرف ترکیبی زئولیت و ورمیکمپوست فاصله دور آبیاری را در فصل گرم افزایش می‌دهد.',
    ],
    scientificAnalysis: [
      'ساختار آلومینوسیلیکاتی متخلخل کلینوپتیلولیت به‌عنوان بافر یونی عمل کرده و از نوسانات ناگهانی شوری در اطراف تارهای کشنده ریشه جلوگیری می‌کند.',
    ],
    relatedProductIds: ['prod-zeolite-sugar-mesh', 'prod-vermicompost-grade-a'],
  },
  {
    slug: 'vermi-tea-houseplants',
    title: 'اصول آبیاری و محلول‌پاشی گیاهان آپارتمانی و گلخانه‌ای با عصاره ورمی‌تی',
    subtitle: 'زمان‌بندی رقیق‌سازی، جلوگیری از سوختگی برگ و تحریک ریشه‌زایی سریع',
    excerpt:
      'راهنمای کاربردی استفاده از چای کمپوست هواده‌شده برای شادابی برگ‌ها و تقویت سیستم ایمنی گیاهان زینتی و صیفی.',
    categoryLabel: 'ورمی‌تی و محلول‌پاشی',
    coverImage: 'img/products/vermi-tea-liquid.webp',
    coverAlt: 'عصاره مایع ورمی‌تی فعال روستار',
    publishedAt: '۱۴۰۵/۰۶/۲۵',
    publishedDateIso: '2026-09-16',
    modifiedDateIso: '2026-10-12',
    readTimeMinutes: 4,
    authorName: 'تحریریه علمی روستار',
    sources: ['دستورالعمل کاربرد عصاره هوادهی‌شده ورمیکمپوست'],
    plainSummary: [
      'برای گلدان‌های خانگی ۲۰ سی‌سی ورمی‌تی را در ۱ لیتر آب بدون کلر مخلوط کنید.',
      'برای محلول‌پاشی برگی حتماً در خنکی غروب یا صبح زود و با نسبت ۱ به ۱۰۰ استفاده شود.',
    ],
    scientificAnalysis: [
      'متابولیت‌های محلول و اسیدهای فولویک با وزن مولکولی پایین به‌سرعت از روزنه‌های برگ و ریشه جذب شده و سنتز کلروفیل را افزایش می‌دهند.',
    ],
    relatedProductIds: ['prod-worm-tea-liquid', 'prod-coffee-substrate'],
  },
  {
    slug: 'coffee-substrate-houseplants',
    title: 'چرا تفاله قهوه فرآوری‌شده و زئولیت بهترین بستر برای گیاهان آپارتمانی است؟',
    subtitle: 'تفاوت تفاله خام کپک‌زا با بستر پاستوریزه و بالانس‌شده کارگاهی',
    excerpt:
      'ریختن تفاله قهوه تازه در گلدان باعث قفل نیتروژن و کپک می‌شود؛ اما پس از پیش‌کمپوست و میکس با زئولیت، بستری ایده‌آل می‌سازد.',
    categoryLabel: 'بستر کاشت آپارتمانی',
    coverImage: 'img/products/coffee-zeolite-substrate.webp',
    coverAlt: 'بستر تفاله قهوه فرآوری‌شده و زئولیت برای گلدان',
    publishedAt: '۱۴۰۵/۰۶/۱۰',
    publishedDateIso: '2026-09-01',
    modifiedDateIso: '2026-10-01',
    readTimeMinutes: 4,
    authorName: 'دکتر علی وفایی',
    sources: ['بررسی خواص فیزیکی بسترهای کشت ارگانیک'],
    plainSummary: [
      'تفاله قهوه خام اسیدی است و رطوبت را بیش‌ازحد حبس می‌کند.',
      'فرآوری کارگاهی همراه با زئولیت و کوکوپیت بافتی سبک، بدون بو و ایمن برای ریشه می‌سازد.',
    ],
    scientificAnalysis: [
      'تعدیل نسبت C/N و کافئین تفاله قهوه در فاز پیش‌کمپوست، ترکیبات بازدارنده جوانه‌زنی را حذف و نیتروژن آلی پایدار آزاد می‌نماید.',
    ],
    relatedProductIds: ['prod-coffee-substrate', 'prod-vermicompost-grade-a'],
  },
  {
    slug: 'eisenia-fetida-breeding-guide',
    title: 'اصول راه‌اندازی کارگاه پرورش کرم ایزینیا فتیدا و تولید ورمیکمپوست استاندارد',
    subtitle: 'کنترل دما، رطوبت، اسیدیته خوراک و تغذیه لایه‌ای موفق',
    excerpt:
      'نکات کلیدی مهندسی بستر، نسبت رطوبت ۷۰ تا ۷۵ درصد، تست زیستی ۲۴ ساعته پیش‌کمپوست و جلوگیری از فرار کرم‌ها.',
    categoryLabel: 'پرورش کرم و تولید',
    coverImage: 'img/products/live-worm-starter.webp',
    coverAlt: 'توده زنده کرم خاکی ایزینیا فتیدا',
    publishedAt: '۱۴۰۵/۰۵/۲۲',
    publishedDateIso: '2026-08-13',
    modifiedDateIso: '2026-09-20',
    readTimeMinutes: 7,
    authorName: 'مسعود رادمهر',
    sources: ['راهنمای صنعتی پرورش کرم ایزینیا فتیدا'],
    plainSummary: [
      'پیش از تغذیه به کرم حتماً کود را آبشویی و پیش‌کمپوست کنید تا دمای آن زیر ۲۵ درجه بماند.',
      'رطوبت بستر باید شبیه اسفنج فشرده‌شده (حدود ۷۰٪) و بدون آب راکد باشد.',
    ],
    scientificAnalysis: [
      'رعایت چرخه‌های تغذیه نازک ۵ سانتی‌متری از تخمیر بی‌هوازی جلوگیری کرده و نرخ تولید کوکون را تا ۲ برابر افزایش می‌دهد.',
    ],
    relatedProductIds: ['prod-live-earthworms', 'prod-vermicompost-grade-a'],
  },
  {
    slug: 'khorasan-saffron-barberry-pistachio-nutrition',
    title: 'برنامه تغذیه ارگانیک زعفران، زرشک و پسته در اقلیم خراسان',
    subtitle: 'تقویت بنه زعفران و پر شدن مغز پسته با ترکیب ورمیکمپوست و زئولیت',
    excerpt:
      'برنامه فصلی کاربرد کودهای آلی و محلول‌پاشی ورمی‌تی در مزارع زعفران، زرشک و باغات پسته شرق ایران.',
    categoryLabel: 'تغذیه محصولات استراتژیک',
    coverImage: 'img/products/vermicompost-grade-a.webp',
    coverAlt: 'تغذیه زعفران و پسته با ورمیکمپوست روستار',
    publishedAt: '۱۴۰۵/۰۵/۰۸',
    publishedDateIso: '2026-07-30',
    modifiedDateIso: '2026-09-15',
    readTimeMinutes: 5,
    authorName: 'تحریریه علمی روستار',
    sources: ['تجربیات میدانی کارگاه زیست‌فناوری روستار (گلبهار خراسان رضوی)'],
    plainSummary: [
      'کوددهی زعفران در پایان فصل برداشت و قبل از آبیاری اول تابستانه/پاییزه بنه‌ها را درشت‌تر می‌کند.',
      'زئولیت از پوک شدن پسته در خاک‌های شور جلوگیری می‌نماید.',
    ],
    scientificAnalysis: [
      'مواد هومیکی ورمیکمپوست با بهبود نفوذپذیری غشای سلولی پیاز زعفران، جذب فسفر و پتاسیم را برای گل‌دهی پاییزه بهینه می‌سازد.',
    ],
    relatedProductIds: ['prod-vermicompost-grade-a', 'prod-zeolite-sugar-mesh'],
  },
  {
    slug: 'greenhouse-tomato-cucumber-substrate',
    title: 'افزایش باردهی و کنترل تنش در گلخانه گوجه و خیار با ورمیکمپوست و ورمی‌تی',
    subtitle: 'کاهش نیاز به کودهای شیمیایی و بهبود طعم و ماندگاری محصول گلخانه‌ای',
    excerpt:
      'چگونه تلفیق بستر ورمیکمپوست و تزریق دوره‌ای عصاره ورمی‌تی در تانکر آبیاری باعث افزایش گل‌دهی و مقاومت به بیماری ریشه می‌شود.',
    categoryLabel: 'تغذیه گلخانه‌ای',
    coverImage: 'img/products/vermi-tea-liquid.webp',
    coverAlt: 'برنامه تغذیه گلخانه گوجه و خیار با ورمی‌تی',
    publishedAt: '۱۴۰۵/۰۴/۲۰',
    publishedDateIso: '2026-07-11',
    modifiedDateIso: '2026-08-25',
    readTimeMinutes: 5,
    authorName: 'محمد کیانی',
    sources: ['پروتکل‌های کشت گلخانه‌ای کم‌نهاده'],
    plainSummary: [
      'مخلوط کردن ۱۰ تا ۱۵ درصد ورمیکمپوست در بستر کشت، بیماری‌های قارچی پوسیدگی طوقه را کاهش می‌دهد.',
      'تزریق ورمی‌تی هر ۱۴ روز یکبار در شبکه آبیاری قطره‌ای بدون ایجاد رسوب انجام می‌شود.',
    ],
    scientificAnalysis: [
      'رقابت آنتاگونیستی باکتری‌های مفید موجود در ورمیکمپوست و ورمی‌تی مانع استقرار قارچ‌های فوزاریوم و پیتیوم روی ریشه می‌شود.',
    ],
    relatedProductIds: ['prod-worm-tea-liquid', 'prod-vermicompost-grade-a'],
  },
  {
    slug: 'humic-fulvic-soil-chemistry',
    title: 'نقش اسید هیومیک و فولویک طبیعی ورمیکمپوست در شیمی خاک',
    subtitle: 'تفاوت هوموس طبیعی حاصل از هضم زیستی با هیومات‌های معدنی تجاری',
    excerpt:
      'آشنایی با مکانیزم کلات‌کنندگی طبیعی عناصر کم‌مصرف و افزایش ظرفیت نگهداری آب در خاک‌های فقیر از ماده آلی.',
    categoryLabel: 'شیمی خاک و زیست‌فناوری',
    coverImage: 'img/products/lab-quality-analysis.webp',
    coverAlt: 'آزمایشگاه شیمی خاک و اسید هیومیک ورمیکمپوست',
    publishedAt: '۱۴۰۵/۰۴/۰۵',
    publishedDateIso: '2026-06-26',
    modifiedDateIso: '2026-08-10',
    readTimeMinutes: 6,
    authorName: 'دکتر علی وفایی',
    sources: ['مبانی شیمی هوموس و ماده آلی خاک'],
    plainSummary: [
      'اسید هیومیک به اصلاح ساختمان خاک و نگهداری رطوبت کمک می‌کند.',
      'اسید فولویک با مولکول کوچک‌تر، جذب سریع برگی و ریشه‌ای ریزمغذی‌ها را فعال می‌کند.',
    ],
    scientificAnalysis: [
      'گروه‌های عاملی کربوکسیلیک و فنولی در هوموس بیولوژیک ورمیکمپوست، پیوندهای پایداری با کاتیون‌های آهن و روی تشکیل می‌دهند.',
    ],
    relatedProductIds: ['prod-vermicompost-grade-a', 'prod-worm-tea-liquid'],
  },
  {
    slug: 'soil-microbiome-root-health',
    title: 'میکروبیوم خاک و سلامت ریزوسفر: موتور پنهان رشد گیاه',
    subtitle: 'چرا خاک زنده از سمپاشی‌های مکرر و گران‌قیمت جلوگیری می‌کند؟',
    excerpt:
      'شناخت نقش باکتری‌های تثبیت‌کننده ازت و قارچ‌های همزیست در محافظت از ریشه گیاهان در برابر تنش‌های محیطی.',
    categoryLabel: 'میکروبیولوژی خاک',
    coverImage: 'img/products/vermicompost-grade-a.webp',
    coverAlt: 'سلامت ریزوسفر و میکروبیوم خاک با کود آلی',
    publishedAt: '۱۴۰۵/۰۳/۱۸',
    publishedDateIso: '2026-06-08',
    modifiedDateIso: '2026-07-30',
    readTimeMinutes: 5,
    authorName: 'دکتر علی وفایی',
    sources: ['مبانی بیولوژی خاک و همزیستی ریشه'],
    plainSummary: [
      'افزودن ماده آلی فعال، جمعیت میکروارگانیسم‌های مفید اطراف ریشه را احیا می‌کند.',
      'رطوبت ثابت بین ۳۰ تا ۳۵ درصد در زمان نگهداری کیسه ورمیکمپوست برای زنده ماندن این باکتری‌ها ضروری است.',
    ],
    scientificAnalysis: [
      'تولید سیدروفورها و هورمون‌های رشد توسط باکتری‌های ریزوسفری جذب آهن را در خاک‌های آهکی بدون اسیدشویی سنگین ممکن می‌سازد.',
    ],
    relatedProductIds: ['prod-vermicompost-grade-a', 'prod-worm-tea-liquid'],
  },
  {
    slug: 'houseplant-repotting-care-guide',
    title: 'اصول تعویض خاک و تقویت گیاهان آپارتمانی بدون شوک ریشه',
    subtitle: 'ترکیب بستر ایده‌آل برای فیکوس، سانسوریا، پتوس، برگ انجیری و بنفشه آفریقایی',
    excerpt:
      'چگونه هنگام تعویض گلدان با ترکیب بستر تفاله قهوه و ورمیکمپوست، ریشه‌دهی سریع و برگ‌دهی پرقدرت ایجاد کنیم.',
    categoryLabel: 'مراقبت گیاهان آپارتمانی',
    coverImage: 'img/products/coffee-zeolite-substrate.webp',
    coverAlt: 'تعویض خاک گیاهان آپارتمانی با بستر تخصصی',
    publishedAt: '۱۴۰۵/۰۳/۰۲',
    publishedDateIso: '2026-05-23',
    modifiedDateIso: '2026-07-15',
    readTimeMinutes: 4,
    authorName: 'تحریریه علمی روستار',
    sources: ['راهنمای عملی پرورش گیاهان آپارتمانی'],
    plainSummary: [
      'پس از تعویض گلدان تا ۲ هفته فقط با آب ساده یا ورمی‌تی رقیق آبیاری کنید.',
      'به ازای هر ۵ لیتر بستر کاشت، حدود ۱ کیلوگرم ورمیکمپوست اضافه نمایید.',
    ],
    scientificAnalysis: [
      'بافت متخلخل زئولیت و کوکوپیت مانع خفگی ریشه در آبیاری‌های خانگی شده و ورمیکمپوست نیاز تغذیه‌ای ۳ تا ۴ ماهه گیاه را پوشش می‌دهد.',
    ],
    relatedProductIds: ['prod-coffee-substrate', 'prod-vermicompost-grade-a', 'prod-worm-tea-liquid'],
  },
  {
    slug: 'compost-ec-ph-isiri-13724',
    title: 'چگونه برگه آنالیز آزمایشگاهی و استاندارد ملی ISIRI 13724 کود آلی را بخوانیم؟',
    subtitle: 'تشخیص ورمیکمپوست خالص و باکیفیت از خاک‌برگ یا کودهای تقلبی بازار',
    excerpt:
      'آموزش بررسی اعداد کلیدی EC، pH، کربن آلی، نسبت C/N و تست جوانه‌زنی بذر برای خرید مطمئن کود آلی.',
    categoryLabel: 'استاندارد و کنترل کیفیت',
    coverImage: 'img/products/lab-quality-analysis.webp',
    coverAlt: 'آزمایشگاه کنترل کیفیت کود آلی مطابق استاندارد ISIRI 13724',
    publishedAt: '۱۴۰۵/۰۲/۱۵',
    publishedDateIso: '2026-05-05',
    modifiedDateIso: '2026-07-01',
    readTimeMinutes: 5,
    authorName: 'دکتر علی وفایی',
    sources: ['استاندارد ملی ایران شماره 13724 (ویژگی‌های ورمیکمپوست)'],
    plainSummary: [
      'EC زیر ۴ و pH نزدیک به خنثی نشانه آبشویی کامل و سلامت کود برای ریشه است.',
      'کربن آلی بالای ۲۰ درصد و بافت گرانوله بدون بوی نامطبوع کیفیت درجه ۱ را نشان می‌دهد.',
    ],
    scientificAnalysis: [
      'در کودهای نامرغوب مخلوط‌شده با خاک رس یا کود نپوسیده، شاخص کربن آلی افت کرده و یا EC به دلیل نمک بالا به بیش از ۶ dS/m می‌رسد.',
    ],
    relatedProductIds: ['prod-vermicompost-grade-a', 'prod-traditional-compost'],
  },
];

export function getMergedEncyclopediaArticles(
  settings?: Partial<WorkshopStoreSettings> | null
): EncyclopediaArticleItem[] {
  const brand = resolveStoreName(settings);
  const customList = Array.isArray(settings?.encyclopediaArticles)
    ? settings.encyclopediaArticles
    : [];

  const mergedMap = new Map<string, EncyclopediaArticleItem>();
  for (const art of BLOG_ARTICLES) {
    mergedMap.set(art.slug, art);
  }
  for (const customArt of customList) {
    if (customArt && customArt.slug) {
      mergedMap.set(customArt.slug, customArt);
    }
  }
  return Array.from(mergedMap.values()).map((art) => ({
    ...art,
    title: applyDynamicStoreBrand(art.title, brand),
    subtitle: applyDynamicStoreBrand(art.subtitle, brand),
    excerpt: applyDynamicStoreBrand(art.excerpt, brand),
    coverAlt: applyDynamicStoreBrand(art.coverAlt, brand),
    authorName: applyDynamicStoreBrand(art.authorName, brand),
    sources: Array.isArray(art.sources)
      ? art.sources.map((s) => applyDynamicStoreBrand(s, brand))
      : [],
    plainSummary: Array.isArray(art.plainSummary)
      ? art.plainSummary.map((s) => applyDynamicStoreBrand(s, brand))
      : [],
    scientificAnalysis: Array.isArray(art.scientificAnalysis)
      ? art.scientificAnalysis.map((s) => applyDynamicStoreBrand(s, brand))
      : [],
  }));
}
