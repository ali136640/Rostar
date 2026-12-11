import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  BatchConfig,
  FormulationResult,
  ProductBatchRecord,
  ProductProductionDossier,
  ProductType,
  CustomRawMaterial,
} from '../types/vermicompost';
import { StoreProduct } from '../types/storefront';
import { getStoreProducts } from '../data/storefrontProducts';
import {
  buildDefaultProductDossier,
  buildDefaultProductProductionProfile,
  computeDossierRawMaterialsPerUnit,
  computeFormulaEngineeringDiagnostics,
  computeWorkshopProductionMatrix,
  inferFormulaTypeForProduct,
  resolveProductDossier,
} from '../utils/productionCosting';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import {
  calculateFormulation,
  getCurrentPersianDate,
  PRODUCT_TYPES_INFO,
  STANDARD_PRODUCT_FORMULAS,
} from '../data/vermicompostData';
import {
  Layers,
  Calendar,
  Sparkles,
  ArrowRight,
  TrendingUp,
  RotateCcw,
  Users,
  Building2,
  Plus,
  Trash2,
  Check,
  Package,
  CheckCircle2,
  Save,
  AlertCircle,
  Loader2,
  Beaker,
  Scale,
  FileJson,
  Download,
} from 'lucide-react';

export interface ProductionConfirmSyncOptions {
  syncToStorefront?: boolean;
  syncPrices?: boolean;
  addProducedStock?: boolean;
  createNewStorefrontProduct?: boolean;
  customProductName?: string;
}

interface BatchCalculatorProps {
  config: BatchConfig;
  setConfig: React.Dispatch<React.SetStateAction<BatchConfig>>;
  formulation: FormulationResult;
  products?: StoreProduct[];
  onConfirmSaveFormula?: (
    finalConfig: BatchConfig,
    options?: ProductionConfirmSyncOptions
  ) => Promise<{ ok: boolean; error?: string; syncedCount?: number; createdProductName?: string }>;
  onNavigateToMasoud: () => void;
  onNavigateToMohammad: () => void;
  onOpenPersonnelModal: () => void;
}

function normalizeMaterialsTo100(materials: CustomRawMaterial[]): CustomRawMaterial[] {
  const cloned = materials.map((m) => ({ ...m }));
  const active = cloned.filter((m) => m.enabled);
  if (active.length === 0) return cloned;

  const totalRatio = active.reduce((acc, m) => acc + Math.max(0, Number(m.ratioPercent) || 0), 0);
  if (totalRatio <= 0) {
    const evenShare = Math.round((100 / active.length) * 100) / 100;
    let running = 0;
    active.forEach((m, idx) => {
      const val =
        idx === active.length - 1
          ? Math.max(0, Math.round((100 - running) * 100) / 100)
          : evenShare;
      running += val;
      m.ratioPercent = val;
    });
    return cloned;
  }

  let runningTotal = 0;
  active.forEach((m, idx) => {
    if (idx === active.length - 1) {
      m.ratioPercent = Math.max(0, Math.round((100 - runningTotal) * 100) / 100);
    } else {
      const val = Math.max(0, Math.round(((m.ratioPercent / totalRatio) * 100) * 100) / 100);
      runningTotal += val;
      m.ratioPercent = val;
    }
  });
  return cloned;
}

function mapStoreCategoryToMaterialCategory(
  cat: StoreProduct['category']
): CustomRawMaterial['category'] {
  if (cat === 'mineral') return 'mineral';
  if (cat === 'liquid' || cat === 'starter') return 'starter';
  if (cat === 'substrate') return 'carbon';
  if (cat === 'compost' || cat === 'vermicompost') return 'nitrogen';
  return 'additive';
}

function getDefaultMoistureForStoreCategory(cat: StoreProduct['category']): number {
  if (cat === 'liquid') return 95;
  if (cat === 'mineral') return 4;
  if (cat === 'starter') return 72;
  if (cat === 'substrate') return 45;
  if (cat === 'compost') return 38;
  return 32;
}

