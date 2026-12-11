import { StoreProduct } from '../types/storefront';
import {
  BatchConfig,
  CustomRawMaterial,
  PersonnelMember,
  ProductBatchRecord,
  ProductProductionDossier,
  ProductProductionProfile,
  ProductType,
} from '../types/vermicompost';
import {
  getCurrentPersianDate,
  PRODUCT_TYPES_INFO,
  STANDARD_PRODUCT_FORMULAS,
} from '../data/vermicompostData';

export function roundPriceToNearest100(amount: number): number {
  const clean = Math.max(0, Number(amount) || 0);
  if (clean <= 0) return 0;
  return Math.round(clean / 100) * 100;
}

export interface FormulaEngineeringDiagnostics {
  weightedMoisturePercent: number;
  estimatedCnRatio: number;
  cnStatus: 'optimal' | 'nitrogen_high' | 'carbon_high' | 'mineral_only';
  cnStatusLabel: string;
  moistureStatus: 'optimal' | 'too_dry' | 'too_wet';
  moistureStatusLabel: string;
  recommendations: string[];
  wholesaleTiers: Array<{
    qtyKg: number;
    label: string;
    discountPct: number;
    unitPriceToman: number;
    unitProfitToman: number;
    marginPct: number;
  }>;
}

function estimateMaterialCnRatio(mat: CustomRawMaterial): number {
  const n = `${mat.id} ${mat.name}`.toLowerCase();
  if (n.includes('ملاس') || n.includes('molass')) return 38;
  if (n.includes('کارتن') || n.includes('کلش') || n.includes('کاه') || n.includes('اره')) return 160;
  if (n.includes('قهوه') || n.includes('coffee')) return 21;
  if (n.includes('مرغی')) return 10;
  if (n.includes('گاوی') || n.includes('دامی') || n.includes('cow')) return 23;
  if (n.includes('کوکوپیت') || n.includes('پیت')) return 85;
  if (n.includes('زئولیت') || n.includes('کربنات') || n.includes('آهک') || mat.category === 'mineral') return 0;
  if (mat.category === 'carbon') return 75;
  if (mat.category === 'nitrogen') return 20;
  if (mat.category === 'starter') return 14;
  return 25;
}

