import type { CartItem, DeliveryMethodId, WorkshopStoreSettings } from '../types/storefront';
import { calculateIranRoadDistanceKm } from '../data/iranCityCoords';
import { resolveManagerProvinceCity } from '../data/iranCities';

export interface FreightDimensionsSummary {
  actualWeightKg: number;
  estimatedVolumeM3: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  tonnage: number;
  vehicleClassLabel: string;
}

export interface VehicleLoadingStandard {
  method: DeliveryMethodId;
  titleFa: string;
  shortTitleFa: string;
  minRecommendedKg: number;
  maxWeightKg: number | null;
  maxVolumeM3: number | null;
  weightRangeFa: string;
  volumeLimitFa: string;
  dimensionsHintFa: string;
  settingKey?: keyof WorkshopStoreSettings;
}

export const VEHICLE_LOADING_STANDARDS: VehicleLoadingStandard[] = [
  {
    method: 'courier',
    titleFa: 'پیک و پست پیشتاز (بسته سبک)',
    shortTitleFa: 'پیک / پست',
    minRecommendedKg: 0,
    maxWeightKg: 40,
    maxVolumeM3: 0.15,
    weightRangeFa: 'تا ۴۰ کیلوگرم',
    volumeLimitFa: 'تا ۰.۱۵ مترمکعب',
    dimensionsHintFa: 'بسته‌های پستی و کیسه/گالن تک',
    settingKey: 'shippingSmallFee',
  },
  {
    method: 'light_pickup',
    titleFa: 'وانت سبک (پیکان / مزدا / پراید)',
    shortTitleFa: 'وانت سبک',
    minRecommendedKg: 40,
    maxWeightKg: 800,
    maxVolumeM3: 1.8,
    weightRangeFa: '۴۰ تا ۸۰۰ کیلوگرم (۰.۸ تن)',
    volumeLimitFa: 'تا ۱.۸ مترمکعب',
    dimensionsHintFa: 'کفی ~۱.۸×۱.۳m · تا ۳۲ کیسه ۲۵kg',
    settingKey: 'shippingLightPickupFee',
  },
  {
    method: 'heavy_pickup',
    titleFa: 'وانت سنگین (نیسان آبی / پادرا)',
    shortTitleFa: 'نیسان آبی',
    minRecommendedKg: 800,
    maxWeightKg: 2000,
    maxVolumeM3: 4.0,
    weightRangeFa: '۸۰۰ کیلو تا ۲ تن (۲٬۰۰۰kg)',
    volumeLimitFa: 'تا ۴ مترمکعب',
    dimensionsHintFa: 'کفی ~۲.۳×۱.۵۵m · تا ۸۰ کیسه ۲۵kg',
    settingKey: 'shippingHeavyPickupFee',
  },
  {
    method: 'freight_terminal',
    titleFa: 'باربری مجاز بین‌شهری (تحویل ترمینال)',
    shortTitleFa: 'باربری بین‌شهری',
    minRecommendedKg: 40,
    maxWeightKg: 5000,
    maxVolumeM3: 10.0,
    weightRangeFa: '۴۰ کیلو تا ۳ تن (حداکثر ۵ تن)',
    volumeLimitFa: 'تا ۱۰ مترمکعب',
    dimensionsHintFa: 'ارسال خرد/نیمه‌عمده بین‌شهری از انبار باربری',
    settingKey: 'shippingMediumBaseFee',
  },
  {
    method: 'khavar_dedicated',
    titleFa: 'خاور / کامیونت دربستی (ایسوزو / ۶۰۸)',
    shortTitleFa: 'خاور / کامیونت',
    minRecommendedKg: 2000,
    maxWeightKg: 5500,
    maxVolumeM3: 15.0,
    weightRangeFa: '۲ تا ۵.۵ تن (۵٬۵۰۰kg)',
    volumeLimitFa: 'تا ۱۵ مترمکعب',
    dimensionsHintFa: 'اتاق ۵×۲.۱m · بین ۸۰ تا ۲۲۰ کیسه ۲۵kg',
    settingKey: 'shippingKhavarBaseFee',
  },
  {
    method: 'truck_dedicated',
    titleFa: 'کامیون تک (۱۰ تن) و جفت (۱۵ تن) دربستی',
    shortTitleFa: 'کامیون تک / جفت',
    minRecommendedKg: 5500,
    maxWeightKg: 15000,
    maxVolumeM3: 30.0,
    weightRangeFa: '۵.۵ تا ۱۵ تن (تک ۱۰ت / جفت ۱۵ت)',
    volumeLimitFa: '۲۲ تا ۳۰ مترمکعب',
    dimensionsHintFa: 'تک: ۵.۵–۱۰ تن (۲۲m³) · جفت: ۱۰–۱۵ تن (۳۰m³)',
    settingKey: 'shippingTruckBaseFee',
  },
  {
    method: 'trailer_dedicated',
    titleFa: 'تریلی کفی / بغل‌دار / چادری (۱۵ تا ۲۴ تن)',
    shortTitleFa: 'تریلی (۱۵–۲۴ تن)',
    minRecommendedKg: 15000,
    maxWeightKg: 24000,
    maxVolumeM3: 55.0,
    weightRangeFa: '۱۵ تا ۲۴ تن مجاز باسکول',
    volumeLimitFa: 'تا ۵۵ مترمکعب',
    dimensionsHintFa: 'کفی/بغل‌دار ۱۳.۶m · بالای ۲۴ تن چند سرویسه',
    settingKey: 'shippingTrailerBaseFee',
  },
  {
    method: 'pickup_factory',
    titleFa: 'تحویل حضوری درب کارگاه',
    shortTitleFa: 'تحویل کارگاه',
    minRecommendedKg: 0,
    maxWeightKg: null,
    maxVolumeM3: null,
    weightRangeFa: 'بدون محدودیت وزن',
    volumeLimitFa: 'بارگیری مستقیم در کارگاه',
    dimensionsHintFa: 'اعزام خودرو توسط خریدار و بارگیری رایگان',
  },
];

