import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CustomerMobileApp } from './components/CustomerMobileApp';
import { AdminStoreManager } from './components/AdminStoreManager';
import { AuthModal } from './components/AuthModal';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { StorageBackupModal } from './components/StorageBackupModal';
import { PersonnelManagerModal } from './components/PersonnelManagerModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { calculateFormulation } from './data/vermicompostData';
import { getStoreProducts } from './data/storefrontProducts';
import { computeWorkshopProductionMatrix } from './utils/productionCosting';
import {
  loadWorkshopData,
  saveWorkshopData,
  clearWorkshopData,
  setLastWorkshopWriteMs,
} from './utils/storage';
import {
  getCurrentUser,
  setCurrentUser,
  loadStoreSettings,
  loadProductOverrides,
  saveProductOverrides,
  mergeProductsWithOverrides,
  startUnifiedCloudSync,
  syncWorkshopStateToCloud,
  hasAnyPendingCloudSync,
  getCloudSyncState,
  logoutAdminFromServer,
  getAdminSessionToken,
  getAdminAuthHeaders,
  DB_SYNC_EVENT,
  SYNC_STATUS_EVENT,
  WORKSHOP_SYNC_EVENT,
  CloudSyncState,
} from './utils/storeStorage';
import type { ProductionConfirmSyncOptions } from './components/BatchCalculator';
import { roundPriceToNearest100 } from './utils/productionCosting';
import {
  BatchConfig,
  BioassayChecklist,
  FeedingCycleLog,
  LabSignatories,
  WorkshopAppState,
  PersonnelMember,
  LaborLawConfig,
  PayrollPeriodConfig,
} from './types/vermicompost';
import { StoreProduct, UserAccount, WorkshopStoreSettings } from './types/storefront';
import { useDeviceClock } from './utils/deviceTime';
import {
  initTelegramMiniApp,
  isInsideTelegramWebApp,
  isTelegramMiniSheetMode,
  syncTelegramMiniAppTheme,
} from './utils/telegramWebApp';
import {
  isStaticHostingEnvironment,
  resolveApiUrl,
  resolveAssetOrApiUrl,
  resolvePublicAssetUrl,
  applyImageFallback,
} from './utils/apiBase';
import { configureAnalytics } from './utils/analytics';

const isStaffRole = (u?: UserAccount | null): boolean =>
  u?.role === 'admin' || u?.role === 'operator';

// Only TWO primary modes as explicitly instructed by user:
// 1. Customer Store (فروشگاه مشتریان)
// 2. Admin Panel (پنل مدیریت - شامل سفارشات، انبار، تولید و فرمولاسیون و تنظیمات)
export type AppViewMode = 'customer_app' | 'admin_panel';
export type ThemeModePreference = 'system' | 'light' | 'dark';

const THEME_MODE_STORAGE_KEY = 'safari_theme_mode_v1';