export const BatchCalculator: React.FC<BatchCalculatorProps> = ({
  config,
  setConfig,
  formulation: _committedFormulation,
  products,
  onConfirmSaveFormula,
  onNavigateToMasoud,
  onNavigateToMohammad,
  onOpenPersonnelModal,
}) => {
  const quickPresets = [500, 1000, 2500, 5000, 10000];
  const [calculatorSectionMode, setCalculatorSectionMode] = useState<'all' | 'matrix' | 'batch'>('all');

  // Local draft editing state so edits NEVER revert on background polling and ONLY sync to Telegram DB after explicit confirmation
  const [draftConfig, setDraftConfig] = useState<BatchConfig>(() => config);
  const [hasPendingChanges, setHasPendingChanges] = useState<boolean>(false);
  const hasPendingRef = useRef<boolean>(false);
  hasPendingRef.current = hasPendingChanges;

  const [isSavingFinal, setIsSavingFinal] = useState<boolean>(false);
  const [syncToStorefront, setSyncToStorefront] = useState<boolean>(true);
  const [syncPricesToStorefront, setSyncPricesToStorefront] = useState<boolean>(true);
  const [addBatchStockToStorefront, setAddBatchStockToStorefront] = useState<boolean>(false);
  const [newCatalogProductName, setNewCatalogProductName] = useState<string>('');
  const [isCreatingCatalogProduct, setIsCreatingCatalogProduct] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Smooth string input map so users can freely edit/clear/type numbers without cursor jumps
  const [strInputs, setStrInputs] = useState<Record<string, string>>({});

  // Sync incoming external config (e.g., initial load, Personnel modal update, or cloud restore when no unsaved draft exists)
  useEffect(() => {
    if (!hasPendingRef.current) {
      setDraftConfig(config);
    } else {
      setDraftConfig((prev) => ({
        ...prev,
        personnelList: config.personnelList,
        laborLawConfig: config.laborLawConfig,
        payrollPeriod: config.payrollPeriod,
      }));
    }
  }, [config]);

  const effectiveProducts = useMemo(
    () => (products && products.length > 0 ? products : getStoreProducts()).filter((p) => !p.isDeleted),
    [products]
  );

  // Selected product dossier & active batch ID
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => config.activeDossierProductId || effectiveProducts[0]?.id || ''
  );
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');

  const resolvedSelectedProduct = useMemo(
    () =>
      effectiveProducts.find((p) => p.id === selectedProductId) || effectiveProducts[0] || null,
    [effectiveProducts, selectedProductId]
  );

  const ensureDossiersMap = (
    cfg: BatchConfig
  ): Record<string, ProductProductionDossier> => {
    const map: Record<string, ProductProductionDossier> = {};
    const periodLbl = cfg.activePeriodLabel || 'دوره جاری';
    for (const p of effectiveProducts) {
      map[p.id] = resolveProductDossier(p, cfg.productDossiers, cfg.productCostProfiles, periodLbl);
    }
    return map;
  };

  // Live Multi-Product Matrix (Overhead pooled across ALL enabled products' period batches)
  const productionMatrix = useMemo(
    () =>
      computeWorkshopProductionMatrix({
        products: effectiveProducts,
        config: draftConfig,
        personnelList: draftConfig.personnelList,
      }),
    [effectiveProducts, draftConfig]
  );

  const selectedMatrixRow = useMemo(() => {
    if (!resolvedSelectedProduct) return productionMatrix.rows[0] || null;
    return productionMatrix.rowsByProductId[resolvedSelectedProduct.id] || productionMatrix.rows[0] || null;
  }, [resolvedSelectedProduct, productionMatrix]);

  const selectedDossier = useMemo(() => {
    if (selectedMatrixRow) return selectedMatrixRow.dossier;
    if (resolvedSelectedProduct) {
      return resolveProductDossier(
        resolvedSelectedProduct,
        draftConfig.productDossiers,
        draftConfig.productCostProfiles,
        draftConfig.activePeriodLabel || 'دوره جاری'
      );
    }
    return null;
  }, [selectedMatrixRow, resolvedSelectedProduct, draftConfig]);

  const selectedBatch: ProductBatchRecord | null = useMemo(() => {
    if (!selectedDossier || selectedDossier.batches.length === 0) return null;
    return (
      selectedDossier.batches.find((b) => b.id === selectedBatchId) ||
      selectedDossier.batches[0]
    );
  }, [selectedDossier, selectedBatchId]);

  useEffect(() => {
    if (selectedBatch && selectedBatch.id !== selectedBatchId) {
      setSelectedBatchId(selectedBatch.id);
    }
  }, [selectedBatch, selectedBatchId]);

  // Build effective BatchConfig view for the currently selected product dossier & selected batch
  // so `calculateFormulation` computes exact scientific/cost values for THAT product & batch
  const activeDossierConfigView = useMemo<BatchConfig>(() => {
    if (!selectedDossier) return draftConfig;
    const totalPeriodQty = selectedDossier.batches.reduce(
      (sum, b) => sum + Math.max(0, Number(b.targetOutputKg) || 0),
      0
    );
    const activeBatchQty =
      selectedBatch?.targetOutputKg ??
      (totalPeriodQty > 0 ? totalPeriodQty : draftConfig.targetOutputKg);

    return {
      ...draftConfig,
      productType: selectedDossier.linkedFormulaType || draftConfig.productType,
      conversionFactorOverride: selectedDossier.conversionFactor,
      targetOutputKg: Math.max(1, activeBatchQty || 1),
      batchCode: selectedBatch?.batchCode || draftConfig.batchCode,
      startDate: selectedBatch?.startDate || draftConfig.startDate,
      rawMaterials: selectedDossier.rawMaterials,
      costPackagingPerKg: selectedDossier.costPackagingPerUnit,
      costLaborEnergyPerKg: selectedDossier.costProcessingEnergyPerUnit,
      targetProfitMarginPercent: selectedDossier.targetMarginPercent,
      sellingPricePerKg: selectedDossier.sellingPricePerUnit,
      isCustomSellingPrice: selectedDossier.isCustomSellingPrice,
    };
  }, [draftConfig, selectedDossier, selectedBatch]);

  // Live Batch Formulation dynamically anchored to the sum of ALL active products' period batches
  const rawFormulation = useMemo(
    () =>
      calculateFormulation(
        activeDossierConfigView,
        productionMatrix.totalMonthlyCapacityKg > 0
          ? productionMatrix.totalMonthlyCapacityKg
          : draftConfig.monthlyProductionCapacityKg
      ),
    [activeDossierConfigView, productionMatrix.totalMonthlyCapacityKg, draftConfig.monthlyProductionCapacityKg]
  );

  // Unified unit cost & suggested price guaranteed 100% identical across Matrix, KPI cards, breakdown table & Analytics
  const unifiedUnitCost = selectedMatrixRow
    ? selectedMatrixRow.totalUnitCost
    : rawFormulation.costPerKgFinished;
  const unifiedSuggestedSellingPrice = selectedMatrixRow
    ? selectedMatrixRow.suggestedSellingPrice
    : rawFormulation.suggestedSellingPricePerKg;
  const unifiedPackAndEnergyPerUnit = selectedMatrixRow
    ? selectedMatrixRow.packagingEnergyPerUnit
    : (selectedDossier?.costPackagingPerUnit || 0) + (selectedDossier?.costProcessingEnergyPerUnit || 0);
  const unifiedAppliedSellingPrice =
    selectedDossier?.isCustomSellingPrice && selectedDossier.sellingPricePerUnit > 0
      ? Math.round(selectedDossier.sellingPricePerUnit)
      : unifiedSuggestedSellingPrice;

  const formulation = useMemo<FormulationResult>(() => {
    const qty = rawFormulation.targetOutputKg;
    const laborPerUnit = selectedMatrixRow
      ? selectedMatrixRow.laborPerUnit
      : rawFormulation.laborCostPerKgFinished;
    const rentPerUnit = selectedMatrixRow
      ? selectedMatrixRow.facilityRentPerUnit
      : rawFormulation.rentCostPerKgFinished;
    const utilitiesPerUnit = selectedMatrixRow
      ? selectedMatrixRow.utilitiesPerUnit
      : rawFormulation.utilitiesCostPerKgFinished;
    const overheadPerUnit = selectedMatrixRow
      ? selectedMatrixRow.totalOverheadPerUnit
      : rawFormulation.totalOverheadPerKgFinished;
    const rawPerUnit = selectedMatrixRow
      ? selectedMatrixRow.rawMaterialsPerUnit
      : rawFormulation.rawFeedCostPerKgFinished;
    const totalBatchCost = unifiedUnitCost * qty;
    const projectedRevenue = unifiedAppliedSellingPrice * qty;
    const projectedGrossProfit = projectedRevenue - totalBatchCost;
    const suggestedRevenue = unifiedSuggestedSellingPrice * qty;
    const suggestedGrossProfit = suggestedRevenue - totalBatchCost;
    const profitMarginPercent =
      projectedRevenue > 0
        ? Math.round((projectedGrossProfit / projectedRevenue) * 1000) / 10
        : 0;

    return {
      ...rawFormulation,
      conversionFactor: selectedDossier?.conversionFactor || rawFormulation.conversionFactor,
      rawFeedCostPerKgFinished: rawPerUnit,
      laborCostPerKgFinished: laborPerUnit,
      rentCostPerKgFinished: rentPerUnit,
      utilitiesCostPerKgFinished: utilitiesPerUnit,
      totalOverheadPerKgFinished: overheadPerUnit,
      totalBatchLaborCost: laborPerUnit * qty,
      totalBatchRentCost: rentPerUnit * qty,
      totalBatchUtilitiesCost: utilitiesPerUnit * qty,
      totalBatchOverheadCost: overheadPerUnit * qty,
      costPerKgFinished: unifiedUnitCost,
      totalBatchProductionCost: totalBatchCost,
      suggestedSellingPricePerKg: unifiedSuggestedSellingPrice,
      suggestedRevenue,
      suggestedGrossProfit,
      projectedRevenue,
      projectedGrossProfit,
      profitMarginPercent,
      breakEvenSellingPrice: unifiedUnitCost,
    };
  }, [
    rawFormulation,
    selectedMatrixRow,
    selectedDossier?.conversionFactor,
    unifiedUnitCost,
    unifiedSuggestedSellingPrice,
    unifiedAppliedSellingPrice,
  ]);

  const engineeringDiagnostics = useMemo(
    () =>
      computeFormulaEngineeringDiagnostics({
        rawMaterials: selectedDossier?.rawMaterials || draftConfig.rawMaterials || [],
        totalUnitCost: unifiedUnitCost,
        appliedSellingPrice: unifiedAppliedSellingPrice,
        formulaType: selectedDossier?.linkedFormulaType || draftConfig.productType,
      }),
    [
      selectedDossier?.rawMaterials,
      selectedDossier?.linkedFormulaType,
      draftConfig.rawMaterials,
      draftConfig.productType,
      unifiedUnitCost,
      unifiedAppliedSellingPrice,
    ]
  );

  const updateDraft = (updater: (prev: BatchConfig) => BatchConfig) => {
    setDraftConfig((prev) => updater(prev));
    setHasPendingChanges(true);
    setSaveFeedback(null);
  };

  // Mutate a specific product dossier and keep legacy mirror fields synchronized
  const updateProductDossier = (
    productId: string,
    mutate: (dossier: ProductProductionDossier, prod: StoreProduct) => ProductProductionDossier
  ) => {
    const prod = effectiveProducts.find((p) => p.id === productId);
    if (!prod) return;

    updateDraft((prev) => {
      const map = ensureDossiersMap(prev);
      const currentDossier = map[productId] || buildDefaultProductDossier(prod);
      const nextDossier: ProductProductionDossier = {
        ...mutate(currentDossier, prod),
        updatedAt: new Date().toISOString(),
      };
      map[productId] = nextDossier;

      const totalBatchVol = nextDossier.batches.reduce(
        (s, b) => s + Math.max(0, Number(b.targetOutputKg) || 0),
        0
      );
      const rawPerUnit = computeDossierRawMaterialsPerUnit(
        nextDossier.rawMaterials,
        nextDossier.conversionFactor
      );
      const packEnergyPerUnit = Math.round(
        nextDossier.costPackagingPerUnit + nextDossier.costProcessingEnergyPerUnit
      );

      const nextProfiles = {
        ...(prev.productCostProfiles || {}),
        [productId]: {
          ...(prev.productCostProfiles?.[productId] || buildDefaultProductProductionProfile(prod)),
          enabledForProduction: nextDossier.enabledForProduction,
          allocatedMonthlyCapacityKg: totalBatchVol,
          rawMaterialsCostPerUnit: rawPerUnit,
          packagingAndEnergyPerUnit: packEnergyPerUnit,
          targetMarginPercent: nextDossier.targetMarginPercent,
        },
      };

      const isCurrentlyFocused = (resolvedSelectedProduct?.id || productId) === productId;
      const focusedBatch =
        nextDossier.batches.find((b) => b.id === selectedBatchId) || nextDossier.batches[0];

      return {
        ...prev,
        activeDossierProductId: isCurrentlyFocused ? productId : prev.activeDossierProductId,
        productDossiers: map,
        productCostProfiles: nextProfiles,
        ...(isCurrentlyFocused
          ? {
              productType: nextDossier.linkedFormulaType,
              rawMaterials: nextDossier.rawMaterials,
              targetOutputKg:
                focusedBatch && focusedBatch.targetOutputKg > 0
                  ? focusedBatch.targetOutputKg
                  : prev.targetOutputKg,
              batchCode: focusedBatch?.batchCode || prev.batchCode,
              startDate: focusedBatch?.startDate || prev.startDate,
              costPackagingPerKg: nextDossier.costPackagingPerUnit,
              costLaborEnergyPerKg: nextDossier.costProcessingEnergyPerUnit,
              targetProfitMarginPercent: nextDossier.targetMarginPercent,
              sellingPricePerKg: nextDossier.sellingPricePerUnit,
              isCustomSellingPrice: nextDossier.isCustomSellingPrice,
            }
          : {}),
      };
    });
  };

  const handleSelectProductDossier = (product: StoreProduct) => {
    setSelectedProductId(product.id);
    const map = ensureDossiersMap(draftConfig);
    const targetDossier = map[product.id];
    const firstBatch = targetDossier?.batches[0];
    setSelectedBatchId(firstBatch?.id || '');
    setStrInputs({});

    setDraftConfig((prev) => ({
      ...prev,
      activeDossierProductId: product.id,
      productDossiers: map,
      ...(targetDossier
        ? {
            productType: targetDossier.linkedFormulaType,
            rawMaterials: targetDossier.rawMaterials,
            targetOutputKg: firstBatch?.targetOutputKg || prev.targetOutputKg,
            batchCode: firstBatch?.batchCode || prev.batchCode,
            startDate: firstBatch?.startDate || prev.startDate,
            costPackagingPerKg: targetDossier.costPackagingPerUnit,
            costLaborEnergyPerKg: targetDossier.costProcessingEnergyPerUnit,
            targetProfitMarginPercent: targetDossier.targetMarginPercent,
            sellingPricePerKg: targetDossier.sellingPricePerUnit,
            isCustomSellingPrice: targetDossier.isCustomSellingPrice,
          }
        : {}),
    }));
  };

  const handleDownloadSingleProductFile = (productId: string) => {
    const row = productionMatrix.rowsByProductId[productId];
    if (!row) return;
    const payload = {
      ...row.dossier,
      workshopPeriodSummary: {
        activePeriodLabel: draftConfig.activePeriodLabel || 'دوره جاری',
        totalWorkshopPeriodVolume: productionMatrix.totalMonthlyCapacityKg,
        productSharePercent: row.capacitySharePercent,
        rawMaterialsPerUnit: row.rawMaterialsPerUnit,
        packagingEnergyPerUnit: row.packagingEnergyPerUnit,
        sharedLaborPerUnit: row.laborPerUnit,
        sharedFacilityRentPerUnit: row.facilityRentPerUnit,
        sharedUtilitiesPerUnit: row.utilitiesPerUnit,
        totalOverheadPerUnit: row.totalOverheadPerUnit,
        finalUnitCost: row.totalUnitCost,
        suggestedSellingPrice: row.suggestedSellingPrice,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = row.dossier.fileName || `product-${productId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const getInputValue = (key: string, numVal: number): string => {
    if (strInputs[key] !== undefined) return strInputs[key];
    return numVal !== undefined && numVal !== null ? numVal.toString() : '0';
  };

  const parseNum = (raw: string): number => {
    const normalized = raw
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/,/g, '')
      .replace(/[^\d.]/g, '');
    const n = normalized === '' ? 0 : parseFloat(normalized);
    return Number.isFinite(n) ? n : 0;
  };

  const handleTextNumberChange = (key: keyof BatchConfig, rawVal: string) => {
    setStrInputs((prev) => ({ ...prev, [key]: rawVal }));
    const num = parseNum(rawVal);
    updateDraft((prev) => ({
      ...prev,
      [key]: Math.max(0, num),
    }));
  };

  const handleBlurTextNumber = (key: string) => {
    setStrInputs((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleUpdateDossierBatchField = (
    productId: string,
    batchId: string,
    field: 'batchCode' | 'periodLabel' | 'startDate' | 'targetOutputKg' | 'status' | 'notes',
    value: string | number,
    strKey?: string,
    rawStr?: string
  ) => {
    if (strKey && rawStr !== undefined) {
      setStrInputs((prev) => ({ ...prev, [strKey]: rawStr }));
    }
    updateProductDossier(productId, (dossier) => ({
      ...dossier,
      batches: dossier.batches.map((b) =>
        b.id === batchId ? { ...b, [field]: value } : b
      ),
    }));
  };

  const handleAddBatchForProduct = (product: StoreProduct) => {
    const dossier = selectedDossier;
    const nextIdx = (dossier?.batches.length || 0) + 1;
    const prefix = product.id.replace(/^prod-/, '').slice(0, 6).toUpperCase() || 'PRD';
    const newBatch: ProductBatchRecord = {
      id: `batch-${product.id}-${Date.now()}`,
      batchCode: `${prefix}-B0${nextIdx}`,
      periodLabel: draftConfig.activePeriodLabel || 'دوره جاری',
      startDate: getCurrentPersianDate(),
      targetOutputKg: 1000,
      status: 'planned',
      notes: `بچ شماره ${nextIdx.toLocaleString('fa-IR')}`,
    };
    updateProductDossier(product.id, (d) => ({
      ...d,
      enabledForProduction: true,
      batches: [...d.batches, newBatch],
    }));
    setSelectedBatchId(newBatch.id);
  };

  const handleDeleteBatchForProduct = (productId: string, batchId: string) => {
    updateProductDossier(productId, (d) => {
      if (d.batches.length <= 1) return d;
      return {
        ...d,
        batches: d.batches.filter((b) => b.id !== batchId),
      };
    });
  };

  const handleResetAllProductDossiers = () => {
    const nextDossiers: Record<string, ProductProductionDossier> = {};
    const nextProfiles: NonNullable<BatchConfig['productCostProfiles']> = {};
    for (const prod of effectiveProducts) {
      const d = buildDefaultProductDossier(
        prod,
        undefined,
        draftConfig.activePeriodLabel || 'دوره جاری'
      );
      nextDossiers[prod.id] = d;
      nextProfiles[prod.id] = buildDefaultProductProductionProfile(prod);
    }
    setStrInputs({});
    updateDraft((prev) => ({
      ...prev,
      productDossiers: nextDossiers,
      productCostProfiles: nextProfiles,
    }));
  };

  const handleSyncTotalCapacityFromMatrix = () => {
    if (productionMatrix.totalMonthlyCapacityKg > 0) {
      handleBlurTextNumber('monthlyProductionCapacityKg');
      updateDraft((prev) => ({
        ...prev,
        monthlyProductionCapacityKg: productionMatrix.totalMonthlyCapacityKg,
      }));
    }
  };

  // Add new raw material state (supports selecting from workshop products OR custom material)
  const [isAddingMaterial, setIsAddingMaterial] = useState(false);
  const [addMatMode, setAddMatMode] = useState<'workshop_product' | 'custom'>('workshop_product');
  const [selectedSourceProductId, setSelectedSourceProductId] = useState<string>('');
  const [sourcePriceBasis, setSourcePriceBasis] = useState<'production_cost' | 'catalog_price'>(
    'production_cost'
  );
  const [newMatName, setNewMatName] = useState('');
  const [newMatRatio, setNewMatRatio] = useState('10');
  const [newMatPrice, setNewMatPrice] = useState('5000');
  const [newMatUnit, setNewMatUnit] = useState<'kg' | 'liter'>('kg');
  const [newMatMoisture, setNewMatMoisture] = useState('35');
  const [newMatRole, setNewMatRole] = useState('');
  const [newMatCategory, setNewMatCategory] = useState<CustomRawMaterial['category']>('carbon');

  const applySelectedWorkshopProduct = (
    productId: string,
    basis: 'production_cost' | 'catalog_price' = sourcePriceBasis
  ) => {
    setSelectedSourceProductId(productId);
    const row = productionMatrix.rowsByProductId[productId];
    if (!row) return;
    const prod = row.product;
    const price =
      basis === 'production_cost'
        ? row.totalUnitCost > 0
          ? row.totalUnitCost
          : row.catalogUnitPrice
        : row.catalogUnitPrice > 0
        ? row.catalogUnitPrice
        : row.suggestedSellingPrice;
    setNewMatName(prod.name);
    setNewMatCategory(mapStoreCategoryToMaterialCategory(prod.category));
    setNewMatUnit(prod.category === 'liquid' ? 'liter' : 'kg');
    setNewMatMoisture(String(getDefaultMoistureForStoreCategory(prod.category)));
    setNewMatPrice(String(Math.max(0, Math.round(price))));
    setNewMatRole(
      basis === 'production_cost'
        ? `تامین مستقیم از تولیدات کارگاه (بهای تمام‌شده: ${row.totalUnitCost.toLocaleString('fa-IR')} ت)`
        : `تامین از محصول کارگاه (نرخ کاتالوگ: ${row.catalogUnitPrice.toLocaleString('fa-IR')} ت)`
    );
  };

  const handleOpenAddMaterial = () => {
    const firstProd = effectiveProducts[0];
    setIsAddingMaterial(true);
    setAddMatMode('workshop_product');
    setNewMatRatio('10');
    if (firstProd) {
      applySelectedWorkshopProduct(firstProd.id, 'production_cost');
    }
  };

  const handleResetSelectedDossierFormula = () => {
    if (!resolvedSelectedProduct) return;
    const fresh = buildDefaultProductDossier(
      resolvedSelectedProduct,
      undefined,
      draftConfig.activePeriodLabel || 'دوره جاری'
    );
    setStrInputs({});
    updateProductDossier(resolvedSelectedProduct.id, (prev) => ({
      ...prev,
      rawMaterials: normalizeMaterialsTo100(fresh.rawMaterials),
      conversionFactor: fresh.conversionFactor,
      shrinkagePercent: fresh.shrinkagePercent,
      targetMarginPercent: fresh.targetMarginPercent,
      isCustomSellingPrice: false,
    }));
  };

  const handleResetToStandardFormulaByType = (pType: ProductType) => {
    if (!resolvedSelectedProduct) return;
    const stdMaterials = STANDARD_PRODUCT_FORMULAS[pType] || STANDARD_PRODUCT_FORMULAS.vermicompost;
    const stdInfo = PRODUCT_TYPES_INFO[pType];
    setStrInputs({});
    updateProductDossier(resolvedSelectedProduct.id, (prev) => ({
      ...prev,
      linkedFormulaType: pType,
      conversionFactor: stdInfo.conversionFactor,
      shrinkagePercent: stdInfo.shrinkagePercent,
      rawMaterials: normalizeMaterialsTo100(stdMaterials.map((m) => ({ ...m }))),
      targetMarginPercent: stdInfo.defaultMarginPercent || prev.targetMarginPercent,
      isCustomSellingPrice: false,
    }));
  };

  const handleToggleMaterial = (matId: string) => {
    if (!resolvedSelectedProduct) return;
    updateProductDossier(resolvedSelectedProduct.id, (dossier) => {
      const rawMats = dossier.rawMaterials ? [...dossier.rawMaterials] : [];
      const target = rawMats.find((m) => m.id === matId);
      if (!target) return dossier;
      const willBeEnabled = !target.enabled;
      const updated = normalizeMaterialsTo100(
        rawMats.map((m) =>
          m.id === matId
            ? {
                ...m,
                enabled: willBeEnabled,
                ratioPercent: willBeEnabled ? (m.ratioPercent > 0 ? m.ratioPercent : 10) : 0,
              }
            : m
        )
      );
      return { ...dossier, rawMaterials: updated };
    });

    setStrInputs((prevStr) => {
      const nextStr = { ...prevStr };
      for (const k of Object.keys(nextStr)) {
        if (k.startsWith('mat-ratio-')) delete nextStr[k];
      }
      return nextStr;
    });
  };

  const handleUpdateMaterial = (
    matId: string,
    field: 'ratioPercent' | 'pricePerUnit',
    val: number,
    keepRatioRaw?: boolean
  ) => {
    if (!resolvedSelectedProduct) return;
    updateProductDossier(resolvedSelectedProduct.id, (dossier) => {
      const rawMats = dossier.rawMaterials ? [...dossier.rawMaterials] : [];
      if (field === 'pricePerUnit') {
        const updated = rawMats.map((m) =>
          m.id === matId ? { ...m, pricePerUnit: Math.max(0, val) } : m
        );
        return { ...dossier, rawMaterials: updated };
      }

      const clampedVal = Math.max(0, Math.min(100, val));
      const targetMat = rawMats.find((m) => m.id === matId);
      if (!targetMat) return dossier;

      const activeOtherMats = rawMats.filter((m) => m.id !== matId && m.enabled);
      let updatedMats: CustomRawMaterial[];

      if (activeOtherMats.length === 1) {
        const otherId = activeOtherMats[0].id;
        const otherVal = Math.max(0, Math.round((100 - clampedVal) * 100) / 100);
        updatedMats = rawMats.map((m) => {
          if (m.id === matId) return { ...m, ratioPercent: clampedVal };
          if (m.id === otherId) return { ...m, ratioPercent: otherVal };
          return m;
        });
      } else if (activeOtherMats.length > 1) {
        const currentOtherTotal = activeOtherMats.reduce((sum, m) => sum + (m.ratioPercent || 0), 0);
        const neededOtherTotal = Math.max(0, 100 - clampedVal);
        let runningOther = 0;

        updatedMats = rawMats.map((m) => {
          if (m.id === matId) return { ...m, ratioPercent: clampedVal };
          if (m.enabled) {
            const isLast = activeOtherMats[activeOtherMats.length - 1].id === m.id;
            let newShareVal: number;
            if (isLast) {
              newShareVal = Math.max(0, Math.round((neededOtherTotal - runningOther) * 100) / 100);
            } else {
              const share =
                currentOtherTotal > 0 ? m.ratioPercent / currentOtherTotal : 1 / activeOtherMats.length;
              newShareVal = Math.max(0, Math.round(neededOtherTotal * share * 100) / 100);
              runningOther += newShareVal;
            }
            return { ...m, ratioPercent: newShareVal };
          }
          return m;
        });
      } else {
        updatedMats = rawMats.map((m) =>
          m.id === matId ? { ...m, ratioPercent: clampedVal } : m
        );
      }

      return { ...dossier, rawMaterials: updatedMats };
    });

    if (!keepRatioRaw) {
      setStrInputs((prevStr) => {
        const nextStr = { ...prevStr };
        for (const k of Object.keys(nextStr)) {
          if (k.startsWith('mat-ratio-') && k !== `mat-ratio-${matId}`) {
            delete nextStr[k];
          }
        }
        return nextStr;
      });
    }
  };

  const handleAddCustomMaterial = () => {
    if (!newMatName.trim() || !resolvedSelectedProduct) return;
    const requestedRatio = Math.max(0, Math.min(100, parseNum(newMatRatio)));
    const price = Math.max(0, parseNum(newMatPrice));
    const moisture = Math.max(0, Math.min(99, parseNum(newMatMoisture) || 35));

    const newMat: CustomRawMaterial = {
      id: `mat-custom-${Date.now()}`,
      name: newMatName.trim(),
      category: newMatCategory,
      enabled: true,
      ratioPercent: requestedRatio,
      pricePerUnit: price,
      unit: newMatUnit,
      moisturePercent: moisture,
      roleDescription:
        newMatRole.trim() ||
        (addMatMode === 'workshop_product'
          ? 'انتخاب‌شده از سبد تولیدات کارگاه'
          : 'ماده اولیه یا افزودنی تخصصی کارگاه'),
      sourceProductId: addMatMode === 'workshop_product' ? selectedSourceProductId || undefined : undefined,
    };

    updateProductDossier(resolvedSelectedProduct.id, (dossier) => {
      const existing = (dossier.rawMaterials || []).map((m) => ({ ...m }));
      const activeExisting = existing.filter((m) => m.enabled);
      const activeSum = activeExisting.reduce((s, m) => s + (m.ratioPercent || 0), 0);
      const remainingForExisting = Math.max(0, 100 - requestedRatio);

      let running = 0;
      const rebalancedExisting = existing.map((m) => {
        if (!m.enabled) return m;
        const isLast = activeExisting[activeExisting.length - 1]?.id === m.id;
        let scaled: number;
        if (isLast) {
          scaled = Math.max(0, Math.round((remainingForExisting - running) * 100) / 100);
        } else {
          const share = activeSum > 0 ? m.ratioPercent / activeSum : 1 / activeExisting.length;
          scaled = Math.max(0, Math.round(remainingForExisting * share * 100) / 100);
          running += scaled;
        }
        return { ...m, ratioPercent: scaled };
      });

      return { ...dossier, rawMaterials: [...rebalancedExisting, newMat] };
    });

    setStrInputs((prevStr) => {
      const nextStr = { ...prevStr };
      for (const k of Object.keys(nextStr)) {
        if (k.startsWith('mat-ratio-')) delete nextStr[k];
      }
      return nextStr;
    });

    setNewMatName('');
    setNewMatRole('');
    setIsAddingMaterial(false);
  };

  const handleDeleteMaterial = (matId: string) => {
    if (!resolvedSelectedProduct) return;
    updateProductDossier(resolvedSelectedProduct.id, (dossier) => ({
      ...dossier,
      rawMaterials: normalizeMaterialsTo100(
        (dossier.rawMaterials || []).filter((m) => m.id !== matId)
      ),
    }));
    setStrInputs((prevStr) => {
      const nextStr = { ...prevStr };
      for (const k of Object.keys(nextStr)) {
        if (k.startsWith('mat-ratio-')) delete nextStr[k];
      }
      return nextStr;
    });
  };

  const handleNormalizeAllRatios = () => {
    if (!resolvedSelectedProduct) return;
    updateProductDossier(resolvedSelectedProduct.id, (dossier) => ({
      ...dossier,
      rawMaterials: normalizeMaterialsTo100(dossier.rawMaterials || []),
    }));
    setStrInputs((prevStr) => {
      const nextStr = { ...prevStr };
      for (const k of Object.keys(nextStr)) {
        if (k.startsWith('mat-ratio-')) delete nextStr[k];
      }
      return nextStr;
    });
  };

  // Scientific Batch Diagnostics (weighted moisture & carbon/nitrogen/mineral balance)
  const scientificMixMetrics = useMemo(() => {
    const mats = selectedDossier?.rawMaterials || draftConfig.rawMaterials || [];
    const activeMats = mats.filter((m) => m.enabled && m.ratioPercent > 0);
    const totalPct = activeMats.reduce((s, m) => s + (Number(m.ratioPercent) || 0), 0) || 100;
    const weightedMoisture =
      activeMats.reduce(
        (s, m) => s + ((Number(m.moisturePercent) || 50) * (Number(m.ratioPercent) || 0)) / totalPct,
        0
      ) || 0;
    const carbonShare = activeMats
      .filter((m) => m.category === 'carbon')
      .reduce((s, m) => s + (m.ratioPercent / totalPct) * 100, 0);
    const nitrogenShare = activeMats
      .filter((m) => m.category === 'nitrogen')
      .reduce((s, m) => s + (m.ratioPercent / totalPct) * 100, 0);
    const mineralShare = activeMats
      .filter((m) => m.category === 'mineral')
      .reduce((s, m) => s + (m.ratioPercent / totalPct) * 100, 0);

    const activeFType = selectedDossier?.linkedFormulaType || draftConfig.productType;
    const isMoistureOptimal =
      activeFType === 'worm_tea' ? true : weightedMoisture >= 25 && weightedMoisture <= 72;
    const isBalancedFormula =
      activeMats.length >= 2 && Math.abs(totalPct - 100) <= 0.25 && carbonShare <= 85;

    return {
      totalPct: Math.round(totalPct * 10) / 10,
      weightedMoisture: Math.round(weightedMoisture * 10) / 10,
      carbonShare: Math.round(carbonShare * 10) / 10,
      nitrogenShare: Math.round(nitrogenShare * 10) / 10,
      mineralShare: Math.round(mineralShare * 10) / 10,
      isMoistureOptimal,
      isBalancedFormula,
    };
  }, [selectedDossier, draftConfig.rawMaterials, draftConfig.productType]);

  const currentProductInfo =
    PRODUCT_TYPES_INFO[selectedDossier?.linkedFormulaType || draftConfig.productType] ||
    PRODUCT_TYPES_INFO.vermicompost;

  // Discard unconfirmed changes
  const handleDiscardDraft = () => {
    setStrInputs({});
    setDraftConfig(config);
    setHasPendingChanges(false);
    setSaveFeedback({
      type: 'info',
      text: 'تغییرات پیش‌نویس لغو شد و آخرین فایل‌ها و فرمول ثبت‌شده بازیابی گردید.',
    });
  };

  // Explicit Final Confirm: normalize every product's dossier, compute shared workshop overhead across all period batches, save per-product files + send to Telegram DB
  const handleConfirmAndSendToTelegram = async () => {
    setIsSavingFinal(true);
    setSaveFeedback(null);
    try {
      const buildNormalizedFinalConfig = (): {
        finalConfig: BatchConfig;
        capacityBasis: number;
        totalBatchCount: number;
      } => {
        const normalizedDossiers = ensureDossiersMap(draftConfig);
        for (const pid of Object.keys(normalizedDossiers)) {
          normalizedDossiers[pid] = {
            ...normalizedDossiers[pid],
            rawMaterials: normalizeMaterialsTo100(normalizedDossiers[pid].rawMaterials || []),
            updatedAt: new Date().toISOString(),
          };
        }

        const preMatrix = computeWorkshopProductionMatrix({
          products: effectiveProducts,
          config: { ...draftConfig, productDossiers: normalizedDossiers },
          personnelList: draftConfig.personnelList,
        });

        const capacityBasis =
          preMatrix.totalMonthlyCapacityKg > 0
            ? preMatrix.totalMonthlyCapacityKg
            : Math.max(100, Number(draftConfig.monthlyProductionCapacityKg) || 15000);

        const updatedProfiles: NonNullable<BatchConfig['productCostProfiles']> = {};
        for (const row of preMatrix.rows) {
          const pid = row.product.id;
          const d = normalizedDossiers[pid];
          if (d) {
            normalizedDossiers[pid] = {
              ...d,
              sellingPricePerUnit: d.isCustomSellingPrice
                ? d.sellingPricePerUnit
                : row.suggestedSellingPrice,
            };
          }
          updatedProfiles[pid] = {
            productId: pid,
            enabledForProduction: row.profile.enabledForProduction,
            allocatedMonthlyCapacityKg: row.allocatedMonthlyCapacityKg,
            rawMaterialsCostPerUnit: row.rawMaterialsPerUnit,
            packagingAndEnergyPerUnit: row.packagingEnergyPerUnit,
            targetMarginPercent: row.targetMarginPercent,
          };
        }

        const focusedId = resolvedSelectedProduct?.id || effectiveProducts[0]?.id || '';
        const focusedDossier = normalizedDossiers[focusedId];
        const focusedBatch =
          focusedDossier?.batches.find((b) => b.id === selectedBatchId) ||
          focusedDossier?.batches[0];

        const activeRawMats =
          focusedDossier?.rawMaterials || normalizeMaterialsTo100(draftConfig.rawMaterials || []);
        const coffeeMat = activeRawMats.find((m) => m.id === 'mat-coffee' || m.name.includes('قهوه'));
        const cowMat = activeRawMats.find((m) => m.id === 'mat-cow' || m.name.includes('گاوی'));

        const finalConfig: BatchConfig = {
          ...draftConfig,
          activeDossierProductId: focusedId,
          activePeriodLabel: draftConfig.activePeriodLabel || 'دوره جاری',
          conversionFactorOverride: focusedDossier?.conversionFactor,
          productDossiers: normalizedDossiers,
          productCostProfiles: updatedProfiles,
          productType:
            focusedDossier?.linkedFormulaType ||
            (resolvedSelectedProduct ? inferFormulaTypeForProduct(resolvedSelectedProduct) : draftConfig.productType),
          targetOutputKg: focusedBatch?.targetOutputKg || draftConfig.targetOutputKg,
          batchCode: focusedBatch?.batchCode || draftConfig.batchCode,
          startDate: focusedBatch?.startDate || draftConfig.startDate,
          rawMaterials: activeRawMats,
          costPackagingPerKg: focusedDossier?.costPackagingPerUnit ?? draftConfig.costPackagingPerKg,
          costLaborEnergyPerKg:
            focusedDossier?.costProcessingEnergyPerUnit ?? draftConfig.costLaborEnergyPerKg,
          targetProfitMarginPercent:
            focusedDossier?.targetMarginPercent ?? draftConfig.targetProfitMarginPercent,
          sellingPricePerKg:
            focusedDossier?.sellingPricePerUnit ?? draftConfig.sellingPricePerKg,
          isCustomSellingPrice:
            focusedDossier?.isCustomSellingPrice ?? draftConfig.isCustomSellingPrice,
          coffeeRatioPercent: coffeeMat ? coffeeMat.ratioPercent : draftConfig.coffeeRatioPercent,
          cowManureRatioPercent: cowMat ? cowMat.ratioPercent : draftConfig.cowManureRatioPercent,
          monthlyProductionCapacityKg: capacityBasis,
        };

        return { finalConfig, capacityBasis, totalBatchCount: preMatrix.totalBatchCount };
      };

      const { finalConfig, capacityBasis, totalBatchCount } = buildNormalizedFinalConfig();

      setStrInputs({});
      setDraftConfig(finalConfig);

      if (onConfirmSaveFormula) {
        const res = await onConfirmSaveFormula(finalConfig, {
          syncToStorefront,
          syncPrices: syncPricesToStorefront,
          addProducedStock: addBatchStockToStorefront,
        });
        if (res.ok) {
          setHasPendingChanges(false);
          const syncNote = syncToStorefront
            ? ` و قیمت/مشخصات محصولات (${(res.syncedCount ?? effectiveProducts.length).toLocaleString('fa-IR')} کالا) در فروشگاه مشتریان همگام‌سازی شد`
            : '';
          setSaveFeedback({
            type: 'success',
            text: `✅ پرونده مجزای ${effectiveProducts.length.toLocaleString('fa-IR')} محصول (${totalBatchCount.toLocaleString('fa-IR')} بچ مستقل با جمع کل ${capacityBasis.toLocaleString('fa-IR')} واحد) ثبت، به دیتابیس تلگرام ارسال شد${syncNote}.`,
          });
        } else {
          setConfig(finalConfig);
          setHasPendingChanges(false);
          setSaveFeedback({
            type: 'error',
            text: res.error
              ? `فایل‌های مجزا ذخیره شدند اما ارسال به تلگرام خطا داد: ${res.error}`
              : 'فایل‌ها در سیستم ذخیره شدند؛ ارتباط با سرور تلگرام برقرار نشد.',
          });
        }
      } else {
        setConfig(finalConfig);
        setHasPendingChanges(false);
        setSaveFeedback({
          type: 'success',
          text: '✅ پرونده مجزای محصولات، بچ‌ها و برآورد هزینه نهایی ثبت شد.',
        });
      }
    } finally {
      setIsSavingFinal(false);
    }
  };

  const handlePublishFormulaAsNewProduct = async () => {
    const targetName = (
      newCatalogProductName.trim() ||
      `${resolvedSelectedProduct?.name || currentProductInfo.title} (نسخه فرمول جدید)`
    ).trim();
    if (!targetName || !onConfirmSaveFormula) return;
    setIsCreatingCatalogProduct(true);
    setSaveFeedback(null);
    try {
      const normalizedDossiers = ensureDossiersMap(draftConfig);
      const focusedId = resolvedSelectedProduct?.id || effectiveProducts[0]?.id || '';
      if (focusedId && normalizedDossiers[focusedId]) {
        normalizedDossiers[focusedId] = {
          ...normalizedDossiers[focusedId],
          rawMaterials: normalizeMaterialsTo100(normalizedDossiers[focusedId].rawMaterials || []),
          sellingPricePerUnit: unifiedAppliedSellingPrice,
          updatedAt: new Date().toISOString(),
        };
      }
      const nextConfig: BatchConfig = {
        ...draftConfig,
        activeDossierProductId: focusedId,
        conversionFactorOverride: selectedDossier?.conversionFactor,
        productDossiers: normalizedDossiers,
        rawMaterials: selectedDossier?.rawMaterials || draftConfig.rawMaterials,
        sellingPricePerKg: unifiedAppliedSellingPrice,
      };
      const res = await onConfirmSaveFormula(nextConfig, {
        syncToStorefront: true,
        syncPrices: true,
        addProducedStock: true,
        createNewStorefrontProduct: true,
        customProductName: targetName,
      });
      if (res.ok) {
        setHasPendingChanges(false);
        setNewCatalogProductName('');
        setSaveFeedback({
          type: 'success',
          text: `✅ محصول جدید «${res.createdProductName || targetName}» با بهای تمام‌شده ${unifiedUnitCost.toLocaleString('fa-IR')} تومان و قیمت فروش ${unifiedAppliedSellingPrice.toLocaleString('fa-IR')} تومان به فروشگاه مشتریان و دیتابیس تلگرام اضافه شد.`,
        });
      } else {
        setSaveFeedback({
          type: 'error',
          text: res.error || 'خطا در افزودن محصول به فروشگاه مشتریان.',
        });
      }
    } finally {
      setIsCreatingCatalogProduct(false);
    }
  };

  const selectedUnitLabel =
    selectedMatrixRow?.unitLabel ||
    (resolvedSelectedProduct?.category === 'liquid' ? 'لیتر' : 'کیلوگرم');

  return (
    <div className="space-y-8 text-right">
      {/* ========================================================================= */}
      {/* STICKY CONFIRMATION & TELEGRAM SYNC BAR                                  */}
      {/* ========================================================================= */}
      <div
        className={`rounded-2xl p-4 border-2 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
          hasPendingChanges
            ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 shadow-sm'
            : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800'
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          {hasPendingChanges ? (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1.5">
            <div className="font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 flex-wrap">
              <span>
                {hasPendingChanges
                  ? 'تغییرات پیش‌نویس ثبت‌نشده دارید (تا پیش از تایید نهایی به دیتابیس تلگرام و فروشگاه ارسال نمی‌شود)'
                  : 'پرونده مجزای تمام محصولات، بهای تمام‌شده یکسان و همگام‌سازی دوره در وضعیت تاییدشده است'}
              </span>
              <FieldHelpTooltip
                title="نحوه محاسبه و تایید نهایی تولید"
                text="ابتدا بچ‌ها و فرمول هر محصول را تنظیم کنید. بهای تمام‌شده نهایی در جدول دوره، کارت خلاصه و تحلیل فروش دقیقاً یک عدد یکسان نمایش داده می‌شود."
                steps={[
                  'در جدول یا کارت‌های پایین محصول مورد نظر را انتخاب کنید.',
                  'مواد اولیه و هزینه‌های عمومی کارگاه را تنظیم کنید.',
                  'با زدن «تایید نهایی»، هم فایل‌های تولید ذخیره می‌شود و هم قیمت/موجودی به فروشگاه منتقل می‌گردد.',
                ]}
              />
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              بهای تمام‌شده نهایی فعلی <strong>«{resolvedSelectedProduct?.name || 'محصول'}»</strong>:{' '}
              <span className="font-mono font-extrabold text-emerald-800 dark:text-emerald-300">
                {unifiedUnitCost.toLocaleString('fa-IR')} ت/{selectedUnitLabel}
              </span>{' '}
              · قیمت فروش پیشنهادی:{' '}
              <span className="font-mono font-extrabold text-amber-800 dark:text-amber-300">
                {unifiedSuggestedSellingPrice.toLocaleString('fa-IR')} ت
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-stone-700 dark:text-stone-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={syncToStorefront}
                  onChange={(e) => setSyncToStorefront(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-700"
                />
                <span>به‌روزرسانی خودکار فروشگاه مشتریان پس از تایید</span>
              </label>
              {syncToStorefront && (
                <>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncPricesToStorefront}
                      onChange={(e) => setSyncPricesToStorefront(e.target.checked)}
                      className="w-3.5 h-3.5 accent-emerald-700"
                    />
                    <span>اعمال نرخ فروش محاسبه‌شده در بسته‌های فروشگاه</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addBatchStockToStorefront}
                      onChange={(e) => setAddBatchStockToStorefront(e.target.checked)}
                      className="w-3.5 h-3.5 accent-emerald-700"
                    />
                    <span>شارژ موجودی انبار فروشگاه با حجم تولید این دوره</span>
                  </label>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasPendingChanges && (
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={isSavingFinal}
              className="px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 text-xs font-bold hover:bg-stone-100 transition-colors whitespace-nowrap"
            >
              لغو پیش‌نویس
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirmAndSendToTelegram}
            disabled={isSavingFinal}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-sm transition-all whitespace-nowrap ${
              hasPendingChanges
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white ring-2 ring-amber-400/60'
                : 'bg-emerald-800 hover:bg-emerald-900 text-white'
            } disabled:opacity-60`}
          >
            {isSavingFinal ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>
              {isSavingFinal
                ? 'در حال ثبت فایل‌ها و همگام‌سازی...'
                : 'تایید نهایی، ثبت در تلگرام و همگام‌سازی با فروشگاه'}
            </span>
          </button>
        </div>
      </div>

      {saveFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : saveFeedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200'
          }`}
        >
          <span>{saveFeedback.text}</span>
          <button
            type="button"
            onClick={() => setSaveFeedback(null)}
            className="text-[11px] opacity-70 hover:opacity-100 px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 1: Workshop Period Matrix & Per-Product Separate Files            */}
      {/* ========================================================================= */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-6 lg:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-stone-100 dark:border-stone-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-400 mb-1.5">
              <Sparkles className="w-4 h-4" />
              <span>سامانه مهندسی تولید، فایل مجزای هر کالا و بهای تمام‌شده کارگاه روستار</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-stone-900 dark:text-stone-50 tracking-tight">
              فایل مجزای تولید هر کالا، بچ‌های دوره و برآورد قیمت نهایی
            </h1>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-3xl">
              هر محصول یک فایل و فرمول مستقل با بچ‌های مجزای خود دارد؛ در پایان، هزینه‌های عمومی کارگاه (پرسنل، اجاره و قبوض) روی مجموع بچ‌های کل کالاها در این دوره سرشکن و قیمت نهایی تک‌کالا مشخص می‌شود.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onNavigateToMasoud}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 rounded-lg text-xs font-semibold hover:bg-stone-800 transition-colors whitespace-nowrap shadow-xs"
            >
              <span>دستور کار واحد مسعود</span>
              <ArrowRight className="w-4 h-4 rotate-180" />
            </button>
            <button
              type="button"
              onClick={onNavigateToMohammad}
              className="flex items-center justify-center gap-2 px-4 py-2.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shadow-xs"
            >
              <span>دستور کار واحد محمد</span>
              <Layers className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace Mode Switcher + Active Period Name */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-stone-50 dark:bg-stone-800/50 p-2.5 rounded-xl border border-stone-200 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setCalculatorSectionMode('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                calculatorSectionMode === 'all'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              نمایش یکپارچه کل دوره
            </button>
            <button
              type="button"
              onClick={() => setCalculatorSectionMode('matrix')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                calculatorSectionMode === 'matrix'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              تراز و قیمت نهایی همه کالاها ({productionMatrix.enabledCount.toLocaleString('fa-IR')})
            </button>
            <button
              type="button"
              onClick={() => setCalculatorSectionMode('batch')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                calculatorSectionMode === 'batch'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              پرونده و بچ‌های «{resolvedSelectedProduct?.name.slice(0, 22) || 'محصول'}»
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <label className="font-bold text-stone-500">عنوان دوره:</label>
            <input
              type="text"
              value={draftConfig.activePeriodLabel || 'دوره جاری'}
              onChange={(e) =>
                updateDraft((prev) => ({ ...prev, activePeriodLabel: e.target.value }))
              }
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold w-36"
            />
            <span className="font-mono tabular-nums text-stone-600 dark:text-stone-300 px-1">
              جمع بچ‌های کل کارگاه:{' '}
              <strong className="text-emerald-800 dark:text-emerald-300">
                {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} واحد ({productionMatrix.totalBatchCount.toLocaleString('fa-IR')} بچ)
              </strong>
            </span>
          </div>
        </div>

        {/* Multi-Product Period Costing & Pooled Workshop Overhead Matrix */}
        {calculatorSectionMode !== 'batch' && (
          <div className="space-y-4 pt-2 border-t border-stone-100 dark:border-stone-800">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>جدول سرشکن هزینه‌های کارگاه روی بچ‌های کل کالاها و مشخص‌شدن قیمت نهایی هر محصول</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  مواد اولیه و بسته‌بندی هر کالا فقط از فایل خودش محاسبه می‌شود و صرفاً حقوق {productionMatrix.activePersonnelCount.toLocaleString('fa-IR')} پرسنل + اجاره و قبوض کارگاه روی جمع تولید کل بچ‌های دوره سرشکن می‌گردد.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenPersonnelModal}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 text-xs font-bold hover:bg-indigo-100 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>مدیریت پرسنل کارگاه ({productionMatrix.activePersonnelCount.toLocaleString('fa-IR')})</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncTotalCapacityFromMatrix}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100 whitespace-nowrap"
                >
                  همگام‌سازی ظرفیت کل
                </button>
                <button
                  type="button"
                  onClick={handleResetAllProductDossiers}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                >
                  بازنشانی کل پرونده‌ها
                </button>
              </div>
            </div>

            {/* Workshop Period Pool KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold">جمع کل بچ‌های این دوره</div>
                <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-950 dark:text-emerald-100 mt-1">
                  {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')}
                  <span className="text-[10px] font-sans mr-1">واحد</span>
                </div>
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {productionMatrix.enabledCount.toLocaleString('fa-IR')} محصول فعال · {productionMatrix.totalBatchCount.toLocaleString('fa-IR')} بچ
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                <div className="text-[11px] text-indigo-800 dark:text-indigo-300 font-bold">حقوق کل پرسنل کارگاه</div>
                <div className="text-lg font-extrabold font-mono tabular-nums text-indigo-950 dark:text-indigo-100 mt-1">
                  {productionMatrix.monthlyLaborPayrollTotal.toLocaleString('fa-IR')}
                  <span className="text-[10px] font-sans mr-1">ت/دوره</span>
                </div>
                <div className="text-[10px] text-indigo-700 dark:text-indigo-400 mt-0.5 font-mono tabular-nums">
                  {productionMatrix.totalMonthlyCapacityKg > 0
                    ? `${Math.round(productionMatrix.monthlyLaborPayrollTotal / productionMatrix.totalMonthlyCapacityKg).toLocaleString('fa-IR')} ت/واحد`
                    : '—'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <div className="text-[11px] text-stone-600 dark:text-stone-300 font-bold">اجاره و قبوض دوره</div>
                <div className="text-lg font-extrabold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-1">
                  {(productionMatrix.monthlyFacilityRent + productionMatrix.monthlyUtilitiesAndMisc).toLocaleString('fa-IR')}
                  <span className="text-[10px] font-sans mr-1">ت/دوره</span>
                </div>
                <div className="text-[10px] text-stone-500 mt-0.5 font-mono tabular-nums">
                  {productionMatrix.totalMonthlyCapacityKg > 0
                    ? `${Math.round((productionMatrix.monthlyFacilityRent + productionMatrix.monthlyUtilitiesAndMisc) / productionMatrix.totalMonthlyCapacityKg).toLocaleString('fa-IR')} ت/واحد`
                    : '—'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-bold">جمع هزینه کل تولیدات</div>
                <div className="text-lg font-extrabold font-mono tabular-nums text-amber-950 dark:text-amber-100 mt-1">
                  {productionMatrix.totalMonthlyProductionCost.toLocaleString('fa-IR')}
                  <span className="text-[10px] font-sans mr-1">ت</span>
                </div>
                <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono tabular-nums">
                  میانگین موزون کل: {productionMatrix.blendedCostPerKg.toLocaleString('fa-IR')} ت/واحد
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-800 text-white border border-emerald-700">
                <div className="text-[11px] text-emerald-100 font-bold">سود خالص برآوردی کل دوره</div>
                <div className="text-lg font-extrabold font-mono tabular-nums mt-1">
                  {productionMatrix.totalMonthlyProjectedProfit.toLocaleString('fa-IR')}
                  <span className="text-[10px] font-sans mr-1 text-emerald-200">ت</span>
                </div>
                <div className="text-[10px] text-emerald-200 mt-0.5 font-mono tabular-nums">
                  فروش کل: {productionMatrix.totalMonthlyProjectedRevenue.toLocaleString('fa-IR')} ت
                </div>
              </div>
            </div>

            {/* Per-Product Summary Table (Clicking a row opens that product's dedicated dossier file below) */}
            <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
              <table className="w-full text-[11px] text-right">
                <thead className="bg-stone-100 dark:bg-stone-800/90 text-stone-700 dark:text-stone-200 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="py-2.5 px-2.5 font-bold">فعال</th>
                    <th className="py-2.5 px-2.5 font-bold">نام محصول و فایل مجزا</th>
                    <th className="py-2.5 px-2 font-bold text-center">تعداد بچ</th>
                    <th className="py-2.5 px-2 font-bold text-center">جمع تولید دوره</th>
                    <th className="py-2.5 px-2 font-bold text-center">سهم تولید٪</th>
                    <th className="py-2.5 px-2 font-bold text-left">مواد اولیه (از فایل کالا)</th>
                    <th className="py-2.5 px-2 font-bold text-left">بسته‌بندی و انرژی</th>
                    <th className="py-2.5 px-2 font-bold text-left">سهم سربار کارگاه</th>
                    <th className="py-2.5 px-2 font-bold text-left">بهای تمام‌شده نهایی</th>
                    <th className="py-2.5 px-2 font-bold text-center">سود٪ / قیمت نهایی پیشنهادی</th>
                    <th className="py-2.5 px-2.5 font-bold text-left">کل هزینه / پرونده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800 tabular-nums">
                  {productionMatrix.rows.map((row) => {
                    const pid = row.product.id;
                    const isFocused = resolvedSelectedProduct?.id === pid;
                    return (
                      <tr
                        key={pid}
                        className={`transition-colors ${
                          isFocused
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                            : row.profile.enabledForProduction
                              ? 'bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800/40'
                              : 'bg-stone-50/70 dark:bg-stone-900/40 opacity-55'
                        }`}
                      >
                        <td className="py-2.5 px-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.profile.enabledForProduction}
                            onChange={(e) =>
                              updateProductDossier(pid, (d) => ({
                                ...d,
                                enabledForProduction: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-emerald-700 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-2.5 min-w-[180px]">
                          <button
                            type="button"
                            onClick={() => handleSelectProductDossier(row.product)}
                            className="text-right group"
                          >
                            <div className="font-bold text-stone-900 dark:text-stone-100 group-hover:text-emerald-700 truncate max-w-[205px]">
                              {row.product.name}
                            </div>
                            <div className="text-[10px] font-mono text-stone-500 flex items-center gap-1" dir="ltr">
                              <FileJson className="w-3 h-3 text-emerald-700 shrink-0" />
                              <span className="truncate max-w-[180px]">{row.dossier.fileName}</span>
                            </div>
                          </button>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <button
                            type="button"
                            onClick={() => handleSelectProductDossier(row.product)}
                            className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-bold border border-indigo-200 dark:border-indigo-800"
                          >
                            {row.batchCount.toLocaleString('fa-IR')} بچ
                          </button>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-stone-900 dark:text-stone-100">
                          {row.allocatedMonthlyCapacityKg.toLocaleString('fa-IR')} {row.unitLabel}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <span className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 font-bold">
                            {row.capacitySharePercent.toLocaleString('fa-IR')}٪
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-left font-mono font-bold">
                          {row.rawMaterialsPerUnit.toLocaleString('fa-IR')} ت
                        </td>
                        <td className="py-2.5 px-2 text-left font-mono">
                          {row.packagingEnergyPerUnit.toLocaleString('fa-IR')} ت
                        </td>
                        <td className="py-2.5 px-2 text-left font-mono">
                          <div className="font-bold text-indigo-800 dark:text-indigo-300">
                            {row.totalOverheadPerUnit.toLocaleString('fa-IR')} ت
                          </div>
                          <div className="text-[9.5px] text-stone-500">
                            پرسنل {row.laborPerUnit.toLocaleString('fa-IR')} + مکان {(row.facilityRentPerUnit + row.utilitiesPerUnit).toLocaleString('fa-IR')}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-left font-mono">
                          <span className="font-extrabold text-emerald-800 dark:text-emerald-300 text-xs">
                            {row.totalUnitCost.toLocaleString('fa-IR')} ت
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          <div className="font-extrabold text-stone-900 dark:text-stone-100">
                            {row.suggestedSellingPrice.toLocaleString('fa-IR')} ت
                          </div>
                          <div className="text-[9.5px] text-emerald-700 dark:text-emerald-400">
                            با {row.targetMarginPercent}٪ سود هدف
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-left font-mono">
                          <div className="flex items-center justify-end gap-1.5">
                            <div>
                              <div className="font-bold text-amber-800 dark:text-amber-300">
                                {row.monthlyTotalProductionCost.toLocaleString('fa-IR')} ت
                              </div>
                              <div className="text-[9.5px] text-stone-500">
                                سهم {row.totalCostSharePercent.toLocaleString('fa-IR')}٪ کل
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadSingleProductFile(pid)}
                              title={`دانلود فایل مجزای ${row.dossier.fileName}`}
                              className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-emerald-100 text-stone-600 dark:text-stone-300"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-stone-100 dark:bg-stone-800/95 border-t-2 border-stone-300 dark:border-stone-700 font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  <tr>
                    <td className="py-3 px-2.5 text-center" colSpan={2}>
                      جمع کل دوره ({productionMatrix.enabledCount.toLocaleString('fa-IR')} محصول فعال)
                    </td>
                    <td className="py-3 px-2 text-center font-mono">
                      {productionMatrix.totalBatchCount.toLocaleString('fa-IR')} بچ
                    </td>
                    <td className="py-3 px-2 text-center font-mono">
                      {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')}
                    </td>
                    <td className="py-3 px-2 text-center font-mono">۱۰۰٪</td>
                    <td className="py-3 px-2 text-center text-[10px] text-stone-500" colSpan={2}>
                      متغیر کل: {productionMatrix.totalMonthlyVariableCost.toLocaleString('fa-IR')} ت
                    </td>
                    <td className="py-3 px-2 text-left font-mono text-indigo-800 dark:text-indigo-300">
                      {productionMatrix.monthlyFixedOverheadTotal.toLocaleString('fa-IR')} ت
                    </td>
                    <td className="py-3 px-2 text-left font-mono text-emerald-800 dark:text-emerald-300">
                      میانگین: {productionMatrix.blendedCostPerKg.toLocaleString('fa-IR')} ت
                    </td>
                    <td className="py-3 px-2 text-center text-[10px]">
                      فروش کل: {productionMatrix.totalMonthlyProjectedRevenue.toLocaleString('fa-IR')} ت
                    </td>
                    <td className="py-3 px-2.5 text-left font-mono text-emerald-700 dark:text-emerald-400">
                      {productionMatrix.totalMonthlyProjectedProfit.toLocaleString('fa-IR')} ت سود
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Per-Product Separate File Selector Cards + Independent Batches Manager */}
        {calculatorSectionMode !== 'matrix' && resolvedSelectedProduct && selectedDossier && (
          <div className="space-y-5 pt-4 border-t border-stone-200 dark:border-stone-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-extrabold text-stone-900 dark:text-stone-100">
                  ۱. انتخاب فایل مجزای محصول جهت تنظیم فرمول و بچ‌های مستقل آن:
                </label>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  تغییرات هر محصول فقط داخل فایل اختصاصی همان کالا ذخیره می‌شود.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadSingleProductFile(resolvedSelectedProduct.id)}
                className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود فایل JSON این محصول</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {productionMatrix.rows.map((row) => {
                const isSelected = resolvedSelectedProduct.id === row.product.id;
                return (
                  <button
                    key={row.product.id}
                    type="button"
                    onClick={() => handleSelectProductDossier(row.product)}
                    className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50/75 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 ring-2 ring-emerald-600/30 shadow-xs'
                        : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 bg-stone-50/50 dark:bg-stone-800/40 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold">{row.product.name}</div>
                        <div className="text-[10px] font-mono text-stone-500 mt-0.5" dir="ltr">
                          {row.dossier.fileName}
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                    </div>

                    <div className="grid grid-cols-3 gap-1 pt-2 border-t border-stone-200/70 dark:border-stone-700/60 text-[10px] font-mono">
                      <div>
                        <span className="text-stone-400 block">بچ‌ها</span>
                        <strong className="text-stone-900 dark:text-stone-100">
                          {row.batchCount.toLocaleString('fa-IR')} بچ ({row.allocatedMonthlyCapacityKg.toLocaleString('fa-IR')})
                        </strong>
                      </div>
                      <div>
                        <span className="text-stone-400 block">تمام‌شده</span>
                        <strong className="text-emerald-800 dark:text-emerald-300">
                          {row.totalUnitCost.toLocaleString('fa-IR')} ت
                        </strong>
                      </div>
                      <div>
                        <span className="text-stone-400 block">قیمت نهایی</span>
                        <strong className="text-amber-800 dark:text-amber-300">
                          {row.suggestedSellingPrice.toLocaleString('fa-IR')} ت
                        </strong>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Independent Batches Manager for the Selected Product */}
            <div className="p-4 sm:p-5 rounded-2xl bg-stone-50/80 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    <FileJson className="w-4 h-4 text-emerald-700" />
                    <span>
                      بچ‌های مستقل «{resolvedSelectedProduct.name}» در {draftConfig.activePeriodLabel || 'دوره جاری'}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    جمع بچ‌های این محصول: <strong>{(selectedMatrixRow?.allocatedMonthlyCapacityKg || 0).toLocaleString('fa-IR')} {selectedUnitLabel}</strong> · ضریب تبدیل خوراک: <strong>{selectedDossier.conversionFactor}x</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddBatchForProduct(resolvedSelectedProduct)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>افزودن بچ جدید برای این محصول</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {selectedDossier.batches.map((batch, bIdx) => {
                  const isBatchFocused = selectedBatch?.id === batch.id;
                  return (
                    <div
                      key={batch.id}
                      onClick={() => setSelectedBatchId(batch.id)}
                      className={`p-3 rounded-xl border transition-all grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-center cursor-pointer ${
                        isBatchFocused
                          ? 'bg-white dark:bg-stone-900 border-emerald-600 ring-1 ring-emerald-500/40 shadow-2xs'
                          : 'bg-white/70 dark:bg-stone-900/60 border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      <div>
                        <label className="block text-[10px] text-stone-400 mb-0.5">
                          کد بچ #{(bIdx + 1).toLocaleString('fa-IR')}
                        </label>
                        <input
                          type="text"
                          value={batch.batchCode}
                          onChange={(e) =>
                            handleUpdateDossierBatchField(
                              resolvedSelectedProduct.id,
                              batch.id,
                              'batchCode',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono font-bold text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-stone-400 mb-0.5">دوره</label>
                        <input
                          type="text"
                          value={batch.periodLabel}
                          onChange={(e) =>
                            handleUpdateDossierBatchField(
                              resolvedSelectedProduct.id,
                              batch.id,
                              'periodLabel',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-stone-400 mb-0.5">تاریخ شروع</label>
                        <input
                          type="text"
                          value={batch.startDate}
                          onChange={(e) =>
                            handleUpdateDossierBatchField(
                              resolvedSelectedProduct.id,
                              batch.id,
                              'startDate',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-stone-400 mb-0.5">
                          مقدار تولید ({selectedUnitLabel})
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          value={getInputValue(`batch-qty-${batch.id}`, batch.targetOutputKg)}
                          onChange={(e) =>
                            handleUpdateDossierBatchField(
                              resolvedSelectedProduct.id,
                              batch.id,
                              'targetOutputKg',
                              Math.max(0, parseNum(e.target.value)),
                              `batch-qty-${batch.id}`,
                              e.target.value
                            )
                          }
                          onBlur={() => handleBlurTextNumber(`batch-qty-${batch.id}`)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono font-extrabold text-center text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-stone-400 mb-0.5">وضعیت</label>
                        <select
                          value={batch.status}
                          onChange={(e) =>
                            handleUpdateDossierBatchField(
                              resolvedSelectedProduct.id,
                              batch.id,
                              'status',
                              e.target.value as ProductBatchRecord['status']
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                        >
                          <option value="planned">برنامه‌ریزی</option>
                          <option value="in_progress">در حال تولید</option>
                          <option value="completed">تکمیل‌شده</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 sm:pt-3">
                        <span
                          className={`text-[10.5px] font-bold px-2 py-1 rounded-md ${
                            isBatchFocused
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : 'text-stone-400'
                          }`}
                        >
                          {isBatchFocused ? '✓ بچ فعال محاسبه' : 'انتخاب بچ'}
                        </span>
                        {selectedDossier.batches.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteBatchForProduct(resolvedSelectedProduct.id, batch.id);
                            }}
                            title="حذف این بچ"
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Batch Parameters (WITHOUT Coffee Grounds Percentage Card) */}
            {selectedBatch && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                {/* Target Output of Focused Batch */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-stone-900 dark:text-stone-100">
                    هدف تولید محصول نهایی این بچ ({selectedBatch.batchCode})
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="rtl"
                      value={getInputValue(`batch-qty-${selectedBatch.id}`, selectedBatch.targetOutputKg)}
                      onChange={(e) =>
                        handleUpdateDossierBatchField(
                          resolvedSelectedProduct.id,
                          selectedBatch.id,
                          'targetOutputKg',
                          Math.max(0, parseNum(e.target.value)),
                          `batch-qty-${selectedBatch.id}`,
                          e.target.value
                        )
                      }
                      onBlur={() => handleBlurTextNumber(`batch-qty-${selectedBatch.id}`)}
                      className="w-full px-4 py-2.5 bg-stone-50 dark:bg-stone-800/60 border border-stone-300 dark:border-stone-700 rounded-lg text-lg font-bold font-mono text-stone-900 dark:text-stone-100 text-right focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <span className="absolute left-3 top-3 text-xs font-medium text-stone-400">
                      {selectedUnitLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <span className="text-[11px] text-stone-400 ml-1">پیش‌فرض:</span>
                    {quickPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          handleUpdateDossierBatchField(
                            resolvedSelectedProduct.id,
                            selectedBatch.id,
                            'targetOutputKg',
                            preset,
                            `batch-qty-${selectedBatch.id}`,
                            String(preset)
                          )
                        }
                        className={`text-[11px] font-mono px-2 py-0.5 rounded transition-colors ${
                          selectedBatch.targetOutputKg === preset
                            ? 'bg-emerald-800 text-white font-bold'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200'
                        }`}
                      >
                        {preset.toLocaleString('fa-IR')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Batch Code, Date & Conversion Factor */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-900 dark:text-stone-100">
                    <label>کد رهگیری، تاریخ شروع و ضریب خوراک پرونده</label>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateDossierBatchField(
                          resolvedSelectedProduct.id,
                          selectedBatch.id,
                          'startDate',
                          getCurrentPersianDate()
                        )
                      }
                      className="text-[11px] text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1 font-sans"
                    >
                      <Calendar className="w-3 h-3" />
                      <span>امروز سیستم</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      dir="rtl"
                      value={selectedBatch.batchCode}
                      onChange={(e) =>
                        handleUpdateDossierBatchField(
                          resolvedSelectedProduct.id,
                          selectedBatch.id,
                          'batchCode',
                          e.target.value
                        )
                      }
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800/60 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                      placeholder="کد محموله"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={selectedBatch.startDate}
                      onChange={(e) =>
                        handleUpdateDossierBatchField(
                          resolvedSelectedProduct.id,
                          selectedBatch.id,
                          'startDate',
                          e.target.value
                        )
                      }
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800/60 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                      placeholder="۱۴۰۵/۰۹/۰۵"
                    />
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={getInputValue(`conv-${resolvedSelectedProduct.id}`, selectedDossier.conversionFactor)}
                        onChange={(e) => {
                          setStrInputs((prev) => ({
                            ...prev,
                            [`conv-${resolvedSelectedProduct.id}`]: e.target.value,
                          }));
                          const cf = Math.max(0.1, Math.min(10, parseNum(e.target.value) || 1));
                          updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                            ...d,
                            conversionFactor: cf,
                          }));
                        }}
                        onBlur={() => handleBlurTextNumber(`conv-${resolvedSelectedProduct.id}`)}
                        title="ضریب خوراک ورودی به محصول نهایی"
                        className="w-full px-2 py-2 bg-stone-50 dark:bg-stone-800/60 border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-mono font-bold text-center"
                      />
                      <span className="text-[9.5px] text-stone-400 block text-center mt-0.5">ضریب تبدیل (x)</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-stone-500 flex items-center justify-between gap-2">
                    <span>فایل مستقل: {selectedDossier.fileName}</span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-bold inline-flex items-center gap-1">
                      <span>ضریب خوراک فایل: {selectedDossier.conversionFactor}x</span>
                      <FieldHelpTooltip
                        title="ضریب تبدیل خوراک (Conversion Factor)"
                        text="مشخص می‌کند برای تولید ۱ واحد محصول نهایی، چند واحد ماده اولیه خام مصرف می‌شود. مثلاً ضریب ۱.۸ یعنی برای ۱۰۰۰ کیلو ورمیکمپوست سرندشده به ۱۸۰۰ کیلو خوراک ورودی نیاز است."
                        example="ورمیکمپوست: ۱.۸ تا ۲.۲ | کمپوست حرارتی: ۱.۶ | ورمی‌تی مایع: ۰.۳۵"
                      />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: Per-Product Raw Materials Formula & Workshop Product Inputs    */}
      {/* ========================================================================= */}
      {selectedDossier && resolvedSelectedProduct && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1">
                <Package className="w-4 h-4" />
                <span>فرمول مواد اولیه اختصاصی «{resolvedSelectedProduct.name}»</span>
              </div>
              <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
                ترکیب مواد اولیه فایل این محصول (بازتراز دقیق ۱۰۰٪)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleNormalizeAllRatios}
                className="flex items-center justify-center gap-1.5 px-3 py-2 border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>بازتراز دقیق به ۱۰۰٪</span>
              </button>
              <button
                type="button"
                onClick={handleResetSelectedDossierFormula}
                className="flex items-center justify-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-stone-500" />
                <span>بازنشانی فرمول این کالا</span>
              </button>
              <select
                value={selectedDossier.linkedFormulaType}
                onChange={(e) => handleResetToStandardFormulaByType(e.target.value as ProductType)}
                className="px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 rounded-lg text-xs font-bold"
                title="تغییر الگوی استاندارد فرمول این کالا"
              >
                {(Object.keys(PRODUCT_TYPES_INFO) as ProductType[]).map((k) => (
                  <option key={k} value={k}>
                    الگو: {PRODUCT_TYPES_INFO[k].title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleOpenAddMaterial}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن ماده اولیه جدید</span>
              </button>
            </div>
          </div>

          {/* Scientific Formula Diagnostics Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800">
              <div className="text-[10.5px] text-stone-500 font-semibold">تراز کل فرمول توده</div>
              <div className="text-sm font-extrabold font-mono text-emerald-800 dark:text-emerald-300 mt-0.5">
                {scientificMixMetrics.totalPct.toLocaleString('fa-IR')}٪ ({formulation.activeMaterialsBreakdown.length.toLocaleString('fa-IR')} ماده فعال)
              </div>
            </div>
            <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800">
              <div className="text-[10.5px] text-stone-500 font-semibold">رطوبت میانگین وزنی ورودی</div>
              <div
                className={`text-sm font-extrabold font-mono mt-0.5 ${
                  scientificMixMetrics.isMoistureOptimal ? 'text-sky-700 dark:text-sky-300' : 'text-amber-700'
                }`}
              >
                {scientificMixMetrics.weightedMoisture.toLocaleString('fa-IR')}٪
              </div>
            </div>
            <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800">
              <div className="text-[10.5px] text-stone-500 font-semibold">نسبت کربن / ازت / معدنی</div>
              <div className="text-[11px] font-bold font-mono text-stone-800 dark:text-stone-200 mt-1">
                کربن {scientificMixMetrics.carbonShare}٪ · ازت {scientificMixMetrics.nitrogenShare}٪ · معدنی {scientificMixMetrics.mineralShare}٪
              </div>
            </div>
            <div
              className={`p-3 rounded-xl border ${
                scientificMixMetrics.isBalancedFormula
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="text-[10.5px] font-semibold flex items-center gap-1">
                <Beaker className="w-3.5 h-3.5" />
                <span>ارزیابی مهندسی فرمول</span>
              </div>
              <div className="text-xs font-extrabold mt-0.5">
                {scientificMixMetrics.isBalancedFormula
                  ? 'اصولی، متعادل و آماده فرآوری ✓'
                  : 'نیازمند بازتراز یا کنترل درصدهای ترکیب'}
              </div>
            </div>
          </div>

          {/* Add Material Panel: Select from Workshop Products OR Define Custom Raw Material */}
          {isAddingMaterial && (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border-2 border-emerald-300 dark:border-emerald-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-950 dark:text-emerald-200">
                <span>افزودن ماده اولیه جدید به فایل «{resolvedSelectedProduct.name}» (با بازتراز خودکار ۱۰۰٪)</span>
                <button
                  type="button"
                  onClick={() => setIsAddingMaterial(false)}
                  className="text-stone-500 hover:text-stone-700 text-xs px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                >
                  انصراف
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAddMatMode('workshop_product');
                    if (selectedSourceProductId) {
                      applySelectedWorkshopProduct(selectedSourceProductId, sourcePriceBasis);
                    } else if (effectiveProducts[0]) {
                      applySelectedWorkshopProduct(effectiveProducts[0].id, sourcePriceBasis);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    addMatMode === 'workshop_product'
                      ? 'bg-emerald-800 text-white'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-700'
                  }`}
                >
                  انتخاب مستقیم از محصولات کارگاه ({effectiveProducts.length.toLocaleString('fa-IR')} کالا)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMatMode('custom');
                    setSelectedSourceProductId('');
                    setNewMatName('');
                    setNewMatRole('');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    addMatMode === 'custom'
                      ? 'bg-emerald-800 text-white'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-700'
                  }`}
                >
                  تعریف ماده اولیه آزاد / بیرون کارگاه
                </button>
              </div>

              {addMatMode === 'workshop_product' && (
                <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 space-y-3 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 mb-1 font-bold">
                        انتخاب محصول از سبد تولیدات و فروشگاه کارگاه
                      </label>
                      <select
                        value={selectedSourceProductId}
                        onChange={(e) => applySelectedWorkshopProduct(e.target.value, sourcePriceBasis)}
                        className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-right font-semibold"
                      >
                        {effectiveProducts.map((p) => {
                          const row = productionMatrix.rowsByProductId[p.id];
                          return (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.baseUnitLabel || 'کیلوگرم'} — تمام‌شده: {(row?.totalUnitCost || 0).toLocaleString('fa-IR')} ت)
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 mb-1 font-bold">
                        مبنای نرخ‌گذاری انتقال به فرمول
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSourcePriceBasis('production_cost');
                            if (selectedSourceProductId) {
                              applySelectedWorkshopProduct(selectedSourceProductId, 'production_cost');
                            }
                          }}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors ${
                            sourcePriceBasis === 'production_cost'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                          }`}
                        >
                          بهای تمام‌شده کارگاه (داخلی)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSourcePriceBasis('catalog_price');
                            if (selectedSourceProductId) {
                              applySelectedWorkshopProduct(selectedSourceProductId, 'catalog_price');
                            }
                          }}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors ${
                            sourcePriceBasis === 'catalog_price'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                          }`}
                        >
                          قیمت فروش کاتالوگ
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <div className="lg:col-span-2">
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">
                    نام ماده اولیه
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={newMatName}
                    onChange={(e) => setNewMatName(e.target.value)}
                    placeholder="مثلاً: کلش گندم خردشده یا محصول کارگاه"
                    className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-right"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">
                    سهم در فرمول (٪)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="rtl"
                    value={newMatRatio}
                    onChange={(e) => setNewMatRatio(e.target.value)}
                    placeholder="10"
                    className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-right font-mono"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">
                    قیمت هر واحد (تومان)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="rtl"
                    value={newMatPrice}
                    onChange={(e) => setNewMatPrice(e.target.value)}
                    placeholder="5000"
                    className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-right font-mono"
                  />
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">
                    واحد / رطوبت٪
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={newMatUnit}
                      onChange={(e) => setNewMatUnit(e.target.value as 'kg' | 'liter')}
                      className="px-2 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-right"
                    >
                      <option value="kg">کیلو</option>
                      <option value="liter">لیتر</option>
                    </select>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={newMatMoisture}
                      onChange={(e) => setNewMatMoisture(e.target.value)}
                      placeholder="35"
                      title="رطوبت ماده ورودی (درصد)"
                      className="px-2 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-center font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">
                    دسته‌بندی علمی
                  </label>
                  <select
                    value={newMatCategory}
                    onChange={(e) => setNewMatCategory(e.target.value as CustomRawMaterial['category'])}
                    className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-right"
                  >
                    <option value="carbon">کربنی / ساختاری</option>
                    <option value="nitrogen">نیتروژنی / محرک</option>
                    <option value="mineral">معدنی / زئولیت و بافر</option>
                    <option value="starter">استارتر / باکتریایی</option>
                    <option value="additive">افزودنی خاص</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleAddCustomMaterial}
                  disabled={!newMatName.trim()}
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-bold rounded-lg text-xs flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>افزودن به فرمول و بازتراز خودکار ۱۰۰٪</span>
                </button>
              </div>
            </div>
          )}

          {/* Raw Materials Grid with Individual Checkboxes */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(selectedDossier.rawMaterials || []).map((mat) => {
              const isCustom = mat.id.startsWith('mat-custom');
              const breakdown = formulation.activeMaterialsBreakdown.find((m) => m.id === mat.id);

              return (
                <div
                  key={mat.id}
                  className={`p-4 rounded-xl border transition-all text-right ${
                    mat.enabled
                      ? 'border-emerald-600/40 bg-white dark:bg-stone-900 shadow-xs'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 opacity-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-stone-900 dark:text-stone-100">
                      <input
                        type="checkbox"
                        checked={mat.enabled}
                        onChange={() => handleToggleMaterial(mat.id)}
                        className="w-4 h-4 text-emerald-700 rounded focus:ring-emerald-600"
                      />
                      <span>{mat.name}</span>
                    </label>

                    <div className="flex items-center gap-1 shrink-0">
                      {mat.sourceProductId && (
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold">
                          محصول کارگاه
                        </span>
                      )}
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(mat.id)}
                          className="p-1 text-stone-400 hover:text-red-600 rounded transition-colors"
                          title="حذف ماده"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="text-[10px] px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 font-mono">
                        {mat.category}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-stone-500 mb-3 min-h-[30px] line-clamp-2">
                    {mat.roleDescription}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                    <div>
                      <div className="text-[10px] text-stone-400 mb-0.5">درصد سهم در توده</div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="rtl"
                          disabled={!mat.enabled}
                          value={getInputValue(`mat-ratio-${mat.id}`, mat.ratioPercent)}
                          onChange={(e) => {
                            setStrInputs((prev) => ({
                              ...prev,
                              [`mat-ratio-${mat.id}`]: e.target.value,
                            }));
                            handleUpdateMaterial(mat.id, 'ratioPercent', parseNum(e.target.value), true);
                          }}
                          onBlur={() => {
                            handleBlurTextNumber(`mat-ratio-${mat.id}`);
                            setStrInputs((prevStr) => {
                              const nextStr = { ...prevStr };
                              for (const k of Object.keys(nextStr)) {
                                if (k.startsWith('mat-ratio-')) delete nextStr[k];
                              }
                              return nextStr;
                            });
                          }}
                          className="w-full px-2 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded text-xs font-mono font-bold text-right"
                        />
                        <span className="absolute left-1.5 top-1 text-[10px] text-stone-400">٪</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] text-stone-400 mb-0.5">
                        قیمت خرید (تومان/{mat.unit === 'liter' ? 'L' : 'kg'})
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="rtl"
                          disabled={!mat.enabled}
                          value={getInputValue(`mat-price-${mat.id}`, mat.pricePerUnit)}
                          onChange={(e) => {
                            setStrInputs((prev) => ({
                              ...prev,
                              [`mat-price-${mat.id}`]: e.target.value,
                            }));
                            handleUpdateMaterial(mat.id, 'pricePerUnit', parseNum(e.target.value));
                          }}
                          onBlur={() => handleBlurTextNumber(`mat-price-${mat.id}`)}
                          className="w-full px-2 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded text-xs font-mono font-bold text-right"
                        />
                        <span className="absolute left-1.5 top-1 text-[10px] text-stone-400">ت</span>
                      </div>
                    </div>
                  </div>

                  {mat.enabled && breakdown && (
                    <div className="mt-3 pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] font-mono text-emerald-800 dark:text-emerald-400">
                      <span>
                        مصرف در بچ: {breakdown.weightKg.toLocaleString('fa-IR')} {mat.unit === 'liter' ? 'لیتر' : 'کیلوگرم'} ({breakdown.ratioPercent}٪)
                      </span>
                      <span className="font-bold">{breakdown.totalCost.toLocaleString('fa-IR')} ت</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3 bg-stone-50 dark:bg-stone-800/40 rounded-xl text-xs text-stone-600 dark:text-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-stone-200 dark:border-stone-800">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              <span>
                فرمول فایل <strong>{selectedDossier.fileName}</strong> با{' '}
                <strong>{formulation.activeMaterialsBreakdown.length} ماده فعال</strong> بر مبنای{' '}
                <strong>دقیقاً ۱۰۰٪</strong> تراز است.
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-stone-400">مجموع خوراک خام ورودی این بچ:</span>
              <span className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                {formulation.totalRawFeedKg.toLocaleString('fa-IR')} {selectedUnitLabel}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: Pooled Workshop Overhead + Direct Product Packaging & Energy   */}
      {/* ========================================================================= */}
      {selectedDossier && resolvedSelectedProduct && (
        <div className="bg-white dark:bg-stone-900 border-2 border-emerald-600/30 dark:border-emerald-500/20 rounded-xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1">
                <Users className="w-4 h-4" />
                <span>تسهیم سربار کل کارگاه روی بچ‌های دوره + هزینه‌های مستقیم فایل «{resolvedSelectedProduct.name}»</span>
              </div>
              <h2 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
                هزینه‌های عمومی مشترک کارگاه + بسته‌بندی و عملیات مستقیم این محصول
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                فقط حقوق پرسنل، اجاره مکان و قبوض کارگاه بین جمع کل تولید بچ‌های دوره همه کالاها ({productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} واحد) تقسیم می‌شوند؛ بسته‌بندی و عملیات از فایل مستقل این کالا خوانده می‌شوند.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenPersonnelModal}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap shadow-xs"
            >
              <Users className="w-4 h-4" />
              <span>مدیریت و ویرایش پرسنل ({formulation.activePersonnelCount} نفر فعال)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Workshop Shared Payroll */}
            <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-xl border border-indigo-200 dark:border-indigo-900 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-indigo-950 dark:text-indigo-200">
                <span>حقوق کل پرسنل کارگاه (مشترک)</span>
                <button
                  type="button"
                  onClick={onOpenPersonnelModal}
                  className="text-[10px] text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  ویرایش پرسنل
                </button>
              </div>
              <div className="text-xl font-extrabold font-mono text-indigo-900 dark:text-indigo-200">
                {formulation.monthlyLaborPayrollTotal.toLocaleString('fa-IR')}
                <span className="text-xs font-sans text-indigo-700 dark:text-indigo-400 mr-1.5 font-normal">
                  تومان/دوره
                </span>
              </div>
              <div className="text-[10px] text-stone-500 font-mono">
                سهم در هر ۱ {selectedUnitLabel}: {formulation.laborCostPerKgFinished.toLocaleString('fa-IR')} ت
              </div>
            </div>

            {/* Workshop Shared Rent */}
            <div className="p-4 bg-stone-50 dark:bg-stone-800/40 rounded-xl border border-stone-200 dark:border-stone-800 space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
                اجاره مکان و سوله کارگاه (مشترک کل کالاها)
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  dir="rtl"
                  value={getInputValue('monthlyFacilityRent', draftConfig.monthlyFacilityRent)}
                  onChange={(e) => handleTextNumberChange('monthlyFacilityRent', e.target.value)}
                  onBlur={() => handleBlurTextNumber('monthlyFacilityRent')}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-sm font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                />
                <span className="absolute left-2.5 top-2 text-[10px] text-stone-400 font-sans">تومان/دوره</span>
              </div>
              <div className="text-[10px] text-stone-500 font-mono">
                سهم در هر ۱ {selectedUnitLabel}: {formulation.rentCostPerKgFinished.toLocaleString('fa-IR')} ت
              </div>
            </div>

            {/* Workshop Shared Utilities */}
            <div className="p-4 bg-stone-50 dark:bg-stone-800/40 rounded-xl border border-stone-200 dark:border-stone-800 space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
                قبوض آب، برق، گاز و استهلاک (مشترک کل کالاها)
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  dir="rtl"
                  value={getInputValue('monthlyUtilitiesAndMisc', draftConfig.monthlyUtilitiesAndMisc)}
                  onChange={(e) => handleTextNumberChange('monthlyUtilitiesAndMisc', e.target.value)}
                  onBlur={() => handleBlurTextNumber('monthlyUtilitiesAndMisc')}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-sm font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                />
                <span className="absolute left-2.5 top-2 text-[10px] text-stone-400 font-sans">تومان/دوره</span>
              </div>
              <div className="text-[10px] text-stone-500 font-mono">
                سهم در هر ۱ {selectedUnitLabel}: {formulation.utilitiesCostPerKgFinished.toLocaleString('fa-IR')} ت
              </div>
            </div>

            {/* Direct Packaging for THIS product */}
            <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800 space-y-1.5">
              <label className="text-xs font-bold text-amber-950 dark:text-amber-200 block">
                بسته‌بندی و کیسه اختصاصی این محصول (هر ۱ {selectedUnitLabel})
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  dir="rtl"
                  value={getInputValue(
                    `pack-${resolvedSelectedProduct.id}`,
                    selectedDossier.costPackagingPerUnit
                  )}
                  onChange={(e) => {
                    setStrInputs((prev) => ({
                      ...prev,
                      [`pack-${resolvedSelectedProduct.id}`]: e.target.value,
                    }));
                    updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                      ...d,
                      costPackagingPerUnit: Math.max(0, parseNum(e.target.value)),
                    }));
                  }}
                  onBlur={() => handleBlurTextNumber(`pack-${resolvedSelectedProduct.id}`)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 rounded-lg text-sm font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                />
                <span className="absolute left-2.5 top-2 text-[10px] text-stone-400 font-sans">تومان</span>
              </div>
              <div className="text-[10px] text-amber-800 dark:text-amber-400 font-mono">
                کل بسته‌بندی بچ: {formulation.totalPackagingCost.toLocaleString('fa-IR')} ت
              </div>
            </div>

            {/* Direct Processing Energy for THIS product */}
            <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800 space-y-1.5">
              <label className="text-xs font-bold text-amber-950 dark:text-amber-200 block">
                فرآوری، سرند و بارگیری اختصاصی این محصول (هر ۱ {selectedUnitLabel})
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  dir="rtl"
                  value={getInputValue(
                    `energy-${resolvedSelectedProduct.id}`,
                    selectedDossier.costProcessingEnergyPerUnit
                  )}
                  onChange={(e) => {
                    setStrInputs((prev) => ({
                      ...prev,
                      [`energy-${resolvedSelectedProduct.id}`]: e.target.value,
                    }));
                    updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                      ...d,
                      costProcessingEnergyPerUnit: Math.max(0, parseNum(e.target.value)),
                    }));
                  }}
                  onBlur={() => handleBlurTextNumber(`energy-${resolvedSelectedProduct.id}`)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 rounded-lg text-sm font-mono font-bold text-stone-900 dark:text-stone-100 text-right"
                />
                <span className="absolute left-2.5 top-2 text-[10px] text-stone-400 font-sans">تومان</span>
              </div>
              <div className="text-[10px] text-amber-800 dark:text-amber-400 font-mono">
                کل عملیات بچ: {formulation.totalLaborEnergyCost.toLocaleString('fa-IR')} ت
              </div>
            </div>

            {/* Total Workshop Pool Basis */}
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-300 dark:border-emerald-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span>جمع کل بچ‌های دوره کل کارگاه</span>
                <span className="text-[9.5px] bg-emerald-800 text-white px-1.5 py-0.5 rounded font-mono">
                  {productionMatrix.totalBatchCount.toLocaleString('fa-IR')} بچ
                </span>
              </div>
              <div className="text-xl font-extrabold font-mono text-emerald-900 dark:text-emerald-200">
                {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')}
                <span className="text-xs font-sans text-emerald-700 dark:text-emerald-400 mr-1.5 font-normal">
                  واحد/دوره
                </span>
              </div>
              <div className="text-[10px] text-emerald-800 dark:text-emerald-300 font-mono">
                سهم این محصول از کل دوره: {selectedMatrixRow?.capacitySharePercent || 0}٪
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 4: Final Complete Cost Estimation & Profit Breakdown              */}
      {/* ========================================================================= */}
      {selectedDossier && resolvedSelectedProduct && (
        <div className="bg-white dark:bg-stone-900 border-2 border-stone-200 dark:border-stone-800 rounded-xl p-6 lg:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-400 mb-1">
                <TrendingUp className="w-4 h-4" />
                <span>برآورد نهایی فایل «{resolvedSelectedProduct.name}» با سرشکن کل دوره</span>
              </div>
              <h2 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
                بهای تمام‌شده، قیمت نهایی پیشنهادی و ریز کامل هزینه‌های بچ
              </h2>
              <p className="text-xs text-stone-500 mt-1">
                مواد اولیه و بسته‌بندی فایل این کالا + سهم سربار کارگاه بر مبنای مجموع بچ‌های کل کالاها با سود هدف {selectedDossier.targetMarginPercent}٪.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-stone-400">سود هدف این کالا:</span>
              {[20, 30, 35, 45, 50].map((margin) => (
                <button
                  key={margin}
                  type="button"
                  onClick={() =>
                    updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                      ...d,
                      targetMarginPercent: margin,
                      isCustomSellingPrice: false,
                    }))
                  }
                  className={`px-2.5 py-1 text-xs rounded-lg font-mono transition-colors ${
                    selectedDossier.targetMarginPercent === margin
                      ? 'bg-emerald-800 text-white font-bold'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200'
                  }`}
                >
                  {margin}٪
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-xl p-5">
              <div className="text-xs text-emerald-800 dark:text-emerald-300 font-bold mb-1 flex items-center justify-between gap-1">
                <span>بهای تمام‌شده نهایی هر ۱ {selectedUnitLabel}</span>
                <FieldHelpTooltip
                  title="یکپارچگی بهای تمام‌شده نهایی"
                  text="این عدد جمع دقیق مواد اولیه، بسته‌بندی/عملیات و سرشکن هزینه‌های عمومی کارگاه است و با ستون «بهای تمام‌شده نهایی» جدول کل دوره و گزارش فروش کاملاً یکسان است."
                />
              </div>
              <div className="text-2xl lg:text-3xl font-extrabold font-mono text-emerald-900 dark:text-emerald-200">
                {formulation.costPerKgFinished.toLocaleString('fa-IR')}
                <span className="text-xs font-sans text-emerald-700 dark:text-emerald-400 mr-1.5 font-normal">
                  تومان
                </span>
              </div>
              <div className="mt-2 text-[10.5px] text-emerald-800 dark:text-emerald-400 font-mono leading-relaxed">
                مواد: {formulation.rawFeedCostPerKgFinished.toLocaleString('fa-IR')} ت · بسته‌بندی/عملیات:{' '}
                {unifiedPackAndEnergyPerUnit.toLocaleString('fa-IR')} ت · سربار کارگاه:{' '}
                {formulation.totalOverheadPerKgFinished.toLocaleString('fa-IR')} ت
              </div>
            </div>

            <div className="bg-stone-50 dark:bg-stone-800/40 border border-stone-300 dark:border-stone-700 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-stone-700 dark:text-stone-300 font-bold mb-1">
                <span>قیمت نهایی پیشنهادی ({selectedDossier.targetMarginPercent}٪ سود)</span>
                <button
                  type="button"
                  onClick={() => {
                    handleBlurTextNumber(`sell-${resolvedSelectedProduct.id}`);
                    updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                      ...d,
                      sellingPricePerUnit: formulation.suggestedSellingPricePerKg,
                      isCustomSellingPrice: false,
                    }));
                  }}
                  className="text-[10px] text-emerald-700 dark:text-emerald-400 hover:underline font-bold"
                >
                  اعمال پیشنهاد
                </button>
              </div>
              <div className="text-2xl lg:text-3xl font-extrabold font-mono text-stone-900 dark:text-stone-100">
                {formulation.suggestedSellingPricePerKg.toLocaleString('fa-IR')}
                <span className="text-xs font-sans text-stone-400 mr-1.5 font-normal">تومان</span>
              </div>
              <div className="mt-2 text-[11px] text-stone-500 font-mono">
                سود خالص هر {selectedUnitLabel}:{' '}
                {(formulation.suggestedSellingPricePerKg - formulation.costPerKgFinished).toLocaleString('fa-IR')}{' '}
                تومان
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border-2 border-emerald-500 rounded-xl p-5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-950 dark:text-emerald-200">
                <span>قیمت فروش اعمال‌شده کالا</span>
                {selectedDossier.isCustomSellingPrice ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleBlurTextNumber(`sell-${resolvedSelectedProduct.id}`);
                      updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                        ...d,
                        sellingPricePerUnit: formulation.suggestedSellingPricePerKg,
                        isCustomSellingPrice: false,
                      }));
                    }}
                    className="text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded font-mono hover:underline"
                  >
                    بازنشانی به پیشنهادی
                  </button>
                ) : (
                  <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded font-mono">
                    مطابق پیشنهادی
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  dir="rtl"
                  value={getInputValue(
                    `sell-${resolvedSelectedProduct.id}`,
                    selectedDossier.isCustomSellingPrice
                      ? selectedDossier.sellingPricePerUnit
                      : formulation.suggestedSellingPricePerKg
                  )}
                  onChange={(e) => {
                    setStrInputs((prev) => ({
                      ...prev,
                      [`sell-${resolvedSelectedProduct.id}`]: e.target.value,
                    }));
                    updateProductDossier(resolvedSelectedProduct.id, (d) => ({
                      ...d,
                      sellingPricePerUnit: Math.max(0, parseNum(e.target.value)),
                      isCustomSellingPrice: true,
                    }));
                  }}
                  onBlur={() => handleBlurTextNumber(`sell-${resolvedSelectedProduct.id}`)}
                  className="w-full px-2 py-1 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xl font-mono font-extrabold text-stone-900 dark:text-stone-100 text-right"
                />
                <span className="absolute left-2 top-2 text-xs text-stone-400 font-sans">تومان</span>
              </div>
              <div className="text-[10px] text-stone-400 font-mono">
                فروش کل این بچ: {formulation.projectedRevenue.toLocaleString('fa-IR')} ت
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5">
              <div className="text-xs text-stone-500 dark:text-stone-400 font-medium mb-1">
                سود خالص کل این بچ
              </div>
              <div
                className={`text-2xl lg:text-3xl font-extrabold font-mono ${
                  formulation.projectedGrossProfit >= 0
                    ? 'text-emerald-800 dark:text-emerald-400'
                    : 'text-rose-600'
                }`}
              >
                {formulation.projectedGrossProfit.toLocaleString('fa-IR')}
                <span className="text-xs font-sans text-stone-400 mr-1.5 font-normal">تومان</span>
              </div>
              <div className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400 font-bold font-mono">
                حاشیه سود: {formulation.profitMarginPercent}٪ (سر‌به‌سر:{' '}
                {formulation.breakEvenSellingPrice.toLocaleString('fa-IR')} ت)
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pt-2 rounded-xl border border-stone-200 dark:border-stone-800">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold border-b border-stone-200 dark:border-stone-700">
                  <th className="px-4 py-3">قلم هزینه و نهاده</th>
                  <th className="px-4 py-3">مقدار / مبنای سرشکن</th>
                  <th className="px-4 py-3">کل هزینه بچ</th>
                  <th className="px-4 py-3">سهم در ۱ {selectedUnitLabel}</th>
                  <th className="px-4 py-3">درصد از کل بهای تمام‌شده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800 font-sans tabular-nums">
                {formulation.activeMaterialsBreakdown.map((mat) => {
                  const shareOfTotal =
                    formulation.totalBatchProductionCost > 0
                      ? Math.round((mat.totalCost / formulation.totalBatchProductionCost) * 1000) / 10
                      : 0;
                  return (
                    <tr key={mat.id} className="hover:bg-stone-50/50 dark:hover:bg-stone-800/30">
                      <td className="px-4 py-3 font-bold text-stone-900 dark:text-stone-100">
                        {mat.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600 dark:text-stone-400">
                        {mat.weightKg.toLocaleString('fa-IR')} {mat.unit} ({mat.ratioPercent}٪ توده)
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-stone-900 dark:text-stone-100">
                        {mat.totalCost.toLocaleString('fa-IR')} تومان
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-800 dark:text-emerald-400">
                        {mat.unitCostPerKgFinished.toLocaleString('fa-IR')} ت
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600 dark:text-stone-400">
                        {shareOfTotal.toLocaleString('fa-IR')}٪
                      </td>
                    </tr>
                  );
                })}

                <tr className="bg-amber-50/40 dark:bg-amber-950/20">
                  <td className="px-4 py-3 font-bold text-amber-950 dark:text-amber-200">
                    بسته‌بندی، کیسه و لیبل اختصاصی این محصول
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-500">
                    {formulation.targetOutputKg.toLocaleString('fa-IR')} {selectedUnitLabel} × {selectedDossier.costPackagingPerUnit.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-amber-900 dark:text-amber-300">
                    {formulation.totalPackagingCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-amber-800 dark:text-amber-400">
                    {Math.round(selectedDossier.costPackagingPerUnit).toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono text-amber-700 dark:text-amber-300">
                    {formulation.totalBatchProductionCost > 0
                      ? `${(Math.round((formulation.totalPackagingCost / formulation.totalBatchProductionCost) * 1000) / 10).toLocaleString('fa-IR')}٪`
                      : '۰٪'}
                  </td>
                </tr>

                <tr className="bg-amber-50/30 dark:bg-amber-950/15">
                  <td className="px-4 py-3 font-bold text-amber-950 dark:text-amber-200">
                    عملیات مستقیم فرآوری، سرند و بارگیری
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-500">
                    {formulation.targetOutputKg.toLocaleString('fa-IR')} {selectedUnitLabel} × {selectedDossier.costProcessingEnergyPerUnit.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-amber-900 dark:text-amber-300">
                    {formulation.totalLaborEnergyCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-amber-800 dark:text-amber-400">
                    {Math.round(selectedDossier.costProcessingEnergyPerUnit).toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono text-amber-700 dark:text-amber-300">
                    {formulation.totalBatchProductionCost > 0
                      ? `${(Math.round((formulation.totalLaborEnergyCost / formulation.totalBatchProductionCost) * 1000) / 10).toLocaleString('fa-IR')}٪`
                      : '۰٪'}
                  </td>
                </tr>

                <tr className="bg-indigo-50/40 dark:bg-indigo-950/20">
                  <td className="px-4 py-3 font-bold text-indigo-950 dark:text-indigo-200">
                    سهم حقوق پرسنل کارگاه ({formulation.activePersonnelCount} نفر)
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-500">
                    سرشکن بر {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} واحد کل بچ‌های دوره
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-indigo-900 dark:text-indigo-300">
                    {formulation.totalBatchLaborCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-indigo-800 dark:text-indigo-400">
                    {formulation.laborCostPerKgFinished.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono text-indigo-700 dark:text-indigo-300">
                    {formulation.totalBatchProductionCost > 0
                      ? `${(Math.round((formulation.totalBatchLaborCost / formulation.totalBatchProductionCost) * 1000) / 10).toLocaleString('fa-IR')}٪`
                      : '۰٪'}
                  </td>
                </tr>

                <tr className="bg-purple-50/40 dark:bg-purple-950/20">
                  <td className="px-4 py-3 font-bold text-purple-950 dark:text-purple-200">
                    سهم اجاره مکان و سوله کارگاه
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-500">
                    سرشکن بر {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} واحد کل بچ‌های دوره
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-purple-900 dark:text-purple-300">
                    {formulation.totalBatchRentCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-purple-800 dark:text-purple-400">
                    {formulation.rentCostPerKgFinished.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono text-purple-700 dark:text-purple-300">
                    {formulation.totalBatchProductionCost > 0
                      ? `${(Math.round((formulation.totalBatchRentCost / formulation.totalBatchProductionCost) * 1000) / 10).toLocaleString('fa-IR')}٪`
                      : '۰٪'}
                  </td>
                </tr>

                <tr className="bg-teal-50/40 dark:bg-teal-950/20">
                  <td className="px-4 py-3 font-bold text-teal-950 dark:text-teal-200">
                    سهم قبوض آب، برق، گاز و استهلاک
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-500">
                    سرشکن بر {productionMatrix.totalMonthlyCapacityKg.toLocaleString('fa-IR')} واحد کل بچ‌های دوره
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-teal-900 dark:text-teal-300">
                    {formulation.totalBatchUtilitiesCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-teal-800 dark:text-teal-400">
                    {formulation.utilitiesCostPerKgFinished.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3 font-mono text-teal-700 dark:text-teal-300">
                    {formulation.totalBatchProductionCost > 0
                      ? `${(Math.round((formulation.totalBatchUtilitiesCost / formulation.totalBatchProductionCost) * 1000) / 10).toLocaleString('fa-IR')}٪`
                      : '۰٪'}
                  </td>
                </tr>

                <tr className="bg-stone-100 dark:bg-stone-800/80 font-bold text-stone-900 dark:text-stone-100 text-sm">
                  <td className="px-4 py-3.5">جمع کل بهای تمام‌شده و سود نهایی بچ</td>
                  <td className="px-4 py-3.5 font-mono text-xs">
                    {formulation.targetOutputKg.toLocaleString('fa-IR')} {selectedUnitLabel} ({currentProductInfo.title})
                  </td>
                  <td className="px-4 py-3.5 font-mono text-emerald-800 dark:text-emerald-400">
                    {formulation.totalBatchProductionCost.toLocaleString('fa-IR')} تومان
                  </td>
                  <td className="px-4 py-3.5 font-mono text-emerald-800 dark:text-emerald-400">
                    {formulation.costPerKgFinished.toLocaleString('fa-IR')} ت
                  </td>
                  <td className="px-4 py-3.5 text-xs text-stone-600 dark:text-stone-300 font-mono">
                    ۱۰۰٪ (سود هر واحد:{' '}
                    {(
                      (selectedDossier.isCustomSellingPrice
                        ? selectedDossier.sellingPricePerUnit
                        : formulation.suggestedSellingPricePerKg) - formulation.costPerKgFinished
                    ).toLocaleString('fa-IR')}{' '}
                    ت)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* ========================================================================= */}
          {/* PROFESSIONAL ENGINEERING & WHOLESALE PRICING TOOLKIT                    */}
          {/* ========================================================================= */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-amber-50/60 dark:from-stone-900 dark:via-stone-900 dark:to-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-emerald-200/70 dark:border-emerald-900/50">
              <div>
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                  <Beaker className="w-4 h-4" />
                  <span>جعبه ابزار مهندسی زیست‌فناوری، کنترل C:N و شبیه‌ساز پلکانی عمده‌فروشی</span>
                  <FieldHelpTooltip
                    title="ابزار مهندسی فرمول و قیمت‌گذاری عمده"
                    text="نسبت کربن به ازت (C:N) و رطوبت توده را پیش از آغاز بچ کنترل می‌کند و سود واقعی شما را در سفارش‌های خرد تا عمده ۱۰ تن شبیه‌سازی می‌نماید."
                    example="نسبت C:N طلایی بستر کرم بین ۲۵:۱ تا ۳۵:۱ و رطوبت هدف حدود ۵۵٪ تا ۶۸٪ است."
                  />
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                  توصیه‌های فنی بر پایه درصد مواد اولیه فعلی + محاسبه حاشیه سود پلکانی بر مبنای بهای تمام‌شده واحد ({unifiedUnitCost.toLocaleString('fa-IR')} ت)
                </p>
              </div>
              <button
                type="button"
                onClick={handleNormalizeAllRatios}
                className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>تراز خودکار نسبت مواد به ۱۰۰٪</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div
                className={`p-3.5 rounded-xl border ${
                  engineeringDiagnostics.cnStatus === 'optimal'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : engineeringDiagnostics.cnStatus === 'mineral_only'
                      ? 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                }`}
              >
                <div className="text-[10.5px] font-bold text-stone-500">نسبت برآوردی کربن به ازت (C:N)</div>
                <div className="text-sm font-extrabold text-stone-900 dark:text-stone-100 mt-1">
                  {engineeringDiagnostics.cnStatusLabel}
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border ${
                  engineeringDiagnostics.moistureStatus === 'optimal'
                    ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                }`}
              >
                <div className="text-[10.5px] font-bold text-stone-500">توازن رطوبت ورودی فرمول</div>
                <div className="text-sm font-extrabold text-stone-900 dark:text-stone-100 mt-1">
                  {engineeringDiagnostics.moistureStatusLabel}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1">
                <div className="text-[10.5px] font-bold text-stone-500">پیشنهاد مهندسی تولید</div>
                <ul className="text-[11px] text-stone-700 dark:text-stone-300 space-y-1 list-disc pr-4">
                  {engineeringDiagnostics.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Wholesale Tier Margin Simulator Table */}
            <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900">
              <table className="w-full text-[11px] text-right">
                <thead className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                  <tr>
                    <th className="py-2 px-3">پلکان فروش / تناژ</th>
                    <th className="py-2 px-3 text-center">تخفیف پیشنهادی</th>
                    <th className="py-2 px-3 text-left">نرخ فروش واحد</th>
                    <th className="py-2 px-3 text-left">سود خالص هر {selectedUnitLabel}</th>
                    <th className="py-2 px-3 text-center">حاشیه سود٪</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800 font-mono tabular-nums">
                  {engineeringDiagnostics.wholesaleTiers.map((tier) => (
                    <tr key={tier.qtyKg} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                      <td className="py-2 px-3 font-sans font-bold text-stone-800 dark:text-stone-200">
                        {tier.label}
                      </td>
                      <td className="py-2 px-3 text-center text-amber-700 dark:text-amber-400 font-bold">
                        {tier.discountPct === 0 ? 'نرخ پایه' : `${tier.discountPct.toLocaleString('fa-IR')}٪`}
                      </td>
                      <td className="py-2 px-3 text-left font-bold text-stone-900 dark:text-stone-100">
                        {tier.unitPriceToman.toLocaleString('fa-IR')} ت
                      </td>
                      <td
                        className={`py-2 px-3 text-left font-bold ${
                          tier.unitProfitToman > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                        }`}
                      >
                        {tier.unitProfitToman.toLocaleString('fa-IR')} ت
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            tier.marginPct >= 15
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : tier.marginPct > 0
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {tier.marginPct.toLocaleString('fa-IR')}٪
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Direct Add / Publish Formula as a New Storefront Product */}
            {onConfirmSaveFormula && (
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex-1 space-y-1">
                  <div className="text-xs font-extrabold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                    <span>افزودن فرمول فعلی به‌عنوان محصول جدید و مستقل در فروشگاه مشتریان</span>
                    <FieldHelpTooltip
                      title="ایجاد محصول جدید در کاتالوگ فروشگاه"
                      text="اگر فرمول جدیدی طراحی کرده‌اید و می‌خواهید با نام مستقل در فروشگاه آنلاین مشتریان عرضه شود، نام محصول را وارد کرده و دکمه را بزنید تا با قیمت و بسته‌بندی خودکار منتشر گردد."
                    />
                  </div>
                  <input
                    type="text"
                    value={newCatalogProductName}
                    onChange={(e) => setNewCatalogProductName(e.target.value)}
                    placeholder={`نام محصول جدید (مثلاً: ${resolvedSelectedProduct.name} غنی‌شده)`}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                  />
                </div>
                <button
                  type="button"
                  disabled={isCreatingCatalogProduct || isSavingFinal}
                  onClick={handlePublishFormulaAsNewProduct}
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                >
                  {isCreatingCatalogProduct ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>افزودن به محصولات فروشگاه</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <div className="text-[11px] text-stone-500 dark:text-stone-400">
              پس از تنظیم فایل مجزای هر محصول و بچ‌های این دوره، برای ایجاد فایل‌های .json روی دیسک، ارسال به دیتابیس تلگرام و همگام‌سازی با فروشگاه تایید نهایی را بزنید.
            </div>
            <button
              type="button"
              onClick={handleConfirmAndSendToTelegram}
              disabled={isSavingFinal}
              className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              {isSavingFinal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {isSavingFinal
                  ? 'در حال ثبت و همگام‌سازی...'
                  : 'تایید نهایی تولید، ثبت در تلگرام و افزودن/به‌روزرسانی در فروشگاه'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
