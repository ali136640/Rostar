import type {
  PackageOption,
  StoreProduct,
  UnitPriceTier,
  UnitPricingConfig,
} from '../types/storefront';

export interface EvaluatedUnitPricing {
  enabled: boolean;
  pricingMode: 'hybrid' | 'unit_tiered' | 'fixed_packages';
  unitLabel: string;
  requestedQty: number;
  effectiveQty: number;
  stepQuantity: number;
  minQuantity: number;
  maxQuantity: number | null;
  baseUnitRateToman: number;
  appliedUnitRateToman: number; // pure unit commodity rate after tier discount
  packagingFeePerUnitToman: number;
  packagingFeePerOrderToman: number;
  effectiveUnitWithPackagingToman: number;
  commodityTotalToman: number;
  packagingTotalToman: number;
  subtotalToman: number; // final price paid for this custom order line
  referenceTotalAtBaseRateToman: number;
  discountToman: number;
  discountPercent: number;
  commodityDiscountPercent: number;
  activeTier: UnitPriceTier | null;
  nextTier: {
    tier: UnitPriceTier;
    unitsNeeded: number;
    targetMinQty: number;
    unitSavingToman: number;
  } | null;
}

export function getTierDiscountPercent(
  tier: Pick<UnitPriceTier, 'unitPriceToman'>,
  baseRateToman: number
): number {
  const base = Number(baseRateToman || 0);
  const price = Number(tier?.unitPriceToman || 0);
  if (base <= 0 || price >= base) return 0;
  return Math.round(((base - price) / base) * 1000) / 10;
}

export function createDefaultUnitPricingConfig(product?: Partial<StoreProduct>): UnitPricingConfig {
  const unitLabel =
    product?.baseUnitLabel ||
    (product?.category === 'liquid' ? 'لیتر' : product?.category === 'starter' ? 'کیلوگرم' : 'کیلوگرم');
  const rawBase = Number(product?.baseUnitPriceToman || 0);
  const baseUnitRateToman = rawBase > 0 ? Math.round(rawBase) : 24000;
  return {
    enabled: false,
    pricingMode: 'hybrid',
    unitLabel,
    baseUnitRateToman,
    packagingFeePerUnitToman: 0,
    packagingFeePerOrderToman: 0,
    stepQuantity: 10,
    minQuantity: 10,
    maxQuantity: null,
    tiers: [
      {
        id: 'tier-1',
        minQty: 0,
        maxQty: 100,
        unitPriceToman: baseUnitRateToman,
        label: 'خرده‌فروشی (تا ۱۰۰ واحد)',
      },
      {
        id: 'tier-2',
        minQty: 100,
        maxQty: 500,
        unitPriceToman: Math.round(baseUnitRateToman * 0.9),
        label: 'نیمه‌عمده (۱۰۰ تا ۵۰۰ واحد)',
      },
      {
        id: 'tier-3',
        minQty: 500,
        maxQty: 1000,
        unitPriceToman: Math.round(baseUnitRateToman * 0.8),
        label: 'عمده (۵۰۰ تا ۱۰۰۰ واحد)',
      },
      {
        id: 'tier-4',
        minQty: 1000,
        maxQty: null,
        unitPriceToman: Math.round(baseUnitRateToman * 0.72),
        label: 'تناژ بالا (بالای ۱۰۰۰ واحد)',
      },
    ],
  };
}