function readInitialThemeMode(): ThemeModePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function getDevicePrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  // Live local device clock
  const deviceClock = useDeviceClock(1000);

  // Current logged in user (Customer or Admin)
  const [currentUser, setLocalCurrentUser] = useState<UserAccount | null>(() => getCurrentUser());

  // App View Mode: only 'customer_app' or 'admin_panel' (requires live in-memory Bearer token)
  const [appMode, setAppMode] = useState<AppViewMode>(() => {
    const savedUser = getCurrentUser();
    if (isStaffRole(savedUser) && getAdminSessionToken()) return 'admin_panel';
    return 'customer_app';
  });

  // Automatically render full-width website on desktop/non-mobile devices; optional mobile preview toggle available
  const [isMobileFrameActive, setIsMobileFrameActive] = useState<boolean>(false);

  // Auth modal state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authAdminOnly, setAuthAdminOnly] = useState<boolean>(false);

  // Theme preference: defaults to device OS preference ('system'), user can change anytime
  const [themeMode, setThemeMode] = useState<ThemeModePreference>(() => readInitialThemeMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getDevicePrefersDark());
  const isDark = themeMode === 'dark' ? true : themeMode === 'light' ? false : systemPrefersDark;

  const [isAndroidModalOpen, setIsAndroidModalOpen] = useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [isPersonnelModalOpen, setIsPersonnelModalOpen] = useState<boolean>(false);
  const [isTelegramMiniApp] = useState<boolean>(() => isInsideTelegramWebApp());
  const [isMiniSheetMode] = useState<boolean>(() => isTelegramMiniSheetMode());

  useEffect(() => {
    try {
      (window as any).__clearMountWatchdog?.();
    } catch {
      // ignore
    }
    initTelegramMiniApp();
    const tgScript = document.querySelector<HTMLScriptElement>('script[src*="telegram-web-app.js"]');
    if (tgScript) {
      const onTgLoad = () => initTelegramMiniApp();
      tgScript.addEventListener('load', onTgLoad);
      return () => tgScript.removeEventListener('load', onTgLoad);
    }
  }, []);

  // Workshop & Factory OS Data
  const initialData = useMemo(() => loadWorkshopData(), []);
  const [config, setConfig] = useState<BatchConfig>(initialData.config);
  const [checklist, setChecklist] = useState<BioassayChecklist>(initialData.checklist);
  const [cycles, setCycles] = useState<FeedingCycleLog[]>(initialData.cycles);
  const [signatories, setSignatories] = useState<LabSignatories>(initialData.signatories);

  // Reactive Store settings & Unified Telegram Cloud sync state
  const [storeSettings, setStoreSettings] = useState<WorkshopStoreSettings>(() => loadStoreSettings());
  const [syncState, setSyncState] = useState<CloudSyncState>(() => getCloudSyncState());

  // Prevent echo writes when workshop state arrives from remote Cloud DB snapshot
  const isInitialMountRef = useRef(true);
  const isApplyingRemoteWorkshopRef = useRef(false);
  const globalHeaderRef = useRef<HTMLElement | null>(null);
  const [isHeaderExpanded, setIsHeaderExpanded] = useState<boolean>(true);
  const headerCollapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHeaderHoveredRef = useRef<boolean>(false);
  const headerTouchStartYRef = useRef<number | null>(null);

  const clearHeaderCollapseTimer = () => {
    if (headerCollapseTimerRef.current) {
      clearTimeout(headerCollapseTimerRef.current);
      headerCollapseTimerRef.current = null;
    }
  };

  const scheduleHeaderAutoCollapse = (delayMs = 4500) => {
    clearHeaderCollapseTimer();
    headerCollapseTimerRef.current = setTimeout(() => {
      if (!isHeaderHoveredRef.current) {
        setIsHeaderExpanded(false);
      }
    }, delayMs);
  };

  const expandGlobalHeader = (autoCollapseMs = 5000) => {
    setIsHeaderExpanded(true);
    scheduleHeaderAutoCollapse(autoCollapseMs);
  };

  useEffect(() => {
    scheduleHeaderAutoCollapse(4500);
    return () => clearHeaderCollapseTimer();
  }, []);

  // Publish exact height of sticky global header so CustomerMobileApp header sticks cleanly directly underneath it
  const syncGlobalHeaderHeight = () => {
    const el = globalHeaderRef.current;
    if (!el || typeof document === 'undefined') return;
    const h = Math.ceil(el.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--global-header-h', `${h}px`);
  };

  useEffect(() => {
    const el = globalHeaderRef.current;
    if (!el || typeof document === 'undefined') return;
    syncGlobalHeaderHeight();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncGlobalHeaderHeight);
      observer.observe(el);
    }
    window.addEventListener('resize', syncGlobalHeaderHeight);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', syncGlobalHeaderHeight);
    };
  }, []);

  // Unified Telegram Cloud DB Realtime Sync Engine
  useEffect(() => {
    const stopSync = startUnifiedCloudSync();

    const handleDbSync = () => {
      setStoreSettings(loadStoreSettings());
      // Protect active user session; never wipe an authenticated session
      const stored = getCurrentUser();
      if (stored) {
        setLocalCurrentUser(stored);
      }
    };

    const handleSyncStatus = (e: Event) => {
      const detail = (e as CustomEvent<CloudSyncState>).detail;
      if (detail) {
        setSyncState(detail);
      } else {
        setSyncState(getCloudSyncState());
      }
    };

    const handleWorkshopSync = () => {
      const latest = loadWorkshopData();
      isApplyingRemoteWorkshopRef.current = true;
      setConfig(latest.config);
      setChecklist(latest.checklist);
      setCycles(latest.cycles);
      setSignatories(latest.signatories);
      setTimeout(() => {
        isApplyingRemoteWorkshopRef.current = false;
      }, 100);
    };

    window.addEventListener(DB_SYNC_EVENT, handleDbSync);
    window.addEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
    window.addEventListener(WORKSHOP_SYNC_EVENT, handleWorkshopSync);

    return () => {
      window.removeEventListener(DB_SYNC_EVENT, handleDbSync);
      window.removeEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
      window.removeEventListener(WORKSHOP_SYNC_EVENT, handleWorkshopSync);
      stopSync();
    };
  }, []);

  // Hydrate separate per-product dossier JSON files from disk once Admin session token is active
  useEffect(() => {
    if (!getAdminSessionToken()) return;
    let cancelled = false;
    const loadProductDossiersFromDisk = async () => {
      try {
        const resp = await fetch(resolveApiUrl('/api/workshop/product-files'), {
          headers: getAdminAuthHeaders(),
          cache: 'no-store',
        });
        if (!resp.ok) return;
        const json = await resp.json();
        if (cancelled || !json?.ok || !json.dossiers || typeof json.dossiers !== 'object') return;
        const diskKeys = Object.keys(json.dossiers);
        if (diskKeys.length === 0) return;
        setConfig((prev) => {
          const existingCount = prev.productDossiers ? Object.keys(prev.productDossiers).length : 0;
          if (existingCount > 0) return prev;
          return {
            ...prev,
            productDossiers: json.dossiers,
          };
        });
      } catch {
        // ignore when offline
      }
    };
    void loadProductDossiersFromDisk();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // Dynamic formulation results based on active product dossier + total multi-product workshop capacity
  const workshopMatrixMemo = useMemo(() => {
    try {
      const merged = mergeProductsWithOverrides(
        getStoreProducts(),
        loadProductOverrides(),
        { includeDisabled: true }
      );
      return computeWorkshopProductionMatrix({
        products: merged,
        config,
        personnelList: config.personnelList,
      });
    } catch {
      return null;
    }
  }, [config]);

  const workshopCapacityBasisKg =
    workshopMatrixMemo && workshopMatrixMemo.totalMonthlyCapacityKg > 0
      ? workshopMatrixMemo.totalMonthlyCapacityKg
      : undefined;

  const formulation = useMemo(() => {
    const activeId = config.activeDossierProductId || workshopMatrixMemo?.rows[0]?.product.id;
    const activeRow = activeId ? workshopMatrixMemo?.rowsByProductId[activeId] : undefined;
    const activeDossier = activeId ? config.productDossiers?.[activeId] : undefined;
    const focusedBatch = activeDossier?.batches?.[0];
    const effectiveConfig: BatchConfig = activeDossier
      ? {
          ...config,
          productType: activeDossier.linkedFormulaType || config.productType,
          conversionFactorOverride: activeDossier.conversionFactor,
          targetOutputKg: focusedBatch?.targetOutputKg || config.targetOutputKg,
          rawMaterials: activeDossier.rawMaterials?.length ? activeDossier.rawMaterials : config.rawMaterials,
          costPackagingPerKg: activeDossier.costPackagingPerUnit,
          costLaborEnergyPerKg: activeDossier.costProcessingEnergyPerUnit,
          targetProfitMarginPercent: activeDossier.targetMarginPercent,
          sellingPricePerKg: activeDossier.sellingPricePerUnit,
          isCustomSellingPrice: activeDossier.isCustomSellingPrice,
        }
      : config;

    const baseResult = calculateFormulation(effectiveConfig, workshopCapacityBasisKg);
    if (!activeRow) return baseResult;

    const unifiedCost = activeRow.totalUnitCost;
    const unifiedSuggested = activeRow.suggestedSellingPrice;
    const appliedSell =
      activeDossier?.isCustomSellingPrice && activeDossier.sellingPricePerUnit > 0
        ? Math.round(activeDossier.sellingPricePerUnit)
        : unifiedSuggested;
    const qty = baseResult.targetOutputKg;
    const totalBatchCost = unifiedCost * qty;
    const projectedRevenue = appliedSell * qty;
    const projectedGrossProfit = projectedRevenue - totalBatchCost;

    return {
      ...baseResult,
      conversionFactor: activeDossier?.conversionFactor || baseResult.conversionFactor,
      rawFeedCostPerKgFinished: activeRow.rawMaterialsPerUnit,
      laborCostPerKgFinished: activeRow.laborPerUnit,
      rentCostPerKgFinished: activeRow.facilityRentPerUnit,
      utilitiesCostPerKgFinished: activeRow.utilitiesPerUnit,
      totalOverheadPerKgFinished: activeRow.totalOverheadPerUnit,
      totalBatchLaborCost: activeRow.laborPerUnit * qty,
      totalBatchRentCost: activeRow.facilityRentPerUnit * qty,
      totalBatchUtilitiesCost: activeRow.utilitiesPerUnit * qty,
      totalBatchOverheadCost: activeRow.totalOverheadPerUnit * qty,
      costPerKgFinished: unifiedCost,
      totalBatchProductionCost: totalBatchCost,
      suggestedSellingPricePerKg: unifiedSuggested,
      suggestedRevenue: unifiedSuggested * qty,
      suggestedGrossProfit: unifiedSuggested * qty - totalBatchCost,
      projectedRevenue,
      projectedGrossProfit,
      profitMarginPercent:
        projectedRevenue > 0
          ? Math.round((projectedGrossProfit / projectedRevenue) * 1000) / 10
          : 0,
      breakEvenSellingPrice: unifiedCost,
    };
  }, [config, workshopMatrixMemo, workshopCapacityBasisKg]);

  // Current vermicompost sales price per kg suggested by factory OS
  const currentVermiPricePerKg = config.sellingPricePerKg || formulation.suggestedSellingPricePerKg || 24000;

  const workshopSyncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextAutoWorkshopPushRef = useRef<boolean>(false);

  // Save Workshop State locally & auto-push live to Telegram Cloud DB (real-time across devices)
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    const payload: WorkshopAppState = {
      config,
      checklist,
      cycles,
      signatories,
      lastUpdated: new Date().toISOString(),
    };
    saveWorkshopData(payload);

    if (isApplyingRemoteWorkshopRef.current) {
      return;
    }
    if (skipNextAutoWorkshopPushRef.current) {
      skipNextAutoWorkshopPushRef.current = false;
      return;
    }

    if (workshopSyncDebounceRef.current) {
      clearTimeout(workshopSyncDebounceRef.current);
    }
    workshopSyncDebounceRef.current = setTimeout(() => {
      void syncWorkshopStateToCloud(payload, { pushNow: false });
    }, 900);
  }, [config, checklist, cycles, signatories]);

  // Listen for OS/device theme changes (active when themeMode === 'system')
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mql.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    // Legacy Safari fallback
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }, []);

  // Sync dark class & theme-color meta tag on document element
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.content = isDark ? '#0c0a09' : '#064e3b';
    }
    syncTelegramMiniAppTheme(isDark);
  }, [isDark]);

  // Configure runtime GA4 / Matomo / Meta Pixel from Admin Settings
  useEffect(() => {
    configureAnalytics(storeSettings);
  }, [
    storeSettings.analyticsGa4Id,
    storeSettings.analyticsMatomoUrl,
    storeSettings.analyticsMatomoSiteId,
    storeSettings.analyticsMetaPixelId,
  ]);

  // Sync dynamic App Logo (from Admin Publish / Logo Upload), Installed PWA Name & Icon, & Workshop Title
  const appLogoSrc = resolveAssetOrApiUrl(storeSettings.appLogoDataUrl, 'pwa-512x512.png');
  const pwaIconSrc = resolveAssetOrApiUrl(
    storeSettings.pwaAppIconDataUrl || storeSettings.appLogoDataUrl,
    'pwa-512x512.png'
  );
  const resolvedBrandName = (
    storeSettings.storeName ||
    storeSettings.workshopName ||
    signatories.workshopName ||
    'روستار'
  ).trim();
  const pwaInstalledName = (storeSettings.pwaAppName || resolvedBrandName).trim();

  useEffect(() => {
    const customLogoRef = storeSettings.pwaAppIconDataUrl || storeSettings.appLogoDataUrl;
    const iconHref = resolveAssetOrApiUrl(customLogoRef, 'pwa-512x512.png');
    const appleHref = resolveAssetOrApiUrl(customLogoRef, 'apple-touch-icon.png');

    const iconLinks = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="icon"], link[rel="shortcut icon"]'
    );
    if (iconLinks.length > 0) {
      iconLinks.forEach((linkEl) => {
        if (linkEl.rel === 'shortcut icon' && !customLogoRef) {
          linkEl.href = resolvePublicAssetUrl('favicon.ico');
          return;
        }
        linkEl.href = iconHref;
        if (customLogoRef) {
          linkEl.removeAttribute('sizes');
          if (iconHref.startsWith('data:image/svg')) {
            linkEl.type = 'image/svg+xml';
          } else if (iconHref.startsWith('data:image/webp')) {
            linkEl.type = 'image/webp';
          } else if (iconHref.startsWith('data:image/jpeg')) {
            linkEl.type = 'image/jpeg';
          } else {
            linkEl.type = 'image/png';
          }
        }
      });
    } else {
      const created = document.createElement('link');
      created.rel = 'icon';
      created.type = 'image/png';
      created.href = iconHref;
      document.head.appendChild(created);
    }

    const appleIconEl = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleIconEl) {
      appleIconEl.href = appleHref;
    }

    let appleTitleMeta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (!appleTitleMeta) {
      appleTitleMeta = document.createElement('meta');
      appleTitleMeta.name = 'apple-mobile-web-app-title';
      document.head.appendChild(appleTitleMeta);
    }
    appleTitleMeta.content = pwaInstalledName.slice(0, 30);

    if (resolvedBrandName && appMode === 'admin_panel') {
      document.title = `${resolvedBrandName} | پنل مدیریت فروشگاه`;
    }

    // Keep real HTTP /manifest.webmanifest on Express backend (required for Android/Chrome WebAPK install);
    // only use a blob: manifest on static hosting if an unbuilt data: URL icon was just uploaded.
    let manifestBlobUrl: string | null = null;
    const isStaticHost = isStaticHostingEnvironment();
    const customPwaIcon = storeSettings.pwaAppIconDataUrl || storeSettings.appLogoDataUrl;
    let manifestEl = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestEl) {
      manifestEl = document.createElement('link');
      manifestEl.rel = 'manifest';
      document.head.appendChild(manifestEl);
    }

    if (isStaticHost && customPwaIcon && customPwaIcon.startsWith('data:')) {
      const pageBaseHref = new URL('./', window.location.href).href;
      const logoType = customPwaIcon.startsWith('data:image/webp')
        ? 'image/webp'
        : customPwaIcon.startsWith('data:image/jpeg')
          ? 'image/jpeg'
          : 'image/png';
      const manifestData = {
        id: pageBaseHref,
        name: pwaInstalledName || 'روستار',
        short_name: pwaInstalledName.slice(0, 24) || 'روستار',
        description: storeSettings.appTagline || 'فروشگاه آنلاین کود آلی و ورمیکمپوست روستار',
        theme_color: '#064e3b',
        background_color: '#064e3b',
        display: 'standalone',
        orientation: 'portrait',
        start_url: pageBaseHref,
        scope: pageBaseHref,
        lang: 'fa',
        dir: 'rtl',
        icons: [
          { src: customPwaIcon, sizes: '192x192', type: logoType, purpose: 'any' },
          { src: customPwaIcon, sizes: '512x512', type: logoType, purpose: 'any' },
          { src: customPwaIcon, sizes: '512x512', type: logoType, purpose: 'maskable' },
        ],
      };
      const blob = new Blob([JSON.stringify(manifestData)], { type: 'application/manifest+json' });
      manifestBlobUrl = URL.createObjectURL(blob);
      manifestEl.href = manifestBlobUrl;
    } else if (!isStaticHost) {
      const brandSig = `${pwaInstalledName}|${customPwaIcon || ''}`.slice(0, 80);
      let hash = 0;
      for (let i = 0; i < brandSig.length; i++) {
        hash = (hash * 31 + brandSig.charCodeAt(i)) | 0;
      }
      manifestEl.href = `${resolvePublicAssetUrl('manifest.webmanifest')}?v=${Math.abs(hash)}`;
    } else {
      manifestEl.href = resolvePublicAssetUrl('manifest.webmanifest');
    }

    return () => {
      if (manifestBlobUrl) {
        URL.revokeObjectURL(manifestBlobUrl);
      }
    };
  }, [
    storeSettings.appLogoDataUrl,
    storeSettings.pwaAppIconDataUrl,
    storeSettings.pwaAppName,
    storeSettings.storeName,
    storeSettings.workshopName,
    storeSettings.appTagline,
    resolvedBrandName,
    pwaInstalledName,
    appMode,
  ]);

  const setThemePreference = (nextMode: ThemeModePreference) => {
    setThemeMode(nextMode);
    try {
      if (nextMode === 'system') {
        localStorage.removeItem(THEME_MODE_STORAGE_KEY);
      } else {
        localStorage.setItem(THEME_MODE_STORAGE_KEY, nextMode);
      }
    } catch {
      // ignore storage errors
    }
  };

  const toggleDark = () => {
    setThemePreference(isDark ? 'light' : 'dark');
  };

  const handlePrintCertificate = () => {
    setTimeout(() => {
      window.print();
    }, 300);
  };

  const handleRestoreState = (restored: WorkshopAppState) => {
    if (restored.config) setConfig(restored.config);
    if (restored.checklist) setChecklist(restored.checklist);
    if (restored.cycles) setCycles(restored.cycles);
    if (restored.signatories) setSignatories(restored.signatories);
  };

  const handleResetDefaults = () => {
    const fresh = clearWorkshopData();
    setConfig(fresh.config);
    setChecklist(fresh.checklist);
    setCycles(fresh.cycles);
    setSignatories(fresh.signatories);
  };

  const handleUpdatePersonnelList = (updated: PersonnelMember[]) => {
    setLastWorkshopWriteMs(Date.now());
    setConfig((prev) => ({
      ...prev,
      personnelList: updated,
    }));
  };

  const handleUpdatePayrollState = (next: {
    personnelList: PersonnelMember[];
    laborLawConfig: LaborLawConfig;
    payrollPeriod: PayrollPeriodConfig;
  }) => {
    setLastWorkshopWriteMs(Date.now());
    setConfig((prev) => ({
      ...prev,
      personnelList: next.personnelList,
      laborLawConfig: next.laborLawConfig,
      payrollPeriod: next.payrollPeriod,
    }));
  };

  const handleConfirmWorkshopFormula = async (
    finalConfig: BatchConfig,
    options?: ProductionConfirmSyncOptions
  ): Promise<{ ok: boolean; error?: string; syncedCount?: number; createdProductName?: string }> => {
    const nowIso = new Date().toISOString();
    setLastWorkshopWriteMs(Date.now());
    skipNextAutoWorkshopPushRef.current = true;
    if (workshopSyncDebounceRef.current) {
      clearTimeout(workshopSyncDebounceRef.current);
      workshopSyncDebounceRef.current = null;
    }
    setConfig(finalConfig);
    const payload: WorkshopAppState = {
      config: finalConfig,
      checklist,
      cycles,
      signatories,
      lastUpdated: nowIso,
    };
    saveWorkshopData(payload);

    let syncedCount = 0;
    let createdProductName: string | undefined;

    try {
      const currentOverrides = loadProductOverrides();
      const merged = mergeProductsWithOverrides(
        getStoreProducts(),
        currentOverrides,
        { includeDisabled: true }
      );
      const matrix = computeWorkshopProductionMatrix({
        products: merged,
        config: finalConfig,
        personnelList: finalConfig.personnelList,
      });

      if (
        finalConfig.productDossiers &&
        Object.keys(finalConfig.productDossiers).length > 0 &&
        getAdminSessionToken()
      ) {
        void fetch(resolveApiUrl('/api/workshop/product-files/save'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            dossiers: finalConfig.productDossiers,
            periodSummary: {
              activePeriodLabel: finalConfig.activePeriodLabel || 'دوره جاری',
              totalMonthlyCapacityKg: matrix.totalMonthlyCapacityKg,
              monthlyFixedOverheadTotal: matrix.monthlyFixedOverheadTotal,
              monthlyLaborPayrollTotal: matrix.monthlyLaborPayrollTotal,
              monthlyFacilityRent: matrix.monthlyFacilityRent,
              monthlyUtilitiesAndMisc: matrix.monthlyUtilitiesAndMisc,
              rowsSummary: matrix.rows.map((r) => ({
                productId: r.product.id,
                productName: r.product.name,
                fileName: r.dossier.fileName,
                batchCount: r.batchCount,
                periodVolume: r.allocatedMonthlyCapacityKg,
                rawMaterialsPerUnit: r.rawMaterialsPerUnit,
                packagingEnergyPerUnit: r.packagingEnergyPerUnit,
                totalOverheadPerUnit: r.totalOverheadPerUnit,
                totalUnitCost: r.totalUnitCost,
                suggestedSellingPrice: r.suggestedSellingPrice,
              })),
            },
          }),
        }).catch(() => {});
      }

      if (options?.syncToStorefront !== false) {
        const nextOverrides: Record<string, Partial<StoreProduct>> = { ...currentOverrides };

        // 1. Optional creation of a brand new custom Storefront Product from approved formula
        if (options?.createNewStorefrontProduct && options.customProductName?.trim()) {
          const cleanName = options.customProductName.trim();
          const newId = `prod-formula-${Date.now()}`;
          const sourceRow =
            (finalConfig.activeDossierProductId &&
              matrix.rowsByProductId[finalConfig.activeDossierProductId]) ||
            matrix.rows[0];
          const sourceProduct = sourceRow?.product || merged[0];
          const isLiquid =
            finalConfig.productType === 'worm_tea' || sourceProduct?.category === 'liquid';
          const unitLabel = isLiquid ? 'لیتر' : 'کیلوگرم';
          const appliedRate = Math.max(
            1000,
            roundPriceToNearest100(
              finalConfig.isCustomSellingPrice && finalConfig.sellingPricePerKg > 0
                ? finalConfig.sellingPricePerKg
                : sourceRow?.suggestedSellingPrice || 24000
            )
          );
          const batchQty = Math.max(100, Math.round(finalConfig.targetOutputKg || 1000));
          const smallSize = isLiquid ? 5 : 10;
          const medSize = isLiquid ? 20 : 25;
          const bulkSize = isLiquid ? 60 : 50;

          const newProductPayload: StoreProduct = {
            id: newId,
            slug: `formula-${Date.now().toString(36)}`,
            name: cleanName,
            category: isLiquid ? 'liquid' : sourceProduct?.category || 'vermicompost',
            categoryLabel: isLiquid ? 'محلول تقویتی مایع' : 'تولید فرمولاسیون اختصاصی کارگاه',
            tagline: `فرمول استاندارد کارگاه ${resolvedBrandName} · بهای تاییدشده بچ ${finalConfig.batchCode || 'جدید'}`,
            description: `محصول تولیدشده بر پایه فرمول تاییدشده کارگاه ${resolvedBrandName} شامل ${(finalConfig.rawMaterials || [])
              .filter((m) => m.enabled)
              .map((m) => `${m.name} (${m.ratioPercent}٪)`)
              .join('، ')}.`,
            highlights: [
              `تولید مستقیم کارگاه ${resolvedBrandName}`,
              'قیمت‌گذاری شفاف بر اساس بهای تمام‌شده دوره',
              'تضمین کیفیت آزمایشگاهی و عاری از علف هرز',
            ],
            specs: (finalConfig.rawMaterials || [])
              .filter((m) => m.enabled && m.ratioPercent > 0)
              .slice(0, 5)
              .map((m) => ({
                label: m.name,
                value: `${m.ratioPercent}٪ فرمولاسیون`,
              })),
            packagingOptions: [
              {
                id: `pkg-${newId}-s`,
                title: `بسته ${smallSize.toLocaleString('fa-IR')} ${unitLabel}ی`,
                weightOrVolume: `${smallSize.toLocaleString('fa-IR')} ${unitLabel}`,
                nominalWeightKg: smallSize,
                priceToman: roundPriceToNearest100(appliedRate * smallSize),
                discountPercent: 0,
              },
              {
                id: `pkg-${newId}-m`,
                title: `کیسه/گالن ${medSize.toLocaleString('fa-IR')} ${unitLabel}ی`,
                weightOrVolume: `${medSize.toLocaleString('fa-IR')} ${unitLabel}`,
                nominalWeightKg: medSize,
                priceToman: roundPriceToNearest100(appliedRate * medSize * 0.96),
                discountPercent: 4,
                isPopular: true,
              },
              {
                id: `pkg-${newId}-l`,
                title: `محموله عمده ${bulkSize.toLocaleString('fa-IR')} ${unitLabel}ی`,
                weightOrVolume: `${bulkSize.toLocaleString('fa-IR')} ${unitLabel}`,
                nominalWeightKg: bulkSize,
                priceToman: roundPriceToNearest100(appliedRate * bulkSize * 0.92),
                discountPercent: 8,
              },
            ],
            badge: 'تولید جدید کارگاه',
            rating: 4.9,
            reviewCount: 0,
            deliveryTimeDays: '۱ تا ۳ روز کاری',
            colorScheme: isLiquid ? 'blue' : 'emerald',
            baseUnitPriceToman: appliedRate,
            baseUnitLabel: unitLabel,
            unitPricingConfig: {
              enabled: true,
              pricingMode: 'hybrid',
              unitLabel,
              baseUnitRateToman: appliedRate,
              packagingFeePerUnitToman: Math.round(finalConfig.costPackagingPerKg || 0),
              stepQuantity: 5,
              minQuantity: 10,
              tiers: [
                { id: `${newId}-t1`, minQty: 10, maxQty: 499, unitPriceToman: appliedRate, label: 'نرخ پایه' },
                { id: `${newId}-t2`, minQty: 500, maxQty: 999, unitPriceToman: roundPriceToNearest100(appliedRate * 0.96), label: 'تخفیف نیم‌تن (۴٪)' },
                { id: `${newId}-t3`, minQty: 1000, maxQty: 4999, unitPriceToman: roundPriceToNearest100(appliedRate * 0.92), label: 'تخفیف ۱ تن (۸٪)' },
                { id: `${newId}-t4`, minQty: 5000, maxQty: null, unitPriceToman: roundPriceToNearest100(appliedRate * 0.88), label: 'عمده ۵ تن+ (۱۲٪)' },
              ],
            },
            imageUrl: sourceProduct?.imageUrl,
            coaBatchCode: finalConfig.batchCode,
            inStock: true,
            stockQuantity: batchQty,
            stockUnit: unitLabel,
            isCustomProduct: true,
          };

          nextOverrides[newId] = newProductPayload;
          createdProductName = cleanName;
          syncedCount += 1;
        }

        // 2. Sync existing catalog products with approved unit prices & optional produced batch stock
        for (const row of matrix.rows) {
          if (!row.profile.enabledForProduction) continue;
          const pid = row.product.id;
          const existingOv = nextOverrides[pid] || {};
          const dossier = row.dossier;
          const approvedUnitRate = roundPriceToNearest100(
            dossier.isCustomSellingPrice && dossier.sellingPricePerUnit > 0
              ? dossier.sellingPricePerUnit
              : row.suggestedSellingPrice
          );
          const patch: Partial<StoreProduct> = { ...existingOv };

          if (options?.syncPrices !== false && approvedUnitRate > 0) {
            patch.baseUnitPriceToman = approvedUnitRate;
            if (row.product.unitPricingConfig) {
              patch.unitPricingConfig = {
                ...(existingOv.unitPricingConfig || row.product.unitPricingConfig),
                baseUnitRateToman: approvedUnitRate,
                packagingFeePerUnitToman: Math.round(dossier.costPackagingPerUnit || 0),
              };
            }
            const sourcePkgs = existingOv.packagingOptions || row.product.packagingOptions || [];
            if (sourcePkgs.length > 0) {
              patch.packagingOptions = sourcePkgs.map((pkg) => {
                if (pkg.nominalWeightKg <= 0) return pkg;
                const disc = Math.max(0, Math.min(80, Number(pkg.discountPercent) || 0));
                const nextPrice = roundPriceToNearest100(
                  approvedUnitRate * pkg.nominalWeightKg * (1 - disc / 100)
                );
                return {
                  ...pkg,
                  priceToman: nextPrice,
                  originalPriceToman: roundPriceToNearest100(approvedUnitRate * pkg.nominalWeightKg),
                };
              });
            }
          }

          if (options?.addProducedStock && row.allocatedMonthlyCapacityKg > 0) {
            const baseStock = Number(existingOv.stockQuantity ?? row.product.stockQuantity ?? 0);
            patch.stockQuantity = Math.max(0, Math.round(baseStock + row.allocatedMonthlyCapacityKg));
            patch.inStock = true;
          }

          if (dossier.batches?.[0]?.batchCode) {
            patch.coaBatchCode = dossier.batches[0].batchCode;
          }

          nextOverrides[pid] = patch;
          syncedCount += 1;
        }

        await saveProductOverrides(nextOverrides, { syncNow: true });
      }
    } catch {
      // non-blocking local file / storefront mirror write
    }

    const cloudRes = await syncWorkshopStateToCloud(payload, { pushNow: true });
    return {
      ...cloudRes,
      syncedCount,
      createdProductName,
    };
  };

  const handleUserChange = (user: UserAccount | null) => {
    setCurrentUser(user);
    setLocalCurrentUser(user);
    if (isStaffRole(user)) {
      setAppMode('admin_panel');
    }
  };

  // Strict Security Gate for Admin Panel (primary admin or authorized operator with active Bearer session)
  const handleOpenAdminPanel = () => {
    if (isStaffRole(currentUser) && getAdminSessionToken()) {
      setAppMode('admin_panel');
    } else {
      setAuthAdminOnly(true);
      setIsAuthModalOpen(true);
    }
  };

  const handleOpenCustomerAuth = () => {
    setAuthAdminOnly(false);
    setIsAuthModalOpen(true);
  };

  const handleLogout = () => {
    void logoutAdminFromServer();
    setCurrentUser(null);
    setLocalCurrentUser(null);
    setAppMode('customer_app');
  };

  // Unified Telegram Cloud DB Realtime indicator helper
  const renderCloudBadge = () => {
    const p = syncState.pendingDomains;
    const hasPending = Boolean(p?.settings || p?.products || p?.workshop) || hasAnyPendingCloudSync();
    if (syncState.status === 'syncing' || syncState.status === 'connecting') {
      return {
        dot: 'bg-sky-400',
        text: syncState.status === 'connecting' ? 'در حال اتصال زنده...' : 'در حال انتقال آنی...',
        textColor: 'text-sky-300',
        border: 'bg-sky-950/60 border-sky-800/70',
      };
    }
    if (syncState.status === 'offline' || syncState.status === 'error') {
      return {
        dot: 'bg-rose-500',
        text: syncState.status === 'offline' ? 'آفلاین (کش محلی)' : 'خطای ارتباط',
        textColor: 'text-rose-300',
        border: 'bg-rose-950/60 border-rose-800/70',
      };
    }
    if (hasPending) {
      return {
        dot: 'bg-amber-400',
        text: 'تغییرات در انتظار انتشار به تلگرام',
        textColor: 'text-amber-300',
        border: 'bg-amber-950/70 border-amber-700/80',
      };
    }
    return {
      dot: 'bg-emerald-400',
      text: 'متصل · ریل‌تایم',
      textColor: 'text-emerald-300',
      border: 'bg-emerald-950/60 border-emerald-800/70',
    };
  };

  const cloudBadge = renderCloudBadge();

  return (
    <div className="min-h-screen bg-stone-100/70 dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors text-right" dir="rtl">
      
      {/* ========================================================================= */}
      {/* GLOBAL TOP BAR: CLEAN 3-ZONE EXECUTIVE HEADER (فروشگاه / پنل مدیریت)       */}
      {/* ========================================================================= */}
      <header
        ref={globalHeaderRef}
        onMouseEnter={() => {
          isHeaderHoveredRef.current = true;
          clearHeaderCollapseTimer();
        }}
        onMouseLeave={() => {
          isHeaderHoveredRef.current = false;
          if (isHeaderExpanded) {
            scheduleHeaderAutoCollapse(4000);
          }
        }}
        onTouchStart={(e) => {
          headerTouchStartYRef.current = e.touches[0]?.clientY ?? null;
          if (isHeaderExpanded) {
            scheduleHeaderAutoCollapse(5000);
          }
        }}
        onTouchEnd={(e) => {
          const startY = headerTouchStartYRef.current;
          headerTouchStartYRef.current = null;
          const endY = e.changedTouches[0]?.clientY ?? null;
          if (startY != null && endY != null) {
            const deltaY = endY - startY;
            if (deltaY > 18 && !isHeaderExpanded) {
              expandGlobalHeader(5000);
            } else if (deltaY < -18 && isHeaderExpanded) {
              clearHeaderCollapseTimer();
              setIsHeaderExpanded(false);
            }
          }
        }}
        onClick={() => {
          if (!isHeaderExpanded) {
            expandGlobalHeader(5000);
          } else {
            scheduleHeaderAutoCollapse(5000);
          }
        }}
        onTransitionEnd={syncGlobalHeaderHeight}
        className="bg-stone-900 text-white text-xs border-b border-stone-800 no-print z-50 sticky top-0 shadow-md"
      >
        <div
          className={`grid transition-[grid-template-rows,opacity,padding] duration-300 ease-in-out ${
            isHeaderExpanded
              ? 'grid-rows-[1fr] opacity-100 py-2 px-3 sm:px-4'
              : 'grid-rows-[0fr] opacity-0 py-0 px-3 sm:px-4 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className="w-full px-1 sm:px-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
              {/* Zone 1: Brand Identity */}
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={appLogoSrc}
                  alt={resolvedBrandName}
                  onError={(e) => {
                    const fallback = resolvePublicAssetUrl('pwa-512x512.png');
                    if (!e.currentTarget.dataset.fallbackApplied) {
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = fallback;
                    }
                  }}
                  className="w-8 h-8 rounded-lg object-cover border border-emerald-500/40 bg-emerald-950/60 shrink-0"
                />
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-stone-100 text-xs sm:text-[13px] truncate max-w-[180px] sm:max-w-[240px]">
                    {resolvedBrandName}
                  </span>
                  <span className="text-stone-600 hidden xl:inline">|</span>
                  <span className="text-stone-400 text-[11px] hidden xl:inline truncate max-w-[210px]">
                    {storeSettings.appTagline || 'سامانه جامع فروشگاه و کارگاه زیست‌فناوری'}
                  </span>
                  {isTelegramMiniApp && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-bold whitespace-nowrap shrink-0">
                      {isMiniSheetMode ? '📱 ورود از ربات (صفحه کوچک)' : '✈️ دکمه Open (تمام‌صفحه)'}
                    </span>
                  )}
                </div>
              </div>

              {/* Zone 2: Primary Mode Switcher (فروشگاه مشتریان / پنل مدیر) */}
              <div className="flex items-center gap-1 bg-stone-800/90 p-1 rounded-xl text-xs font-semibold border border-stone-700/60 shrink-0">
                <button
                  onClick={() => setAppMode('customer_app')}
                  className={`whitespace-nowrap shrink-0 px-3 sm:px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    appMode === 'customer_app'
                      ? 'bg-emerald-700 text-white font-bold'
                      : 'text-stone-300 hover:text-white hover:bg-stone-700/50'
                  }`}
                >
                  <span>🛒</span>
                  <span>فروشگاه مشتریان</span>
                </button>

                <button
                  onClick={handleOpenAdminPanel}
                  className={`whitespace-nowrap shrink-0 px-3 sm:px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    appMode === 'admin_panel'
                      ? 'bg-amber-500 text-stone-950 font-bold'
                      : 'text-stone-300 hover:text-white hover:bg-stone-700/50'
                  }`}
                >
                  <span>👑</span>
                  <span>پنل مدیر</span>
                  {!isStaffRole(currentUser) && (
                    <span className="text-[10px] bg-stone-700 text-amber-300 px-1.5 py-0.5 rounded font-mono">
                      🔒
                    </span>
                  )}
                </button>
              </div>

              {/* Zone 3: Session, Live Clock, Cloud Status & Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] shrink-0">
                {currentUser ? (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-stone-800/70 border border-stone-700/60 whitespace-nowrap shrink-0">
                    <span className="text-emerald-400 font-bold truncate max-w-[110px]">
                      {currentUser.role === 'admin' ? '👑 ' : currentUser.role === 'operator' ? '🛡️ ' : '👤 '}
                      {currentUser.fullName}
                    </span>
                    <button
                      onClick={handleLogout}
                      className="text-stone-400 hover:text-red-400 text-[10px] underline shrink-0"
                    >
                      خروج
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleOpenCustomerAuth}
                    className="whitespace-nowrap shrink-0 px-2.5 py-1.5 bg-emerald-800/80 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors flex items-center gap-1"
                  >
                    <span>👤</span>
                    <span>ورود خریداران</span>
                  </button>
                )}

                {/* Live Device Clock */}
                <div
                  className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-stone-800/90 border border-stone-700/70 text-[10.5px] font-mono tabular-nums text-emerald-300 whitespace-nowrap shrink-0"
                  title={`ساعت و تاریخ دستگاه شما: ${deviceClock.weekdayDateStr}`}
                >
                  <span>🕒</span>
                  <span>{deviceClock.timeWithSecStr}</span>
                </div>

                {/* Unified Telegram Cloud DB Realtime Indicator */}
                <div
                  className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] whitespace-nowrap shrink-0 ${cloudBadge.border}`}
                  title={`پایگاه داده زنده تلگرام (ریل‌تایم و بدون محدودیت) - آخرین همگام‌سازی: ${syncState.lastSyncedAt || 'لحظه‌ای'}`}
                >
                  <span className={`w-2 h-2 rounded-sm ${cloudBadge.dot}`} />
                  <span className="text-sky-200">دیتابیس تلگرام:</span>
                  <span className={`font-bold ${cloudBadge.textColor}`}>{cloudBadge.text}</span>
                </div>

                <button
                  onClick={() => setIsAndroidModalOpen(true)}
                  className="whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-800/80 hover:bg-emerald-700 text-emerald-100 text-[10.5px] font-bold flex items-center gap-1 transition-colors"
                  title="نصب فوری اپلیکیشن کارگاه روی گوشی و دسکتاپ"
                >
                  <span>📲</span>
                  <span className="hidden sm:inline">نصب اپ</span>
                </button>

                <button
                  onClick={toggleDark}
                  className="whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-stone-800/90 hover:bg-stone-700 border border-stone-700/70 text-stone-200 hover:text-white transition-colors flex items-center gap-1 text-[10.5px] font-semibold"
                  title={
                    themeMode === 'system'
                      ? `تم خودکار هماهنگ با دستگاه شما (${isDark ? 'تیره' : 'روشن'}) · برای تغییر دستی کلیک کنید`
                      : isDark
                      ? 'تغییر به حالت روشن'
                      : 'تغییر به حالت تیره'
                  }
                >
                  <span>{isDark ? '☀️' : '🌙'}</span>
                  <span className="hidden sm:inline">{isDark ? 'روشن' : 'تیره'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Drawer Handle Strip (Always Visible; Tap/Swipe to Open, Auto-Collapses Upward) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isHeaderExpanded) {
              clearHeaderCollapseTimer();
              setIsHeaderExpanded(false);
            } else {
              expandGlobalHeader(5000);
            }
          }}
          aria-expanded={isHeaderExpanded}
          aria-label={isHeaderExpanded ? 'جمع کردن منوی بالای سامانه' : 'باز کردن منوی بالای سامانه'}
          className="w-full h-6 px-3 sm:px-4 flex items-center justify-between bg-stone-950/90 hover:bg-stone-800/95 border-t border-stone-800/80 text-[10px] text-stone-300 transition-colors cursor-pointer select-none"
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <img
              src={appLogoSrc}
              alt=""
              onError={(e) => applyImageFallback(e, 'pwa-512x512.png')}
              className="w-3.5 h-3.5 rounded object-cover border border-emerald-500/40 shrink-0"
            />
            <span className="font-bold text-stone-200 truncate max-w-[140px] sm:max-w-[240px]">
              {appMode === 'admin_panel' ? '👑 پنل مدیریت' : resolvedBrandName}
            </span>
          </span>

          <span className="flex items-center gap-1.5 text-emerald-300 font-bold shrink-0">
            <span className="w-6 h-1 rounded-full bg-stone-600 inline-block" />
            <span>{isHeaderExpanded ? '▲ جمع کردن منو' : '▼ منوی سامانه و پنل مدیر'}</span>
          </span>

          <span className="font-mono tabular-nums text-[10px] text-stone-400 shrink-0">
            {deviceClock.timeWithSecStr}
          </span>
        </button>
      </header>

      <OfflineIndicator />

      {/* ========================================================================= */}
      {/* 1. CUSTOMER STOREFRONT (تمام صفحه خودکار در دسکتاپ/ویندوز + واکنش‌گرا در موبایل) */}
      {/* ========================================================================= */}
      {appMode === 'customer_app' && (() => {
        const insideTelegramMiniApp = isInsideTelegramWebApp();
        const effectiveMobileFrame = isMobileFrameActive && !insideTelegramMiniApp;
        return (
        <div
          className={`flex-1 flex flex-col justify-start ${
            effectiveMobileFrame ? 'items-center py-4 px-4' : 'items-stretch'
          }`}
        >
          {effectiveMobileFrame ? (
            <>
              <div className="hidden sm:flex items-center justify-between max-w-md w-full mb-3 px-2 text-xs text-stone-500 no-print">
                <span className="font-bold text-stone-700 dark:text-stone-300">
                  پیش‌نمایش قاب موبایل
                </span>
                <button
                  onClick={() => setIsMobileFrameActive(false)}
                  className="text-[11px] text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
                >
                  <span>💻 بازگشت به نمای تمام‌صفحه وب‌سایت</span>
                </button>
              </div>
              <div className="w-full max-w-md sm:rounded-[40px] sm:ring-12 sm:ring-stone-800/90 sm:shadow-2xl overflow-x-clip transition-all duration-300 printable-host-frame">
                <CustomerMobileApp
                  currentVermiPricePerKg={currentVermiPricePerKg}
                  currentUser={currentUser}
                  onUserChange={handleUserChange}
                  onOpenAdminPanel={handleOpenAdminPanel}
                  onOpenInstallModal={() => setIsAndroidModalOpen(true)}
                  isMobilePreview
                  onToggleMobilePreview={() => setIsMobileFrameActive(false)}
                  isDark={isDark}
                  themeMode={themeMode}
                  onToggleTheme={toggleDark}
                  onChangeThemeMode={setThemePreference}
                />
              </div>
            </>
          ) : (
            <div
              className={
                insideTelegramMiniApp && isMiniSheetMode
                  ? 'w-full max-w-[460px] mx-auto flex-1 flex flex-col'
                  : 'w-full flex-1 flex flex-col'
              }
            >
              <CustomerMobileApp
                currentVermiPricePerKg={currentVermiPricePerKg}
                currentUser={currentUser}
                onUserChange={handleUserChange}
                onOpenAdminPanel={handleOpenAdminPanel}
                onOpenInstallModal={() => setIsAndroidModalOpen(true)}
                isMobilePreview={false}
                onToggleMobilePreview={insideTelegramMiniApp ? undefined : () => setIsMobileFrameActive(true)}
                isDark={isDark}
                themeMode={themeMode}
                onToggleTheme={toggleDark}
                onChangeThemeMode={setThemePreference}
              />
            </div>
          )}
        </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* 2. ADMIN PANEL (پنل مدیریت کارگاه - شامل سفارشات، انبار، تولید، تنظیمات)   */}
      {/* ========================================================================= */}
      {appMode === 'admin_panel' && isStaffRole(currentUser) && (
        <main className="flex-1 w-full px-3 sm:px-5 lg:px-8 py-5">
          <AdminStoreManager
            currentVermiPricePerKg={currentVermiPricePerKg}
            currentUser={currentUser}
            onPreviewCustomerApp={() => setAppMode('customer_app')}
            config={config}
            setConfig={setConfig}
            onConfirmWorkshopFormula={handleConfirmWorkshopFormula}
            checklist={checklist}
            setChecklist={setChecklist}
            cycles={cycles}
            setCycles={setCycles}
            signatories={signatories}
            setSignatories={setSignatories}
            formulation={formulation}
            onOpenPersonnelModal={() => setIsPersonnelModalOpen(true)}
            onPrintCertificate={handlePrintCertificate}
          />
        </main>
      )}

      {/* Admin Panel Secure Login Gate if not authenticated */}
      {appMode === 'admin_panel' && !isStaffRole(currentUser) && (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-stone-900 rounded-3xl p-8 border border-stone-200 dark:border-stone-800 shadow-xl text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 text-3xl flex items-center justify-center mx-auto">
              🔒
            </div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              دسترسی به پنل مدیریت کارگاه نیازمند ورود است
            </h2>
            <p className="text-xs text-stone-500 leading-relaxed">
              جهت ورود به پنل، مدیریت سفارشات، انبارداری و خط تولید کارگاه، لطفاً با نام کاربری و رمز عبور مدیریت وارد شوید.
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={handleOpenAdminPanel}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-2"
              >
                <span>🔑</span>
                <span>ورود به پنل مدیریت</span>
              </button>
              <button
                onClick={() => setAppMode('customer_app')}
                className="w-full py-2 text-stone-500 hover:text-stone-700 text-xs font-semibold"
              >
                بازگشت به فروشگاه مشتریان
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        adminOnly={authAdminOnly}
        appLogoSrc={appLogoSrc}
        workshopName={resolvedBrandName}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthAdminOnly(false);
        }}
        onLoginSuccess={(user) => {
          handleUserChange(user);
          setIsAuthModalOpen(false);
          setAuthAdminOnly(false);
        }}
      />

      {/* Storage Persistence & Backup Modal */}
      <StorageBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        appState={{ config, checklist, cycles, signatories, lastUpdated: new Date().toISOString() }}
        onRestoreState={handleRestoreState}
        onResetDefaults={handleResetDefaults}
      />

      {/* Android Installation Modal */}
      <AndroidInstallModal
        isOpen={isAndroidModalOpen}
        appLogoSrc={pwaIconSrc}
        workshopName={pwaInstalledName}
        onClose={() => setIsAndroidModalOpen(false)}
      />

      {/* Personnel Manager Modal */}
      <PersonnelManagerModal
        isOpen={isPersonnelModalOpen}
        onClose={() => setIsPersonnelModalOpen(false)}
        personnelList={config.personnelList || []}
        laborLawConfig={config.laborLawConfig}
        payrollPeriod={config.payrollPeriod}
        monthlyProductionCapacityKg={config.monthlyProductionCapacityKg}
        workshopName={signatories.workshopName}
        onUpdatePersonnelList={handleUpdatePersonnelList}
        onUpdatePayrollState={handleUpdatePayrollState}
      />
    </div>
  );
}