export function computeFormulaEngineeringDiagnostics(params: {
  rawMaterials: CustomRawMaterial[];
  totalUnitCost: number;
  appliedSellingPrice: number;
  formulaType?: ProductType;
}): FormulaEngineeringDiagnostics {
  const active = (params.rawMaterials || []).filter((m) => m.enabled && Number(m.ratioPercent) > 0);
  const ratioSum = active.reduce((s, m) => s + Math.max(0, Number(m.ratioPercent) || 0), 0) || 100;

  let weightedMoisture = 0;
  let organicShare = 0;
  let weightedCnAccum = 0;

  for (const m of active) {
    const share = Math.max(0, Number(m.ratioPercent) || 0) / ratioSum;
    weightedMoisture += share * Math.max(0, Math.min(100, Number(m.moisturePercent) || 0));
    const cn = estimateMaterialCnRatio(m);
    if (cn > 0) {
      organicShare += share;
      weightedCnAccum += share * cn;
    }
  }

  const weightedMoisturePercent = Math.round(weightedMoisture * 10) / 10;
  const estimatedCnRatio =
    organicShare > 0.05 ? Math.round((weightedCnAccum / organicShare) * 10) / 10 : 0;

  let cnStatus: FormulaEngineeringDiagnostics['cnStatus'] = 'optimal';
  let cnStatusLabel = 'متعادل (بازه طلایی ۲۵ تا ۳۵)';
  if (organicShare <= 0.05) {
    cnStatus = 'mineral_only';
    cnStatusLabel = 'فرمولاسیون معدنی / غیرآلی';
  } else if (estimatedCnRatio < 22) {
    cnStatus = 'nitrogen_high';
    cnStatusLabel = `پُرازت / احتمال داغ‌شدن (${estimatedCnRatio.toLocaleString('fa-IR')}:۱)`;
  } else if (estimatedCnRatio > 38) {
    cnStatus = 'carbon_high';
    cnStatusLabel = `پُرکربن / تجزیه کند (${estimatedCnRatio.toLocaleString('fa-IR')}:۱)`;
  } else {
    cnStatus = 'optimal';
    cnStatusLabel = `ایده‌آل زیست‌فناوری (${estimatedCnRatio.toLocaleString('fa-IR')}:۱)`;
  }

  const isLiquid = params.formulaType === 'worm_tea';
  let moistureStatus: FormulaEngineeringDiagnostics['moistureStatus'] = 'optimal';
  let moistureStatusLabel = isLiquid
    ? 'محلول مایع هوادهی‌شده'
    : `مناسب بستر (${weightedMoisturePercent.toLocaleString('fa-IR')}٪)`;

  if (!isLiquid && organicShare > 0.15) {
    if (weightedMoisturePercent < 35) {
      moistureStatus = 'too_dry';
      moistureStatusLabel = `خشک (${weightedMoisturePercent.toLocaleString('fa-IR')}٪ — نیازمند مه‌پاشی تا ۶۵٪)`;
    } else if (weightedMoisturePercent > 75) {
      moistureStatus = 'too_wet';
      moistureStatusLabel = `رطوبت بالا (${weightedMoisturePercent.toLocaleString('fa-IR')}٪ — نیازمند زئولیت/کاه خشک)`;
    }
  }

  const recommendations: string[] = [];
  if (cnStatus === 'nitrogen_high') {
    recommendations.push('برای جلوگیری از بوی آمونیاک و افزایش دما، ۱۰٪ تا ۱۵٪ کلش/کارتن خردشده یا تفاله قهوه خشک به فرمول اضافه کنید.');
  } else if (cnStatus === 'carbon_high') {
    recommendations.push('برای تسریع فرآیند هضم و تکثیر کرم، سهم کود گاوی پوسیده یا ملاس نیشکر را ۵٪ افزایش دهید.');
  }
  if (moistureStatus === 'too_wet') {
    recommendations.push('افزودن ۵٪ تا ۸٪ زئولیت شکری رطوبت مازاد را جذب و تهویه پشته را تثبیت می‌کند.');
  } else if (moistureStatus === 'too_dry') {
    recommendations.push('هنگام اختلاط اولیه با آبیاری یکنواخت رطوبت توده را به محدوده ۶۰٪ تا ۷۰٪ برسانید.');
  }
  if (recommendations.length === 0) {
    recommendations.push('بالانس C:N و رطوبت فرمول در وضعیت استاندارد تولید کارگاهی قرار دارد.');
  }

  const tiersSpec = [
    { qtyKg: 100, label: 'بسته خرده‌فروشی (۱۰۰ واحد)', discountPct: 0 },
    { qtyKg: 500, label: 'نیم‌تن کارگاهی (۵۰۰ واحد)', discountPct: 4 },
    { qtyKg: 1000, label: 'فروش ۱ تن باغداری (۱۰۰۰ واحد)', discountPct: 8 },
    { qtyKg: 5000, label: 'سفارش ۵ تن عمده', discountPct: 12 },
    { qtyKg: 10000, label: 'سفارش ۱۰ تن به بالا', discountPct: 16 },
  ];

  const wholesaleTiers = tiersSpec.map((t) => {
    const rawUnit = params.appliedSellingPrice * (1 - t.discountPct / 100);
    const unitPriceToman = roundPriceToNearest100(rawUnit);
    const unitProfitToman = unitPriceToman - params.totalUnitCost;
    const marginPct =
      unitPriceToman > 0 ? Math.round((unitProfitToman / unitPriceToman) * 1000) / 10 : 0;
    return {
      ...t,
      unitPriceToman,
      unitProfitToman,
      marginPct,
    };
  });

  return {
    weightedMoisturePercent,
    estimatedCnRatio,
    cnStatus,
    cnStatusLabel,
    moistureStatus,
    moistureStatusLabel,
    recommendations,
    wholesaleTiers,
  };
}

export interface ProductSegregatedCostRow {
  product: StoreProduct;
  profile: ProductProductionProfile;
  dossier: ProductProductionDossier;
  enabledForProduction: boolean;
  unitLabel: string;
  batchCount: number;
  allocatedMonthlyCapacityKg: number;
  capacitySharePercent: number;
  totalCostSharePercent: number;
  rawMaterialsPerUnit: number;
  packagingEnergyPerUnit: number;
  laborPerUnit: number;
  facilityRentPerUnit: number;
  utilitiesPerUnit: number;
  totalOverheadPerUnit: number;
  totalUnitCost: number;
  monthlyLaborAllocated: number;
  monthlyFacilityAllocated: number;
  monthlyUtilitiesAllocated: number;
  monthlyOverheadAllocated: number;
  monthlyVariableCost: number;
  monthlyTotalProductionCost: number;
  targetMarginPercent: number;
  suggestedSellingPrice: number;
  catalogUnitPrice: number;
  unitProfit: number;
  actualMarginPercent: number;
  breakevenUnitsMonthly: number;
  monthlyProjectedRevenue: number;
  monthlyProjectedProfit: number;
}