export function normalizeUnitPricingConfig(
  raw?: Partial<UnitPricingConfig> | null,
  fallbackBasePrice = 0,
  fallbackUnitLabel = 'کیلوگرم'
): UnitPricingConfig {
  const unitLabel = (raw?.unitLabel || fallbackUnitLabel || 'کیلوگرم').trim() || 'کیلوگرم';
  const hasExplicitFormulaRate =
    raw?.baseUnitRateToman != null && String(raw.baseUnitRateToman).trim() !== '';
  const baseUnitRateToman = Math.max(
    0,
    Math.round(Number(hasExplicitFormulaRate ? raw!.baseUnitRateToman : fallbackBasePrice) || 0)
  );
  const stepQuantity = Math.max(1, Number(raw?.stepQuantity) || 1);
  const minQuantity = Math.max(1, Number(raw?.minQuantity) || stepQuantity);
  const maxQuantityRaw = raw?.maxQuantity != null && raw.maxQuantity !== ('' as unknown) ? Number(raw.maxQuantity) : null;
  const maxQuantity = maxQuantityRaw && Number.isFinite(maxQuantityRaw) && maxQuantityRaw >= minQuantity ? maxQuantityRaw : null;

  const rawTiers = Array.isArray(raw?.tiers) ? raw!.tiers : [];
  const tiers: UnitPriceTier[] = rawTiers
    .filter((t) => t && typeof t === 'object')
    .map((t, idx) => ({
      id: t.id || `tier-${idx + 1}`,
      minQty: Math.max(0, Number(t.minQty) || 0),
      maxQty: t.maxQty != null && Number(t.maxQty) > 0 ? Number(t.maxQty) : null,
      unitPriceToman: Math.max(0, Math.round(Number(t.unitPriceToman) || 0)),
      label: t.label ? String(t.label).trim() : undefined,
    }))
    .sort((a, b) => a.minQty - b.minQty || (a.maxQty ?? Infinity) - (b.maxQty ?? Infinity));

  return {
    enabled: Boolean(raw?.enabled),
    pricingMode:
      raw?.pricingMode === 'unit_tiered' || raw?.pricingMode === 'fixed_packages'
        ? raw.pricingMode
        : 'hybrid',
    unitLabel,
    baseUnitRateToman,
    packagingFeePerUnitToman: Math.max(0, Math.round(Number(raw?.packagingFeePerUnitToman) || 0)),
    packagingFeePerOrderToman: Math.max(0, Math.round(Number(raw?.packagingFeePerOrderToman) || 0)),
    stepQuantity,
    minQuantity,
    maxQuantity,
    tiers,
  };
}

export function snapQuantityToStep(
  requestedQty: number,
  config: Pick<UnitPricingConfig, 'minQuantity' | 'maxQuantity' | 'stepQuantity'>
): number {
  const step = Math.max(1, Number(config.stepQuantity) || 1);
  const min = Math.max(1, Number(config.minQuantity) || step);
  const max = config.maxQuantity && config.maxQuantity >= min ? config.maxQuantity : Infinity;

  const raw = Number.isFinite(requestedQty) ? requestedQty : min;
  const clamped = Math.min(max, Math.max(min, raw));

  if (step <= 1) {
    return Math.round(clamped);
  }
  // Snap relative to min if min is not a clean multiple, or nearest step multiple >= min
  const offset = clamped - min;
  const snappedOffset = Math.round(offset / step) * step;
  const result = Math.min(max, Math.max(min, min + snappedOffset));
  return Math.round(result * 100) / 100;
}

/**
 * Matches quantity against sorted tiers.
 * Handles touching boundaries accurately per Persian tier phrasing:
 * e.g. Tier A: 0..100 => "تا ۱۰۰" (qty <= 100 matches Tier A)
 *      Tier B: 100..500 => "از ۱۰۰ تا ۵۰۰" (100 < qty <= 500 matches Tier B)
 */
export function matchTierForQuantity(
  qty: number,
  sortedTiers: UnitPriceTier[]
): { activeTier: UnitPriceTier | null; activeIndex: number } {
  if (!sortedTiers || sortedTiers.length === 0) {
    return { activeTier: null, activeIndex: -1 };
  }

  for (let i = 0; i < sortedTiers.length; i++) {
    const t = sortedTiers[i];
    const hasMax = t.maxQty != null && Number.isFinite(t.maxQty);
    const prevTier = i > 0 ? sortedTiers[i - 1] : null;
    const isTouchingPrevMax = prevTier != null && prevTier.maxQty != null && prevTier.maxQty === t.minQty;

    const lowerOk = isTouchingPrevMax ? qty > t.minQty : qty >= t.minQty;
    const upperOk = !hasMax || qty <= (t.maxQty as number);

    if (lowerOk && upperOk) {
      return { activeTier: t, activeIndex: i };
    }
  }

  // Fallback: if qty exceeds the largest tier's maxQty or falls before the first tier
  if (qty >= sortedTiers[sortedTiers.length - 1].minQty) {
    return {
      activeTier: sortedTiers[sortedTiers.length - 1],
      activeIndex: sortedTiers.length - 1,
    };
  }
  return { activeTier: sortedTiers[0], activeIndex: 0 };
}

