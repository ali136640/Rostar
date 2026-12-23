import type { LiveWeatherPayload } from '../components/AgriculturalWeatherWidget';
import type { StoreProduct } from '../types/storefront';
import { isProductAvailableForSale } from './pricingEngine';

export interface WeatherProductRecommendation {
  id: string;
  badge: string;
  headline: string;
  reason: string;
  timingNote: string;
  product: StoreProduct;
  isAvailable: boolean;
  ctaLabel: string;
  accentTone: 'emerald' | 'amber' | 'sky' | 'rose';
}

function getPersianMonthNumber(): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-US-u-ca-persian', { month: 'numeric' }).format(
      new Date()
    );
    const num = parseInt(formatted, 10);
    if (Number.isFinite(num) && num >= 1 && num <= 12) return num;
  } catch {
    // Fallback below
  }
  const m = new Date().getMonth() + 1;
  return ((m + 8) % 12) + 1;
}

function findProduct(products: StoreProduct[], ids: string[]): StoreProduct | undefined {
  for (const id of ids) {
    const found = products.find((p) => !p.isDisabled && p.id === id);
    if (found) return found;
  }
  return products.find((p) => !p.isDisabled);
}

/**
 * Generates actionable weather-driven product recommendations mapped to real store products.
 */
export function buildWeatherProductRecommendations(
  weather: LiveWeatherPayload,
  products: StoreProduct[]
): WeatherProductRecommendation[] {
  const active = (products || []).filter((p) => !p.isDisabled);
  if (active.length === 0) return [];

  const cur = weather.current;
  const city = weather.location.city || weather.location.province;
  const temp = cur.temperature;
  const wind = cur.windSpeed;
  const humidity = cur.humidity;
  const soilMoisture = cur.soilMoisturePct;
  const soilTemp = cur.soilTemp ?? temp;
  const precipProb = cur.precipitationProbability ?? 0;
  const isRainOrStorm =
    cur.conditionKey === 'rain' || cur.conditionKey === 'storm' || cur.conditionKey === 'snow' || cur.precipitation > 0.2;
  const persianMonth = getPersianMonthNumber(); // 1=Farvardin ... 12=Esfand
  const isDormantSeason = persianMonth >= 8 || persianMonth <= 11; // Aban..Bahman

  const recs: WeatherProductRecommendation[] = [];

  const pushRec = (
    id: string,
    badge: string,
    headline: string,
    reason: string,
    timingNote: string,
    candidateIds: string[],
    accentTone: 'emerald' | 'amber' | 'sky' | 'rose'
  ) => {
    const prod = findProduct(active, candidateIds);
    if (!prod) return;
    if (recs.some((r) => r.product.id === prod.id)) return;
    const isAvailable = isProductAvailableForSale(prod);
    recs.push({
      id,
      badge,
      headline,
      reason,
      timingNote,
      product: prod,
      isAvailable,
      ctaLabel: isAvailable ? 'افزودن به سبد خرید' : 'رزرو و اطلاع‌رسانی موجودی',
      accentTone,
    });
  };

  // Rule 1: Calm wind, mild temperature, dry air -> prime foliar vermi-tea spraying window
  if (!isRainOrStorm && wind <= 15 && precipProb < 35 && temp >= 10 && temp <= 30) {
    pushRec(
      'foliar-tea-window',
      'پنجره طلایی محلول‌پاشی',
      `امروز در ${city} باد آرام است (${Math.round(wind).toLocaleString('fa-IR')} km/h) — وقت محلول‌پاشی ورمی‌تی!`,
      'باد کم و دمای معتدل باعث می‌شود ریزقطره‌های عصاره زیستی ورمی‌تی روی برگ بمانند و جذب حداکثری بدون بادبردگی انجام شود.',
      'بهترین ساعت اجرا: غروب آفتاب یا صبح زود',
      ['prod-worm-tea-liquid'],
      'emerald'
    );
  }

  // Rule 2: Heat or dry soil / low humidity -> moisture retention with zeolite
  if (temp >= 28 || humidity <= 32 || (soilMoisture !== null && soilMoisture < 26)) {
    const detailText =
      soilMoisture !== null && soilMoisture < 26
        ? `رطوبت سطح خاک به ${Math.round(soilMoisture).toLocaleString('fa-IR')}٪ رسیده`
        : temp >= 28
        ? `دمای ${Math.round(temp).toLocaleString('fa-IR')}° تبخیر آب را بالا برده`
        : `رطوبت نسبی هوا ${Math.round(humidity).toLocaleString('fa-IR')}٪ است`;
    pushRec(
      'moisture-zeolite',
      'مدیریت کم‌آبی و تبخیر',
      `${detailText} — خاک را با زئولیت شکری ضدتبخیر کنید`,
      'زئولیت کلینوپتیلولیت با جذب و رهاسازی تدریجی آب، تنش گرمایی و شوری ریشه را کاهش می‌دهد و تا ۳۰٪ در آبیاری صرفه‌جویی می‌کند.',
      'همراه با خاک سطحی یا پای طوقه مخلوط و آبیاری شود',
      ['prod-zeolite-sugar-mesh'],
      'amber'
    );
  }

  // Rule 3: Cold / frost / dormant season -> Chalkood with thermo-compost
  if (temp <= 12 || soilTemp <= 12 || isDormantSeason) {
    pushRec(
      'chalkood-compost',
      'تغذیه فصلی و چالکود',
      `دمای خاک ${Math.round(soilTemp).toLocaleString('fa-IR')}° در ${city} — بهترین زمان اجرای چالکود و اصلاح بستر`,
      'هوای خنک و فعالیت پایین‌تر تاج درخت فرصت ایده‌آلی برای تزریق کمپوست حرارتی پوسیده و آماده‌سازی ریشه برای بیداری بهاره است.',
      'در سایه‌انداز درخت (عمق ۳۰–۴۵ سانتی‌متر) اجرا شود',
      ['prod-traditional-compost', 'prod-vermicompost-grade-a'],
      'sky'
    );
  }

  // Rule 4: Rain or strong wind -> avoid foliar spraying, focus on solid soil feeding
  if (isRainOrStorm || wind > 18) {
    pushRec(
      'soil-feeding-wind-rain',
      isRainOrStorm ? 'جلوگیری از آبشویی محلول‌پاشی' : 'هشدار باد شدید',
      isRainOrStorm
        ? 'با توجه به بارش امروز، محلول‌پاشی را متوقف و کوددهی خاکی انجام دهید'
        : `باد شدید (${Math.round(wind).toLocaleString('fa-IR')} km/h) مانع محلول‌پاشی است — سراغ تقویت ریشه بروید`,
      'ورمیکمپوست گرانوله سرشار از اسید هیومیک و میکروارگانیسم‌های مفید است که با بارندگی به خوبی در خاک تثبیت می‌شود.',
      'پخش در سطح بستر و پای سایه‌انداز',
      ['prod-vermicompost-grade-a'],
      'rose'
    );
  }

  // Ensure at least 2 helpful recommendations exist for every weather state
  if (recs.length < 2) {
    pushRec(
      'baseline-vermicompost',
      'پیشنهاد ویژه خاک منطقه',
      `تقویت بیولوژیک و احیای بافت خاک در ${city}`,
      'ترکیب ورمیکمپوست درجه یک با خاک باغچه یا مزرعه، هوادهی ریشه، نگهداری رطوبت و آزادسازی عناصر غذایی را همزمان افزایش می‌دهد.',
      'مناسب برای مصرف مستقیم در تمام فصول',
      ['prod-vermicompost-grade-a'],
      'emerald'
    );
  }
  if (recs.length < 2) {
    pushRec(
      'backup-zeolite',
      'کاهش تنش ریشه',
      'تنظیم شوری و بهینه‌سازی آبیاری با زئولیت معدنی',
      'برای خاک‌های شور یا کم‌آب، افزودن زئولیت شکری به بهبود ساختار خاک و جلوگیری از شستشوی کودهای آلی کمک می‌کند.',
      'قابل اختلاط با ورمیکمپوست یا کمپوست',
      ['prod-zeolite-sugar-mesh'],
      'sky'
    );
  }

  return recs.slice(0, 2);
}