export interface WorkshopProductionMatrixSummary {
  rows: ProductSegregatedCostRow[];
  rowsByProductId: Record<string, ProductSegregatedCostRow>;
  enabledCount: number;
  totalBatchCount: number;
  totalMonthlyCapacityKg: number;
  activePersonnelCount: number;
  monthlyLaborPayrollTotal: number;
  monthlyFacilityRent: number;
  monthlyUtilitiesAndMisc: number;
  monthlyFixedOverheadTotal: number;
  totalMonthlyVariableCost: number;
  totalMonthlyProductionCost: number;
  totalMonthlyProjectedRevenue: number;
  totalMonthlyProjectedProfit: number;
  blendedCostPerKg: number;
}

export function matchBatchProductTypeToStoreProductId(
  productType: ProductType,
  products: StoreProduct[]
): string | null {
  const active = (products || []).filter((p) => !p.isDeleted);
  if (productType === 'vermicompost') {
    return (
      active.find((p) => p.id === 'prod-vermicompost-grade-a' || p.category === 'vermicompost')?.id ||
      null
    );
  }
  if (productType === 'traditional_compost') {
    return (
      active.find((p) => p.id === 'prod-traditional-compost' || p.category === 'compost')?.id ||
      null
    );
  }
  if (productType === 'worm_tea') {
    return (
      active.find((p) => p.id === 'prod-worm-tea-liquid' || p.category === 'liquid')?.id ||
      null
    );
  }
  if (productType === 'spent_coffee_substrate') {
    return (
      active.find((p) => p.id === 'prod-coffee-substrate' || p.category === 'substrate')?.id ||
      null
    );
  }
  return null;
}

export function inferFormulaTypeForProduct(product: StoreProduct): ProductType {
  const id = (product.id || '').toLowerCase();
  if (product.category === 'liquid' || id.includes('tea') || id.includes('humic')) return 'worm_tea';
  if (product.category === 'compost' || id.includes('compost') && !id.includes('vermi')) return 'traditional_compost';
  if (product.category === 'substrate' || id.includes('coffee') || id.includes('substrate')) return 'spent_coffee_substrate';
  return 'vermicompost';
}

function getDefaultCatalogUnitPrice(product: StoreProduct): number {
  if (product.baseUnitPriceToman && product.baseUnitPriceToman > 0) {
    return Math.round(product.baseUnitPriceToman);
  }
  const activePkgs = (product.packagingOptions || []).filter(
    (p) => !p.isOutOfStock && p.nominalWeightKg > 0 && p.priceToman > 0
  );
  if (activePkgs.length > 0) {
    const sorted = [...activePkgs].sort((a, b) => a.nominalWeightKg - b.nominalWeightKg);
    const refPkg = sorted[0];
    return Math.round(refPkg.priceToman / refPkg.nominalWeightKg);
  }
  if (product.unitPricingConfig?.baseUnitRateToman && product.unitPricingConfig.baseUnitRateToman > 0) {
    return Math.round(product.unitPricingConfig.baseUnitRateToman);
  }
  return 0;
}

