import type { CustomerReviewItem } from '../types/storefront';

/**
 * Maps legacy `rev-def-01`..`rev-def-36` default seeded reviews so 95% (34/36)
 * represent Khorasan Razavi customers, concentrated heavily around Mashhad and Golbahar.
 * Real user-submitted reviews or manually edited reviews are never overwritten.
 */
const LEGACY_DEF_CITY_UPDATES: Record<
  string,
  { provinceCity: string; cropOrPlantName?: string; comment?: string }
> = {
  'rev-def-01': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'باغ ویلایی گلبهار',
  },
  'rev-def-02': {
    provinceCity: 'خراسان رضوی / مشهد (وکیل‌آباد)',
    cropOrPlantName: 'گل‌های آپارتمانی و فیکوس',
  },
  'rev-def-03': {
    provinceCity: 'کرمان / رفسنجان', // 1 of 2 (5% non-Khorasan)
  },
  'rev-def-04': {
    provinceCity: 'خراسان رضوی / طرقبه',
    cropOrPlantName: 'رزهای حیاط و باغ ویلا',
  },
  'rev-def-05': {
    provinceCity: 'خراسان رضوی / چناران',
    cropOrPlantName: 'باغ سیب و گردو چناران',
  },
  'rev-def-06': {
    provinceCity: 'خراسان رضوی / مشهد',
  },
  'rev-def-07': {
    provinceCity: 'خراسان رضوی / مشهد (جاده کلات)',
    cropOrPlantName: 'گلخانه سبزی و صیفی جاده کلات',
  },
  'rev-def-08': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'نشاء گلخانه گلبهار',
  },
  'rev-def-09': {
    provinceCity: 'خراسان رضوی / شاندیز',
    cropOrPlantName: 'باغ میوه شاندیز',
  },
  'rev-def-10': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'باغچه و درختان میوه گلبهار',
  },
  'rev-def-11': {
    provinceCity: 'خراسان رضوی / قوچان',
    cropOrPlantName: 'تاکستان انگور قوچان',
  },
  'rev-def-12': {
    provinceCity: 'خراسان رضوی / مشهد',
  },
  'rev-def-13': {
    provinceCity: 'خراسان رضوی / سبزوار',
    cropOrPlantName: 'انار و پسته سبزوار',
    comment:
      'تو آب و هوای گرم سبزوار زئولیت خیلی به داد ریشه‌ها می‌رسه. آبیاری رو سبک‌تر کرده و جلوی شوری آب رو می‌گیره.',
  },
  'rev-def-14': {
    provinceCity: 'خراسان رضوی / مشهد (قاسم‌آباد)',
    cropOrPlantName: 'گل‌های بالکن و شمعدانی',
  },
  'rev-def-15': {
    provinceCity: 'خراسان رضوی / چناران',
    cropOrPlantName: 'باغ سیب چناران',
  },
  'rev-def-16': {
    provinceCity: 'خراسان رضوی / کاشمر',
    cropOrPlantName: 'باغ انار کاشمر',
  },
  'rev-def-17': {
    provinceCity: 'خراسان رضوی / فریمان',
    cropOrPlantName: 'زمین زراعی و صیفی فریمان',
  },
  'rev-def-18': {
    provinceCity: 'خراسان رضوی / مشهد',
  },
  'rev-def-19': {
    provinceCity: 'خراسان رضوی / مشهد (جاده قدیم نیشابور)',
    cropOrPlantName: 'گلخانه فلفل دلمه‌ای',
  },
  'rev-def-20': {
    provinceCity: 'خراسان رضوی / گلبهار (گلمکان)',
    cropOrPlantName: 'گل محمدی و بوته‌های باغی گلمکان',
  },
  'rev-def-21': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'راه‌اندازی بستر ورمی خانگی در گلبهار',
  },
  'rev-def-22': {
    provinceCity: 'خراسان رضوی / مشهد',
  },
  'rev-def-23': {
    provinceCity: 'خراسان رضوی / طرقبه',
    cropOrPlantName: 'باغ زردآلو و آلبالو طرقبه',
  },
  'rev-def-24': {
    provinceCity: 'خراسان رضوی / شاندیز',
    cropOrPlantName: 'باغ میوه و درختان گردو شاندیز',
    comment:
      'دانه‌بندیش دقیقاً شکری و یکنواخته. توی چالکود کنار ورمیکمپوست پای درختان باغ ریختیم، نتیجه خیلی خوب بود.',
  },
  'rev-def-25': {
    provinceCity: 'خراسان رضوی / تربت حیدریه',
    cropOrPlantName: 'زعفران و باغ پسته تربت حیدریه',
    comment:
      'توی گرمای تابستان محلول‌پاشی غروب با ورمی‌تی خیلی به تنش گرمایی باغ و مزرعه کمک کرد. ممنون از پشتیبانی کارگاه گلبهار.',
  },
  'rev-def-26': {
    provinceCity: 'خراسان رضوی / نیشابور',
  },
  'rev-def-27': {
    provinceCity: 'خراسان رضوی / مشهد (توس)',
    cropOrPlantName: 'مزرعه صیفی و سیب‌زمینی دشت توس',
  },
  'rev-def-28': {
    provinceCity: 'خراسان رضوی / شاندیز',
    cropOrPlantName: 'چمن حیاط و درختچه‌های ویلایی شاندیز',
  },
  'rev-def-29': {
    provinceCity: 'مازندران / بابل', // 2 of 2 (5% non-Khorasan)
    cropOrPlantName: 'باغ مرکبات و کیوی بابل',
    comment:
      'کیفیت عالی، پشتیبانی خوب. ارسال با باربری از خراسان به شمال منظم انجام شد و بسته‌بندی بسیار تمیز بود.',
  },
  'rev-def-30': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'گلخانه توت‌فرنگی گلبهار',
  },
  'rev-def-31': {
    provinceCity: 'خراسان رضوی / مشهد (ملک‌آباد)',
    cropOrPlantName: 'باغ پسته و بادام ملک‌آباد',
    comment:
      'بسته‌بندی تمیز و ارسال منظم از کارگاه گلبهار. خیلی کمک کرد شوری آب چاه رو پای درختا کنترل کنیم.',
  },
  'rev-def-32': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'باغچه سبزی خوردن و نعنا',
  },
  'rev-def-33': {
    provinceCity: 'خراسان رضوی / بینالود (مشهد)',
    cropOrPlantName: 'کشت خربزه و صیفی بینالود',
  },
  'rev-def-34': {
    provinceCity: 'خراسان رضوی / مشهد',
    cropOrPlantName: 'کمپوست خانگی',
  },
  'rev-def-35': {
    provinceCity: 'خراسان رضوی / گلبهار',
    cropOrPlantName: 'باغ گیلاس و سیب گلبهار',
    comment:
      'حضوری رفتیم درب کارگاه روستار در گلبهار تحویل گرفتیم، هم محیط تولیدشون خیلی تمیز و اصولی بود هم برخورد پرسنل عالی.',
  },
  'rev-def-36': {
    provinceCity: 'خراسان رضوی / طرقبه',
    cropOrPlantName: 'گیاهان زینتی و گلدان باغ ویلا',
  },
};