export interface ShippingOptionEvaluation {
  method: DeliveryMethodId;
  label: string;
  vehicleBadge: string;
  costToman: number;
  isSuitable: boolean;
  isRecommended: boolean;
  freeShippingApplied: boolean;
  suitabilityNote: string;
  formulaSummaryFa: string;
}

export interface FreightRecommendationResult {
  dimensions: FreightDimensionsSummary;
  recommendedMethod: DeliveryMethodId;
  recommendedOption: ShippingOptionEvaluation;
  selectedOption: ShippingOptionEvaluation;
  options: ShippingOptionEvaluation[];
  shippingEstimate: number;
  freeShippingApplied: boolean;
  distanceKm: number;
  hasDestinationDistance: boolean;
  distanceOriginLabel: string;
  distanceDestinationLabel: string;
  distanceNoteFa: string;
}

export function formatDeliveryMethodFa(method?: DeliveryMethodId | string): string {
  switch (method) {
    case 'courier':
      return 'پیک و پست پیشتاز (تا ۴۰kg)';
    case 'light_pickup':
      return 'وانت سبک (پیکاپ / مزدا · تا ۸۰۰kg)';
    case 'heavy_pickup':
      return 'وانت سنگین (نیسان آبی · تا ۲ تن)';
    case 'freight_terminal':
      return 'باربری مجاز بین‌شهری';
    case 'khavar_dedicated':
      return 'خاور / کامیونت دربستی (۲ تا ۵.۵ تن)';
    case 'truck_dedicated':
      return 'کامیون تک / جفت دربستی (۵.۵ تا ۱۵ تن)';
    case 'trailer_dedicated':
      return 'تریلی کفی / چادری (۱۵ تا ۲۴ تن)';
    case 'pickup_factory':
      return 'تحویل حضوری درب کارگاه';
    default:
      return method || 'باربری هماهنگ‌شده';
  }
}

/**
 * Compute approximate cargo volume (m³) based on category bulk density or explicit volumeLiters.
 * Vermicompost / organic substrates are light & voluminous (~1.45 m³/ton), mineral zeolite is denser (~0.85 m³/ton).
 */
