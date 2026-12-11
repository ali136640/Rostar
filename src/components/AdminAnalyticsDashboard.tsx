import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CustomerOrder, StoreProduct, UserAccount } from '../types/storefront';
import { BatchConfig, FormulationResult } from '../types/vermicompost';
import { VerifiedTelegramUserEntry } from '../utils/telegramWebApp';
import { normalizeDigits } from '../utils/storeStorage';
import { formatDeliveryMethodFa } from '../utils/shippingEngine';
import { computeWorkshopProductionMatrix } from '../utils/productionCosting';
import { DEFAULT_BATCH_CONFIG } from '../data/vermicompostData';

interface AdminAnalyticsDashboardProps {
  orders: CustomerOrder[];
  products: StoreProduct[];
  registeredUsers: UserAccount[];
  verifiedTgUsers: VerifiedTelegramUserEntry[];
  formulation: FormulationResult;
  config?: BatchConfig;
  onOpenOrdersTab?: () => void;
}

type AnalyticsPeriod = 'all' | '30d' | '7d' | 'confirmed_only';

function formatTomanShort(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) {
    return `${(val / 1_000_000_000).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} م.ت`;
  }
  if (abs >= 1_000_000) {
    return `${(val / 1_000_000).toLocaleString('fa-IR', { maximumFractionDigits: 1 })} م`;
  }
  if (abs >= 1_000) {
    return `${Math.round(val / 1_000).toLocaleString('fa-IR')} هـ`;
  }
  return Math.round(val).toLocaleString('fa-IR');
}

function getOrderTimestampMs(order: CustomerOrder): number {
  if (typeof order.updatedAtMs === 'number' && order.updatedAtMs > 0) {
    return order.updatedAtMs;
  }
  if (order.updatedAt) {
    const t = Date.parse(order.updatedAt);
    if (!Number.isNaN(t)) return t;
  }
  const m = /^ORD-(\d+)/.exec(order.orderNumber || '');
  if (m) {
    const n = Number(m[1]);
    if (n > 1_600_000_000_000) return n;
  }
  return 0;
}

function getFarmingLabelFa(type?: string): string {
  switch (type) {
    case 'orchard':
      return 'باغداری و اشجار';
    case 'greenhouse':
      return 'گلخانه و کشت متراکم';
    case 'farming':
      return 'زراعت و مزارع';
    case 'houseplants':
      return 'گل و گیاه آپارتمانی';
    case 'industrial':
      return 'پروژه‌های عمده و فضای سبز';
    default:
      return 'سایر بخش‌ها';
  }
}