function buildInitialMaterialsForProduct(product: StoreProduct): CustomRawMaterial[] {
  const id = product.id;
  if (product.category === 'mineral' || id.includes('zeolit')) {
    return [
      {
        id: 'mat-zeolite-raw',
        name: 'کلوخه معدنی خام زئولیت کلینوپتیلولیت',
        category: 'mineral',
        enabled: true,
        ratioPercent: 94,
        pricePerUnit: 3800,
        unit: 'kg',
        moisturePercent: 4,
        roleDescription: 'ماده معدنی پایه پیش از سنگ‌شکنی و سرند شکری',
      },
      {
        id: 'mat-calcium-dust',
        name: 'مکمل کلسیمی و ضدکلوخه',
        category: 'additive',
        enabled: true,
        ratioPercent: 6,
        pricePerUnit: 3500,
        unit: 'kg',
        moisturePercent: 2,
        roleDescription: 'یکنواخت‌سازی دانه شکری و بسته‌بندی بدون رطوبت',
      },
    ];
  }
  if (product.category === 'starter' || id.includes('worm')) {
    return [
      {
        id: 'mat-worm-seed',
        name: 'پایه کرم مولد و کوکون ایزینیا',
        category: 'starter',
        enabled: true,
        ratioPercent: 35,
        pricePerUnit: 85000,
        unit: 'kg',
        moisturePercent: 72,
        roleDescription: 'جمعیت پایه مولد برای تکثیر در بستر پرورش',
      },
      {
        id: 'mat-cow-pre',
        name: 'پیش‌کمپوست خنک تغذیه کرم',
        category: 'nitrogen',
        enabled: true,
        ratioPercent: 55,
        pricePerUnit: 2200,
        unit: 'kg',
        moisturePercent: 60,
        roleDescription: 'خوراک اصلی تکثیر و وزن‌گیری زیست‌توده کرم',
      },
      {
        id: 'mat-calcium-bed',
        name: 'پودر کربنات و بافر بستر',
        category: 'mineral',
        enabled: true,
        ratioPercent: 10,
        pricePerUnit: 3800,
        unit: 'kg',
        moisturePercent: 2,
        roleDescription: 'حفظ pH خنثی و تقویت تشکیل کوکون',
      },
    ];
  }
  const fType = inferFormulaTypeForProduct(product);
  const std = STANDARD_PRODUCT_FORMULAS[fType] || STANDARD_PRODUCT_FORMULAS.vermicompost;
  return std.map((m) => ({ ...m }));
}

export function computeDossierRawMaterialsPerUnit(
  rawMaterials: CustomRawMaterial[],
  conversionFactor: number
): number {
  const active = (rawMaterials || []).filter((m) => m.enabled && Number(m.ratioPercent) > 0);
  if (active.length === 0) return 0;
  const ratioSum = active.reduce((s, m) => s + Math.max(0, Number(m.ratioPercent) || 0), 0) || 100;
  const cf = Math.max(0.05, Number(conversionFactor) || 1);
  const costPerUnit = active.reduce((sum, m) => {
    const share = (Math.max(0, Number(m.ratioPercent) || 0) / ratioSum);
    return sum + share * cf * Math.max(0, Number(m.pricePerUnit) || 0);
  }, 0);
  return Math.round(costPerUnit);
}

export function buildDefaultProductProductionProfile(product: StoreProduct): ProductProductionProfile {
  const unitPrice = getDefaultCatalogUnitPrice(product);
  const id = product.id;

  if (id.includes('vermi') && product.category === 'vermicompost') {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 8000,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.38) : 5200,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.14) : 1850,
      targetMarginPercent: 35,
      batchNotes: 'فرآوری زیست‌فناوری با بستر ایزینیا فتیدا و سرند سه‌مرحله‌ای',
    };
  }
  if (product.category === 'liquid' || id.includes('tea') || id.includes('humic')) {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 2500,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.30) : 14500,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.22) : 9500,
      targetMarginPercent: 40,
      batchNotes: 'عصاره‌گیری هوادهی ۲۴ ساعته، فیلتراسیون میکرونی و گالن‌گیری',
    };
  }
  if (product.category === 'mineral' || id.includes('zeolit') || id.includes('bentonite')) {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 5000,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.48) : 4800,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.15) : 1500,
      targetMarginPercent: 30,
      batchNotes: 'معدنی فرآوری‌شده، میکرونیزه‌سازی و غنی‌سازی کاتیونی',
    };
  }
  if (product.category === 'starter' || id.includes('worm')) {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 600,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.34) : 45000,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.12) : 15000,
      targetMarginPercent: 40,
      batchNotes: 'پرورش توده زیست‌توده کرم زنده خالص با بستر رطوبتی زنده',
    };
  }
  if (product.category === 'substrate' || id.includes('coffee') || id.includes('cocopeat')) {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 3500,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.40) : 7800,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.16) : 2600,
      targetMarginPercent: 35,
      batchNotes: 'فرمولاسیون بالانس EC/pH، پاستوریزاسیون حرارتی و میکس دقیق',
    };
  }
  if (product.category === 'compost') {
    return {
      productId: id,
      enabledForProduction: !product.isDisabled,
      allocatedMonthlyCapacityKg: 6000,
      rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.42) : 3400,
      packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.15) : 1400,
      targetMarginPercent: 30,
      batchNotes: 'کمپوست ترموفیل هوادهی‌شده و پوساندن کنترل‌شده بستر',
    };
  }

  return {
    productId: id,
    enabledForProduction: !product.isDisabled,
    allocatedMonthlyCapacityKg: 2000,
    rawMaterialsCostPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.40) : 5000,
    packagingAndEnergyPerUnit: unitPrice > 0 ? Math.round(unitPrice * 0.15) : 1800,
    targetMarginPercent: 35,
  };
}