export function localizeLegacyCustomerReviewsToKhorasan(
  reviews: CustomerReviewItem[]
): { reviews: CustomerReviewItem[]; changed: boolean } {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return { reviews: [], changed: false };
  }

  const defReviews = reviews.filter((r) => r && typeof r.id === 'string' && r.id.startsWith('rev-def-'));
  if (defReviews.length === 0) {
    return { reviews, changed: false };
  }

  // Only migrate if there are legacy non-Khorasan entries in rev-def-* exceeding 2 items (~5%)
  const nonKhorasanDefCount = defReviews.filter(
    (r) => !String(r.provinceCity || '').includes('خراسان')
  ).length;

  if (nonKhorasanDefCount <= 2) {
    return { reviews, changed: false };
  }

  let changed = false;
  const next = reviews.map((rev) => {
    if (!rev || !LEGACY_DEF_CITY_UPDATES[rev.id]) return rev;
    const patch = LEGACY_DEF_CITY_UPDATES[rev.id];
    const shouldUpdateCity = rev.provinceCity !== patch.provinceCity;
    const shouldUpdateCrop = patch.cropOrPlantName && rev.cropOrPlantName !== patch.cropOrPlantName;
    const shouldUpdateComment = patch.comment && rev.comment !== patch.comment;
    if (!shouldUpdateCity && !shouldUpdateCrop && !shouldUpdateComment) {
      return rev;
    }
    changed = true;
    return {
      ...rev,
      provinceCity: patch.provinceCity,
      ...(patch.cropOrPlantName ? { cropOrPlantName: patch.cropOrPlantName } : {}),
      ...(patch.comment ? { comment: patch.comment } : {}),
    };
  });

  return { reviews: next, changed };
}