export function estimateOrderDimensions(
  items: Pick<CartItem, 'product' | 'selectedPackage' | 'quantity'>[],
  fallbackWeightKg = 0
): FreightDimensionsSummary {
  let actualWeightKg = 0;
  let estimatedVolumeLiters = 0;

  for (const item of items || []) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const pkgKg = Number(item.selectedPackage?.nominalWeightKg || 0);
    const lineKg = pkgKg * qty;
    actualWeightKg += lineKg;

    if (item.selectedPackage?.volumeLiters && item.selectedPackage.volumeLiters > 0) {
      estimatedVolumeLiters += item.selectedPackage.volumeLiters * qty;
      continue;
    }

    const cat = String(item.product?.category || '').toLowerCase();
    // Bulk liters per 1 kg based on material density
    let litersPerKg = 1.38;
    if (cat === 'mineral') {
      litersPerKg = 0.85; // dense mineral zeolite
    } else if (cat === 'liquid') {
      litersPerKg = 1.05; // gallon / barrel packaging volume
    } else if (cat === 'substrate') {
      litersPerKg = 1.65; // fluffy cocopeat / coffee substrate
    } else if (cat === 'starter') {
      litersPerKg = 1.8; // aerated live earthworm boxes
    } else if (cat === 'vermicompost' || cat === 'compost') {
      litersPerKg = 1.45;
    }
    estimatedVolumeLiters += lineKg * litersPerKg;
  }

  if (actualWeightKg <= 0 && fallbackWeightKg > 0) {
    actualWeightKg = fallbackWeightKg;
    estimatedVolumeLiters = fallbackWeightKg * 1.4;
  }

  const roundedWeightKg = Math.round(actualWeightKg * 10) / 10;
  const estimatedVolumeM3 = Math.round((estimatedVolumeLiters / 1000) * 100) / 100;
  // Standard freight dimensional conversion factor: ~333 kg/m³
  const volumetricWeightKg = Math.round(estimatedVolumeM3 * 333 * 10) / 10;
  const chargeableWeightKg = Math.max(
    roundedWeightKg,
    Math.round((roundedWeightKg * 0.7 + volumetricWeightKg * 0.3) * 10) / 10
  );
  const tonnage = Math.round((roundedWeightKg / 1000) * 100) / 100;

  let vehicleClassLabel = 'بسته پستی / پیک (تا ۴۰kg)';
  if (roundedWeightKg <= 0) {
    vehicleClassLabel = 'بدون بار';
  } else if (roundedWeightKg <= 40 && estimatedVolumeM3 <= 0.15) {
    vehicleClassLabel = 'پیک / پست پیشتاز (تا ۴۰kg)';
  } else if (roundedWeightKg <= 800 && estimatedVolumeM3 <= 1.8) {
    vehicleClassLabel = 'وانت سبک (تا ۸۰۰kg · ۱.۸m³)';
  } else if (roundedWeightKg <= 2000 && estimatedVolumeM3 <= 4.0) {
    vehicleClassLabel = 'وانت سنگین نیسان (تا ۲ تن · ۴m³)';
  } else if (roundedWeightKg <= 5500 && estimatedVolumeM3 <= 15.0) {
    vehicleClassLabel = 'خاور / کامیونت (تا ۵.۵ تن · ۱۵m³)';
  } else if (roundedWeightKg <= 10000 && estimatedVolumeM3 <= 22.0) {
    vehicleClassLabel = 'کامیون تک (تا ۱۰ تن · ۲۲m³)';
  } else if (roundedWeightKg <= 15000 && estimatedVolumeM3 <= 30.0) {
    vehicleClassLabel = 'کامیون جفت (تا ۱۵ تن · ۳۰m³)';
  } else if (roundedWeightKg <= 24000 && estimatedVolumeM3 <= 55.0) {
    vehicleClassLabel = 'تریلی ۱۸ چرخ (۱۵ تا ۲۴ تن · ۵۵m³)';
  } else {
    const trailerCount = Math.max(2, Math.ceil(Math.max(roundedWeightKg / 24000, estimatedVolumeM3 / 55)));
    vehicleClassLabel = `ناوگان ${trailerCount.toLocaleString('fa-IR')} دستگاه تریلی (تناژ فوق‌سنگین)`;
  }

  return {
    actualWeightKg: roundedWeightKg,
    estimatedVolumeM3,
    volumetricWeightKg,
    chargeableWeightKg,
    tonnage,
    vehicleClassLabel,
  };
}