export function buildDefaultProductDossier(
  product: StoreProduct,
  legacyProfile?: ProductProductionProfile,
  periodLabel = 'دوره جاری'
): ProductProductionDossier {
  const prof = legacyProfile || buildDefaultProductProductionProfile(product);
  const fType = inferFormulaTypeForProduct(product);
  const fInfo = PRODUCT_TYPES_INFO[fType] || PRODUCT_TYPES_INFO.vermicompost;
  const isMineral = product.category === 'mineral' || product.id.includes('zeolit');
  const isStarter = product.category === 'starter' || product.id.includes('worm');
  const conversionFactor = isMineral ? 1.05 : isStarter ? 1.15 : fInfo.conversionFactor;
  const shrinkagePercent = isMineral ? 5 : isStarter ? 13 : fInfo.shrinkagePercent;

  const rawMaterials = buildInitialMaterialsForProduct(product);
  const packTotal = Math.max(0, Math.round(prof.packagingAndEnergyPerUnit || 1800));
  const costPackagingPerUnit = Math.round(packTotal * 0.55);
  const costProcessingEnergyPerUnit = packTotal - costPackagingPerUnit;
  const catalogPrice = getDefaultCatalogUnitPrice(product);
  const shortPrefix = product.id.replace(/^prod-/, '').slice(0, 6).toUpperCase() || 'PRD';
  const defaultQty = Math.max(100, Math.round(prof.allocatedMonthlyCapacityKg || 2000));

  const batches: ProductBatchRecord[] =
    defaultQty >= 3000
      ? [
          {
            id: `batch-${product.id}-1`,
            batchCode: `${shortPrefix}-B01`,
            periodLabel,
            startDate: getCurrentPersianDate(),
            targetOutputKg: Math.round(defaultQty * 0.6),
            status: 'in_progress',
            notes: 'بچ اول دوره',
          },
          {
            id: `batch-${product.id}-2`,
            batchCode: `${shortPrefix}-B02`,
            periodLabel,
            startDate: getCurrentPersianDate(),
            targetOutputKg: defaultQty - Math.round(defaultQty * 0.6),
            status: 'planned',
            notes: 'بچ دوم دوره',
          },
        ]
      : [
          {
            id: `batch-${product.id}-1`,
            batchCode: `${shortPrefix}-B01`,
            periodLabel,
            startDate: getCurrentPersianDate(),
            targetOutputKg: defaultQty,
            status: 'in_progress',
            notes: 'بچ اصلی دوره',
          },
        ];

  return {
    productId: product.id,
    productName: product.name,
    fileName: `product-${product.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`,
    linkedFormulaType: fType,
    enabledForProduction: prof.enabledForProduction,
    conversionFactor,
    shrinkagePercent,
    rawMaterials,
    costPackagingPerUnit,
    costProcessingEnergyPerUnit,
    targetMarginPercent: prof.targetMarginPercent,
    sellingPricePerUnit: catalogPrice,
    isCustomSellingPrice: false,
    batches,
    updatedAt: new Date().toISOString(),
  };
}

