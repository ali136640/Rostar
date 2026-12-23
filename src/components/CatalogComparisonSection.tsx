import React, { forwardRef, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  GitCompare,
  Plus,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { PackageOption, StoreProduct } from '../types/storefront';
import { getProductImageAlt, getProductImageSrc } from '../data/productDefaultImages';
import { resolveProductBaseUnitPrice } from '../utils/storeStorage';
import {
  buildCustomWeightPackageOption,
  getPackagePricingDivisor,
  isProductAvailableForSale,
  normalizeUnitPricingConfig,
} from '../utils/pricingEngine';

function canonicalizeSpecLabel(rawLabel: string): { key: string; displayLabel: string } {
  const cleaned = String(rawLabel || '').trim().replace(/\s+/g, ' ');
  if (/رطوبت/i.test(cleaned)) {
    return { key: 'moisture', displayLabel: 'رطوبت' };
  }
  if (/اسیدیته|\bpH\b/i.test(cleaned)) {
    return { key: 'ph', displayLabel: 'میزان اسیدیته (pH)' };
  }
  if (/هدایت\s*الکتریکی|\bEC\b/i.test(cleaned)) {
    return { key: 'ec', displayLabel: 'هدایت الکتریکی (EC)' };
  }
  if (/کربن\s*به\s*ازت|C\/N/i.test(cleaned)) {
    return { key: 'cn', displayLabel: 'نسبت کربن به ازت (C/N)' };
  }
  const key = cleaned
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return { key: key || cleaned.toLowerCase(), displayLabel: cleaned };
}

function renderSpecValueRtlSafe(val: string): React.ReactNode {
  if (!val || val === '—') {
    return <span className="text-stone-400 dark:text-stone-600">—</span>;
  }
  const trimmed = val.trim();
  // Pure math/range/unit expression (e.g. "> ۴۰٪", "> ۶.۵٪", "۱.۸ dS/m", "160-180 meq/100g")
  if (/^[<>≤≥=۰-۹0-9.,٪%\s/\-–a-zA-Z]+$/.test(trimmed)) {
    return (
      <bdi dir="ltr" className="inline-block whitespace-nowrap">
        {trimmed}
      </bdi>
    );
  }
  // Mixed Persian sentence containing comparator expressions like "(> ۸۵٪)" or "< ۱.۸ dS/m"
  const parts = trimmed.split(/([<>≤≥]=?\s*[۰-۹0-9.,]+(?:\s*[٪%])?(?:\s*[a-zA-Z/]+)?)/g);
  if (parts.length <= 1) return trimmed;
  return (
    <>
      {parts.map((part, i) =>
        /^[<>≤≥]=?\s*[۰-۹0-9]/.test(part) ? (
          <bdi key={i} dir="ltr" className="inline-block whitespace-nowrap">
            {part}
          </bdi>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

interface CatalogComparisonSectionProps {
  products: StoreProduct[];
  filteredProducts: StoreProduct[];
  selectedIds: string[];
  onToggleProduct: (productId: string) => void;
  onSelectPresetIds: (ids: string[]) => void;
  onClearSelection: () => void;
  onOpenProduct: (product: StoreProduct) => void;
  onAddToCart: (product: StoreProduct, pkg?: PackageOption, qty?: number) => void;
  getSelectedPackage: (product: StoreProduct) => PackageOption | undefined;
  showStockCount: boolean;
  storeName: string;
  isMobilePreview?: boolean;
  isOpen?: boolean;
  onToggleOpen?: (nextOpen: boolean) => void;
}

interface ProductPricingSummary {
  unitLabel: string;
  baseUnitPrice: number;
  selectedPkg: PackageOption | undefined;
  selectedPkgTitle: string;
  selectedPkgPrice: number;
  selectedPkgUnitRate: number;
  bestValuePkgTitle: string;
  bestValuePkgPrice: number;
  bestValueUnitRate: number;
  maxDiscountPct: number;
  hasCustomUnitPricing: boolean;
}

function summarizeProductPricing(
  prod: StoreProduct,
  getSelectedPackage: (p: StoreProduct) => PackageOption | undefined
): ProductPricingSummary {
  const unitLabel = prod.baseUnitLabel || (prod.category === 'liquid' ? 'لیتر' : 'کیلوگرم');
  const baseUnitPrice = resolveProductBaseUnitPrice(prod);
  const selectedPkg = getSelectedPackage(prod);
  const unitCfg = prod.unitPricingConfig?.enabled
    ? normalizeUnitPricingConfig(prod.unitPricingConfig, baseUnitPrice, unitLabel)
    : null;

  const availablePkgs = (prod.packagingOptions || []).filter((pkg) => !pkg.isOutOfStock);
  const pkgsToInspect = availablePkgs.length > 0 ? availablePkgs : prod.packagingOptions || [];

  const getPkgDiscountPct = (pkg: PackageOption) => {
    if (pkg.discountPercent && pkg.discountPercent > 0) return pkg.discountPercent;
    const divisor = getPackagePricingDivisor(prod, pkg);
    const ref =
      pkg.originalPriceToman && pkg.originalPriceToman > pkg.priceToman
        ? pkg.originalPriceToman
        : baseUnitPrice > 0 && divisor > 0
        ? Math.round(baseUnitPrice * divisor)
        : 0;
    if (ref > pkg.priceToman && ref > 0) {
      return Math.round(((ref - pkg.priceToman) / ref) * 1000) / 10;
    }
    return 0;
  };

  let maxDiscountPct = 0;
  let bestPkg: PackageOption | undefined;
  let bestPkgUnitRate = 0;

  for (const pkg of pkgsToInspect) {
    const disc = getPkgDiscountPct(pkg);
    if (disc > maxDiscountPct) maxDiscountPct = disc;
    const divisor = getPackagePricingDivisor(prod, pkg);
    const unitRate = divisor > 0 ? Math.round(pkg.priceToman / divisor) : pkg.priceToman;
    if (!bestPkg || (unitRate > 0 && (bestPkgUnitRate === 0 || unitRate < bestPkgUnitRate))) {
      bestPkg = pkg;
      bestPkgUnitRate = unitRate;
    }
  }

  if (unitCfg && unitCfg.tiers.length > 0 && baseUnitPrice > 0) {
    const lowestTierRate = Math.min(...unitCfg.tiers.map((t) => t.unitPriceToman));
    if (lowestTierRate > 0 && lowestTierRate < baseUnitPrice) {
      const tierDisc = Math.round(((baseUnitPrice - lowestTierRate) / baseUnitPrice) * 1000) / 10;
      if (tierDisc > maxDiscountPct) maxDiscountPct = tierDisc;
    }
    const lowestRateWithPkg = lowestTierRate + (unitCfg.packagingFeePerUnitToman || 0);
    if (bestPkgUnitRate === 0 || lowestRateWithPkg < bestPkgUnitRate) {
      bestPkgUnitRate = lowestRateWithPkg;
    }
  }

  let selectedPkgTitle = selectedPkg ? selectedPkg.title || selectedPkg.weightOrVolume : 'خرید مقداری دلخواه';
  let selectedPkgPrice = selectedPkg ? selectedPkg.priceToman : 0;
  const selectedDivisor = getPackagePricingDivisor(prod, selectedPkg);
  let selectedPkgUnitRate =
    selectedPkg && selectedDivisor > 0
      ? Math.round(selectedPkg.priceToman / selectedDivisor)
      : 0;

  if (!selectedPkg && unitCfg) {
    const { packageOption } = buildCustomWeightPackageOption(prod, unitCfg.minQuantity);
    selectedPkgTitle = `${unitCfg.minQuantity.toLocaleString('fa-IR')} ${unitCfg.unitLabel} (حداقل سفارش)`;
    selectedPkgPrice = packageOption.priceToman;
    const customDivisor = getPackagePricingDivisor(prod, packageOption);
    selectedPkgUnitRate =
      customDivisor > 0 ? Math.round(packageOption.priceToman / customDivisor) : 0;
  }

  const effectiveBaseRate =
    baseUnitPrice > 0
      ? baseUnitPrice
      : selectedPkgUnitRate > 0
      ? selectedPkgUnitRate
      : bestPkgUnitRate;

  return {
    unitLabel,
    baseUnitPrice: effectiveBaseRate,
    selectedPkg,
    selectedPkgTitle,
    selectedPkgPrice,
    selectedPkgUnitRate,
    bestValuePkgTitle: bestPkg ? bestPkg.title || bestPkg.weightOrVolume : selectedPkgTitle,
    bestValuePkgPrice: bestPkg ? bestPkg.priceToman : selectedPkgPrice,
    bestValueUnitRate: bestPkgUnitRate || effectiveBaseRate,
    maxDiscountPct,
    hasCustomUnitPricing: Boolean(unitCfg),
  };
}

export const CatalogComparisonSection = forwardRef<HTMLElement, CatalogComparisonSectionProps>(
  (
    {
      products,
      filteredProducts,
      selectedIds,
      onToggleProduct,
      onSelectPresetIds,
      onClearSelection,
      onOpenProduct,
      onAddToCart,
      getSelectedPackage,
      showStockCount,
      storeName,
      isMobilePreview = false,
      isOpen,
      onToggleOpen,
    },
    ref
  ) => {
    const [internalExpanded, setInternalExpanded] = useState(false);
    const [showOnlyDifferences, setShowOnlyDifferences] = useState(false);
    const [showSelectorStrip, setShowSelectorStrip] = useState(false);

    const isExpanded = typeof isOpen === 'boolean' ? isOpen : internalExpanded;
    const handleToggleExpanded = () => {
      if (onToggleOpen) {
        onToggleOpen(!isExpanded);
      } else {
        setInternalExpanded((prev) => !prev);
      }
    };

    const activeProducts = useMemo(
      () => products.filter((p) => !p.isDisabled),
      [products]
    );

    const comparedProducts = useMemo(() => {
      if (selectedIds.length > 0) {
        const picked = selectedIds
          .map((id) => activeProducts.find((p) => p.id === id))
          .filter((p): p is StoreProduct => Boolean(p))
          .slice(0, 4);
        if (picked.length > 0) return picked;
      }
      const source = filteredProducts.length >= 2 ? filteredProducts : activeProducts;
      return source.slice(0, 3);
    }, [selectedIds, activeProducts, filteredProducts]);

    const isAutoDefault = selectedIds.length === 0;

    const pricingMap = useMemo(() => {
      const map = new Map<string, ProductPricingSummary>();
      comparedProducts.forEach((p) => {
        map.set(p.id, summarizeProductPricing(p, getSelectedPackage));
      });
      return map;
    }, [comparedProducts, getSelectedPackage]);

    // Identify best price anchors across compared items (only compare unit prices per matching unit where available)
    const { lowestPackagePrice, lowestUnitRate } = useMemo(() => {
      let minPkg = Infinity;
      let minUnit = Infinity;
      comparedProducts.forEach((p) => {
        const summary = pricingMap.get(p.id);
        if (!summary) return;
        if (summary.selectedPkgPrice > 0 && summary.selectedPkgPrice < minPkg) {
          minPkg = summary.selectedPkgPrice;
        }
        if (summary.baseUnitPrice > 0 && summary.baseUnitPrice < minUnit) {
          minUnit = summary.baseUnitPrice;
        }
      });
      return {
        lowestPackagePrice: Number.isFinite(minPkg) ? minPkg : 0,
        lowestUnitRate: Number.isFinite(minUnit) ? minUnit : 0,
      };
    }, [comparedProducts, pricingMap]);

    // Collect deduplicated union of technical spec labels across compared products
    const specRows = useMemo(() => {
      const orderedKeys: string[] = [];
      const labelByKey = new Map<string, string>();
      comparedProducts.forEach((prod) => {
        (prod.specs || []).forEach((sp) => {
          const cleanLabel = sp.label?.trim();
          if (!cleanLabel) return;
          const { key, displayLabel } = canonicalizeSpecLabel(cleanLabel);
          if (!labelByKey.has(key)) {
            labelByKey.set(key, displayLabel);
            orderedKeys.push(key);
          }
        });
      });

      return orderedKeys
        .map((key) => {
          const label = labelByKey.get(key) || key;
          const values = comparedProducts.map((prod) => {
            const match = (prod.specs || []).find(
              (s) => canonicalizeSpecLabel(s.label?.trim() || '').key === key
            );
            return match?.value?.trim() || '—';
          });
          const distinctValues = new Set(values);
          return {
            label,
            values,
            hasDifference: distinctValues.size > 1,
          };
        })
        .filter((row) => !showOnlyDifferences || row.hasDifference);
    }, [comparedProducts, showOnlyDifferences]);

    const presetButtons = useMemo(() => {
      const idsByCategory = (cats: string[]) =>
        activeProducts.filter((p) => cats.includes(p.category)).slice(0, 4).map((p) => p.id);

      const orchardIds = idsByCategory(['vermicompost', 'compost', 'mineral', 'liquid']);
      const indoorIds = idsByCategory(['vermicompost', 'substrate', 'liquid']);
      const topIds = activeProducts.slice(0, 4).map((p) => p.id);

      return [
        { id: 'top', label: '۴ محصول برتر فروشگاه', ids: topIds },
        { id: 'orchard', label: 'مقایسه تغذیه باغات و چالکود', ids: orchardIds },
        { id: 'indoor', label: 'مقایسه آپارتمانی و گلخانه', ids: indoorIds },
      ].filter((preset) => preset.ids.length >= 2);
    }, [activeProducts]);

    if (activeProducts.length < 2) {
      return null;
    }

    return (
      <section
        ref={ref}
        id="catalog-comparison-section"
        aria-labelledby="catalog-comparison-heading"
        className="mt-6 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden"
      >
        {/* Header Bar (Accordion Trigger + Controls) */}
        <div
          className={`p-4 sm:p-5 bg-stone-50/70 dark:bg-stone-950/40 space-y-3 ${
            isExpanded ? 'border-b border-stone-200 dark:border-stone-800' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleToggleExpanded}
              aria-expanded={isExpanded}
              className="flex-1 min-w-[220px] text-right space-y-1 group cursor-pointer"
            >
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400">
                <GitCompare className="w-5 h-5 shrink-0" />
                <h2
                  id="catalog-comparison-heading"
                  className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors"
                >
                  مقایسه فنی مشخصات و قیمت محصولات {storeName}
                </h2>
                {selectedIds.length > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10.5px] font-bold font-mono tabular-nums">
                    {selectedIds.length.toLocaleString('fa-IR')} انتخاب‌شده
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-600 dark:text-stone-400">
                {!isExpanded
                  ? isAutoDefault
                    ? 'به‌صورت پیش‌فرض بسته است؛ برای مقایسه کشویی مشخصات فنی، قیمت بسته‌بندی و آنالیز تا ۴ محصول کلیک کنید.'
                    : `${comparedProducts.length.toLocaleString('fa-IR')} محصول انتخاب شده است؛ برای باز کردن جدول مقایسه کلیک کنید.`
                  : isAutoDefault
                  ? `در حال نمایش مقایسه خودکار ${comparedProducts.length.toLocaleString('fa-IR')} محصول فعلی کاتالوگ؛ با دکمه «مقایسه» روی کارت‌ها تا ۴ محصول را مقایسه کنید.`
                  : `${comparedProducts.length.toLocaleString('fa-IR')} محصول از ۴ ظرفیت انتخاب شده در جدول زیر مقایسه می‌شوند.`}
              </p>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {isExpanded && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowSelectorStrip((v) => !v)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      showSelectorStrip
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>انتخاب یا تغییر محصولات</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowOnlyDifferences((v) => !v)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      showOnlyDifferences
                        ? 'bg-amber-500 text-stone-950 border-amber-500'
                        : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showOnlyDifferences ? 'نمایش همه مشخصات' : 'فقط موارد دارای تفاوت'}</span>
                  </button>

                  {!isAutoDefault && (
                    <button
                      type="button"
                      onClick={onClearSelection}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:text-rose-600 dark:hover:text-rose-400 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>پاک کردن انتخاب</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={handleToggleExpanded}
                aria-expanded={isExpanded}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  isExpanded
                    ? 'bg-stone-200 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-100 hover:bg-stone-300 dark:hover:bg-stone-700'
                    : 'bg-emerald-800 hover:bg-emerald-700 border-emerald-800 text-white shadow-xs'
                }`}
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>بستن مقایسه</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>باز کردن مقایسه کالا</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {isExpanded && (
            <>

          {/* Quick Comparison Presets */}
          {presetButtons.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]">
              <span className="text-stone-500 dark:text-stone-400 font-semibold flex items-center gap-1 ml-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>مقایسه سریع:</span>
              </span>
              {presetButtons.map((preset) => {
                const isActive =
                  selectedIds.length === preset.ids.length &&
                  preset.ids.every((id) => selectedIds.includes(id));
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPresetIds(preset.ids)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg border font-bold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-emerald-800 border-emerald-800 text-white'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Expandable Product Picker Matrix */}
          {showSelectorStrip && (
            <div className="pt-2.5 border-t border-stone-200 dark:border-stone-800">
              <div className="flex items-center justify-between text-[10.5px] text-stone-500 dark:text-stone-400 mb-2">
                <span>حداکثر ۴ محصول را برای مقایسه هم‌زمان انتخاب کنید:</span>
                <span className="font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-400">
                  {comparedProducts.length.toLocaleString('fa-IR')} / ۴
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {activeProducts.map((prod) => {
                  const isPicked = comparedProducts.some((p) => p.id === prod.id);
                  const isExplicit = selectedIds.includes(prod.id);
                  const atMax = !isExplicit && selectedIds.length >= 4;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      disabled={atMax}
                      onClick={() => onToggleProduct(prod.id)}
                      className={`p-2 rounded-xl border text-right flex items-center justify-between gap-2 transition-colors ${
                        isExplicit
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 text-emerald-950 dark:text-emerald-100'
                          : isPicked && isAutoDefault
                          ? 'bg-stone-100 dark:bg-stone-800/80 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate">{prod.name}</div>
                        <div className="text-[9.5px] text-stone-500 dark:text-stone-400 truncate">
                          {prod.categoryLabel}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                          isExplicit
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : isPicked && isAutoDefault
                            ? 'bg-stone-600 border-stone-600 text-white'
                            : 'border-stone-300 dark:border-stone-600'
                        }`}
                      >
                        {(isExplicit || (isPicked && isAutoDefault)) && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
            </>
          )}
        </div>

        {/* Comparison Table */}
        {isExpanded && (
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 align-top">
                <th
                  scope="col"
                  className={`${
                    isMobilePreview ? 'w-32 min-w-[128px]' : 'w-44 min-w-[176px]'
                  } sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 sm:p-4 text-[11px] font-extrabold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800 align-middle`}
                >
                  شاخص مقایسه
                </th>
                {comparedProducts.map((prod) => {
                  const isExplicit = selectedIds.includes(prod.id);
                  const imgSrc = getProductImageSrc(prod);
                  return (
                    <th
                      key={prod.id}
                      scope="col"
                      className="p-3 sm:p-4 min-w-[170px] border-l last:border-l-0 border-stone-100 dark:border-stone-800 font-normal"
                    >
                      <div className="space-y-2">
                        <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                          <img
                            src={imgSrc}
                            alt={getProductImageAlt(prod, storeName)}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onClick={() => onOpenProduct(prod)}
                            className="w-full h-full object-cover cursor-pointer hover:scale-[1.03] transition-transform"
                          />
                          {isExplicit && (
                            <button
                              type="button"
                              onClick={() => onToggleProduct(prod.id)}
                              aria-label={`حذف ${prod.name} از مقایسه`}
                              className="absolute top-1.5 left-1.5 w-6 h-6 rounded-lg bg-stone-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {prod.categoryLabel}
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenProduct(prod)}
                            className="text-right text-xs font-extrabold text-stone-900 dark:text-stone-100 hover:text-emerald-700 dark:hover:text-emerald-400 leading-snug line-clamp-2 transition-colors"
                          >
                            {prod.name}
                          </button>
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-200 dark:divide-stone-800 text-[11px]">
              {/* Section: Price & Unit Economics */}
              <tr className="bg-emerald-50/50 dark:bg-emerald-950/20">
                <th
                  colSpan={comparedProducts.length + 1}
                  className="px-3 sm:px-4 py-2 text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300"
                >
                  مقایسه قیمت و صرفه اقتصادی خرید
                </th>
              </tr>

              {/* Row 1: Selected / Starting Package Price */}
              <tr className="bg-white dark:bg-stone-900">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  قیمت بسته انتخابی
                </th>
                {comparedProducts.map((prod) => {
                  const summary = pricingMap.get(prod.id)!;
                  const isLowest =
                    lowestPackagePrice > 0 && summary.selectedPkgPrice === lowestPackagePrice;
                  return (
                    <td
                      key={prod.id}
                      className={`p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 ${
                        isLowest ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      {summary.selectedPkgPrice > 0 ? (
                        <div className="space-y-0.5">
                          <div className="font-mono tabular-nums text-xs font-extrabold text-stone-900 dark:text-stone-100">
                            {summary.selectedPkgPrice.toLocaleString('fa-IR')}{' '}
                            <span className="text-[10px] font-sans font-semibold text-stone-500">
                              تومان
                            </span>
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            {summary.selectedPkgTitle}
                          </div>
                          {isLowest && (
                            <div className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400">
                              ✓ کمترین مبلغ ورود
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-stone-400">استعلام قیمت</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Row 2: Base Unit Price */}
              <tr className="bg-stone-50/40 dark:bg-stone-950/30">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  نرخ مبنای هر واحد
                </th>
                {comparedProducts.map((prod) => {
                  const summary = pricingMap.get(prod.id)!;
                  const isLowestUnit =
                    lowestUnitRate > 0 && summary.baseUnitPrice === lowestUnitRate;
                  return (
                    <td
                      key={prod.id}
                      className={`p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 ${
                        isLowestUnit ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      {summary.baseUnitPrice > 0 ? (
                        <div className="space-y-0.5">
                          <div className="font-mono tabular-nums font-extrabold text-emerald-800 dark:text-emerald-300">
                            {summary.baseUnitPrice.toLocaleString('fa-IR')} تومان
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400">
                            هر {summary.unitLabel}
                            {isLowestUnit ? ' · اقتصادی‌ترین فی واحد' : ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Row 3: Best Wholesale Rate & Max Discount */}
              <tr className="bg-white dark:bg-stone-900">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  بهترین نرخ عمده / تخفیف
                </th>
                {comparedProducts.map((prod) => {
                  const summary = pricingMap.get(prod.id)!;
                  return (
                    <td
                      key={prod.id}
                      className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 space-y-0.5"
                    >
                      <div className="font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100">
                        {summary.bestValueUnitRate > 0
                          ? `${summary.bestValueUnitRate.toLocaleString('fa-IR')} ت / ${summary.unitLabel}`
                          : '—'}
                      </div>
                      <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                        {summary.hasCustomUnitPricing
                          ? 'پشتیبانی از نرخ پلکانی دلخواه'
                          : summary.bestValuePkgTitle}
                      </div>
                      {summary.maxDiscountPct > 0 && (
                        <div className="text-[10px] font-mono tabular-nums font-extrabold text-amber-700 dark:text-amber-400">
                          تا {summary.maxDiscountPct.toLocaleString('fa-IR')}٪ تخفیف حجمی
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Row 4: Stock & Delivery */}
              <tr className="bg-stone-50/40 dark:bg-stone-950/30">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  وضعیت انبار و ارسال
                </th>
                {comparedProducts.map((prod) => {
                  const summary = pricingMap.get(prod.id)!;
                  const isAvailable =
                    isProductAvailableForSale(prod) &&
                    (!summary.selectedPkg || !summary.selectedPkg.isOutOfStock);
                  return (
                    <td
                      key={prod.id}
                      className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 space-y-0.5"
                    >
                      <div
                        className={`font-bold tabular-nums ${
                          isAvailable
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isAvailable
                          ? showStockCount
                            ? `موجود (${prod.stockQuantity.toLocaleString('fa-IR')} ${prod.stockUnit})`
                            : 'موجود در انبار'
                          : 'ناموجود'}
                      </div>
                      <div className="text-[10px] text-stone-500 dark:text-stone-400">
                        ارسال: {prod.deliveryTimeDays || '۱ تا ۳ روز کاری'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* Row 5: Standard & Rating */}
              <tr className="bg-white dark:bg-stone-900">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  استاندارد و امتیاز مشتریان
                </th>
                {comparedProducts.map((prod) => (
                  <td
                    key={prod.id}
                    className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 space-y-0.5"
                  >
                    <div className="font-semibold text-stone-800 dark:text-stone-200">
                      {prod.coaStandard?.trim() ||
                        (prod.showLabCertificate ? 'گواهی آنالیز آزمایشگاهی' : 'تضمین کیفیت کارگاهی')}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-amber-700 dark:text-amber-400 font-bold">
                      ★ {prod.rating.toLocaleString('fa-IR')} ({prod.reviewCount.toLocaleString('fa-IR')} نظر)
                    </div>
                  </td>
                ))}
              </tr>

              {/* Section: Technical Specs */}
              <tr className="bg-emerald-50/50 dark:bg-emerald-950/20">
                <th
                  colSpan={comparedProducts.length + 1}
                  className="px-3 sm:px-4 py-2 text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300"
                >
                  مقایسه مشخصات فنی و آنالیز آزمایشگاهی
                </th>
              </tr>

              {specRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={comparedProducts.length + 1}
                    className="p-4 text-center text-stone-500 dark:text-stone-400"
                  >
                    {showOnlyDifferences
                      ? 'در محصولات انتخاب‌شده، شاخص فنی متفاوتی یافت نشد.'
                      : 'مشخصات فنی برای نمایش ثبت نشده است.'}
                  </td>
                </tr>
              ) : (
                specRows.map((row, idx) => (
                  <tr
                    key={row.label}
                    className={
                      idx % 2 === 0
                        ? 'bg-white dark:bg-stone-900'
                        : 'bg-stone-50/40 dark:bg-stone-950/30'
                    }
                  >
                    <th
                      scope="row"
                      className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                    >
                      {row.label}
                    </th>
                    {row.values.map((val, colIdx) => (
                      <td
                        key={`${row.label}-${comparedProducts[colIdx].id}`}
                        className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 font-mono tabular-nums text-stone-800 dark:text-stone-200"
                      >
                        {renderSpecValueRtlSafe(val)}
                      </td>
                    ))}
                  </tr>
                ))
              )}

              {/* Row: Primary Highlight */}
              <tr className="bg-white dark:bg-stone-900">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-50 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  مزیت کلیدی محصول
                </th>
                {comparedProducts.map((prod) => (
                  <td
                    key={prod.id}
                    className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800 text-[10.5px] leading-relaxed text-stone-600 dark:text-stone-300"
                  >
                    {prod.highlights?.[0] || prod.tagline || '—'}
                  </td>
                ))}
              </tr>

              {/* Row: Actions */}
              <tr className="bg-stone-50/70 dark:bg-stone-950/40">
                <th
                  scope="row"
                  className="sticky right-0 z-10 bg-stone-100 dark:bg-stone-950 p-3 text-[11px] font-bold text-stone-700 dark:text-stone-300 border-l border-stone-200 dark:border-stone-800"
                >
                  انتخاب و خرید سریع
                </th>
                {comparedProducts.map((prod) => {
                  const summary = pricingMap.get(prod.id)!;
                  const canBuy =
                    isProductAvailableForSale(prod) &&
                    (!summary.selectedPkg || !summary.selectedPkg.isOutOfStock);

                  const handleQuickBuy = () => {
                    if (summary.selectedPkg) {
                      onAddToCart(prod, summary.selectedPkg, 1);
                      return;
                    }
                    if (prod.unitPricingConfig?.enabled) {
                      const cfg = normalizeUnitPricingConfig(
                        prod.unitPricingConfig,
                        summary.baseUnitPrice,
                        summary.unitLabel
                      );
                      const { packageOption } = buildCustomWeightPackageOption(prod, cfg.minQuantity);
                      onAddToCart(prod, packageOption, 1);
                      return;
                    }
                    onOpenProduct(prod);
                  };

                  return (
                    <td
                      key={prod.id}
                      className="p-3 border-l last:border-l-0 border-stone-100 dark:border-stone-800"
                    >
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={handleQuickBuy}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:bg-stone-300 dark:disabled:bg-stone-800 disabled:text-stone-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>{canBuy ? 'افزودن به سبد' : 'ناموجود'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProduct(prod)}
                          className="min-h-[34px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-[10.5px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>مشخصات کامل</span>
                        </button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        )}
      </section>
    );
  }
);

CatalogComparisonSection.displayName = 'CatalogComparisonSection';