export const ANNUAL_DEFAULT_FREIGHT_TARIFFS = {
  shippingSmallFee: 240000,
  shippingLightPickupFee: 650000,
  shippingHeavyPickupFee: 1150000,
  shippingMediumBaseFee: 600000,
  shippingPerKgMediumRate: 550,
  shippingTonFee: 1950000,
  shippingKhavarBaseFee: 2450000,
  shippingTruckBaseFee: 4200000,
  shippingTrailerBaseFee: 6800000,
  shippingBulkTonDiscountPercent: 12,
  shippingBaseDistanceKm: 50,
  shippingPerKmPickupRate: 9500,
  shippingPerKmHeavyPickupRate: 13500,
  shippingPerKmPerTonRate: 2400,
  freeShippingThresholdToman: 0,
} as const;

export function evaluateSmartShipping(params: {
  items?: Pick<CartItem, 'product' | 'selectedPackage' | 'quantity'>[];
  totalWeightKg?: number;
  subtotalToman: number;
  selectedMethod?: DeliveryMethodId;
  settings: Partial<WorkshopStoreSettings>;
  originProvince?: string;
  originCity?: string;
  destinationProvince?: string;
  destinationCity?: string;
}): FreightRecommendationResult {
  const s = params.settings || {};
  const smallFee = Math.max(0, Number(s.shippingSmallFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingSmallFee));
  const lightPickupFee = Math.max(0, Number(s.shippingLightPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingLightPickupFee));
  const heavyPickupFee = Math.max(0, Number(s.shippingHeavyPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingHeavyPickupFee));
  const mediumBaseFee = Math.max(0, Number(s.shippingMediumBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingMediumBaseFee));
  const tonFee = Math.max(0, Number(s.shippingTonFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTonFee));
  const khavarBaseFee = Math.max(0, Number(s.shippingKhavarBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingKhavarBaseFee));
  const truckBaseFee = Math.max(0, Number(s.shippingTruckBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTruckBaseFee));
  const trailerBaseFee = Math.max(0, Number(s.shippingTrailerBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTrailerBaseFee));
  const perKgMediumRate = Math.max(0, Number(s.shippingPerKgMediumRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKgMediumRate));
  const bulkDiscountPct = Math.min(40, Math.max(0, Number(s.shippingBulkTonDiscountPercent ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBulkTonDiscountPercent)));
  const baseDistanceKm = Math.max(10, Number(s.shippingBaseDistanceKm ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBaseDistanceKm));
  const perKmPickupRate = Math.max(0, Number(s.shippingPerKmPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPickupRate));
  const perKmHeavyPickupRate = Math.max(0, Number(s.shippingPerKmHeavyPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmHeavyPickupRate));
  const perKmPerTonRate = Math.max(0, Number(s.shippingPerKmPerTonRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPerTonRate));
  const freeThreshold = Math.max(0, Number(s.freeShippingThresholdToman ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.freeShippingThresholdToman));

  const managerLoc = resolveManagerProvinceCity(s);
  const originProv = params.originProvince || managerLoc.province;
  const originCity = params.originCity || managerLoc.city;
  const road = calculateIranRoadDistanceKm(
    { province: originProv, city: originCity },
    { province: params.destinationProvince, city: params.destinationCity }
  );

  const hasDest = road.hasDestination && road.distanceKm > 0;
  const distanceKm = hasDest ? road.distanceKm : 0;
  const extraKm = hasDest ? Math.max(0, distanceKm - baseDistanceKm) : 0;
  const distTagFa = hasDest
    ? `مسیر ~${distanceKm.toLocaleString('fa-IR')}km (${road.originLabel} ← ${road.destinationLabel})`
    : `مسافت پس از انتخاب شهر مقصد محاسبه می‌شود (مبدأ: ${road.originLabel})`;

  const dimensions = estimateOrderDimensions(params.items || [], params.totalWeightKg || 0);
  const w = dimensions.actualWeightKg;
  const vol = dimensions.estimatedVolumeM3;
  const effKg = dimensions.chargeableWeightKg;
  const freeShippingEligible = freeThreshold > 0 && params.subtotalToman >= freeThreshold;

  // Mathematically best-fit Iranian transport standard checking weight (kg), volume (m³) & intercity distance
  let recommendedMethod: DeliveryMethodId = 'freight_terminal';
  if (w <= 0) {
    recommendedMethod = 'freight_terminal';
  } else if (w <= 40 && vol <= 0.15) {
    recommendedMethod = 'courier';
  } else if (w <= 800 && vol <= 1.8) {
    recommendedMethod = hasDest && distanceKm > 260 ? 'freight_terminal' : 'light_pickup';
  } else if (w <= 2000 && vol <= 4.0) {
    recommendedMethod = hasDest && distanceKm > 380 ? 'freight_terminal' : 'heavy_pickup';
  } else if (w <= 5500 && vol <= 15.0) {
    recommendedMethod = 'khavar_dedicated';
  } else if (w <= 15000 && vol <= 30.0) {
    recommendedMethod = 'truck_dedicated';
  } else {
    recommendedMethod = 'trailer_dedicated';
  }

  const effectiveTons = Math.max(0.1, effKg / 1000);
  const volumeSurchargeFactor =
    vol > 0 ? Math.max(1, Math.min(1.25, 1 + Math.max(0, vol / Math.max(0.5, w / 800) - 1) * 0.15)) : 1;

  const buildOption = (method: DeliveryMethodId): ShippingOptionEvaluation => {
    if (w <= 0) {
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: method === 'pickup_factory' ? 'حضوری' : '۰ کیلوگرم',
        costToman: 0,
        isSuitable: true,
        isRecommended: method === recommendedMethod,
        freeShippingApplied: false,
        suitabilityNote: 'سبد خالی است',
        formulaSummaryFa: '۰ تومان',
      };
    }

    if (method === 'pickup_factory') {
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: 'تحویل کارگاه (رایگان)',
        costToman: 0,
        isSuitable: true,
        isRecommended: false,
        freeShippingApplied: false,
        suitabilityNote: `تحویل مستقیم بدون هزینه باربری در کارگاه (${road.originLabel})`,
        formulaSummaryFa: 'تحویل حضوری = ۰ تومان',
      };
    }

    if (method === 'courier') {
      const fits = w <= 40 && vol <= 0.15;
      const extraKg = Math.max(0, w - 20);
      const distFee = hasDest && extraKm > 0 ? Math.round(extraKm * 280) : 0;
      const raw = Math.round((smallFee + extraKg * 6500) * volumeSurchargeFactor + distFee);
      const freeApplied = freeShippingEligible && fits;
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: 'استاندارد تا ۴۰kg · ۰.۱۵m³',
        costToman: freeApplied ? 0 : raw,
        isSuitable: fits,
        isRecommended: method === recommendedMethod,
        freeShippingApplied: freeApplied,
        suitabilityNote: fits
          ? freeApplied
            ? 'ارسال رایگان با عبور از سقف سفارش (بسته تا ۴۰ کیلوگرم) ✓'
            : `ارسال سریع برای بسته‌های تا ۴۰ کیلوگرم${hasDest ? ` (${distanceKm.toLocaleString('fa-IR')} km)` : ''}`
          : `وزن (${w.toLocaleString('fa-IR')}kg) یا حجم (${vol}m³) بیش از سقف استاندارد پیک/پست است`,
        formulaSummaryFa: freeApplied
          ? 'ارسال رایگان با عبور از سقف سفارش'
          : `پایه ${smallFee.toLocaleString('fa-IR')} ت${extraKg > 0 ? ` + وزن مازاد` : ''}${
              distFee > 0 ? ` + مسافت (${distanceKm.toLocaleString('fa-IR')}km)` : ''
            }`,
      };
    }

    if (method === 'light_pickup') {
      const fits = w <= 800 && vol <= 1.8;
      const multiplier = Math.max(1, w / 400);
      const weightFee = Math.max(0, w - 250) * perKgMediumRate * 1.15 * (multiplier > 1.8 ? 1.15 : 1);
      const distFee = extraKm * perKmPickupRate;
      const raw = Math.round(lightPickupFee + weightFee + distFee);
      const freeApplied = freeShippingEligible && fits && (!hasDest || distanceKm <= 150);
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: 'ظرفیت تا ۸۰۰kg · ۱.۸m³',
        costToman: freeApplied ? 0 : raw,
        isSuitable: fits,
        isRecommended: method === recommendedMethod,
        freeShippingApplied: freeApplied,
        suitabilityNote: fits
          ? freeApplied
            ? 'ارسال رایگان با وانت سبک (تا ۸۰۰kg) ✓'
            : `متناسب با ${w.toLocaleString('fa-IR')}kg (${vol}m³)${
                hasDest
                  ? distanceKm > 260
                    ? ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km (باربری بین‌شهری به‌صرفه‌تر است)`
                    : ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km`
                  : ''
              }`
          : `بیش از ظرفیت مجاز وانت سبک (حداکثر ۸۰۰kg یا ۱.۸m³)؛ نیسان یا خاور انتخاب کنید`,
        formulaSummaryFa: freeApplied
          ? 'ارسال رایگان با عبور از سقف سفارش'
          : `پایه ${lightPickupFee.toLocaleString('fa-IR')} + وزن${
              distFee > 0 ? ` + ${extraKm.toLocaleString('fa-IR')}km × ${perKmPickupRate.toLocaleString('fa-IR')}` : ''
            }`,
      };
    }

    if (method === 'heavy_pickup') {
      const fits = w <= 2000 && vol <= 4.0;
      const weightFee = Math.max(0, w - 600) * (tonFee / 1000) * 0.45 * volumeSurchargeFactor;
      const distFee = extraKm * perKmHeavyPickupRate;
      const raw = Math.round(heavyPickupFee + weightFee + distFee);
      const freeApplied = freeShippingEligible && fits && (!hasDest || distanceKm <= 150);
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: 'نیسان تا ۲ تن · ۴m³',
        costToman: freeApplied ? 0 : raw,
        isSuitable: fits,
        isRecommended: method === recommendedMethod,
        freeShippingApplied: freeApplied,
        suitabilityNote: fits
          ? freeApplied
            ? 'ارسال رایگان با نیسان آبی (تا ۲ تن) ✓'
            : `نیسان آبی برای ${w.toLocaleString('fa-IR')}kg (${vol}m³)${
                hasDest
                  ? distanceKm > 380
                    ? ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km (باربری یا خاور به‌صرفه‌تر است)`
                    : ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km`
                  : ''
              }`
          : `بیش از ظرفیت مجاز نیسان (حداکثر ۲ تن یا ۴m³)؛ خاور، کامیون یا تریلی نیاز است`,
        formulaSummaryFa: freeApplied
          ? 'ارسال رایگان با عبور از سقف سفارش'
          : `پایه نیسان ${heavyPickupFee.toLocaleString('fa-IR')} + بار${
              distFee > 0
                ? ` + ${extraKm.toLocaleString('fa-IR')}km × ${perKmHeavyPickupRate.toLocaleString('fa-IR')}`
                : ''
            }`,
      };
    }

    if (method === 'freight_terminal') {
      const fits = w <= 5000 && vol <= 10.0;
      const distMult = hasDest ? Math.max(0.9, Math.min(2.4, 1 + (extraKm / 420) * 0.55)) : 1;
      let raw = 0;
      let formula = '';
      if (w < 100) {
        raw = Math.round(smallFee * Math.min(1.8, distMult));
        formula = `حداقل نرخ باربری بسته زیر ۱۰۰kg${hasDest ? ` · ${distanceKm.toLocaleString('fa-IR')}km` : ''}`;
      } else if (w < 1000) {
        raw = Math.round((mediumBaseFee + w * perKgMediumRate) * distMult);
        formula = `پایه + (${w.toLocaleString('fa-IR')}kg × ${perKgMediumRate.toLocaleString('fa-IR')})${
          hasDest ? ` × ضریب مسافت (${distanceKm.toLocaleString('fa-IR')}km)` : ''
        }`;
      } else {
        const discountFactor = w >= 5000 ? 1 - bulkDiscountPct / 100 : 1;
        raw = Math.round(effectiveTons * tonFee * distMult * discountFactor);
        formula = `${effectiveTons.toFixed(2)} تن × تعرفه هر تن${
          hasDest ? ` × مسیر ${distanceKm.toLocaleString('fa-IR')}km` : ''
        }${w >= 5000 ? ` (${bulkDiscountPct}٪ تخفیف)` : ''}`;
      }
      const freeApplied = freeShippingEligible && fits && w <= 2500 && (!hasDest || distanceKm <= 400);
      return {
        method,
        label: formatDeliveryMethodFa(method),
        vehicleBadge: 'ترمینال بین‌شهری (تا ۵ تن)',
        costToman: freeApplied ? 0 : raw,
        isSuitable: fits,
        isRecommended: method === recommendedMethod,
        freeShippingApplied: freeApplied,
        suitabilityNote:
          w > 5000
            ? 'برای تناژ بالای ۵ تن، ناوگان دربستی (خاور، کامیون یا تریلی) به‌صرفه‌تر و ایمن‌تر است'
            : w > 2500
            ? 'برای بار بالای ۲.۵ تن، ارسال مستقیم با خاور یا کامیون دربستی معمولاً به‌صرفه‌تر است'
            : freeApplied
            ? 'ارسال رایگان از طریق باربری بین‌شهری ✓'
            : `بهترین نرخ اقتصادی برای مسافت بین‌شهری${hasDest ? ` (~${distanceKm.toLocaleString('fa-IR')}km)` : ''}`,
        formulaSummaryFa: freeApplied ? 'ارسال رایگان با عبور از سقف سفارش' : formula,
      };
    }

    if (method === 'khavar_dedicated') {
      const fits = w <= 5500 && vol <= 15.0;
      const discountApplied = w >= 5000 ? bulkDiscountPct : 0;
      const extraTons = Math.max(0, effectiveTons - 1.5);
      const tonVariableCost = extraTons * tonFee * 0.72 * (1 - discountApplied / 100);
      const distFee = extraKm * Math.max(2.2, effectiveTons) * perKmPerTonRate * 1.15;
      const raw = Math.round(khavarBaseFee + tonVariableCost + distFee);
      return {
        method: 'khavar_dedicated',
        label: formatDeliveryMethodFa('khavar_dedicated'),
        vehicleBadge: 'خاور · ۲ تا ۵.۵ تن · ۱۵m³',
        costToman: raw,
        isSuitable: fits,
        isRecommended: recommendedMethod === 'khavar_dedicated',
        freeShippingApplied: false,
        suitabilityNote: fits
          ? `استاندارد بارگیری خاور برای ${tonnageText(w)} (${vol}m³)${
              hasDest ? ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km` : ''
            }`
          : `بار (${tonnageText(w)} · ${vol}m³) از سقف استاندارد خاور (۵.۵ تن / ۱۵m³) بیشتر است؛ کامیون یا تریلی انتخاب کنید`,
        formulaSummaryFa:
          `پایه خاور ${khavarBaseFee.toLocaleString('fa-IR')}` +
          (extraTons > 0 ? ` + ${extraTons.toFixed(2)}t` : '') +
          (distFee > 0 ? ` + مسافت ${distanceKm.toLocaleString('fa-IR')}km` : '') +
          (discountApplied > 0 ? ` (${discountApplied}٪ تخفیف)` : ''),
      };
    }

    if (method === 'truck_dedicated') {
      const fits = w <= 15000 && vol <= 30.0;
      const isSingleTruck = w <= 10000 && vol <= 22.0;
      const discountApplied = w >= 5000 ? bulkDiscountPct : 0;
      const extraTons = Math.max(0, effectiveTons - 3.5);
      const tonVariableCost = extraTons * tonFee * 0.68 * (1 - discountApplied / 100);
      const distFee = extraKm * Math.max(6, effectiveTons) * perKmPerTonRate * 0.92;
      const raw = Math.round(truckBaseFee + tonVariableCost + distFee);
      return {
        method: 'truck_dedicated',
        label: formatDeliveryMethodFa('truck_dedicated'),
        vehicleBadge: isSingleTruck ? 'کامیون تک · تا ۱۰ تن · ۲۲m³' : 'کامیون جفت · تا ۱۵ تن · ۳۰m³',
        costToman: raw,
        isSuitable: fits,
        isRecommended: recommendedMethod === 'truck_dedicated',
        freeShippingApplied: false,
        suitabilityNote: fits
          ? `انتخاب تخصصی برای ${tonnageText(w)} (${vol}m³) با ${
              isSingleTruck ? 'کامیون تک (۱۰ تن)' : 'کامیون جفت (۱۵ تن)'
            }${hasDest ? ` · ${distanceKm.toLocaleString('fa-IR')}km` : ''}`
          : `بار (${tonnageText(w)} · ${vol}m³) از سقف مجاز کامیون جفت (۱۵ تن / ۳۰m³) بیشتر است؛ تریلی پیشنهاد می‌شود`,
        formulaSummaryFa:
          `پایه کامیون ${truckBaseFee.toLocaleString('fa-IR')}` +
          (extraTons > 0 ? ` + ${extraTons.toFixed(2)}t` : '') +
          (distFee > 0 ? ` + مسافت ${distanceKm.toLocaleString('fa-IR')}km` : '') +
          (discountApplied > 0 ? ` (${discountApplied}٪ تخفیف)` : ''),
      };
    }

    // trailer_dedicated: 15–24 tons (up to 55m³ per trailer; multi-service above 24t)
    const trailerCount = Math.max(1, Math.ceil(Math.max(w / 24000, vol / 55)));
    const discountApplied = w >= 5000 ? bulkDiscountPct : 0;
    const extraTons = Math.max(0, effectiveTons - 10 * trailerCount);
    const tonVariableCost = extraTons * tonFee * 0.58 * (1 - discountApplied / 100);
    const distFee =
      extraKm * Math.max(15 * trailerCount, effectiveTons) * perKmPerTonRate * 0.78 * (1 - discountApplied / 200);
    const raw = Math.round(trailerBaseFee * trailerCount + tonVariableCost + distFee);
    return {
      method: 'trailer_dedicated',
      label: formatDeliveryMethodFa('trailer_dedicated'),
      vehicleBadge:
        trailerCount > 1
          ? `${trailerCount.toLocaleString('fa-IR')} دستگاه تریلی (تا ${(trailerCount * 24).toLocaleString('fa-IR')} تن)`
          : 'تریلی ۱۸ چرخ · ۱۵ تا ۲۴ تن · ۵۵m³',
      costToman: raw,
      isSuitable: true,
      isRecommended: recommendedMethod === 'trailer_dedicated',
      freeShippingApplied: false,
      suitabilityNote:
        trailerCount > 1
          ? `تناژ بار (${tonnageText(w)} · ${vol}m³) نیازمند ${trailerCount.toLocaleString('fa-IR')} سرویس تریلی مجزا${
              hasDest ? ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km` : ''
            }`
          : w >= 15000 || vol > 30
          ? `بهترین انتخاب اقتصادی برای تناژ سنگین (${tonnageText(w)} · ${vol}m³)${
              hasDest ? ` · مسافت ${distanceKm.toLocaleString('fa-IR')}km` : ''
            }`
          : `ارسال با تریلی ۱۸ چرخ (مقرون‌به‌صرفه برای بارهای ۱۵ تا ۲۴ تن)`,
      formulaSummaryFa:
        (trailerCount > 1
          ? `${trailerCount.toLocaleString('fa-IR')} × پایه تریلی ${trailerBaseFee.toLocaleString('fa-IR')}`
          : `پایه تریلی ${trailerBaseFee.toLocaleString('fa-IR')}`) +
        (extraTons > 0 ? ` + ${extraTons.toFixed(2)}t` : '') +
        (distFee > 0 ? ` + مسافت ${distanceKm.toLocaleString('fa-IR')}km` : '') +
        (discountApplied > 0 ? ` (${discountApplied}٪ تخفیف تناژ)` : ''),
    };
  };

  const orderedMethods: DeliveryMethodId[] = [
    'courier',
    'light_pickup',
    'heavy_pickup',
    'freight_terminal',
    'khavar_dedicated',
    'truck_dedicated',
    'trailer_dedicated',
    'pickup_factory',
  ];

  const options = orderedMethods.map(buildOption);
  const recommendedOption =
    options.find((o) => o.method === recommendedMethod) || options[3];
  const targetSelected =
    params.selectedMethod && orderedMethods.includes(params.selectedMethod)
      ? params.selectedMethod
      : recommendedMethod;
  const selectedOption =
    options.find((o) => o.method === targetSelected) || recommendedOption;

  return {
    dimensions,
    recommendedMethod,
    recommendedOption,
    selectedOption,
    options,
    shippingEstimate: selectedOption.costToman,
    freeShippingApplied: selectedOption.freeShippingApplied,
    distanceKm,
    hasDestinationDistance: hasDest,
    distanceOriginLabel: road.originLabel,
    distanceDestinationLabel: road.destinationLabel,
    distanceNoteFa: distTagFa,
  };
}

function tonnageText(weightKg: number): string {
  if (weightKg >= 1000) {
    return `${(weightKg / 1000).toFixed(2)} تن`;
  }
  return `${weightKg.toLocaleString('fa-IR')} کیلوگرم`;
}