export function resolveProductDossier(
  product: StoreProduct,
  savedDossiers?: Record<string, ProductProductionDossier>,
  savedProfiles?: Record<string, ProductProductionProfile>,
  periodLabel = 'دوره جاری'
): ProductProductionDossier {
  const legacyProfile = savedProfiles?.[product.id];
  const def = buildDefaultProductDossier(product, legacyProfile, periodLabel);
  const existing = savedDossiers?.[product.id];
  if (!existing) return def;

  const validBatches =
    Array.isArray(existing.batches) && existing.batches.length > 0
      ? existing.batches.map((b, idx) => ({
          id: b.id || `batch-${product.id}-${idx + 1}`,
          batchCode: String(b.batchCode || `${product.id.slice(0, 6)}-B0${idx + 1}`),
          periodLabel: String(b.periodLabel || periodLabel),
          startDate: String(b.startDate || getCurrentPersianDate()),
          targetOutputKg: Math.max(0, Number(b.targetOutputKg) || 0),
          status: (b.status === 'completed' || b.status === 'in_progress' || b.status === 'planned'
            ? b.status
            : 'planned') as ProductBatchRecord['status'],
          notes: b.notes || '',
        }))
      : def.batches;

  return {
    ...def,
    ...existing,
    productId: product.id,
    productName: product.name,
    fileName: existing.fileName || def.fileName,
    conversionFactor: Math.max(0.05, Number(existing.conversionFactor ?? def.conversionFactor) || def.conversionFactor),
    shrinkagePercent: Math.max(0, Math.min(90, Number(existing.shrinkagePercent ?? def.shrinkagePercent) || 0)),
    rawMaterials:
      Array.isArray(existing.rawMaterials) && existing.rawMaterials.length > 0
        ? existing.rawMaterials.map((m) => ({ ...m }))
        : def.rawMaterials,
    costPackagingPerUnit: Math.max(0, Number(existing.costPackagingPerUnit ?? def.costPackagingPerUnit) || 0),
    costProcessingEnergyPerUnit: Math.max(0, Number(existing.costProcessingEnergyPerUnit ?? def.costProcessingEnergyPerUnit) || 0),
    targetMarginPercent: Math.max(0, Math.min(300, Number(existing.targetMarginPercent ?? def.targetMarginPercent) || 0)),
    sellingPricePerUnit: Math.max(0, Number(existing.sellingPricePerUnit ?? def.sellingPricePerUnit) || 0),
    batches: validBatches,
  };
}

export function resolveProductProductionProfile(
  product: StoreProduct,
  savedProfiles?: Record<string, ProductProductionProfile>
): ProductProductionProfile {
  const def = buildDefaultProductProductionProfile(product);
  const existing = savedProfiles?.[product.id];
  if (!existing) return def;
  return {
    ...def,
    ...existing,
    productId: product.id,
    allocatedMonthlyCapacityKg: Math.max(0, Number(existing.allocatedMonthlyCapacityKg ?? def.allocatedMonthlyCapacityKg) || 0),
    rawMaterialsCostPerUnit: Math.max(0, Number(existing.rawMaterialsCostPerUnit ?? def.rawMaterialsCostPerUnit) || 0),
    packagingAndEnergyPerUnit: Math.max(0, Number(existing.packagingAndEnergyPerUnit ?? def.packagingAndEnergyPerUnit) || 0),
    targetMarginPercent: Math.max(0, Math.min(300, Number(existing.targetMarginPercent ?? def.targetMarginPercent) || 0)),
  };
}