export function evaluateUnitPricing(
  product: Partial<StoreProduct>,
  requestedQty: number
): EvaluatedUnitPricing {
  const fallbackBase = Number(product.baseUnitPriceToman || 0);
  const fallbackLabel =
    product.baseUnitLabel || (product.category === 'liquid' ? 'لیتر' : 'کیلوگرم');
  const cfg = normalizeUnitPricingConfig(product.unitPricingConfig, fallbackBase, fallbackLabel);

  const effectiveQty = snapQuantityToStep(requestedQty, cfg);
  const { activeTier, activeIndex } = matchTierForQuantity(effectiveQty, cfg.tiers);

  const baseRate =
    cfg.baseUnitRateToman > 0
      ? cfg.baseUnitRateToman
      : cfg.tiers[0]?.unitPriceToman || 0;
  const appliedUnitRateToman = activeTier ? activeTier.unitPriceToman : baseRate;

  const pkgPerUnit = Math.max(0, cfg.packagingFeePerUnitToman || 0);
  const pkgPerOrder = Math.max(0, cfg.packagingFeePerOrderToman || 0);

  const commodityTotalToman = Math.round(appliedUnitRateToman * effectiveQty);
  const packagingTotalToman = Math.round(pkgPerUnit * effectiveQty + pkgPerOrder);
  const subtotalToman = Math.max(0, commodityTotalToman + packagingTotalToman);
  const referenceTotalAtBaseRateToman = Math.round(baseRate * effectiveQty + packagingTotalToman);

  const discountToman = Math.max(0, referenceTotalAtBaseRateToman - subtotalToman);
  const discountPercent =
    referenceTotalAtBaseRateToman > 0 && discountToman > 0
      ? Math.round((discountToman / referenceTotalAtBaseRateToman) * 1000) / 10
      : 0;
  const commodityDiscountPercent =
    baseRate > appliedUnitRateToman && baseRate > 0
      ? Math.round(((baseRate - appliedUnitRateToman) / baseRate) * 1000) / 10
      : 0;

  // Determine next cheaper tier threshold
  let nextTierInfo: EvaluatedUnitPricing['nextTier'] = null;
  if (activeIndex >= 0 && activeIndex + 1 < cfg.tiers.length) {
    for (let j = activeIndex + 1; j < cfg.tiers.length; j++) {
      const candidate = cfg.tiers[j];
      if (candidate.unitPriceToman < appliedUnitRateToman) {
        const prevUpper = cfg.tiers[j - 1]?.maxQty;
        const targetMinQty =
          prevUpper != null && prevUpper === candidate.minQty
            ? candidate.minQty + cfg.stepQuantity
            : Math.max(candidate.minQty, effectiveQty + cfg.stepQuantity);
        nextTierInfo = {
          tier: candidate,
          unitsNeeded: Math.max(cfg.stepQuantity, targetMinQty - effectiveQty),
          targetMinQty,
          unitSavingToman: appliedUnitRateToman - candidate.unitPriceToman,
        };
        break;
      }
    }
  }

  return {
    enabled: cfg.enabled,
    pricingMode: cfg.pricingMode || 'hybrid',
    unitLabel: cfg.unitLabel,
    requestedQty,
    effectiveQty,
    stepQuantity: cfg.stepQuantity,
    minQuantity: cfg.minQuantity,
    maxQuantity: cfg.maxQuantity ?? null,
    baseUnitRateToman: baseRate,
    appliedUnitRateToman,
    packagingFeePerUnitToman: pkgPerUnit,
    packagingFeePerOrderToman: pkgPerOrder,
    effectiveUnitWithPackagingToman:
      effectiveQty > 0 ? Math.round(subtotalToman / effectiveQty) : appliedUnitRateToman + pkgPerUnit,
    commodityTotalToman,
    packagingTotalToman,
    subtotalToman,
    referenceTotalAtBaseRateToman,
    discountToman,
    discountPercent,
    commodityDiscountPercent,
    activeTier,
    nextTier: nextTierInfo,
  };
}