export function AdminAnalyticsDashboard({
  orders,
  products,
  registeredUsers,
  verifiedTgUsers,
  formulation,
  config,
  onOpenOrdersTab,
}: AdminAnalyticsDashboardProps) {
  const defaultUnitCost = Math.max(
    1000,
    Math.round(Number(formulation?.costPerKgFinished || 14000))
  );

  const [period, setPeriod] = useState<AnalyticsPeriod>('all');
  const [costPerKgOverride, setCostPerKgOverride] = useState<number>(defaultUnitCost);
  const manualCostEditedRef = useRef<boolean>(false);
  useEffect(() => {
    if (!manualCostEditedRef.current) {
      setCostPerKgOverride(defaultUnitCost);
    }
  }, [defaultUnitCost]);
  const [hoveredSeriesIdx, setHoveredSeriesIdx] = useState<number | null>(null);
  const [profitabilityView, setProfitabilityView] = useState<'orders' | 'catalog'>('orders');

  const productionMatrix = useMemo(() => {
    const effectiveConfig: BatchConfig = config || {
      ...DEFAULT_BATCH_CONFIG,
      monthlyFacilityRent: formulation?.monthlyFacilityRent || DEFAULT_BATCH_CONFIG.monthlyFacilityRent,
      monthlyUtilitiesAndMisc: formulation?.monthlyUtilitiesAndMisc || DEFAULT_BATCH_CONFIG.monthlyUtilitiesAndMisc,
    };
    return computeWorkshopProductionMatrix({
      products,
      config: effectiveConfig,
      personnelList: effectiveConfig.personnelList,
    });
  }, [config, formulation, products]);

  const productById = useMemo(() => {
    const map = new Map<string, StoreProduct>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const nonCancelledOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled'),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    if (period === 'confirmed_only') {
      return nonCancelledOrders.filter(
        (o) =>
          o.status === 'confirmed' ||
          o.status === 'processing' ||
          o.status === 'shipped' ||
          o.status === 'delivered'
      );
    }
    if (period === '30d' || period === '7d') {
      const daysMs = (period === '30d' ? 30 : 7) * 24 * 60 * 60 * 1000;
      return nonCancelledOrders.filter((o) => {
        const ts = getOrderTimestampMs(o);
        return ts === 0 || now - ts <= daysMs;
      });
    }
    return nonCancelledOrders;
  }, [nonCancelledOrders, period]);

  const cancelledCount = useMemo(
    () => orders.filter((o) => o.status === 'cancelled').length,
    [orders]
  );

  // Estimate item cost cleanly using workshop costPerKgFinished + packaging cost
  const computeOrderEconomics = useMemo(() => {
    return (order: CustomerOrder) => {
      let goodsRevenue = 0;
      let productionCost = 0;
      let packagingCost = 0;

      for (const item of order.items || []) {
        const lineRev = Math.max(0, Number(item.totalPrice || 0));
        goodsRevenue += lineRev;
        const nominalKg = Math.max(0.1, Number(item.selectedPackage?.nominalWeightKg || 1));
        const qty = Math.max(1, Number(item.quantity || 1));
        const prod = productById.get(item.product?.id);
        const matrixRow = item.product?.id ? productionMatrix.rowsByProductId[item.product.id] : undefined;
        const isLiquid =
          (prod?.baseUnitLabel || item.product?.baseUnitLabel || '').includes('لیتر') ||
          item.product?.id === 'worm-tea';
        const effectiveCostPerUnit = matrixRow
          ? Math.max(0, matrixRow.rawMaterialsPerUnit + matrixRow.totalOverheadPerUnit)
          : isLiquid
          ? Math.round(costPerKgOverride * 0.55)
          : costPerKgOverride;

        const isCustomPack =
          item.selectedPackage?.id?.startsWith('custom-unit-') ||
          item.selectedPackage?.title?.includes('مقدار دلخواه');
        const unitPkgFee = isCustomPack
          ? Number(
              prod?.unitPricingConfig?.packagingFeePerUnitToman ??
                item.product?.unitPricingConfig?.packagingFeePerUnitToman ??
                matrixRow?.packagingEnergyPerUnit ??
                0
            ) * nominalKg
          : Number(item.selectedPackage?.packagingTotalToman || Math.round(nominalKg * (matrixRow?.packagingEnergyPerUnit || 450)));

        productionCost += Math.round(nominalKg * qty * effectiveCostPerUnit);
        packagingCost += Math.round(qty * unitPkgFee);
      }

      const discountApplied =
        Number(order.adminDiscountToman || 0) +
        Number(order.discountToman || 0) +
        Number(order.couponDiscountToman || 0) +
        Number(order.loyaltyDiscountToman || 0);
      const netGoodsRevenue = Math.max(
        0,
        Number(order.subtotalToman || goodsRevenue) -
          Number(order.adminDiscountToman || 0) -
          Number(order.couponDiscountToman || 0) -
          Number(order.loyaltyDiscountToman || 0)
      );
      const totalCogs = productionCost + packagingCost;
      const grossProfit = netGoodsRevenue - totalCogs;
      const marginPercent = netGoodsRevenue > 0 ? (grossProfit / netGoodsRevenue) * 100 : 0;

      return {
        netGoodsRevenue,
        totalPayable: Number(order.finalPayableToman || 0),
        totalCogs,
        productionCost,
        packagingCost,
        discountApplied,
        grossProfit,
        marginPercent,
      };
    };
  }, [costPerKgOverride, productById, productionMatrix.rowsByProductId]);

  // 1. Executive KPI Summary
  const kpis = useMemo(() => {
    let totalGoodsRevenue = 0;
    let totalPayableRevenue = 0;
    let totalShippingRevenue = 0;
    let totalGrossProfit = 0;
    let totalCogs = 0;
    let totalWeightKg = 0;

    for (const o of filteredOrders) {
      const econ = computeOrderEconomics(o);
      totalGoodsRevenue += econ.netGoodsRevenue;
      totalPayableRevenue += econ.totalPayable;
      totalShippingRevenue += Number(o.shippingEstimateToman || 0);
      totalGrossProfit += econ.grossProfit;
      totalCogs += econ.totalCogs;
      totalWeightKg += Number(o.totalWeightKg || 0);
    }

    const avgOrderValue =
      filteredOrders.length > 0 ? Math.round(totalGoodsRevenue / filteredOrders.length) : 0;
    const avgMarginPercent =
      totalGoodsRevenue > 0 ? (totalGrossProfit / totalGoodsRevenue) * 100 : 0;

    return {
      orderCount: filteredOrders.length,
      totalGoodsRevenue,
      totalPayableRevenue,
      totalShippingRevenue,
      totalGrossProfit,
      totalCogs,
      totalWeightKg,
      avgOrderValue,
      avgMarginPercent,
    };
  }, [computeOrderEconomics, filteredOrders]);

  // 2. Time-Series Sales & Order Trend
  const salesSeries = useMemo(() => {
    const grouped = new Map<
      string,
      { label: string; sortTs: number; revenue: number; profit: number; ordersCount: number; weightKg: number }
    >();

    for (const o of filteredOrders) {
      const rawDate = (o.orderDate || '').split(' - ')[0].split('،')[0].trim() || 'نامشخص';
      const ts = getOrderTimestampMs(o);
      const econ = computeOrderEconomics(o);
      const existing = grouped.get(rawDate);
      if (existing) {
        existing.revenue += econ.netGoodsRevenue;
        existing.profit += econ.grossProfit;
        existing.ordersCount += 1;
        existing.weightKg += Number(o.totalWeightKg || 0);
        if (ts > 0 && (existing.sortTs === 0 || ts < existing.sortTs)) {
          existing.sortTs = ts;
        }
      } else {
        grouped.set(rawDate, {
          label: rawDate,
          sortTs: ts,
          revenue: econ.netGoodsRevenue,
          profit: econ.grossProfit,
          ordersCount: 1,
          weightKg: Number(o.totalWeightKg || 0),
        });
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => a.sortTs - b.sortTs)
      .slice(-12);
  }, [computeOrderEconomics, filteredOrders]);

  // 3A. Packaging Profitability from Real Orders
  const orderPackagingStats = useMemo(() => {
    interface PkgStat {
      key: string;
      label: string;
      modeLabel: string;
      unitsSold: number;
      totalKg: number;
      revenue: number;
      cogs: number;
      profit: number;
      marginPercent: number;
    }

    const map = new Map<string, PkgStat>();

    for (const o of filteredOrders) {
      for (const item of o.items || []) {
        const isCustom =
          item.selectedPackage?.id?.startsWith('custom-unit-') ||
          item.selectedPackage?.title?.includes('مقدار دلخواه');
        const packTitle = isCustom
          ? 'مقدار دلخواه پلکانی (فله / تناژ)'
          : item.selectedPackage?.title || item.selectedPackage?.weightOrVolume || 'بسته‌بندی استاندارد';
        const prodName = item.product?.name || 'محصول';
        const key = `${prodName}::${packTitle}`;

        const qty = Math.max(1, Number(item.quantity || 1));
        const nominalKg = Math.max(0.1, Number(item.selectedPackage?.nominalWeightKg || 1));
        const soldKg = Math.round(nominalKg * qty * 10) / 10;
        const rev = Math.max(0, Number(item.totalPrice || 0));

        const prod = productById.get(item.product?.id);
        const matrixRow = item.product?.id ? productionMatrix.rowsByProductId[item.product.id] : undefined;
        const isLiquid =
          (prod?.baseUnitLabel || item.product?.baseUnitLabel || '').includes('لیتر') ||
          item.product?.id === 'worm-tea';
        const effectiveCostPerUnit = matrixRow
          ? Math.max(0, matrixRow.rawMaterialsPerUnit + matrixRow.totalOverheadPerUnit)
          : isLiquid
          ? Math.round(costPerKgOverride * 0.55)
          : costPerKgOverride;
        const pkgUnitFee = isCustom
          ? Number(prod?.unitPricingConfig?.packagingFeePerUnitToman ?? matrixRow?.packagingEnergyPerUnit ?? 0) * nominalKg
          : Number(item.selectedPackage?.packagingTotalToman || Math.round(nominalKg * (matrixRow?.packagingEnergyPerUnit || 450)));
        const cogs = Math.round(soldKg * effectiveCostPerUnit + qty * pkgUnitFee);

        const prev = map.get(key);
        if (prev) {
          prev.unitsSold += qty;
          prev.totalKg += soldKg;
          prev.revenue += rev;
          prev.cogs += cogs;
          prev.profit = prev.revenue - prev.cogs;
          prev.marginPercent = prev.revenue > 0 ? (prev.profit / prev.revenue) * 100 : 0;
        } else {
          const profit = rev - cogs;
          map.set(key, {
            key,
            label: `${prodName} — ${packTitle}`,
            modeLabel: isCustom ? 'فله / پلکانی' : 'بسته‌بندی ثابت',
            unitsSold: qty,
            totalKg: soldKg,
            revenue: rev,
            cogs,
            profit,
            marginPercent: rev > 0 ? (profit / rev) * 100 : 0,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
  }, [costPerKgOverride, filteredOrders, productById, productionMatrix.rowsByProductId]);

  // 3B. Catalog Packaging Profitability Matrix (Every configured package across active products)
  const catalogPackagingStats = useMemo(() => {
    const rows: {
      key: string;
      productName: string;
      packageTitle: string;
      nominalKg: number;
      sellPrice: number;
      pkgCost: number;
      prodCost: number;
      netProfit: number;
      marginPercent: number;
    }[] = [];

    for (const p of products) {
      if (p.isDisabled || p.isDeleted) continue;
      const matrixRow = productionMatrix.rowsByProductId[p.id];
      const isLiquid = (p.baseUnitLabel || '').includes('لیتر') || p.id === 'worm-tea';
      const unitCost = matrixRow
        ? Math.max(0, matrixRow.rawMaterialsPerUnit + matrixRow.totalOverheadPerUnit)
        : isLiquid
        ? Math.round(costPerKgOverride * 0.55)
        : costPerKgOverride;

      for (const pkg of p.packagingOptions || []) {
        const kg = Math.max(0.1, Number(pkg.nominalWeightKg || 1));
        const sellPrice = Number(pkg.priceToman || 0);
        const pkgCost = Number(pkg.packagingTotalToman || Math.round(kg * (matrixRow?.packagingEnergyPerUnit || 450)));
        const prodCost = Math.round(kg * unitCost);
        const netProfit = sellPrice - (prodCost + pkgCost);
        const marginPercent = sellPrice > 0 ? (netProfit / sellPrice) * 100 : 0;

        rows.push({
          key: `${p.id}-${pkg.id}`,
          productName: p.name,
          packageTitle: pkg.title || pkg.weightOrVolume,
          nominalKg: kg,
          sellPrice,
          pkgCost,
          prodCost,
          netProfit,
          marginPercent,
        });
      }
    }

    return rows.sort((a, b) => b.marginPercent - a.marginPercent);
  }, [costPerKgOverride, productionMatrix.rowsByProductId, products]);

  // 4. Customer Acquisition, Retention & Channel Attribution Metrics
  const customerAnalytics = useMemo(() => {
    const customerAccounts = registeredUsers.filter((u) => u.role !== 'admin');
    const accountPhones = new Set<string>();
    const telegramPhones = new Set<string>();
    const webOnlyPhones = new Set<string>();
    const allAudienceKeys = new Set<string>();

    for (const u of customerAccounts) {
      const p = normalizeDigits(u.phoneNumber || '').trim();
      const key = p || u.id;
      if (!key) continue;
      allAudienceKeys.add(key);
      if (p) accountPhones.add(p);
      if (u.telegramLinked || u.telegramUserId) {
        telegramPhones.add(key);
      } else {
        webOnlyPhones.add(key);
      }
    }

    for (const tg of verifiedTgUsers) {
      const p = normalizeDigits(tg.phoneNumber || '').trim();
      const key = p || `tg:${tg.telegramUserId}`;
      allAudienceKeys.add(key);
      telegramPhones.add(key);
      webOnlyPhones.delete(key);
    }

    // Track orders per unique phone
    const buyerOrderCounts = new Map<string, number>();
    const farmingCounts = new Map<string, number>();
    const cityRevenue = new Map<string, { city: string; ordersCount: number; revenue: number }>();
    const deliveryCounts = new Map<string, number>();
    let tgDirectOrderCount = 0;

    for (const o of nonCancelledOrders) {
      const p = normalizeDigits(o.phoneNumber || '').trim() || o.customerName;
      if (p) {
        allAudienceKeys.add(p);
        buyerOrderCounts.set(p, (buyerOrderCounts.get(p) || 0) + 1);
      }
      if (o.orderNotes?.includes('تلگرام') || o.orderNumber.startsWith('TG-')) {
        tgDirectOrderCount += 1;
      }

      const fKey = o.farmingType || 'orchard';
      farmingCounts.set(fKey, (farmingCounts.get(fKey) || 0) + 1);

      const cityLabel = `${o.province || 'سایر'} / ${o.city || 'نامشخص'}`;
      const prevCity = cityRevenue.get(cityLabel);
      const rev = Number(o.finalPayableToman || 0);
      if (prevCity) {
        prevCity.ordersCount += 1;
        prevCity.revenue += rev;
      } else {
        cityRevenue.set(cityLabel, { city: cityLabel, ordersCount: 1, revenue: rev });
      }

      const dKey = o.deliveryMethod || 'freight_terminal';
      deliveryCounts.set(dKey, (deliveryCounts.get(dKey) || 0) + 1);
    }

    const totalAudience = allAudienceKeys.size;
    const totalBuyers = buyerOrderCounts.size;
    const repeatBuyers = Array.from(buyerOrderCounts.values()).filter((c) => c >= 2).length;

    const conversionRatePercent = totalAudience > 0 ? (totalBuyers / totalAudience) * 100 : 0;
    const repeatRatePercent = totalBuyers > 0 ? (repeatBuyers / totalBuyers) * 100 : 0;
    const telegramSharePercent =
      totalAudience > 0 ? (telegramPhones.size / totalAudience) * 100 : 0;

    const farmingBreakdown = Array.from(farmingCounts.entries())
      .map(([type, count]) => ({
        type,
        label: getFarmingLabelFa(type),
        count,
        percent: nonCancelledOrders.length > 0 ? (count / nonCancelledOrders.length) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const topCities = Array.from(cityRevenue.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const topDeliveryMethods = Array.from(deliveryCounts.entries())
      .map(([method, count]) => ({
        method,
        label: formatDeliveryMethodFa(method as any),
        count,
        percent: nonCancelledOrders.length > 0 ? (count / nonCancelledOrders.length) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalAudience,
      registeredWebCount: webOnlyPhones.size,
      telegramUsersCount: telegramPhones.size,
      totalBuyers,
      repeatBuyers,
      conversionRatePercent,
      repeatRatePercent,
      telegramSharePercent,
      tgDirectOrderCount,
      farmingBreakdown,
      topCities,
      topDeliveryMethods,
    };
  }, [nonCancelledOrders, registeredUsers, verifiedTgUsers]);

  // Export CSV analytics report
  const handleExportCsv = () => {
    const bom = '\uFEFF';
    const headers = [
      'شماره سفارش',
      'تاریخ',
      'مشتری',
      'شماره تماس',
      'شهر',
      'وزن کل (کیلوگرم)',
      'فروش خالص کالا (تومان)',
      'کرایه حمل (تومان)',
      'بهای تمام‌شده تخمینی (تومان)',
      'سود ناخالص تخمینی (تومان)',
      'وضعیت',
    ];
    const rows = filteredOrders.map((o) => {
      const econ = computeOrderEconomics(o);
      return [
        o.orderNumber,
        o.orderDate,
        o.customerName,
        o.phoneNumber,
        `${o.province} - ${o.city}`,
        o.totalWeightKg,
        econ.netGoodsRevenue,
        o.shippingEstimateToman,
        econ.totalCogs,
        econ.grossProfit,
        o.status,
      ]
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = bom + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-profit-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Chart dimensions for SVG Sales Time-Series
  const chartW = 720;
  const chartH = 240;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 42;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const maxChartRev = Math.max(100000, ...salesSeries.map((d) => d.revenue));
  const maxProfBar = Math.max(
    1,
    ...(profitabilityView === 'orders'
      ? orderPackagingStats.map((r) => Math.max(0, r.profit))
      : catalogPackagingStats.map((r) => Math.max(0, r.netProfit)))
  );

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Top Toolbar: Period Selector + Cost Benchmark + CSV Export */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
            مرکز جامع گزارش‌گیری فروش، سوددهی بسته‌بندی و جذب مشتری
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            تحلیل زنده از سفارش‌های ثبت‌شده، ساختار بهای تمام‌شده کارگاه ({defaultUnitCost.toLocaleString('fa-IR')} تومان/kg) و کانال‌های ورود مشتریان
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Period Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold">
            {[
              { id: 'all', label: 'کل دوره' },
              { id: '30d', label: '۳۰ روز اخیر' },
              { id: '7d', label: '۷ روز اخیر' },
              { id: 'confirmed_only', label: 'تایید و ارسال‌شده' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriod(item.id as AnalyticsPeriod)}
                className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  period === item.id
                    ? 'bg-emerald-800 text-white'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Benchmark Production Cost Input */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px]">
            <span className="font-bold text-stone-600 dark:text-stone-300 whitespace-nowrap">
              بهای تمام‌شده پایه (ت/kg):
            </span>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={costPerKgOverride}
              onChange={(e) => {
                manualCostEditedRef.current = true;
                const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                setCostPerKgOverride(cleaned === '' ? 0 : parseInt(cleaned, 10));
              }}
              className="w-20 px-1.5 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-center font-bold tabular-nums"
            />
          </div>

          <button
            type="button"
            disabled={filteredOrders.length === 0}
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-45 text-white dark:text-stone-900 font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
          >
            📥 خروجی گزارش CSV
          </button>
        </div>
      </div>

      {/* 4-Column Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-1.5">
          <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
            جمع فروش خالص کالا
          </div>
          <div className="text-xl font-extrabold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
            {kpis.totalGoodsRevenue.toLocaleString('fa-IR')} <span className="text-xs font-sans font-semibold text-stone-500">تومان</span>
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            {kpis.orderCount.toLocaleString('fa-IR')} سفارش فعال · میانگین {kpis.avgOrderValue.toLocaleString('fa-IR')} ت
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-1.5">
          <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
            سود ناخالص تخمینی و حاشیه سود
          </div>
          <div
            className={`text-xl font-extrabold font-mono tabular-nums ${
              kpis.totalGrossProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {kpis.totalGrossProfit.toLocaleString('fa-IR')} <span className="text-xs font-sans font-semibold">تومان</span>
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            حاشیه سود: {kpis.avgMarginPercent.toFixed(1).toLocaleString()}٪ · بهای کل: {kpis.totalCogs.toLocaleString('fa-IR')} ت
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-1.5">
          <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
            تناژ کل و کرایه حمل جابه‌جاشده
          </div>
          <div className="text-xl font-extrabold text-sky-800 dark:text-sky-400 font-mono tabular-nums">
            {kpis.totalWeightKg >= 1000
              ? `${(kpis.totalWeightKg / 1000).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} تن`
              : `${kpis.totalWeightKg.toLocaleString('fa-IR')} کیلوگرم`}
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            کرایه حمل: {kpis.totalShippingRevenue.toLocaleString('fa-IR')} ت · لغوشده: {cancelledCount.toLocaleString('fa-IR')}
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 space-y-1.5">
          <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
            نرخ جذب و تبدیل مشتری
          </div>
          <div className="text-xl font-extrabold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
            {customerAnalytics.conversionRatePercent.toFixed(1)}٪ <span className="text-xs font-sans font-semibold text-stone-500">تبدیل خریدار</span>
          </div>
          <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            {customerAnalytics.totalBuyers.toLocaleString('fa-IR')} خریدار از {customerAnalytics.totalAudience.toLocaleString('fa-IR')} عضو · {customerAnalytics.repeatRatePercent.toFixed(0)}٪ خرید مجدد
          </div>
        </div>
      </div>

      {/* Main Chart 1: Interactive Sales & Profit Trend Chart */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              نمودار روند فروش و سود ناخالص در بازه‌های ثبت سفارش
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              مقایسه درآمد ناخالص کالا (ستون سبز) و سود تخمینی پس از کسر هزینه تولید و بسته‌بندی (خط طلایی)
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-bold text-stone-600 dark:text-stone-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-700 inline-block" />
              <span>فروش خالص</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-500 inline-block" />
              <span>سود تخمینی</span>
            </span>
          </div>
        </div>

        {salesSeries.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-dashed border-stone-200 dark:border-stone-800 space-y-2.5">
            <div className="text-sm font-bold text-stone-700 dark:text-stone-300">
              هنوز سفارشی در این بازه زمانی برای رسم نمودار فروش ثبت نشده است
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              به محض ثبت اولین سفارش از فروشگاه وب‌اپ یا ربات تلگرام، نمودار فروش و حاشیه سود به‌صورت خودکار به‌روز می‌شود.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {period !== 'all' && (
                <button
                  type="button"
                  onClick={() => setPeriod('all')}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-800 text-white text-xs font-bold"
                >
                  نمایش کل دوره
                </button>
              )}
              {onOpenOrdersTab && (
                <button
                  type="button"
                  onClick={onOpenOrdersTab}
                  className="px-3.5 py-1.5 rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-bold"
                >
                  مشاهده لیست سفارشات
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Active Hover Telemetry Readout */}
            <div className="min-h-[28px] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/70 dark:border-stone-700/70 text-[11px] font-mono tabular-nums">
              {hoveredSeriesIdx !== null && salesSeries[hoveredSeriesIdx] ? (
                <>
                  <span className="font-sans font-bold text-stone-800 dark:text-stone-200">
                    تاریخ: {salesSeries[hoveredSeriesIdx].label}
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                      فروش: {salesSeries[hoveredSeriesIdx].revenue.toLocaleString('fa-IR')} ت
                    </span>
                    <span className="text-amber-700 dark:text-amber-400 font-bold">
                      سود: {salesSeries[hoveredSeriesIdx].profit.toLocaleString('fa-IR')} ت
                    </span>
                    <span className="text-stone-600 dark:text-stone-300">
                      {salesSeries[hoveredSeriesIdx].ordersCount.toLocaleString('fa-IR')} سفارش · {salesSeries[hoveredSeriesIdx].weightKg.toLocaleString('fa-IR')} kg
                    </span>
                  </div>
                </>
              ) : (
                <span className="font-sans text-stone-500 dark:text-stone-400">
                  برای مشاهده جزئیات فروش، سود و تناژ هر روز، نشانگر را روی ستون‌های نمودار ببرید.
                </span>
              )}
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full min-w-[540px] h-60 select-none"
                role="img"
                aria-label="نمودار روند فروش و سوددهی"
              >
                {/* Horizontal gridlines & Y labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padT + innerH * (1 - ratio);
                  const val = Math.round(maxChartRev * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity={0.1}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-stone-500 dark:fill-stone-400 text-[10px] font-mono"
                      >
                        {formatTomanShort(val)}
                      </text>
                    </g>
                  );
                })}

                {/* Revenue Bars */}
                {salesSeries.map((pt, idx) => {
                  const slotW = innerW / Math.max(1, salesSeries.length);
                  const barW = Math.min(40, Math.max(14, slotW * 0.52));
                  const cx = padL + slotW * idx + slotW / 2;
                  const barH = Math.max(4, (Math.max(0, pt.revenue) / maxChartRev) * innerH);
                  const barY = padT + innerH - barH;
                  const isHovered = hoveredSeriesIdx === idx;
                  return (
                    <g
                      key={pt.label}
                      onMouseEnter={() => setHoveredSeriesIdx(idx)}
                      onMouseLeave={() => setHoveredSeriesIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - slotW / 2}
                        y={padT}
                        width={slotW}
                        height={innerH}
                        fill="transparent"
                      />
                      <rect
                        x={cx - barW / 2}
                        y={barY}
                        width={barW}
                        height={barH}
                        rx={5}
                        className={
                          isHovered
                            ? 'fill-emerald-600 dark:fill-emerald-400 transition-colors'
                            : 'fill-emerald-800/85 dark:fill-emerald-600/85 transition-colors'
                        }
                      />
                      <text
                        x={cx}
                        y={chartH - 16}
                        textAnchor="middle"
                        className="fill-stone-600 dark:fill-stone-400 text-[10px] font-mono"
                      >
                        {pt.label.length > 10 ? pt.label.slice(-8) : pt.label}
                      </text>
                    </g>
                  );
                })}

                {/* Profit Trend Polyline */}
                {salesSeries.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#d97706"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={salesSeries
                      .map((pt, idx) => {
                        const slotW = innerW / Math.max(1, salesSeries.length);
                        const cx = padL + slotW * idx + slotW / 2;
                        const cy =
                          padT +
                          innerH -
                          (Math.max(0, pt.profit) / maxChartRev) * innerH;
                        return `${cx},${cy}`;
                      })
                      .join(' ')}
                  />
                )}

                {/* Profit Nodes */}
                {salesSeries.map((pt, idx) => {
                  const slotW = innerW / Math.max(1, salesSeries.length);
                  const cx = padL + slotW * idx + slotW / 2;
                  const cy =
                    padT +
                    innerH -
                    (Math.max(0, pt.profit) / maxChartRev) * innerH;
                  return (
                    <circle
                      key={`dot-${pt.label}`}
                      cx={cx}
                      cy={cy}
                      r={hoveredSeriesIdx === idx ? 5 : 3.5}
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* 2-Column Split: Packaging Profitability & Customer Acquisition Rate */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Packaging Profitability Analysis (7 cols) */}
        <div className="xl:col-span-7 bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                میزان سوددهی بسته‌بندی‌ها و حالت‌های خرید
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                مقایسه سود خالص و درصد حاشیه سود بین کیسه‌های ثابت و خرید فله / پلکانی
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setProfitabilityView('orders')}
                className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                  profitabilityView === 'orders'
                    ? 'bg-emerald-800 text-white'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                بر اساس فروش واقعی ({orderPackagingStats.length.toLocaleString('fa-IR')})
              </button>
              <button
                type="button"
                onClick={() => setProfitabilityView('catalog')}
                className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                  profitabilityView === 'catalog'
                    ? 'bg-emerald-800 text-white'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                ماتریس کل بسته‌بندی کاتالوگ ({catalogPackagingStats.length.toLocaleString('fa-IR')})
              </button>
            </div>
          </div>

          {profitabilityView === 'orders' ? (
            orderPackagingStats.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center rounded-xl bg-stone-50 dark:bg-stone-950/50 border border-dashed border-stone-200 dark:border-stone-800 space-y-2">
                <div className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  در این بازه هنوز سفارشی برای تفکیک بسته‌بندی‌ها ثبت نشده است.
                </div>
                <button
                  type="button"
                  onClick={() => setProfitabilityView('catalog')}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-800 text-white text-xs font-bold"
                >
                  مشاهده سوددهی پیش‌بینی‌شده بسته‌بندی‌های کاتالوگ
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Visual Horizontal Profit Bar Chart */}
                <div className="space-y-2.5">
                  {orderPackagingStats.slice(0, 7).map((row) => {
                    const widthPct = Math.max(
                      4,
                      Math.min(100, Math.round((Math.max(0, row.profit) / maxProfBar) * 100))
                    );
                    return (
                      <div key={row.key} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-stone-800 dark:text-stone-200 truncate">
                            {row.label}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {row.profit.toLocaleString('fa-IR')} ت ({row.marginPercent.toFixed(1)}٪)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              row.profit >= 0 ? 'bg-emerald-700 dark:bg-emerald-500' : 'bg-rose-600'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <div className="text-[10.5px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                          {row.modeLabel} · {row.unitsSold.toLocaleString('fa-IR')} واحد · {row.totalKg.toLocaleString('fa-IR')} kg · فروش {row.revenue.toLocaleString('fa-IR')} ت
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Compact Financial Ledger Table */}
                <div className="overflow-x-auto border border-stone-200 dark:border-stone-800 rounded-xl">
                  <table className="w-full text-[11px] text-right">
                    <thead className="bg-stone-50 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800">
                      <tr>
                        <th className="py-2.5 px-3 font-bold">بسته‌بندی / محصول</th>
                        <th className="py-2.5 px-2 font-bold text-center">وزن کل</th>
                        <th className="py-2.5 px-2 font-bold text-left">فروش</th>
                        <th className="py-2.5 px-2 font-bold text-left">سود خالص</th>
                        <th className="py-2.5 px-3 font-bold text-left">حاشیه</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800 font-mono tabular-nums">
                      {orderPackagingStats.map((row) => (
                        <tr key={`tbl-${row.key}`} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                          <td className="py-2 px-3 font-sans font-semibold text-stone-800 dark:text-stone-200 max-w-[210px] truncate">
                            {row.label}
                          </td>
                          <td className="py-2 px-2 text-center text-stone-600 dark:text-stone-400">
                            {row.totalKg.toLocaleString('fa-IR')} kg
                          </td>
                          <td className="py-2 px-2 text-left text-stone-700 dark:text-stone-300">
                            {row.revenue.toLocaleString('fa-IR')}
                          </td>
                          <td
                            className={`py-2 px-2 text-left font-bold ${
                              row.profit >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {row.profit.toLocaleString('fa-IR')}
                          </td>
                          <td className="py-2 px-3 text-left font-bold text-stone-800 dark:text-stone-200">
                            {row.marginPercent.toFixed(1)}٪
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : (
            <div className="overflow-x-auto border border-stone-200 dark:border-stone-800 rounded-xl">
              <table className="w-full text-[11px] text-right">
                <thead className="bg-stone-50 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">محصول و نوع بسته‌بندی</th>
                    <th className="py-2.5 px-2 font-bold text-left">فروش واحد</th>
                    <th className="py-2.5 px-2 font-bold text-left">هزینه تولید + بسته</th>
                    <th className="py-2.5 px-2 font-bold text-left">سود واحد</th>
                    <th className="py-2.5 px-3 font-bold text-left">حاشیه سود</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800 font-mono tabular-nums">
                  {catalogPackagingStats.map((r) => (
                    <tr key={r.key} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                      <td className="py-2 px-3 font-sans">
                        <div className="font-bold text-stone-800 dark:text-stone-200 truncate max-w-[200px]">
                          {r.productName}
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400">
                          {r.packageTitle} · {r.nominalKg.toLocaleString('fa-IR')} kg
                        </div>
                      </td>
                      <td className="py-2 px-2 text-left text-stone-800 dark:text-stone-200">
                        {r.sellPrice.toLocaleString('fa-IR')}
                      </td>
                      <td className="py-2 px-2 text-left text-stone-500 dark:text-stone-400">
                        {(r.prodCost + r.pkgCost).toLocaleString('fa-IR')}
                      </td>
                      <td
                        className={`py-2 px-2 text-left font-bold ${
                          r.netProfit >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {r.netProfit.toLocaleString('fa-IR')}
                      </td>
                      <td className="py-2 px-3 text-left font-bold">
                        {r.marginPercent.toFixed(1)}٪
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Customer Acquisition & Conversion Funnel (5 cols) */}
        <div className="xl:col-span-5 bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-5 flex flex-col">
          <div>
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              نرخ جذب مشتری، تبدیل و وفاداری خریداران
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              تفکیک ورودی ربات تلگرام، ثبت‌نام وب‌اپ، نرخ تبدیل به سفارش و مشتریان بازگشتی
            </p>
          </div>

          {/* Funnel Stage Bars */}
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span className="text-stone-700 dark:text-stone-300">کل جامعه مخاطب و مشتریان جذب‌شده</span>
                <span className="font-mono tabular-nums text-stone-900 dark:text-stone-100">
                  {customerAnalytics.totalAudience.toLocaleString('fa-IR')} نفر (۱۰۰٪)
                </span>
              </div>
              <div className="h-3 rounded-full bg-stone-800 dark:bg-stone-200 w-full" />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span className="text-sky-800 dark:text-sky-300">سهم جذب از ربات تلگرام و مینی‌اپ</span>
                <span className="font-mono tabular-nums text-sky-800 dark:text-sky-300">
                  {customerAnalytics.telegramUsersCount.toLocaleString('fa-IR')} نفر ({customerAnalytics.telegramSharePercent.toFixed(1)}٪)
                </span>
              </div>
              <div className="h-3 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-600"
                  style={{ width: `${Math.max(3, Math.min(100, customerAnalytics.telegramSharePercent))}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span className="text-emerald-800 dark:text-emerald-300">تبدیل به خریدار واقعی (حداقل ۱ سفارش)</span>
                <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                  {customerAnalytics.totalBuyers.toLocaleString('fa-IR')} خریدار ({customerAnalytics.conversionRatePercent.toFixed(1)}٪)
                </span>
              </div>
              <div className="h-3 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-700 dark:bg-emerald-500"
                  style={{ width: `${Math.max(3, Math.min(100, customerAnalytics.conversionRatePercent))}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between font-bold">
                <span className="text-amber-800 dark:text-amber-300">نرخ خرید مجدد و وفاداری (۲ سفارش و بیشتر)</span>
                <span className="font-mono tabular-nums text-amber-800 dark:text-amber-300">
                  {customerAnalytics.repeatBuyers.toLocaleString('fa-IR')} خریدار ({customerAnalytics.repeatRatePercent.toFixed(1)}٪)
                </span>
              </div>
              <div className="h-3 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-600"
                  style={{ width: `${Math.max(3, Math.min(100, customerAnalytics.repeatRatePercent))}%` }}
                />
              </div>
            </div>
          </div>

          <hr className="border-stone-200 dark:border-stone-800" />

          {/* Customer Farming Segment & Top Cities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-extrabold text-stone-800 dark:text-stone-200">
                سهم بازار بر اساس نوع کشت
              </div>
              {customerAnalytics.farmingBreakdown.length === 0 ? (
                <div className="text-[11px] text-stone-400">داده‌ای ثبت نشده است</div>
              ) : (
                <div className="space-y-1.5">
                  {customerAnalytics.farmingBreakdown.map((f) => (
                    <div key={f.type} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-600 dark:text-stone-300 truncate">{f.label}</span>
                      <span className="font-mono tabular-nums font-bold text-stone-800 dark:text-stone-200 shrink-0">
                        {f.count.toLocaleString('fa-IR')} ({f.percent.toFixed(0)}٪)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-extrabold text-stone-800 dark:text-stone-200">
                شهرهای برتر جذب سفارش
              </div>
              {customerAnalytics.topCities.length === 0 ? (
                <div className="text-[11px] text-stone-400">داده‌ای ثبت نشده است</div>
              ) : (
                <div className="space-y-1.5">
                  {customerAnalytics.topCities.map((c) => (
                    <div key={c.city} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-600 dark:text-stone-300 truncate">{c.city}</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {formatTomanShort(c.revenue)} ت
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Delivery Method Breakdown */}
          {customerAnalytics.topDeliveryMethods.length > 0 && (
            <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]">
              <div className="font-extrabold text-stone-800 dark:text-stone-200">
                توزیع انتخاب ناوگان حمل در سفارشات
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-stone-600 dark:text-stone-300 font-mono tabular-nums">
                {customerAnalytics.topDeliveryMethods.map((dm) => (
                  <span key={dm.method}>
                    <span className="font-sans">{dm.label}:</span>{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {dm.count.toLocaleString('fa-IR')}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section 4: Segregated Per-Product Workshop Costing Report */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100">
              بهای تمام‌شده تفکیک‌شده محصولات کارگاه (مبنای سرشکن ماهانه)
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              تفکیک مواد اولیه، بسته‌بندی، سهم حقوق {productionMatrix.activePersonnelCount.toLocaleString('fa-IR')} پرسنل و اجاره/قبوض کارگاه برای تک‌تک محصولات بر اساس ظرفیت کل {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} کیلو/ماه
            </p>
          </div>
          <div className="text-[11px] font-mono tabular-nums bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
            سربار کل ماهانه کارگاه: {productionMatrix.monthlyFixedOverheadTotal.toLocaleString('fa-IR')} تومان
          </div>
        </div>

        <div className="overflow-x-auto border border-stone-200 dark:border-stone-800 rounded-xl">
          <table className="w-full text-[11px] text-right">
            <thead className="bg-stone-50 dark:bg-stone-800/80 text-stone-700 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="py-2.5 px-3 font-bold">نام محصول کارگاه</th>
                <th className="py-2.5 px-2 font-bold text-center">سهم ظرفیت ماه</th>
                <th className="py-2.5 px-2 font-bold text-left">مواد اولیه</th>
                <th className="py-2.5 px-2 font-bold text-left">بسته‌بندی</th>
                <th className="py-2.5 px-2 font-bold text-left">سهم پرسنل</th>
                <th className="py-2.5 px-2 font-bold text-left">اجاره و قبوض</th>
                <th className="py-2.5 px-2 font-bold text-left">بهای تمام‌شده کل</th>
                <th className="py-2.5 px-2 font-bold text-left">نرخ کاتالوگ</th>
                <th className="py-2.5 px-3 font-bold text-left">سود واحد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800 font-mono tabular-nums">
              {productionMatrix.rows.map((row) => (
                <tr key={`cost-seg-${row.product.id}`} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                  <td className="py-2.5 px-3 font-sans">
                    <div className="font-bold text-stone-900 dark:text-stone-100 truncate max-w-[200px]">
                      {row.product.name}
                    </div>
                    <div className="text-[10px] text-stone-500">
                      {row.enabledForProduction
                        ? `${row.allocatedMonthlyCapacityKg.toLocaleString('fa-IR')} ${row.unitLabel}/ماه`
                        : 'خارج از خط تولید این ماه'}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-stone-700 dark:text-stone-300">
                    {row.capacitySharePercent.toLocaleString('fa-IR')}٪
                  </td>
                  <td className="py-2.5 px-2 text-left text-stone-700 dark:text-stone-300">
                    {row.rawMaterialsPerUnit.toLocaleString('fa-IR')}
                  </td>
                  <td className="py-2.5 px-2 text-left text-stone-700 dark:text-stone-300">
                    {row.packagingEnergyPerUnit.toLocaleString('fa-IR')}
                  </td>
                  <td className="py-2.5 px-2 text-left text-indigo-700 dark:text-indigo-300">
                    {row.laborPerUnit.toLocaleString('fa-IR')}
                  </td>
                  <td className="py-2.5 px-2 text-left text-purple-700 dark:text-purple-300">
                    {(row.facilityRentPerUnit + row.utilitiesPerUnit).toLocaleString('fa-IR')}
                  </td>
                  <td className="py-2.5 px-2 text-left font-extrabold text-stone-900 dark:text-stone-100">
                    {row.totalUnitCost.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="py-2.5 px-2 text-left text-emerald-800 dark:text-emerald-300 font-bold">
                    {row.catalogUnitPrice > 0
                      ? `${row.catalogUnitPrice.toLocaleString('fa-IR')} ت`
                      : `${row.suggestedSellingPrice.toLocaleString('fa-IR')}* ت`}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-left font-extrabold ${
                      row.unitProfit >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600'
                    }`}
                  >
                    {row.unitProfit.toLocaleString('fa-IR')} ت ({row.actualMarginPercent.toLocaleString('fa-IR')}٪)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
