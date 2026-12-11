import { PackageOption, StoreProduct } from '../types/storefront';

type ProductSpec = StoreProduct['specs'][number];

export interface InferredProductDefaults {
  category: StoreProduct['category'];
  categoryLabel: string;
  tagline: string;
  description: string;
  highlights: string[];
  specs: ProductSpec[];
  coaStandard: string;
  stockUnit: string;
  baseUnitLabel: string;
  baseUnitPriceToman: number;
  packagingOptions: PackageOption[];
}

export function inferProductDefaultsFromName(
  rawName: string,
  baseId = `prod-${Date.now()}`
): InferredProductDefaults {
  const n = String(rawName || '').trim().toLowerCase();

  // 1. Liquid Bio-Extract / Worm Tea
  if (
    n.includes('مایع') ||
    n.includes('ورمی تی') ||
    n.includes('ورمی‌تی') ||
    n.includes('عصاره') ||
    n.includes('لیتر') ||
    n.includes('tea') ||
    n.includes('هیومیک') ||
    n.includes('اسید آمینه')
  ) {
    return {
      category: 'liquid',
      categoryLabel: 'کود مایع و عصاره زیستی',
      tagline: 'عصاره زنده و هوادهی‌شده با جذب سریع برگی و آبیاری قطره‌ای',
      description: `${rawName} با فرآوری زیستی در کارگاه روستار تولید شده و حاوی ریزجانداران مفید، اسیدهای هیومیک و عناصر ریزمغذی قابل جذب فوری در سیستم آبیاری قطره‌ای و محلول‌پاشی است.`,
      highlights: [
        'کاملاً محلول و بدون گرفتگی در نازل‌های آبیاری قطره‌ای',
        'غنی از میکروارگانیسم‌های فعال و هورمون‌های رشد طبیعی گیاه',
        'کاهش تنش گرمایی، سرمازدگی و شوری در باغات و گلخانه‌ها',
      ],
      specs: [
        { label: 'حالت فیزیکی', value: 'مایع غلیظ فیلترشده (مناسب قطره‌ای)' },
        { label: 'اسیدیته (pH)', value: '۶.۵ تا ۷.۲' },
        { label: 'کربن آلی محلول', value: 'بالای ۱۵٪' },
      ],
      coaStandard: 'استاندارد کیفی آزمایشگاهی روستار',
      stockUnit: 'گالن',
      baseUnitLabel: 'لیتر',
      baseUnitPriceToman: 95000,
      packagingOptions: [
        {
          id: `${baseId}-1l`,
          title: 'بطری ۱ لیتری غلیظ',
          weightOrVolume: '۱ لیتر',
          nominalWeightKg: 1,
          priceToman: 120000,
          originalPriceToman: 135000,
          discountToman: 15000,
          discountPercent: 11,
        },
        {
          id: `${baseId}-20l`,
          title: 'گالن ۲۰ لیتری مزرعه و باغ',
          weightOrVolume: '۲۰ لیتر',
          nominalWeightKg: 20,
          priceToman: 1900000,
          originalPriceToman: 2100000,
          discountToman: 200000,
          discountPercent: 9.5,
          isPopular: true,
        },
      ],
    };
  }

  // 2. Live Red Wiggler Earthworm / Cocoon Starter
  if (
    n.includes('کرم') ||
    n.includes('ایزینیا') ||
    n.includes('کوکون') ||
    n.includes('بستر زنده') ||
    n.includes('worm')
  ) {
    return {
      category: 'starter',
      categoryLabel: 'استارتر و کرم زنده پرورشی',
      tagline: 'توده زنده کرم ایزینیا فوتیدا + کوکون بالغ آماده راه‌اندازی پشته',
      description: `${rawName} شامل جمعیت متراکم و سالم کرم سرخ حلقوی (Eisenia foetida) به همراه کوکون‌های بارور در بستر تغذیه فعال جهت راه‌اندازی سریع واحدهای تولید ورمی‌کمپوست خانگی و صنعتی است.`,
      highlights: [
        'خلوص نژادی بالا با تکثیر سریع در دمای ۱۸ تا ۲۶ درجه',
        'ارسال ایمن با بسته‌بندی تهویه‌دار و رطوبت تنظیم‌شده',
        'همراه راهنمای گام‌به‌گام راه‌اندازی بستر روستار',
      ],
      specs: [
        { label: 'گونه زیستی', value: 'Eisenia foetida خالص' },
        { label: 'رطوبت بستر حمل', value: '۷۰ تا ۷۵٪' },
        { label: 'تراکم جمعیت', value: 'توده مولد بالغ + کوکون زنده' },
      ],
      coaStandard: 'پروتکل تکثیر زیستی کارگاه گلبهار',
      stockUnit: 'سبد',
      baseUnitLabel: 'کیلوگرم',
      baseUnitPriceToman: 220000,
      packagingOptions: [
        {
          id: `${baseId}-10kg`,
          title: 'سبد ۱۰ کیلویی بستر زنده',
          weightOrVolume: '۱۰ کیلوگرم',
          nominalWeightKg: 10,
          priceToman: 2200000,
          isPopular: true,
        },
      ],
    };
  }

  // 3. Zeolite / Soil Mineral / Coffee Substrate
  if (
    n.includes('زئولیت') ||
    n.includes('قهوه') ||
    n.includes('پرلیت') ||
    n.includes('کوکوپیت') ||
    n.includes('پیت') ||
    n.includes('بستر') ||
    n.includes('گلدانی') ||
    n.includes('آپارتمانی')
  ) {
    return {
      category: 'mineral',
      categoryLabel: 'بستر کشت و اصلاح‌کننده معدنی',
      tagline: 'حفظ رطوبت، تهویه ریشه و اصلاح شوری (EC) خاک و گلدان',
      description: `${rawName} با ترکیب دقیق کانی‌های متخلخل (کلینوپتیلولیت) و مواد آلی غنی‌شده، ظرفیت نگهداری آب و تبادل کاتیونی (CEC) بستر ریشه را به‌شکل محسوسی افزایش می‌دهد.`,
      highlights: [
        'جلوگیری از شسته‌شدن کودهای ازته و پتاسه در آبیاری',
        'تهویه دائمی ریشه و پیشگیری از پوسیدگی گلدان و نهال',
        'کاهش تنش شوری آب و خاک در مناطق خشک و نیمه‌خشک',
      ],
      specs: [
        { label: 'ظرفیت تبادل کاتیونی (CEC)', value: 'بالای ۱۱۰ meq/100g' },
        { label: 'دانه بندی / مش', value: 'شکری و گرانولی استاندارد' },
        { label: 'فاقد بذر علف هرز', value: '۱۰۰٪ تصفیه و سرندشده' },
      ],
      coaStandard: 'آنالیز XRF معدنی و سلامت بستر',
      stockUnit: 'کیسه',
      baseUnitLabel: 'کیلوگرم',
      baseUnitPriceToman: 18000,
      packagingOptions: [
        {
          id: `${baseId}-10kg`,
          title: 'بسته ۱۰ کیلویی کاربردی',
          weightOrVolume: '۱۰ کیلوگرم',
          nominalWeightKg: 10,
          priceToman: 195000,
        },
        {
          id: `${baseId}-25kg`,
          title: 'کیسه ۲۵ کیلویی اقتصادی',
          weightOrVolume: '۲۵ کیلوگرم',
          nominalWeightKg: 25,
          priceToman: 450000,
          isPopular: true,
        },
      ],
    };
  }

  // 4. Thermophilic Compost / Manure Compost
  if (n.includes('ترمو') || n.includes('سنتی') || n.includes('کمپوست') || n.includes('دامی')) {
    return {
      category: 'compost',
      categoryLabel: 'کمپوست پاستوریزه و چالکود باغی',
      tagline: 'تخمیر هوازی کنترل‌شده، بدون بذر علف هرز و لارو آفات',
      description: `${rawName} محصول تخمیر گرمادوست کنترل‌شده است که پس از عبور از فاز ترموفیل (۶۰+ درجه)، تمام تخم علف‌های هرز و پاتوژن‌های خاکی از بین رفته و هوموس پایدار برای چالکود و اصلاح خاک باغ تولید می‌شود.`,
      highlights: [
        'عبور از فاز حرارتی پاستوریزاسیون طبیعی بدون بو و آفات',
        'غنی‌سازی پایدار بافت خاک‌های سنگین رسی و شنی',
        'گزینه‌ای اقتصادی برای چالکود زمستانه و چغندر/زعفران/پسته',
      ],
      specs: [
        { label: 'ماده آلی کل (OM)', value: 'بالای ۴۲٪' },
        { label: 'نسبت کربن به ازت (C/N)', value: '۱۳ تا ۱۶' },
        { label: 'اسیدیته (pH)', value: '۷.۰ تا ۷.۵' },
      ],
      coaStandard: 'استاندارد ملی ISIRI 13724',
      stockUnit: 'کیسه',
      baseUnitLabel: 'کیلوگرم',
      baseUnitPriceToman: 12000,
      packagingOptions: [
        {
          id: `${baseId}-30kg`,
          title: 'کیسه ۳۰ کیلویی باغبانی',
          weightOrVolume: '۳۰ کیلوگرم',
          nominalWeightKg: 30,
          priceToman: 360000,
          isPopular: true,
        },
      ],
    };
  }

  // 5. Default: Vermicompost Grade A / Enriched Organic Bio-Fertilizer
  return {
    category: 'vermicompost',
    categoryLabel: 'ورمیکمپوست و کود زیستی تخصصی',
    tagline: 'تولید مستقیم کارگاه روستار — سرشار از هیومیک اسید و میکروارگانیسم مفید',
    description: `${rawName} با تغذیه بیولوژیک کرم‌های کارگاهی در بستر کنترل‌شده تولید شده و با سرند یکنواخت، عاری از هرگونه بذر علف هرز و عوامل بیماری‌زا جهت مصرف گلخانه‌ای، باغی و زراعی عرضه می‌شود.`,
    highlights: [
      'افزایش ریشه‌زایی و بهبود رنگ و طعم میوه و صیفی‌جات',
      'حاوی اسید هیومیک و فولویک طبیعی و باکتری‌های مفید خاک',
      'کیفیت یکنواخت و سرند دقیق با گواهی آنالیز کارگاهی',
    ],
    specs: [
      { label: 'ماده آلی کل (OM)', value: 'بالای ۴۶٪' },
      { label: 'اسیدیته (pH)', value: '۶.۹ تا ۷.۳' },
      { label: 'هدایت الکتریکی (EC)', value: 'زیر ۲.۵ dS/m' },
    ],
    coaStandard: 'استاندارد ملی ISIRI 13724',
    stockUnit: 'کیسه',
    baseUnitLabel: 'کیلوگرم',
    baseUnitPriceToman: 24000,
    packagingOptions: [
      {
        id: `${baseId}-5kg`,
        title: 'بسته ۵ کیلویی خانگی',
        weightOrVolume: '۵ کیلوگرم',
        nominalWeightKg: 5,
        priceToman: 135000,
      },
      {
        id: `${baseId}-25kg`,
        title: 'کیسه ۲۵ کیلویی استاندارد',
        weightOrVolume: '۲۵ کیلوگرم',
        nominalWeightKg: 25,
        priceToman: 600000,
        isPopular: true,
      },
    ],
  };
}