export function computeWorkshopProductionMatrix(params: {
  products: StoreProduct[];
  config: BatchConfig;
  personnelList?: PersonnelMember[];
}): WorkshopProductionMatrixSummary {
  const visibleProducts = (params.products || []).filter((p) => !p.isDeleted);
  const personnel = params.personnelList ?? params.config.personnelList ?? [];
  const activePersonnel = personnel.filter((p) => p.isActive);
  const monthlyLaborPayrollTotal = activePersonnel.reduce(
    (sum, m) => sum + Math.max(0, Number(m.monthlySalary) || 0),
    0
  );
  const monthlyFacilityRent = Math.max(0, Number(params.config.monthlyFacilityRent) || 0);
  const monthlyUtilitiesAndMisc = Math.max(0, Number(params.config.monthlyUtilitiesAndMisc) || 0);
  const monthlyFixedOverheadTotal =
    monthlyLaborPayrollTotal + monthlyFacilityRent + monthlyUtilitiesAndMisc;

  const periodLabel = params.config.activePeriodLabel || 'دوره جاری';

  const entries = visibleProducts.map((product) => {
    const dossier = resolveProductDossier(
      product,
      params.config.productDossiers,
      params.config.productCostProfiles,
      periodLabel
    );
    const hasCustomDossier = Boolean(params.config.productDossiers?.[product.id]);
    const legacyProfile = resolveProductProductionProfile(product, params.config.productCostProfiles);

    const periodBatchVolume = dossier.batches.reduce(
      (s, b) => s + Math.max(0, Number(b.targetOutputKg) || 0),
      0
    );

    const effectiveCap = hasCustomDossier
      ? periodBatchVolume
      : params.config.productCostProfiles?.[product.id]
        ? legacyProfile.allocatedMonthlyCapacityKg
        : periodBatchVolume;

    const rawPerUnit = hasCustomDossier
      ? computeDossierRawMaterialsPerUnit(dossier.rawMaterials, dossier.conversionFactor)
      : params.config.productCostProfiles?.[product.id]
        ? Math.round(legacyProfile.rawMaterialsCostPerUnit)
        : computeDossierRawMaterialsPerUnit(dossier.rawMaterials, dossier.conversionFactor);

    const packEnergyPerUnit = hasCustomDossier
      ? Math.round(dossier.costPackagingPerUnit + dossier.costProcessingEnergyPerUnit)
      : params.config.productCostProfiles?.[product.id]
        ? Math.round(legacyProfile.packagingAndEnergyPerUnit)
        : Math.round(dossier.costPackagingPerUnit + dossier.costProcessingEnergyPerUnit);

    const enabled = hasCustomDossier ? dossier.enabledForProduction : legacyProfile.enabledForProduction;
    const targetMargin = hasCustomDossier ? dossier.targetMarginPercent : legacyProfile.targetMarginPercent;

    const profile: ProductProductionProfile = {
      productId: product.id,
      enabledForProduction: enabled,
      allocatedMonthlyCapacityKg: effectiveCap,
      rawMaterialsCostPerUnit: rawPerUnit,
      packagingAndEnergyPerUnit: packEnergyPerUnit,
      targetMarginPercent: targetMargin,
    };

    return { product, dossier, profile };
  });

  const enabledRows = entries.filter(
    (entry) => entry.profile.enabledForProduction && entry.profile.allocatedMonthlyCapacityKg > 0
  );
  const totalMonthlyCapacityKg = enabledRows.reduce(
    (sum, entry) => sum + entry.profile.allocatedMonthlyCapacityKg,
    0
  );
  const totalBatchCount = entries.reduce(
    (sum, entry) => sum + (entry.profile.enabledForProduction ? entry.dossier.batches.length : 0),
    0
  );

  // Workshop fixed costs divided across total period production of ALL products' batches
  const laborRatePerKg =
    totalMonthlyCapacityKg > 0 ? monthlyLaborPayrollTotal / totalMonthlyCapacityKg : 0;
  const rentRatePerKg =
    totalMonthlyCapacityKg > 0 ? monthlyFacilityRent / totalMonthlyCapacityKg : 0;
  const utilitiesRatePerKg =
    totalMonthlyCapacityKg > 0 ? monthlyUtilitiesAndMisc / totalMonthlyCapacityKg : 0;

  const prelimRows: ProductSegregatedCostRow[] = entries.map(({ product, profile, dossier }) => {
    const isActiveInCapacity =
      profile.enabledForProduction && profile.allocatedMonthlyCapacityKg > 0;
    const cap = isActiveInCapacity ? profile.allocatedMonthlyCapacityKg : 0;
    const shareExact = totalMonthlyCapacityKg > 0 && cap > 0 ? cap / totalMonthlyCapacityKg : 0;
    const capacitySharePercent = Math.round(shareExact * 1000) / 10;

    const laborPerUnit = isActiveInCapacity ? Math.round(laborRatePerKg) : 0;
    const facilityRentPerUnit = isActiveInCapacity ? Math.round(rentRatePerKg) : 0;
    const utilitiesPerUnit = isActiveInCapacity ? Math.round(utilitiesRatePerKg) : 0;
    const totalOverheadPerUnit = laborPerUnit + facilityRentPerUnit + utilitiesPerUnit;

    const rawMaterialsPerUnit = Math.round(profile.rawMaterialsCostPerUnit);
    const packagingEnergyPerUnit = Math.round(profile.packagingAndEnergyPerUnit);
    const totalUnitCost = rawMaterialsPerUnit + packagingEnergyPerUnit + totalOverheadPerUnit;

    const suggestedSellingPrice = roundPriceToNearest100(
      totalUnitCost * (1 + profile.targetMarginPercent / 100)
    );
    const catalogUnitPrice = getDefaultCatalogUnitPrice(product);
    const effectiveSalePrice =
      dossier.isCustomSellingPrice && dossier.sellingPricePerUnit > 0
        ? dossier.sellingPricePerUnit
        : catalogUnitPrice > 0
          ? catalogUnitPrice
          : suggestedSellingPrice;
    const unitProfit = effectiveSalePrice - totalUnitCost;
    const actualMarginPercent =
      totalUnitCost > 0 && effectiveSalePrice > 0
        ? Math.round(((effectiveSalePrice - totalUnitCost) / totalUnitCost) * 1000) / 10
        : profile.targetMarginPercent;

    const monthlyLaborAllocated = Math.round(monthlyLaborPayrollTotal * shareExact);
    const monthlyFacilityAllocated = Math.round(monthlyFacilityRent * shareExact);
    const monthlyUtilitiesAllocated = Math.round(monthlyUtilitiesAndMisc * shareExact);
    const monthlyOverheadAllocated =
      monthlyLaborAllocated + monthlyFacilityAllocated + monthlyUtilitiesAllocated;

    const monthlyVariableCost = Math.round(
      (rawMaterialsPerUnit + packagingEnergyPerUnit) * cap
    );
    const monthlyTotalProductionCost = monthlyVariableCost + monthlyOverheadAllocated;
    const monthlyProjectedRevenue = Math.round(effectiveSalePrice * cap);
    const monthlyProjectedProfit = monthlyProjectedRevenue - monthlyTotalProductionCost;

    const contributionPerUnit = effectiveSalePrice - (rawMaterialsPerUnit + packagingEnergyPerUnit);
    const breakevenUnitsMonthly =
      isActiveInCapacity && contributionPerUnit > 0
        ? Math.ceil(monthlyOverheadAllocated / contributionPerUnit)
        : 0;

    return {
      product,
      profile,
      dossier,
      enabledForProduction: isActiveInCapacity,
      unitLabel: product.baseUnitLabel || (product.category === 'liquid' ? 'لیتر' : 'کیلوگرم'),
      batchCount: dossier.batches.length,
      allocatedMonthlyCapacityKg: cap,
      capacitySharePercent,
      totalCostSharePercent: 0,
      rawMaterialsPerUnit,
      packagingEnergyPerUnit,
      laborPerUnit,
      facilityRentPerUnit,
      utilitiesPerUnit,
      totalOverheadPerUnit,
      totalUnitCost,
      monthlyLaborAllocated,
      monthlyFacilityAllocated,
      monthlyUtilitiesAllocated,
      monthlyOverheadAllocated,
      monthlyVariableCost,
      monthlyTotalProductionCost,
      targetMarginPercent: profile.targetMarginPercent,
      suggestedSellingPrice,
      catalogUnitPrice,
      unitProfit,
      actualMarginPercent,
      breakevenUnitsMonthly,
      monthlyProjectedRevenue,
      monthlyProjectedProfit,
    };
  });

  const totalMonthlyVariableCost = prelimRows.reduce((sum, r) => sum + r.monthlyVariableCost, 0);
  const totalMonthlyProductionCost =
    totalMonthlyVariableCost + (totalMonthlyCapacityKg > 0 ? monthlyFixedOverheadTotal : 0);

  const rows: ProductSegregatedCostRow[] = prelimRows.map((row) => ({
    ...row,
    totalCostSharePercent:
      totalMonthlyProductionCost > 0 && row.enabledForProduction
        ? Math.round((row.monthlyTotalProductionCost / totalMonthlyProductionCost) * 1000) / 10
        : 0,
  }));

  const rowsByProductId: Record<string, ProductSegregatedCostRow> = {};
  for (const r of rows) {
    rowsByProductId[r.product.id] = r;
  }

  const totalMonthlyProjectedRevenue = rows.reduce(
    (sum, r) => sum + (r.enabledForProduction ? r.monthlyProjectedRevenue : 0),
    0
  );
  const totalMonthlyProjectedProfit = totalMonthlyProjectedRevenue - totalMonthlyProductionCost;
  const blendedCostPerKg =
    totalMonthlyCapacityKg > 0 ? Math.round(totalMonthlyProductionCost / totalMonthlyCapacityKg) : 0;

  return {
    rows,
    rowsByProductId,
    enabledCount: enabledRows.length,
    totalBatchCount,
    totalMonthlyCapacityKg,
    activePersonnelCount: activePersonnel.length,
    monthlyLaborPayrollTotal,
    monthlyFacilityRent,
    monthlyUtilitiesAndMisc,
    monthlyFixedOverheadTotal,
    totalMonthlyVariableCost,
    totalMonthlyProductionCost,
    totalMonthlyProjectedRevenue,
    totalMonthlyProjectedProfit,
    blendedCostPerKg,
  };
}