/**
 * Converts a custom quantity unit into physical weight (kg) so smart shipping tonnage & volume remain exact.
 */
export function estimateWeightKgForCustomUnit(qty: number, unitLabel: string): number {
  const u = String(unitLabel || '').trim();
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  if (u === 'گرم' || u.toLowerCase() === 'g' || u.toLowerCase() === 'gr') {
    return Math.round((qty / 1000) * 1000) / 1000;
  }
  if (u === 'تن' || u.toLowerCase() === 'ton') {
    return Math.round(qty * 1000);
  }
  if (u === 'عدد' || u === 'کیسه') {
    return Math.round(qty * 100) / 100;
  }
  // کیلوگرم / لیتر (~1kg density)
  return Math.round(qty * 100) / 100;
}

/**
 * Builds a PackageOption representing a customer's custom weight/quantity purchase
 * so CartItem, CustomerOrder, Invoice Printing, Smart Shipping, and Telegram Bot all handle it uniformly.
 */
export function buildCustomWeightPackageOption(
  product: StoreProduct,
  requestedQty: number
): { packageOption: PackageOption; evaluation: EvaluatedUnitPricing } {
  const evalRes = evaluateUnitPricing(product, requestedQty);
  const qtyDisplay = evalRes.effectiveQty.toLocaleString('fa-IR');
  const weightKg = estimateWeightKgForCustomUnit(evalRes.effectiveQty, evalRes.unitLabel);
  const pkgId = `custom-${evalRes.effectiveQty}`;
  const displayDiscPct =
    evalRes.commodityDiscountPercent > 0 ? evalRes.commodityDiscountPercent : evalRes.discountPercent;

  const packageOption: PackageOption = {
    id: pkgId,
    title: `سفارش سفارشی ${qtyDisplay} ${evalRes.unitLabel}`,
    weightOrVolume: `${qtyDisplay} ${evalRes.unitLabel}`,
    nominalWeightKg: weightKg,
    priceToman: evalRes.subtotalToman,
    originalPriceToman:
      evalRes.referenceTotalAtBaseRateToman > evalRes.subtotalToman
        ? evalRes.referenceTotalAtBaseRateToman
        : undefined,
    discountToman: evalRes.discountToman > 0 ? evalRes.discountToman : undefined,
    discountPercent: displayDiscPct > 0 ? displayDiscPct : undefined,
    unitCommodityRateToman: evalRes.appliedUnitRateToman,
    unitWithPackagingRateToman: evalRes.effectiveUnitWithPackagingToman,
    commodityTotalToman: evalRes.commodityTotalToman,
    packagingTotalToman: evalRes.packagingTotalToman,
    commodityDiscountPercent: evalRes.commodityDiscountPercent > 0 ? evalRes.commodityDiscountPercent : undefined,
    badge:
      evalRes.activeTier?.label ||
      (displayDiscPct > 0 ? `${displayDiscPct.toLocaleString('fa-IR')}٪ تخفیف` : 'سفارش عمده/سفارشی'),
    volumeLiters: evalRes.unitLabel.includes('لیتر') ? evalRes.effectiveQty : undefined,
  };

  return { packageOption, evaluation: evalRes };
}

export function formatTierRangeLabel(tier: UnitPriceTier, unitLabel: string): string {
  const minStr = Number(tier.minQty || 0).toLocaleString('fa-IR');
  if (tier.maxQty != null && Number.isFinite(tier.maxQty)) {
    const maxStr = Number(tier.maxQty).toLocaleString('fa-IR');
    if (tier.minQty <= 0) {
      return `تا ${maxStr} ${unitLabel}`;
    }
    return `از ${minStr} تا ${maxStr} ${unitLabel}`;
  }
  return `بیش از ${minStr} ${unitLabel}`;
}
