import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  FolderSync,
  HardDrive,
  Hash,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  MessageCircle,
  Mic,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import {
  EncyclopediaArticleItem,
  StoreProduct,
  WorkshopStoreSettings,
} from '../types/storefront';
import { GoldenTipItem } from '../data/agriculturalGoldenTips';
import {
  DB_SYNC_EVENT,
  getAdminAuthHeaders,
  getAdminSessionToken,
  loadGoldenTips,
  loginAdminWithServer,
  saveStoreSettings,
} from '../utils/storeStorage';
import { resolveApiUrl } from '../utils/apiBase';
import { parseJsonResponseSafe } from '../utils/safeFetchJson';
import {
  LocalStudioCategoryGroup,
  LocalStudioSavedItem,
  clearStoredBrowserDirHandle,
  deleteItemFromBrowserDirectory,
  isBrowserDirectoryPickerSupported,
  isRunningInIframe,
  loadStoredBrowserDirHandle,
  pickBrowserStudioDirectory,
  readCategoriesFromBrowserDirectory,
  saveItemToBrowserDirectory,
} from '../utils/localStudioFs';
import {
  RenderedReelOutcome,
  renderInstagramPostSlides,
  renderInstagramReelVideo,
} from '../utils/socialMediaRenderer';
import { resolvePreGeneratedVoiceClip } from '../utils/voiceClipStorage';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import { createZipBlob } from '../utils/zipBundle';

interface AiCatalogModel {
  id: string;
  provider: string;
  modelId: string;
  label: string;
  role: string;
  isFree: boolean;
  capability: 'text' | 'tts';
  usageAreas: string[];
}

interface StageModelInfo {
  stage: string;
  providerUsed: string;
  modelUsed: string;
  ok: boolean;
}

interface GeneratedSocialContent {
  postTitle: string;
  hook3Sec: string;
  reelVideoScript: string;
  carouselSlides: string[];
  instagramCaption: string;
  hashtags: string[];
  telegramPostText: string;
  notebookLmSourceMarkdown: string;
}

interface InstagramContentStudioProps {
  settings: WorkshopStoreSettings;
  products: StoreProduct[];
  onSettingsUpdated?: (patch: Partial<WorkshopStoreSettings>) => void;
}

export function InstagramContentStudio({
  settings,
  products,
  onSettingsUpdated,
}: InstagramContentStudioProps) {
  const activeProducts = useMemo(
    () => products.filter((p) => !p.isDisabled),
    [products]
  );

  // Social channel configuration state
  const [instagramUsername, setInstagramUsername] = useState<string>(
    (settings.instagramUsername || 'fertilier.store').replace(/^@+/, '')
  );
  const [instagramUrl, setInstagramUrl] = useState<string>(
    settings.instagramUrl || 'https://www.instagram.com/fertilier.store/'
  );
  const [telegramChannelId, setTelegramChannelId] = useState<string>(
    settings.telegramChannelId || ''
  );
  const [telegramChannelUrl, setTelegramChannelUrl] = useState<string>(
    settings.telegramChannelUrl || ''
  );
  const [isSavingSocial, setIsSavingSocial] = useState(false);
  const [socialSavedMsg, setSocialSavedMsg] = useState<string | null>(null);

  const [goldenTips, setGoldenTips] = useState<GoldenTipItem[]>(() => loadGoldenTips());

  // Content generation inputs
  const [sourceKind, setSourceKind] = useState<'product' | 'tip' | 'custom'>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    activeProducts[0]?.id || products[0]?.id || ''
  );
  const [selectedTipId, setSelectedTipId] = useState<string>(
    loadGoldenTips()[0]?.id || 'orch-01'
  );
  const [customTopic, setCustomTopic] = useState<string>('');
  const [customDetails, setCustomDetails] = useState<string>('');
  const [format, setFormat] = useState<'reels' | 'carousel' | 'story' | 'notebooklm'>('reels');
  const [tone, setTone] = useState<string>('آموزشی، علمی و اعتمادساز برای باغداران');

  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const [stageModels, setStageModels] = useState<StageModelInfo[]>([]);
  const [resultTab, setResultTab] = useState<'instagram' | 'reels' | 'telegram' | 'notebooklm'>('instagram');
  const [generated, setGenerated] = useState<GeneratedSocialContent | null>(null);
  const [includeProductPhoto, setIncludeProductPhoto] = useState<boolean>(true);
  const [isPublishingTg, setIsPublishingTg] = useState(false);
  const [publishResult, setPublishResult] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Real Visual Slides, AI Artwork, 9:16 Reels Video & Approved Multi-Platform Publisher State
  const [renderedSlides, setRenderedSlides] = useState<string[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [isRenderingSlides, setIsRenderingSlides] = useState<boolean>(false);
  const [coverImageUrl, setCoverImageUrl] = useState<string>('');
  const [coverSourceMode, setCoverSourceMode] = useState<'auto_product' | 'ai' | 'custom' | 'none'>('auto_product');
  const [isGeneratingBgImage, setIsGeneratingBgImage] = useState<boolean>(false);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  const [renderedReel, setRenderedReel] = useState<RenderedReelOutcome | null>(null);
  const [isRenderingReel, setIsRenderingReel] = useState<boolean>(false);
  const [reelProgressPct, setReelProgressPct] = useState<number>(0);
  const [reelProgressLabel, setReelProgressLabel] = useState<string>('');
  const [useExistingVoiceNarration, setUseExistingVoiceNarration] = useState<boolean>(true);

  const [targetPlatform, setTargetPlatform] = useState<'telegram' | 'instagram' | 'both'>('both');
  const [publishOutputMode, setPublishOutputMode] = useState<'post' | 'reels'>('post');
  const [adminApproved, setAdminApproved] = useState<boolean>(false);
  const [isPublishingMulti, setIsPublishingMulti] = useState<boolean>(false);
  const [multiPublishOutcome, setMultiPublishOutcome] = useState<{
    ok: boolean;
    telegramMsg?: string;
    instagramMsg?: string;
    instagramPublished?: boolean;
    stagedUrls?: string[];
  } | null>(null);
  const [isPublishingEncyclopedia, setIsPublishingEncyclopedia] = useState<boolean>(false);
  const [encyclopediaPublishMsg, setEncyclopediaPublishMsg] = useState<string | null>(null);

  // Optional Meta Instagram Graph API Credentials (stored strictly on server)
  const [showIgApiConfig, setShowIgApiConfig] = useState<boolean>(false);
  const [igBusinessAccountId, setIgBusinessAccountId] = useState<string>('');
  const [igAccessTokenInput, setIgAccessTokenInput] = useState<string>('');
  const [igApiConfigured, setIgApiConfigured] = useState<boolean>(false);
  const [igTokenMasked, setIgTokenMasked] = useState<string>('');
  const [isSavingIgApi, setIsSavingIgApi] = useState<boolean>(false);
  const [igApiFeedback, setIgApiFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Server AI Provider, Complete App Model Catalog & OpenRouter Configuration State (keys persisted strictly on server)
  const [openrouterConfigured, setOpenrouterConfigured] = useState<boolean>(false);
  const [openrouterMasked, setOpenrouterMasked] = useState<string>('');
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [pollinationsConfigured, setPollinationsConfigured] = useState<boolean>(true);
  const [openrouterKeyInput, setOpenrouterKeyInput] = useState<string>('');
  const [openrouterModel, setOpenrouterModel] = useState<string>('openrouter/free');
  const [aiTextProvider, setAiTextProvider] = useState<'auto' | 'openrouter' | 'gemini' | 'pollinations'>('auto');
  const [selectedEngine, setSelectedEngine] = useState<string>('auto');
  const [aiCatalogModels, setAiCatalogModels] = useState<AiCatalogModel[]>([]);
  const [showAllModelsList, setShowAllModelsList] = useState<boolean>(false);
  const [isLoadingAiStatus, setIsLoadingAiStatus] = useState<boolean>(false);
  const [isSavingOpenrouter, setIsSavingOpenrouter] = useState<boolean>(false);
  const [isTestingOpenrouter, setIsTestingOpenrouter] = useState<boolean>(false);
  const [needsAdminUnlockForSecrets, setNeedsAdminUnlockForSecrets] = useState<boolean>(false);
  const [adminUnlockPassword, setAdminUnlockPassword] = useState<string>('');
  const [isUnlockingAdmin, setIsUnlockingAdmin] = useState<boolean>(false);
  const [aiConfigFeedback, setAiConfigFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Local Filesystem Categorized Storage & Reload State
  const [localBasePath, setLocalBasePath] = useState<string>(
    settings.contentStudioLocalPath || './data/content-studio'
  );
  const [resolvedServerPath, setResolvedServerPath] = useState<string>('');
  const [customSaveCategory, setCustomSaveCategory] = useState<string>('');
  const [localCategories, setLocalCategories] = useState<LocalStudioCategoryGroup[]>([]);
  const [activeLibraryCatKey, setActiveLibraryCatKey] = useState<string>('all');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(false);
  const [isSavingLocalPath, setIsSavingLocalPath] = useState<boolean>(false);
  const [localPathFeedback, setLocalPathFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [browserDirHandle, setBrowserDirHandle] = useState<any | null>(null);
  const [browserDirName, setBrowserDirName] = useState<string>('');
  const [browserNeedsPermission, setBrowserNeedsPermission] = useState<boolean>(false);
  const [isSavingLocalManual, setIsSavingLocalManual] = useState<boolean>(false);
  const [localManualSaveMsg, setLocalManualSaveMsg] = useState<string | null>(null);

  const loadServerAiStatus = async () => {
    setIsLoadingAiStatus(true);
    try {
      // 1. Public non-secret AI status & complete model catalog (always available)
      const pubResp = await fetch(resolveApiUrl('/api/ai/status'), { cache: 'no-store' });
      const pubParsed = await parseJsonResponseSafe<any>(pubResp);
      if (pubResp.ok && pubParsed.data?.ok) {
        const prov = pubParsed.data.providers || {};
        setGeminiConfigured(Boolean(prov.geminiConfigured));
        setOpenrouterConfigured(Boolean(prov.openrouterConfigured));
        setPollinationsConfigured(prov.pollinationsConfigured !== false);
        if (pubParsed.data.activeOpenrouterModel) {
          setOpenrouterModel(String(pubParsed.data.activeOpenrouterModel));
        }
        const rawProv = String(pubParsed.data.activeProvider || 'auto').toLowerCase();
        if (
          rawProv === 'openrouter' ||
          rawProv === 'gemini' ||
          rawProv === 'pollinations' ||
          rawProv === 'auto'
        ) {
          setAiTextProvider(rawProv);
        }
        if (Array.isArray(pubParsed.data.models)) {
          setAiCatalogModels(pubParsed.data.models);
        }
      }

      // 2. Masked server secrets details if admin bearer session is active
      if (getAdminSessionToken()) {
        const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
          headers: getAdminAuthHeaders(),
          cache: 'no-store',
        });
        const parsed = await parseJsonResponseSafe<any>(resp);
        const list = Array.isArray(parsed.data?.secrets) ? parsed.data.secrets : [];
        if (resp.ok && list.length > 0) {
          setNeedsAdminUnlockForSecrets(false);
          const orKey = list.find((s: any) => s.key === 'OPENROUTER_API_KEY');
          const orModel = list.find((s: any) => s.key === 'OPENROUTER_MODEL');
          const providerItem = list.find((s: any) => s.key === 'AI_TEXT_PROVIDER');
          const gemKey = list.find((s: any) => s.key === 'GEMINI_API_KEY');
          const igAccItem = list.find((s: any) => s.key === 'IG_BUSINESS_ACCOUNT_ID');
          const igTokItem = list.find((s: any) => s.key === 'IG_ACCESS_TOKEN');
          setOpenrouterConfigured(Boolean(orKey?.configured));
          setOpenrouterMasked(String(orKey?.maskedValue || ''));
          setGeminiConfigured(Boolean(gemKey?.configured));
          if (igAccItem?.displayValue) {
            setIgBusinessAccountId(String(igAccItem.displayValue));
          }
          setIgApiConfigured(Boolean(igAccItem?.configured && igTokItem?.configured));
          setIgTokenMasked(String(igTokItem?.maskedValue || ''));
          if (orModel?.displayValue) {
            setOpenrouterModel(String(orModel.displayValue));
          }
          const rawProv = String(providerItem?.displayValue || 'auto').toLowerCase();
          if (
            rawProv === 'openrouter' ||
            rawProv === 'gemini' ||
            rawProv === 'pollinations' ||
            rawProv === 'auto'
          ) {
            setAiTextProvider(rawProv);
          }
        }
      }
    } catch {
      // ignore initial status fetch error when offline
    } finally {
      setIsLoadingAiStatus(false);
    }
  };

  const mergeLocalCategoryGroups = (
    serverGroups: LocalStudioCategoryGroup[],
    browserGroups: LocalStudioCategoryGroup[]
  ): LocalStudioCategoryGroup[] => {
    const byCat = new Map<string, LocalStudioCategoryGroup>();
    const absorb = (groups: LocalStudioCategoryGroup[]) => {
      for (const g of groups) {
        const existing = byCat.get(g.categoryKey);
        if (!existing) {
          byCat.set(g.categoryKey, { ...g, items: [...g.items] });
        } else {
          const seen = new Set(existing.items.map((it) => it.folderName || it.id));
          for (const it of g.items) {
            const key = it.folderName || it.id;
            if (!seen.has(key)) {
              existing.items.push(it);
              seen.add(key);
            }
          }
          existing.items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          existing.count = existing.items.length;
        }
      }
    };
    absorb(serverGroups);
    absorb(browserGroups);
    const merged = Array.from(byCat.values()).map((c) => ({ ...c, count: c.items.length }));
    merged.sort((a, b) => b.count - a.count || a.categoryLabel.localeCompare(b.categoryLabel, 'fa'));
    return merged;
  };

  const loadLocalStudioArchive = async (overrideDir?: string, activeHandle?: any) => {
    setIsLoadingLibrary(true);
    try {
      const targetDir = (overrideDir ?? localBasePath).trim();
      const qs = targetDir ? `?baseDir=${encodeURIComponent(targetDir)}` : '';
      let serverCats: LocalStudioCategoryGroup[] = [];
      try {
        const resp = await fetch(resolveApiUrl(`/api/content-studio/local/list${qs}`), {
          headers: getAdminAuthHeaders(),
          cache: 'no-store',
        });
        const parsed = await parseJsonResponseSafe<any>(resp);
        if (resp.ok && parsed.data?.ok) {
          if (parsed.data.baseDir) setResolvedServerPath(String(parsed.data.baseDir));
          if (Array.isArray(parsed.data.categories)) {
            serverCats = parsed.data.categories;
          }
        }
      } catch {
        // ignore server fetch errors
      }

      let browserCats: LocalStudioCategoryGroup[] = [];
      const handleToUse = activeHandle ?? browserDirHandle ?? (await loadStoredBrowserDirHandle());
      if (handleToUse) {
        setBrowserDirHandle(handleToUse);
        setBrowserDirName(String(handleToUse.name || 'پوشه انتخابی'));
        const bRes = await readCategoriesFromBrowserDirectory(handleToUse);
        if (bRes.ok) {
          setBrowserNeedsPermission(false);
          browserCats = bRes.categories;
        } else {
          setBrowserNeedsPermission(true);
        }
      }

      setLocalCategories(mergeLocalCategoryGroups(serverCats, browserCats));
    } finally {
      setIsLoadingLibrary(false);
    }
  };

  useEffect(() => {
    void loadServerAiStatus();
    void loadLocalStudioArchive(settings.contentStudioLocalPath || './data/content-studio');
    const syncTips = () => setGoldenTips(loadGoldenTips());
    window.addEventListener(DB_SYNC_EVENT, syncTips);
    return () => window.removeEventListener(DB_SYNC_EVENT, syncTips);
  }, []);

  const handleUnlockSecretsSession = async () => {
    if (!adminUnlockPassword.trim()) return;
    setIsUnlockingAdmin(true);
    setAiConfigFeedback(null);
    try {
      const loginRes = await loginAdminWithServer(
        settings.adminUsername || 'Vafaii',
        adminUnlockPassword.trim()
      );
      if (!loginRes.ok) {
        setAiConfigFeedback({
          ok: false,
          text: loginRes.error || 'رمز عبور مدیریت نادرست است.',
        });
        return;
      }
      setAdminUnlockPassword('');
      setNeedsAdminUnlockForSecrets(false);
      await loadServerAiStatus();
      setAiConfigFeedback({
        ok: true,
        text: 'احراز هویت مدیریت تایید شد؛ اکنون می‌توانید کلیدها را ذخیره کنید ✓',
      });
    } finally {
      setIsUnlockingAdmin(false);
    }
  };

  const handleSaveOpenrouterConfig = async (overrideClearKey = false) => {
    setIsSavingOpenrouter(true);
    setAiConfigFeedback(null);
    try {
      const cleanKey = openrouterKeyInput.trim();
      const targetProvider =
        !overrideClearKey && cleanKey && aiTextProvider === 'auto'
          ? 'openrouter'
          : aiTextProvider;

      const updates: Record<string, string> = {
        OPENROUTER_MODEL: openrouterModel.trim() || 'openrouter/free',
        AI_TEXT_PROVIDER: targetProvider,
      };
      if (!overrideClearKey && cleanKey) {
        updates.OPENROUTER_API_KEY = cleanKey;
      }

      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          updates,
          clearKeys: overrideClearKey ? ['OPENROUTER_API_KEY'] : [],
        }),
      });
      if (resp.status === 401) {
        setNeedsAdminUnlockForSecrets(true);
        setAiConfigFeedback({
          ok: false,
          text: 'برای ذخیره کلید محرمانه در سرور، لطفاً یک‌بار رمز مدیریت را در کادر تایید وارد کنید.',
        });
        return;
      }
      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data?.ok) {
        setAiConfigFeedback({
          ok: false,
          text: data?.error || parsed.errorMessage || 'ذخیره تنظیمات موتور هوش مصنوعی در سرور انجام نشد.',
        });
        return;
      }
      setOpenrouterKeyInput('');
      setAiTextProvider(targetProvider);
      await loadServerAiStatus();
      setAiConfigFeedback({
        ok: true,
        text: overrideClearKey
          ? 'کلید OpenRouter از سرور حذف شد ✓'
          : 'تنظیمات موتور هوش مصنوعی و OpenRouter روی سرور ذخیره و برای تمام بخش‌ها فعال شد ✓',
      });
    } catch (err) {
      setAiConfigFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات OpenRouter',
      });
    } finally {
      setIsSavingOpenrouter(false);
    }
  };

  const handleTestOpenrouterConnection = async () => {
    setIsTestingOpenrouter(true);
    setAiConfigFeedback(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/ai/test-openrouter'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ model: openrouterModel.trim() || 'openrouter/free' }),
      });
      if (resp.status === 401) {
        setNeedsAdminUnlockForSecrets(true);
        setAiConfigFeedback({
          ok: false,
          text: 'برای تست کلید سرور، لطفاً ابتدا رمز مدیریت را وارد کنید.',
        });
        return;
      }
      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data?.ok) {
        setAiConfigFeedback({
          ok: false,
          text: data?.error || parsed.errorMessage || 'تست اتصال OpenRouter ناموفق بود.',
        });
        return;
      }
      setAiConfigFeedback({
        ok: true,
        text: `اتصال موفق با مدل ${data.modelUsed || openrouterModel}: ${data.reply || 'آماده استفاده رایگان ✓'}`,
      });
    } catch (err) {
      setAiConfigFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'خطا در تست اتصال OpenRouter',
      });
    } finally {
      setIsTestingOpenrouter(false);
    }
  };

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || activeProducts[0] || products[0],
    [products, activeProducts, selectedProductId]
  );

  const selectedTip = useMemo(
    () =>
      goldenTips.find((t) => t.id === selectedTipId) ||
      goldenTips[0],
    [goldenTips, selectedTipId]
  );

  const effectiveCoverImageUrl = useMemo(() => {
    if (coverSourceMode === 'none') return '';
    if (coverSourceMode === 'ai' || coverSourceMode === 'custom') {
      return coverImageUrl;
    }
    if (sourceKind === 'product' && selectedProduct?.imageUrl) {
      return selectedProduct.imageUrl;
    }
    return coverImageUrl;
  }, [coverSourceMode, coverImageUrl, sourceKind, selectedProduct]);

  const handleCopy = (key: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveSocialConnections = async () => {
    setIsSavingSocial(true);
    setSocialSavedMsg(null);
    const cleanIg = instagramUsername.replace(/^@+/, '').trim() || 'fertilier.store';
    const cleanIgUrl =
      instagramUrl.trim() || `https://www.instagram.com/${cleanIg}/`;
    const patch: Partial<WorkshopStoreSettings> = {
      instagramUsername: cleanIg,
      instagramUrl: cleanIgUrl,
      telegramChannelId: telegramChannelId.trim(),
      telegramChannelUrl: telegramChannelUrl.trim(),
    };
    try {
      const res = await saveStoreSettings(patch, { syncNow: true });
      if (res.ok) {
        onSettingsUpdated?.(patch);
        setSocialSavedMsg('مشخصات اتصال اینستاگرام و کانال تلگرام ذخیره و همگام شد ✓');
      } else {
        setSocialSavedMsg(res.error || 'تنظیمات در مرورگر ذخیره شد.');
      }
    } finally {
      setIsSavingSocial(false);
    }
  };

  const handleSaveLocalPathConfig = async () => {
    const cleanPath = localBasePath.trim() || './data/content-studio';
    setIsSavingLocalPath(true);
    setLocalPathFeedback(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/content-studio/local/config'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ baseDir: cleanPath }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data?.ok) {
        setLocalPathFeedback({
          ok: false,
          text: data?.error || parsed.errorMessage || 'امکان ثبت یا ایجاد این مسیر لوکال وجود ندارد.',
        });
        return;
      }
      setResolvedServerPath(String(data.baseDir || cleanPath));
      if (Array.isArray(data.categories)) {
        setLocalCategories((prev) => {
          const browserOnly = browserDirHandle
            ? prev.filter((c) => c.folderPath.startsWith(`${browserDirName}/`))
            : [];
          return mergeLocalCategoryGroups(data.categories, browserOnly);
        });
      }
      const patch: Partial<WorkshopStoreSettings> = {
        contentStudioLocalPath: cleanPath,
        contentStudioFolderMode: 'server_path',
      };
      await saveStoreSettings(patch, { syncNow: true });
      onSettingsUpdated?.(patch);
      setLocalPathFeedback({
        ok: true,
        text: `آدرس لوکال «${data.baseDir || cleanPath}» ثبت شد و تمام دسته‌بندی‌ها بازخوانی شدند ✓`,
      });
    } catch (err) {
      setLocalPathFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'خطا در ثبت مسیر لوکال',
      });
    } finally {
      setIsSavingLocalPath(false);
    }
  };

  const handleLinkBrowserFolder = async () => {
    setLocalPathFeedback(null);
    const res = await pickBrowserStudioDirectory();
    if (!res.ok || !res.handle) {
      setLocalPathFeedback({ ok: false, text: res.error || 'اتصال پوشه سیستم انجام نشد.' });
      return;
    }
    setBrowserDirHandle(res.handle);
    setBrowserDirName(res.name || 'پوشه سیستم');
    setBrowserNeedsPermission(false);
    const patch: Partial<WorkshopStoreSettings> = {
      contentStudioFolderMode: 'browser_picker',
    };
    await saveStoreSettings(patch, { syncNow: true });
    onSettingsUpdated?.(patch);
    await loadLocalStudioArchive(localBasePath, res.handle);
    setLocalPathFeedback({
      ok: true,
      text: `پوشه «${res.name}» مستقیماً روی سیستم شما متصل و محتواها بازخوانی شدند ✓`,
    });
  };

  const handleUnlinkBrowserFolder = async () => {
    await clearStoredBrowserDirHandle();
    setBrowserDirHandle(null);
    setBrowserDirName('');
    setBrowserNeedsPermission(false);
    await loadLocalStudioArchive(localBasePath, null);
    setLocalPathFeedback({
      ok: true,
      text: 'اتصال پوشه مستقیم مرورگر لغو شد؛ مسیر لوکال سرور همچنان فعال است.',
    });
  };

  const resolveEffectiveSaveCategory = (): string => {
    if (customSaveCategory.trim()) return customSaveCategory.trim();
    if (sourceKind === 'product' && selectedProduct) {
      return `محصولات کارگاه - ${selectedProduct.categoryLabel || selectedProduct.name}`;
    }
    if (sourceKind === 'tip' && selectedTip) {
      return `نکات طلایی - ${selectedTip.categoryLabel}`;
    }
    return 'کمپین و موضوعات آزاد';
  };

  const resolveActiveTopicLabel = (fallback?: string): string => {
    if (fallback && fallback.trim()) return fallback.trim();
    if (generated?.postTitle?.trim()) return generated.postTitle.trim();
    if (sourceKind === 'product' && selectedProduct?.name) return selectedProduct.name;
    if (sourceKind === 'tip' && selectedTip?.title) return selectedTip.title;
    if (customTopic.trim()) return customTopic.trim();
    return 'محتوای گرافیکی کارگاه';
  };

  const persistStudioOutputToCategorizedLocal = async (opts: {
    contentPayload?: GeneratedSocialContent | null;
    slides?: string[];
    reelVideoBase64?: string;
    formatOverride?: string;
    providerUsed?: string;
    modelUsed?: string;
    sourceTitle?: string;
  }): Promise<{ saved: boolean; targetCategory: string }> => {
    const targetCategory = resolveEffectiveSaveCategory();
    const titleLabel = resolveActiveTopicLabel(opts.sourceTitle);
    const payloadToSave: GeneratedSocialContent = opts.contentPayload
      ? opts.contentPayload
      : {
          postTitle: titleLabel,
          hook3Sec: '',
          reelVideoScript: '',
          carouselSlides: [],
          instagramCaption: '',
          hashtags: [],
          telegramPostText: '',
          notebookLmSourceMarkdown: `# ${titleLabel}\n`,
        };
    const mediaImages = Array.isArray(opts.slides) ? opts.slides.filter(Boolean) : [];
    const fmt = opts.formatOverride || format;
    const prov = opts.providerUsed || stageModels[0]?.providerUsed || 'studio-canvas';
    const mdl = opts.modelUsed || stageModels[0]?.modelUsed || 'studio-asset';

    let savedOnServer = false;
    let savedOnBrowser = false;
    try {
      const saveLocalResp = await fetch(resolveApiUrl('/api/content-studio/local/save'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          baseDir: localBasePath,
          categoryLabel: targetCategory,
          sourceKind,
          sourceName: titleLabel,
          format: fmt,
          providerUsed: prov,
          modelUsed: mdl,
          content: payloadToSave,
          mediaImagesBase64: mediaImages,
          reelVideoBase64: opts.reelVideoBase64 || undefined,
        }),
      });
      const saveLocalParsed = await parseJsonResponseSafe<any>(saveLocalResp);
      savedOnServer = Boolean(saveLocalResp.ok && saveLocalParsed.data?.ok);
    } catch {
      // non-blocking server archive save
    }

    if (browserDirHandle) {
      try {
        const bRes = await saveItemToBrowserDirectory(browserDirHandle, {
          categoryLabel: targetCategory,
          sourceKind,
          sourceName: titleLabel,
          format: fmt,
          providerUsed: prov,
          modelUsed: mdl,
          content: payloadToSave,
          mediaImagesBase64: mediaImages,
          reelVideoBase64: opts.reelVideoBase64 || undefined,
        });
        savedOnBrowser = Boolean(bRes.ok);
      } catch {
        // non-blocking browser directory save
      }
    }

    await loadLocalStudioArchive();
    return { saved: savedOnServer || savedOnBrowser, targetCategory };
  };

  const handleRenderSlidesForContent = async (
    targetContent: GeneratedSocialContent,
    overrideCoverUrl?: string
  ): Promise<string[]> => {
    setIsRenderingSlides(true);
    try {
      const priceNote =
        sourceKind === 'product' && selectedProduct?.baseUnitPriceToman
          ? `نرخ پایه هر ${selectedProduct.baseUnitLabel || 'کیلوگرم'}: ${selectedProduct.baseUnitPriceToman.toLocaleString('fa-IR')} تومان`
          : undefined;
      const slides = await renderInstagramPostSlides({
        postTitle: targetContent.postTitle,
        hook3Sec: targetContent.hook3Sec,
        carouselSlides: targetContent.carouselSlides,
        instagramHandle: instagramUsername.replace(/^@+/, '').trim() || 'fertilier.store',
        workshopName: settings.storeName || settings.workshopName || 'روستار',
        botUsername: settings.telegramBotUsername || 'fertilierstorebot',
        productPriceNote: priceNote,
        coverImageUrl: overrideCoverUrl !== undefined ? overrideCoverUrl : effectiveCoverImageUrl,
        maxSlides: 6,
      });
      setRenderedSlides(slides);
      setActiveSlideIdx(0);
      return slides;
    } catch {
      return [];
    } finally {
      setIsRenderingSlides(false);
    }
  };

  const handleLoadLocalItemIntoEditor = (item: LocalStudioSavedItem) => {
    setGenerated(item.content);
    setAdminApproved(false);
    setMultiPublishOutcome(null);
    setRenderedReel(null);
    setResultTab('instagram');
    setPublishOutputMode('post');
    setGenError(null);
    setGenNotice(
      `محتوای «${item.content.postTitle}» از دسته‌بندی «${item.categoryLabel}» بازخوانی شد ✓`
    );
    void handleRenderSlidesForContent(item.content);
  };

  const handleDeleteLocalItem = async (item: LocalStudioSavedItem) => {
    try {
      await fetch(resolveApiUrl('/api/content-studio/local/delete'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          baseDir: localBasePath,
          categoryKey: item.categoryKey,
          folderName: item.folderName,
        }),
      });
      if (browserDirHandle) {
        await deleteItemFromBrowserDirectory(browserDirHandle, item.categoryKey, item.folderName);
      }
      await loadLocalStudioArchive();
    } catch {
      // ignore delete errors
    }
  };

  const handleSaveManualEditsToLocal = async () => {
    if (!generated) return;
    setIsSavingLocalManual(true);
    setLocalManualSaveMsg(null);
    try {
      const freshSlides =
        renderedSlides.length > 0
          ? renderedSlides
          : await handleRenderSlidesForContent(generated);
      const savedRes = await persistStudioOutputToCategorizedLocal({
        contentPayload: generated,
        slides: freshSlides,
        reelVideoBase64: renderedReel?.videoDataUrl || undefined,
        formatOverride: renderedReel?.videoDataUrl ? 'reels' : format,
        sourceTitle: generated.postTitle,
      });
      setLocalManualSaveMsg(
        savedRes.saved
          ? `تغییرات و فایل‌های تولیدی در پوشه دسته «${savedRes.targetCategory}» ذخیره و همگام شد ✓`
          : 'تغییرات در ویرایشگر نگه داشته شد؛ برای ثبت روی سرور مسیر لوکال را بررسی کنید.'
      );
    } finally {
      setIsSavingLocalManual(false);
    }
  };

  const handleDownloadArchiveZip = () => {
    if (visibleArchiveItems.length === 0) return;
    const entries: Array<{ name: string; content: string }> = [];
    for (let i = 0; i < visibleArchiveItems.length; i++) {
      const item = visibleArchiveItems[i];
      const safeCat = (item.categoryKey || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeFolder = (item.folderName || item.id || `item-${i + 1}`).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      const prefix = `${safeCat}/${safeFolder}`;
      const c = item.content;
      const igFull = [
        c.postTitle || '',
        c.hook3Sec || '',
        '',
        ...(Array.isArray(c.carouselSlides)
          ? c.carouselSlides.map((s, idx) => `اسلاید ${idx + 1}: ${s}`)
          : []),
        '',
        c.instagramCaption || '',
        '',
        Array.isArray(c.hashtags) ? c.hashtags.join(' ') : '',
      ].join('\n');
      entries.push(
        { name: `${prefix}/instagram.txt`, content: igFull },
        { name: `${prefix}/telegram.txt`, content: c.telegramPostText || '' },
        {
          name: `${prefix}/notebooklm.md`,
          content: c.notebookLmSourceMarkdown || `# ${c.postTitle || ''}\n`,
        },
        { name: `${prefix}/content.json`, content: JSON.stringify(item, null, 2) }
      );
    }
    const zipBlob = createZipBlob(entries);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    const catSlug =
      activeLibraryCatKey === 'all'
        ? 'all-categories'
        : activeLibraryCatKey.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `content-studio-${catSlug}-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const totalLocalArchiveCount = useMemo(
    () => localCategories.reduce((sum, c) => sum + c.count, 0),
    [localCategories]
  );

  const visibleArchiveItems = useMemo(() => {
    const q = librarySearchQuery.trim().toLowerCase();
    const list =
      activeLibraryCatKey === 'all'
        ? localCategories.flatMap((c) => c.items)
        : localCategories.find((c) => c.categoryKey === activeLibraryCatKey)?.items || [];
    const sorted = [...list].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    if (!q) return sorted;
    return sorted.filter(
      (it) =>
        (it.content.postTitle || '').toLowerCase().includes(q) ||
        (it.sourceName || '').toLowerCase().includes(q) ||
        (it.categoryLabel || '').toLowerCase().includes(q) ||
        (it.content.instagramCaption || '').toLowerCase().includes(q)
    );
  }, [localCategories, activeLibraryCatKey, librarySearchQuery]);

  const handleGenerateContent = async () => {
    setGenError(null);
    setGenNotice(null);
    setPublishResult(null);

    let topicTitle = '';
    let topicDetails = '';
    let productPriceNote = '';

    if (sourceKind === 'product' && selectedProduct) {
      topicTitle = selectedProduct.name;
      topicDetails = [
        selectedProduct.tagline,
        selectedProduct.description,
        selectedProduct.highlights.slice(0, 4).join(' · '),
        selectedProduct.specs.slice(0, 4).map((s) => `${s.label}: ${s.value}`).join(' | '),
      ]
        .filter(Boolean)
        .join('\n');
      const unitLbl = selectedProduct.baseUnitLabel || 'کیلوگرم';
      if (selectedProduct.baseUnitPriceToman) {
        productPriceNote = `نرخ پایه هر ${unitLbl}: ${selectedProduct.baseUnitPriceToman.toLocaleString('fa-IR')} تومان`;
      } else if (selectedProduct.packagingOptions[0]) {
        const p0 = selectedProduct.packagingOptions[0];
        productPriceNote = `${p0.title}: ${p0.priceToman.toLocaleString('fa-IR')} تومان`;
      }
    } else if (sourceKind === 'tip' && selectedTip) {
      topicTitle = selectedTip.title;
      topicDetails = [
        selectedTip.summary,
        `ترفند طلایی: ${selectedTip.goldenTrick}`,
        `مراحل اجرا: ${selectedTip.steps.join(' / ')}`,
        `بهترین فصل مصرف: ${selectedTip.bestSeason}`,
      ].join('\n');
      productPriceNote = selectedTip.recommendedProductLabel
        ? `محصول پیشنهادی: ${selectedTip.recommendedProductLabel}`
        : '';
    } else {
      topicTitle = customTopic.trim();
      topicDetails = customDetails.trim();
    }

    if (!topicTitle) {
      setGenError('لطفاً موضوع، محصول یا نکته طلایی را انتخاب یا وارد کنید.');
      return;
    }

    setIsGenerating(true);
    setStageModels([]);
    try {
      const resp = await fetch(resolveApiUrl('/api/ai/instagram-content'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          topicTitle,
          topicDetails,
          format,
          tone,
          instagramHandle: instagramUsername.replace(/^@+/, '').trim() || 'fertilier.store',
          workshopName: settings.storeName || settings.workshopName || 'روستار',
          botUsername: settings.telegramBotUsername || 'fertilierstorebot',
          productPriceNote,
          preferredProvider: aiTextProvider,
          selectedEngine,
          openrouterModel: openrouterModel.trim() || 'openrouter/free',
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data?.ok || !data?.content) {
        setGenError(data?.error || parsed.errorMessage || 'تولید محتوا انجام نشد. لطفاً دوباره تلاش کنید.');
        return;
      }
      const generatedPayload: GeneratedSocialContent = {
        postTitle: String(data.content.postTitle || topicTitle),
        hook3Sec: String(data.content.hook3Sec || ''),
        reelVideoScript: String(data.content.reelVideoScript || ''),
        carouselSlides: Array.isArray(data.content.carouselSlides)
          ? data.content.carouselSlides.map(String)
          : [],
        instagramCaption: String(data.content.instagramCaption || ''),
        hashtags: Array.isArray(data.content.hashtags) ? data.content.hashtags.map(String) : [],
        telegramPostText: String(data.content.telegramPostText || ''),
        notebookLmSourceMarkdown: String(data.content.notebookLmSourceMarkdown || ''),
      };
      setGenerated(generatedPayload);
      setAdminApproved(false);
      setMultiPublishOutcome(null);
      setRenderedReel(null);
      setPublishOutputMode(format === 'reels' ? 'reels' : 'post');
      setResultTab('instagram');
      const stagesList: StageModelInfo[] = Array.isArray(data.stageModels) ? data.stageModels : [];
      setStageModels(stagesList);

      // Render crisp 1080x1080 Instagram Post/Carousel slides immediately for real admin preview
      const freshlyRenderedSlides = await handleRenderSlidesForContent(generatedPayload);

      // Auto-save generated content & rendered slides cleanly into the configured local categorized folder
      const localSaveRes = await persistStudioOutputToCategorizedLocal({
        contentPayload: generatedPayload,
        slides: freshlyRenderedSlides,
        formatOverride: format,
        providerUsed: String(data.providerUsed || ''),
        modelUsed: String(data.modelUsed || ''),
        sourceTitle: topicTitle,
      });
      const savedLocallyText = localSaveRes.saved
        ? ` · و در پوشه دسته «${localSaveRes.targetCategory}» ذخیره شد`
        : '';

      const usedLabel =
        data.providerUsed === 'openrouter'
          ? `OpenRouter (${data.modelUsed || openrouterModel})`
          : data.providerUsed === 'pollinations'
            ? `سرویس رایگان ابری (${data.modelUsed || 'pollinations/openai-fast'})`
            : data.providerUsed === 'gemini'
              ? `Google AI Studio (${data.modelUsed || 'gemini-4-hydrogen'})`
              : 'الگوی استاندارد کارگاه';
      setGenNotice(
        data.isFallback
          ? `محتوا و اسلایدهای گرافیکی با الگوی کارگاه تولید شد${savedLocallyText} ✓`
          : selectedEngine === 'auto'
            ? `محتوای ۳ مرحله + پیش‌نمایش واقعی پست (مدل اصلی: ${usedLabel}) تولید شد${savedLocallyText} ✓`
            : `محتوای کامل و اسلایدهای گرافیکی با موتور ${usedLabel} تولید شد${savedLocallyText} ✓`
      );
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateAiCoverImage = async () => {
    setGenError(null);
    setIsGeneratingBgImage(true);
    try {
      const subject =
        generated?.postTitle ||
        (sourceKind === 'product' ? selectedProduct?.name : sourceKind === 'tip' ? selectedTip?.title : customTopic) ||
        'Lush Iranian organic pistachio orchard and fertile soil foliage, cinematic sunlight';
      const prompt = `Photorealistic editorial agricultural photography for ${subject}, rich green orchard foliage and healthy dark compost soil texture, warm golden hour sunlight, clean background suitable for text overlay, ultra detailed, no text, no watermark`;
      const resp = await fetch(resolveApiUrl('/api/ai/social-image'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ prompt, aspect: resultTab === 'reels' ? '9:16' : '1:1' }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp);
      if (!resp.ok || !parsed.data?.ok || !parsed.data?.imageDataUrl) {
        setGenError(parsed.data?.error || 'تولید تصویر پس‌زمینه ممکن نشد؛ طرح گرافیکی اختصاصی کارگاهی همچنان فعال است.');
        return;
      }
      const nextImg = String(parsed.data.imageDataUrl);
      setCoverImageUrl(nextImg);
      setCoverSourceMode('ai');
      const nextSlides = generated
        ? await handleRenderSlidesForContent(generated, nextImg)
        : [nextImg];
      const saveRes = await persistStudioOutputToCategorizedLocal({
        contentPayload: generated,
        slides: nextSlides.length > 0 ? nextSlides : [nextImg],
        formatOverride: resultTab === 'reels' ? 'reels' : format,
        providerUsed: 'ai-image',
        modelUsed: 'social-image',
        sourceTitle: subject,
      });
      if (saveRes.saved) {
        setGenNotice(`تصویر جدید ساخته و در پوشه دسته «${saveRes.targetCategory}» ذخیره شد ✓`);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'خطا در دریافت تصویر AI');
    } finally {
      setIsGeneratingBgImage(false);
    }
  };

  const handleUploadCoverImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (url.startsWith('data:image/')) {
        setCoverImageUrl(url);
        setCoverSourceMode('custom');
        void (async () => {
          const nextSlides = generated
            ? await handleRenderSlidesForContent(generated, url)
            : [url];
          const saveRes = await persistStudioOutputToCategorizedLocal({
            contentPayload: generated,
            slides: nextSlides.length > 0 ? nextSlides : [url],
            formatOverride: format,
            providerUsed: 'admin-upload',
            modelUsed: 'custom-cover',
            sourceTitle: generated?.postTitle || file.name.replace(/\.[^.]+$/, ''),
          });
          if (saveRes.saved) {
            setGenNotice(
              `تصویر آپلودی پردازش و در پوشه دسته «${saveRes.targetCategory}» ذخیره شد ✓`
            );
          }
        })();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRenderReelVideoClick = async () => {
    if (!generated) return;
    setGenError(null);
    setIsRenderingReel(true);
    setReelProgressPct(3);
    setReelProgressLabel('در حال آماده‌سازی رندر ۹:۱۶...');
    setResultTab('reels');
    try {
      let narrationAudioBase64: string | undefined;
      let narrationMimeType: string | undefined;
      if (useExistingVoiceNarration) {
        const clipKey =
          sourceKind === 'product' && selectedProduct
            ? `prod_${selectedProduct.id}`
            : sourceKind === 'tip' && selectedTip
              ? `tip_${selectedTip.id}`
              : '';
        if (clipKey) {
          const clip = await resolvePreGeneratedVoiceClip(clipKey).catch(() => null);
          if (clip?.audioBase64) {
            narrationAudioBase64 = clip.audioBase64;
            narrationMimeType = clip.mimeType;
          }
        }
      }

      const outcome = await renderInstagramReelVideo({
        postTitle: generated.postTitle,
        hook3Sec: generated.hook3Sec,
        reelVideoScript: generated.reelVideoScript,
        carouselSlides: generated.carouselSlides,
        instagramHandle: instagramUsername.replace(/^@+/, '').trim() || 'fertilier.store',
        workshopName: settings.storeName || settings.workshopName || 'روستار',
        botUsername: settings.telegramBotUsername || 'fertilierstorebot',
        coverImageUrl: effectiveCoverImageUrl || undefined,
        narrationAudioBase64,
        narrationMimeType,
        onProgress: (pct, lbl) => {
          setReelProgressPct(pct);
          setReelProgressLabel(lbl);
        },
      });
      setRenderedReel(outcome);
      setPublishOutputMode('reels');
      setAdminApproved(false);

      // Persist rendered MP4 video inside local categorized archive too
      const srcTopic =
        sourceKind === 'product'
          ? selectedProduct?.name || generated.postTitle
          : sourceKind === 'tip'
            ? selectedTip?.title || generated.postTitle
            : generated.postTitle;
      const reelSaveRes = await persistStudioOutputToCategorizedLocal({
        contentPayload: generated,
        slides: renderedSlides,
        reelVideoBase64: outcome.videoDataUrl,
        formatOverride: 'reels',
        providerUsed: stageModels[0]?.providerUsed || 'studio-canvas',
        modelUsed: outcome.transcodedMp4 ? 'h264-mp4' : 'webm-vp8',
        sourceTitle: srcTopic,
      });
      if (reelSaveRes.saved) {
        setGenNotice(`ویدیوی ریلز ۹:۱۶ رندر و در پوشه دسته «${reelSaveRes.targetCategory}» ذخیره شد ✓`);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'خطا در ساخت ویدیوی ریلز ۹:۱۶');
    } finally {
      setIsRenderingReel(false);
    }
  };

  const handleDownloadDataUrl = (dataUrl: string, filename: string) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSaveIgApiConfig = async (clear = false) => {
    setIsSavingIgApi(true);
    setIgApiFeedback(null);
    try {
      const updates: Record<string, string> = {};
      if (!clear) {
        if (igBusinessAccountId.trim()) updates.IG_BUSINESS_ACCOUNT_ID = igBusinessAccountId.trim();
        if (igAccessTokenInput.trim()) updates.IG_ACCESS_TOKEN = igAccessTokenInput.trim();
      }
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          updates,
          clearKeys: clear ? ['IG_BUSINESS_ACCOUNT_ID', 'IG_ACCESS_TOKEN'] : [],
        }),
      });
      if (resp.status === 401) {
        setNeedsAdminUnlockForSecrets(true);
        setIgApiFeedback({
          ok: false,
          text: 'برای ذخیره توکن اینستاگرام در سرور، ابتدا رمز مدیریت را در بخش بالا تایید کنید.',
        });
        return;
      }
      const parsed = await parseJsonResponseSafe<any>(resp);
      if (!resp.ok || !parsed.data?.ok) {
        setIgApiFeedback({ ok: false, text: parsed.data?.error || 'خطا در ذخیره اطلاعات Meta API' });
        return;
      }
      setIgAccessTokenInput('');
      if (clear) setIgBusinessAccountId('');
      await loadServerAiStatus();
      setIgApiFeedback({
        ok: true,
        text: clear ? 'اطلاعات اتصال Instagram API حذف شد.' : 'اطلاعات Instagram Graph API روی سرور ذخیره شد ✓',
      });
    } finally {
      setIsSavingIgApi(false);
    }
  };

  const handlePublishApprovedSocial = async () => {
    if (!generated || !adminApproved) return;
    setIsPublishingMulti(true);
    setGenError(null);
    setMultiPublishOutcome(null);

    const platformsToSend: Array<'telegram' | 'instagram'> =
      targetPlatform === 'both' ? ['telegram', 'instagram'] : [targetPlatform];

    try {
      let slidesToUse = renderedSlides;
      if (slidesToUse.length === 0) {
        slidesToUse = await handleRenderSlidesForContent(generated);
      }

      const fullIgCaption = [
        generated.instagramCaption,
        generated.hashtags.length > 0 ? generated.hashtags.join(' ') : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const resp = await fetch(resolveApiUrl('/api/social/publish'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          adminApproved: true,
          platforms: platformsToSend,
          mode: publishOutputMode === 'reels' && renderedReel?.videoDataUrl ? 'reels' : 'post',
          mediaImagesBase64: slidesToUse,
          reelVideoBase64: publishOutputMode === 'reels' ? renderedReel?.videoDataUrl || '' : '',
          telegramText: generated.telegramPostText,
          instagramCaption: fullIgCaption,
          telegramChatId: telegramChannelId.trim() || undefined,
        }),
      });

      if (resp.status === 401) {
        setNeedsAdminUnlockForSecrets(true);
        setGenError('برای تایید و انتشار مستقیم در پلتفرم‌ها، ابتدا رمز عبور مدیریت را در بخش تنظیمات سرور تایید کنید.');
        return;
      }

      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data) {
        setGenError(data?.error || parsed.errorMessage || 'خطا در انتشار محتوای تاییدشده.');
        return;
      }

      const tgRes = data.results?.telegram;
      const igRes = data.results?.instagram;
      setMultiPublishOutcome({
        ok: Boolean(data.ok),
        telegramMsg: tgRes
          ? tgRes.ok
            ? `کانال/تلگرام: منتشر شد (${tgRes.mediaType || 'موفق'}) ✓`
            : `خطای تلگرام: ${tgRes.error || 'ناموفق'}`
          : undefined,
        instagramMsg: igRes
          ? igRes.published
            ? `اینستاگرام: با موفقیت منتشر شد (شناسه: ${igRes.mediaId || 'ثبت'}) ✓`
            : igRes.note || igRes.error || 'فایل‌ها برای بارگذاری مستقیم اینستاگرام آماده شدند.'
          : undefined,
        instagramPublished: Boolean(igRes?.published),
        stagedUrls: Array.isArray(igRes?.stagedUrls) ? igRes.stagedUrls : undefined,
      });

      if (tgRes?.ok) {
        setPublishResult('پست بصری با تایید شما در تلگرام منتشر شد ✓');
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور هنگام انتشار');
    } finally {
      setIsPublishingMulti(false);
    }
  };

  const handleDownloadNotebookMd = () => {
    if (!generated) return;
    const content =
      generated.notebookLmSourceMarkdown ||
      `# ${generated.postTitle}\n\n${generated.instagramCaption}`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notebooklm-source-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePublishToTelegramChannel = async () => {
    if (!generated?.telegramPostText.trim()) return;
    setIsPublishingTg(true);
    setPublishResult(null);
    setGenError(null);
    try {
      const photoUrl =
        renderedSlides[0] ||
        (includeProductPhoto && sourceKind === 'product' && selectedProduct?.imageUrl
          ? selectedProduct.imageUrl
          : undefined);
      const resp = await fetch(resolveApiUrl('/api/telegram/publish-content'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          chatId: telegramChannelId.trim() || undefined,
          text: generated.telegramPostText,
          photoDataUrlOrPath: photoUrl,
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp);
      const data = parsed.data;
      if (!resp.ok || !data?.ok) {
        setGenError(data?.error || parsed.errorMessage || 'ارسال به کانال تلگرام انجام نشد.');
        return;
      }
      setPublishResult(data.message || 'پست با موفقیت در کانال تلگرام منتشر شد ✓');
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'خطا در انتشار در تلگرام');
    } finally {
      setIsPublishingTg(false);
    }
  };

  return (
    <div className="space-y-4 text-right animate-fade-in" dir="rtl">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-fuchsia-950 via-rose-950 to-emerald-950 text-white p-5 border border-fuchsia-700/40 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <Sparkles className="w-4 h-4" />
            <span>استودیو خودکار تولید محتوا با Gemini + NotebookLM</span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold">
            تولید پست، ریلز اینستاگرام، محتوای کانال تلگرام و سند NotebookLM
          </h2>
          <p className="text-xs text-rose-100/85 leading-relaxed">
            بر اساس محصولات کارگاه یا ۱۵۰ نکته طلایی، سناریوی ویدیو، کپشن، اسلاید کاروسل، پست کانال تلگرام و فایل منبع NotebookLM تولید و منتشر کنید.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={instagramUrl || `https://www.instagram.com/${instagramUsername}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-amber-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
          >
            <Camera className="w-4 h-4" />
            <span dir="ltr">@{instagramUsername}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://notebooklm.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 border border-white/20"
          >
            <FileText className="w-4 h-4" />
            <span>باز کردن NotebookLM</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Instagram & Telegram Channel Connection Config */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <span>🔗</span>
            <span>اتصال پیج اینستاگرام و کانال تلگرام کارگاه</span>
          </h3>
          <button
            type="button"
            disabled={isSavingSocial}
            onClick={handleSaveSocialConnections}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition-colors"
          >
            {isSavingSocial ? 'در حال ذخیره...' : '💾 ذخیره اتصال شبکه‌ها'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-500 mb-1">
              <span>آیدی اینستاگرام (بدون @)</span>
              <FieldHelpTooltip
                title="آیدی پیج اینستاگرام"
                text="نام کاربری پیج اینستاگرام مجموعه بدون علامت @ که روی اسلایدها و ویدیو ریلز چاپ می‌شود."
                example="fertilier.store"
              />
            </label>
            <input
              type="text"
              dir="ltr"
              value={instagramUsername}
              onChange={(e) => setInstagramUsername(e.target.value)}
              placeholder="fertilier.store"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-500 mb-1">
              <span>لینک مستقیم پیج اینستاگرام</span>
              <FieldHelpTooltip
                title="نشانی کامل پیج"
                text="لینک کامل پروفایل اینستاگرام که در دکمه‌های اشتراک‌گذاری و فوتر فروشگاه نمایش داده می‌شود."
                example="https://www.instagram.com/fertilier.store/"
              />
            </label>
            <input
              type="url"
              dir="ltr"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://www.instagram.com/fertilier.store/"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-500 mb-1">
              <span>شناسه کانال تلگرام (@channel یا -100...)</span>
              <FieldHelpTooltip
                title="شناسه کانال مقصد در تلگرام"
                text="کانال یا سوپرگروهی که پست‌ها و ویدیوهای تاییدشده به‌صورت خودکار به آن ارسال شوند."
                steps={[
                  'ربات خودتان را در کانال به عنوان Admin اضافه کنید (با مجوز Post Messages).',
                  'اگر کانال عمومی است، یوزرنیم را با @ وارد کنید (مثل @fertilier_channel).',
                  'اگر کانال خصوصی است، یک پیام از آن را به ربات @userinfobot فوروارد کنید و عدد با پیشوند -100 را قرار دهید.',
                ]}
              />
            </label>
            <input
              type="text"
              dir="ltr"
              value={telegramChannelId}
              onChange={(e) => setTelegramChannelId(e.target.value)}
              placeholder="@fertilier_channel یا خالی (چت مدیر)"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-500 mb-1">
              <span>لینک عمومی کانال تلگرام</span>
              <FieldHelpTooltip
                title="لینک عضویت کانال تلگرام"
                text="آدرس https://t.me/... برای دکمه عضویت مشتریان در کانال تلگرام و لینک دعوت داخل کپشن."
                example="https://t.me/fertilier_channel"
              />
            </label>
            <input
              type="url"
              dir="ltr"
              value={telegramChannelUrl}
              onChange={(e) => setTelegramChannelUrl(e.target.value)}
              placeholder="https://t.me/fertilier_channel"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>
        </div>
        {socialSavedMsg && (
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            {socialSavedMsg}
          </div>
        )}
      </div>

      {/* Local Folder Path Configuration & System Reload Panel */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-emerald-200 dark:border-emerald-900/60 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>آدرس ذخیره‌سازی لوکال و بازخوانی دسته‌بندی‌شده محتوا از سیستم مدیر</span>
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              هر محتوای تولیدی بلافاصله در آدرس لوکال تعیین‌شده داخل پوشه دسته خود (شامل فایل‌های JSON، متن اینستاگرام، تلگرام و Markdown) ذخیره شده و در هر بار ورود از سیستم مدیر بازخوانی می‌شود.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              disabled={isLoadingLibrary}
              onClick={() => void loadLocalStudioArchive()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 border border-stone-200 dark:border-stone-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLibrary ? 'animate-spin' : ''}`} />
              <span>بازخوانی پوشه‌ها</span>
            </button>
            {isBrowserDirectoryPickerSupported() ? (
              browserDirHandle ? (
                <button
                  type="button"
                  onClick={handleUnlinkBrowserFolder}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-bold flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>پوشه متصل سیستم: {browserDirName} (قطع اتصال)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLinkBrowserFolder}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>اتصال مستقیم پوشه ویندوز/سیستم</span>
                </button>
              )
            ) : isRunningInIframe() ? (
              <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10.5px] font-bold">
                پیش‌نمایش داخل قاب: انتخاب مستقیم پوشه ویندوز غیرفعال است؛ ذخیره در بایگانی سرور و دانلود مرورگر فعال است
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 text-xs">
          <div className="flex-1">
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              <span>مسیر پوشه ذخیره‌سازی لوکال مدیر (مسیر ویندوز یا سرور مانند D:\SafariContent یا ./data/content-studio)</span>
              <FieldHelpTooltip
                title="پوشه لوکال دسته‌بندی‌شده محتوا"
                text="تمام پست‌ها، اسلایدهای ۱۰۸۰×۱۰۸۰، تصاویر پس‌زمینه و ریلزهای ساخته‌شده در زیرپوشه هر دسته‌بندی داخل این مسیر ذخیره می‌شوند."
                steps={[
                  'در حالت سرور یا لوکال سیستم، می‌توانید مسیر دلخواه مثل ./data/content-studio یا D:\\SafariContent را ثبت کنید.',
                  'در مرورگر مستقل (خارج از iframe) دکمه «اتصال مستقیم پوشه ویندوز/سیستم» اجازه ذخیره مستقیم روی هارد درایو را می‌دهد.',
                  'از بخش آرشیو پایین صفحه نیز می‌توانید کل یک دسته‌بندی را به‌صورت فایل ZIP یکجا دانلود کنید.',
                ]}
              />
            </label>
            <input
              type="text"
              dir="ltr"
              value={localBasePath}
              onChange={(e) => setLocalBasePath(e.target.value)}
              placeholder="./data/content-studio"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>
          <button
            type="button"
            disabled={isSavingLocalPath}
            onClick={handleSaveLocalPathConfig}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0"
          >
            {isSavingLocalPath ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderSync className="w-4 h-4" />}
            <span>ثبت آدرس لوکال و بارگذاری</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-stone-500 dark:text-stone-400">
          <span className="font-mono break-all" dir="ltr">
            مسیر فعال: {resolvedServerPath || localBasePath}
          </span>
          <span className="font-bold text-emerald-700 dark:text-emerald-400">
            {localCategories.length.toLocaleString('fa-IR')} دسته‌بندی · {totalLocalArchiveCount.toLocaleString('fa-IR')} محتوای ذخیره‌شده
          </span>
        </div>

        {browserNeedsPermission && browserDirHandle && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-[11px] flex items-center justify-between gap-2">
            <span className="font-bold text-amber-900 dark:text-amber-200">
              برای خواندن پوشه انتخابی سیستم ({browserDirName}) در نشست جدید روی دکمه تایید دسترسی کلیک کنید.
            </span>
            <button
              type="button"
              onClick={handleLinkBrowserFolder}
              className="px-3 py-1 rounded-lg bg-amber-700 text-white font-bold shrink-0"
            >
              تایید دسترسی پوشه
            </button>
          </div>
        )}

        {localPathFeedback && (
          <div
            className={`p-2.5 rounded-xl text-[11px] font-bold border ${
              localPathFeedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
            }`}
          >
            {localPathFeedback.text}
          </div>
        )}
      </div>

      {/* Unified AI Engines Catalog, Free Cloud AI & OpenRouter Settings */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-indigo-200 dark:border-indigo-900/60 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>موتورهای هوش مصنوعی برنامه (Google AI Studio + سرویس‌های رایگان + OpenRouter)</span>
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              سرویس ابری رایگان (Pollinations) بدون نیاز به کلید همیشه فعال است؛ همچنین با کلید OpenRouter یا Gemini، سیستم در هر مرحله بهترین مدل را خودکار انتخاب می‌کند.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap shrink-0 text-[10.5px] font-bold">
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                pollinationsConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
            >
              رایگان بدون کلید: آماده اجرا ✓
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                openrouterConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
              }`}
            >
              {openrouterConfigured
                ? `OpenRouter: متصل (${openrouterMasked || 'فعال'})`
                : 'OpenRouter: ثبت‌نشده'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                geminiConfigured
                  ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
                  : 'bg-stone-100 text-stone-500 border-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:border-stone-700'
              }`}
            >
              {geminiConfigured ? 'Google AI Studio: فعال' : 'Google AI Studio: بدون کلید'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              <span>لیست موتور هوش مصنوعی تولید محتوا</span>
              <FieldHelpTooltip
                title="انتخاب موتور تولید متن و سناریو"
                text="حالت خودکار برای هر مرحله بهترین مدل در دسترس را برمی‌گزیند؛ مدل رایگان بدون کلید (Pollinations) همیشه فعال است."
              />
            </label>
            <select
              value={selectedEngine}
              onChange={(e) => setSelectedEngine(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
            >
              <option value="auto">
                🤖 انتخاب هوشمند خودکار در هر مرحله (پیشنهادی)
              </option>
              <optgroup label="✨ Google AI Studio (مدل‌های جمینای ۴ برنامه)">
                <option value="gemini:gemini-4-hydrogen">Gemini 4 Hydrogen (مدل اصلی کارگاه)</option>
                <option value="gemini:gemini-4-neon">Gemini 4 Neon (تحلیل عمیق علمی NotebookLM)</option>
                <option value="gemini:gemini-4-live">Gemini 4 Live (صوت زنده و گویندگی هوشمند)</option>
              </optgroup>
              <optgroup label="⚡ رایگان ابری بدون نیاز به کلید (همیشه فعال)">
                <option value="pollinations:openai-fast">Pollinations OpenAI Fast (رایگان و سریع)</option>
                <option value="pollinations:openai">Pollinations OpenAI Standard (رایگان متعادل)</option>
              </optgroup>
              <optgroup label="🆓 OpenRouter مدل‌های رایگان">
                <option value="openrouter:openrouter/free">OpenRouter Auto Free (openrouter/free)</option>
                <option value="openrouter:google/gemma-3-27b-it:free">Gemma 3 27B Free</option>
                <option value="openrouter:meta-llama/llama-3.3-70b-instruct:free">Llama 3.3 70B Free</option>
                <option value="openrouter:deepseek/deepseek-chat-v3-0324:free">DeepSeek V3 Free</option>
                <option value="openrouter:qwen/qwen3-32b:free">Qwen 3 32B Free</option>
              </optgroup>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
              <span>کلید API رایگان OpenRouter</span>
              <FieldHelpTooltip
                title="نحوه دریافت کلید رایگان OpenRouter"
                text="یک حساب رایگان در سایت OpenRouter به شما دسترسی به ده‌ها مدل رایگان مثل Llama 3.3، DeepSeek و Gemma می‌دهد."
                steps={[
                  'به آدرس openrouter.ai/keys بروید و با حساب گوگل وارد شوید.',
                  'روی Create Key کلیک کرده و یک نام دلخواه وارد کنید.',
                  'رشته شروع‌شده با sk-or-v1-... را کپی کرده و اینجا ذخیره کنید (کاملاً رایگان).',
                ]}
                example="sk-or-v1-..."
              />
            </label>
            <input
              type="password"
              dir="ltr"
              value={openrouterKeyInput}
              onChange={(e) => setOpenrouterKeyInput(e.target.value)}
              placeholder={openrouterConfigured ? 'کلید جدید برای جایگزینی (یا خالی بگذارید)...' : 'sk-or-v1-...'}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              <span>مدل رایگان OpenRouter (قابل تغییر)</span>
              <FieldHelpTooltip
                title="شناسه مدل OpenRouter"
                text="پیش‌فرض openrouter/free به صورت خودکار یک مدل رایگان سریع پیدا می‌کند، یا می‌توانید مدل مشخصی با پسوند :free انتخاب کنید."
                example="openrouter/free"
              />
            </label>
            <input
              type="text"
              dir="ltr"
              value={openrouterModel}
              onChange={(e) => setOpenrouterModel(e.target.value)}
              placeholder="openrouter/free"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              <span>اولویت پیش‌فرض سرور در کل برنامه</span>
              <FieldHelpTooltip
                title="ترتیب Fallback هوش مصنوعی"
                text="تعیین می‌کند اگر یکی از سرویس‌ها در دسترس نبود یا کلید نداشت، سرور با چه اولویتی سراغ سرویس بعدی برود."
              />
            </label>
            <select
              value={aiTextProvider}
              onChange={(e) => setAiTextProvider(e.target.value as any)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
            >
              <option value="auto">🤖 خودکار (Gemini ← OpenRouter ← رایگان ابری)</option>
              <option value="pollinations">⚡ اولویت سرویس رایگان ابری (بدون نیاز به کلید)</option>
              <option value="openrouter">🆓 اولویت OpenRouter رایگان در همه بخش‌ها</option>
              <option value="gemini">✨ اولویت Google AI Studio Gemini</option>
            </select>
          </div>
        </div>

        {/* Complete App & Google AI Studio Models Toggleable Directory */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-stone-500">انتخاب سریع مدل OpenRouter:</span>
              {[
                { id: 'openrouter/free', label: 'openrouter/free' },
                { id: 'google/gemma-3-27b-it:free', label: 'Gemma 3 27B Free' },
                { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B Free' },
                { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 Free' },
                { id: 'qwen/qwen3-32b:free', label: 'Qwen 3 32B Free' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setOpenrouterModel(preset.id);
                    if (openrouterConfigured) {
                      setSelectedEngine(`openrouter:${preset.id}`);
                    }
                  }}
                  className={`px-2 py-1 rounded-lg border font-mono text-[10px] transition-colors ${
                    openrouterModel === preset.id
                      ? 'bg-indigo-700 text-white border-indigo-700 font-bold'
                      : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/30'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAllModelsList((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold border border-stone-200 dark:border-stone-700"
            >
              {showAllModelsList
                ? 'بستن فهرست کامل مدل‌های برنامه ▲'
                : `مشاهده فهرست کامل مدل‌های برنامه و Google AI Studio (${aiCatalogModels.length || 13}) ▼`}
            </button>
          </div>

          {showAllModelsList && aiCatalogModels.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 text-[11px]">
              {aiCatalogModels.map((m) => {
                const isSelected = m.capability === 'text' && selectedEngine === m.id;
                return (
                  <div
                    key={m.id}
                    className={`p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-400'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-stone-900 dark:text-stone-100">
                          {m.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 shrink-0">
                          {m.capability === 'tts' ? '🎙️ صوتی (TTS)' : m.isFree ? 'رایگان' : 'کلید گوگل'}
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed">
                        {m.role}
                      </p>
                      <div className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-bold">
                        بخش‌های استفاده: {m.usageAreas.join(' · ')}
                      </div>
                    </div>
                    {m.capability === 'text' && (
                      <button
                        type="button"
                        onClick={() => setSelectedEngine(m.id)}
                        className={`w-full py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                          isSelected
                            ? 'bg-indigo-700 text-white border-indigo-700'
                            : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-300 dark:border-stone-600 hover:bg-indigo-50'
                        }`}
                      >
                        {isSelected ? '✓ انتخاب‌شده برای استودیو' : 'انتخاب این موتور'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {needsAdminUnlockForSecrets && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-900 dark:text-amber-200">
              🔐 برای ذخیره یا تست کلید محرمانه در سرور، رمز مدیریت را وارد کنید:
            </span>
            <input
              type="password"
              value={adminUnlockPassword}
              onChange={(e) => setAdminUnlockPassword(e.target.value)}
              placeholder="رمز عبور مدیریت"
              className="min-h-[36px] px-3 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-300 text-xs"
            />
            <button
              type="button"
              disabled={isUnlockingAdmin || !adminUnlockPassword.trim()}
              onClick={handleUnlockSecretsSession}
              className="min-h-[36px] px-3.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-bold text-xs"
            >
              {isUnlockingAdmin ? 'در حال بررسی...' : 'تایید نشست مدیریت'}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <a
            href="https://openrouter.ai/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>دریافت کلید رایگان از OpenRouter.ai</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <div className="flex items-center gap-2 flex-wrap">
            {openrouterConfigured && (
              <>
                <button
                  type="button"
                  disabled={isTestingOpenrouter || isSavingOpenrouter}
                  onClick={handleTestOpenrouterConnection}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-bold flex items-center gap-1.5"
                >
                  {isTestingOpenrouter ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>🧪</span>}
                  <span>تست اتصال</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingOpenrouter}
                  onClick={() => handleSaveOpenrouterConfig(true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold"
                >
                  حذف کلید
                </button>
              </>
            )}
            <button
              type="button"
              disabled={isSavingOpenrouter || isLoadingAiStatus}
              onClick={() => handleSaveOpenrouterConfig(false)}
              className="min-h-[36px] px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs"
            >
              {isSavingOpenrouter ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>💾</span>}
              <span>ذخیره کلید و تنظیمات هوش مصنوعی</span>
            </button>
          </div>
        </div>

        {aiConfigFeedback && (
          <div
            className={`p-2.5 rounded-xl text-[11px] font-bold border ${
              aiConfigFeedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
            }`}
          >
            {aiConfigFeedback.text}
          </div>
        )}
      </div>

      {/* Content Generator Studio */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              ۱. منبع موضوع محتوا
            </label>
            <div className="grid grid-cols-3 gap-1 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
              {(
                [
                  { id: 'product', label: 'محصول کارگاه' },
                  { id: 'tip', label: '۱۵۰ نکته طلایی' },
                  { id: 'custom', label: 'موضوع دلخواه' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSourceKind(opt.id)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                    sourceKind === opt.id
                      ? 'bg-emerald-800 text-white shadow-2xs'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              ۲. قالب خروجی محتوا
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-semibold"
            >
              <option value="reels">🎬 ریلز ویدیویی + اسکریپت کامل</option>
              <option value="carousel">🖼️ پست اسلایدی آموزشی (Carousel)</option>
              <option value="story">📱 استوری تعاملی فروش و مشاوره</option>
              <option value="notebooklm">📚 مستند و پادکست NotebookLM + پست</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              ۳. لحن نگارش
            </label>
            <input
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
            />
          </div>
        </div>

        {sourceKind === 'product' && (
          <div>
            <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              انتخاب محصول از کاتالوگ کارگاه:
            </label>
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.categoryLabel})
                </option>
              ))}
            </select>
          </div>
        )}

        {sourceKind === 'tip' && (
          <div>
            <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
              انتخاب از {goldenTips.length.toLocaleString('fa-IR')} نکته طلایی تخصصی:
            </label>
            <select
              value={selectedTip?.id || ''}
              onChange={(e) => setSelectedTipId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold"
            >
              {goldenTips.map((t, idx) => (
                <option key={t.id} value={t.id}>
                  #{(idx + 1).toLocaleString('fa-IR')} · [{t.categoryLabel}] {t.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {sourceKind === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                موضوع پست یا کمپین:
              </label>
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="مثال: زمان طلایی چالکود پاییزه باغات پسته"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                نکات کلیدی یا پیشنهاد فروش (اختیاری):
              </label>
              <input
                type="text"
                value={customDetails}
                onChange={(e) => setCustomDetails(e.target.value)}
                placeholder="مثال: ۵ درصد تخفیف باشگاه مشتریان تا پایان هفته"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
              />
            </div>
          </div>
        )}

        {/* Save Category Input & Quick Category Chips */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-2 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
              ۴. پوشه / دسته‌بندی ذخیره در سیستم لوکال (اختیاری — پیش‌فرض هوشمند بر اساس منبع):
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {[
                'محصولات کارگاه',
                'نکات طلایی کشاورزی',
                'کمپین و فروش',
                'اسناد NotebookLM',
              ].map((catChip) => (
                <button
                  key={catChip}
                  type="button"
                  onClick={() => setCustomSaveCategory(catChip)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                    customSaveCategory === catChip
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-emerald-50'
                  }`}
                >
                  {catChip}
                </button>
              ))}
              {customSaveCategory && (
                <button
                  type="button"
                  onClick={() => setCustomSaveCategory('')}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold text-stone-500 hover:text-rose-600"
                >
                  خودکار
                </button>
              )}
            </div>
          </div>
          <input
            type="text"
            value={customSaveCategory}
            onChange={(e) => setCustomSaveCategory(e.target.value)}
            placeholder={`پیش‌فرض خودکار: ${resolveEffectiveSaveCategory()}`}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
          />
        </div>

        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateContent}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-l from-fuchsia-700 to-rose-600 hover:from-fuchsia-600 hover:to-rose-500 disabled:opacity-60 text-white text-xs font-extrabold shadow-md flex items-center gap-2 transition-all"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال انتخاب هوشمند مدل هر مرحله و تولید محتوا...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>تولید خودکار پست، اسکریپت ریلز، کانال و NotebookLM</span>
                </>
              )}
            </button>

            {genNotice && (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                {genNotice}
              </span>
            )}
          </div>

          {stageModels.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {stageModels.map((st, idx) => (
                <div
                  key={idx}
                  className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 text-[10.5px] space-y-0.5"
                >
                  <div className="font-extrabold text-stone-800 dark:text-stone-100">{st.stage}</div>
                  <div className="font-mono text-[10px] text-indigo-700 dark:text-indigo-300">
                    {st.providerUsed}: {st.modelUsed}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {genError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
            ⚠️ {genError}
          </div>
        )}
      </div>

      {/* Generated Content Realistic Visual/Video Preview & Admin-Approved Publishing Workspace */}
      {generated && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm">
          {/* Media Cover & Video Production Action Strip */}
          <div className="bg-gradient-to-l from-stone-900 via-emerald-950 to-stone-900 text-white p-3.5 sm:p-4 border-b border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-extrabold text-amber-300 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" />
                <span>تصویر زمینه پست و ریلز:</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setCoverSourceMode('auto_product');
                  const fallbackProdImg =
                    sourceKind === 'product' && selectedProduct?.imageUrl ? selectedProduct.imageUrl : '';
                  void handleRenderSlidesForContent(generated, fallbackProdImg);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                  coverSourceMode === 'auto_product'
                    ? 'bg-emerald-700 text-white border-emerald-500'
                    : 'bg-white/10 text-stone-200 border-white/15 hover:bg-white/20'
                }`}
              >
                طرح محصول / کارگاه
              </button>
              <button
                type="button"
                disabled={isGeneratingBgImage}
                onClick={() => void handleGenerateAiCoverImage()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white flex items-center gap-1"
              >
                {isGeneratingBgImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>تولید تصویر AI رایگان</span>
              </button>
              <button
                type="button"
                onClick={() => coverFileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/20 border border-white/15 text-stone-100 flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>آپلود عکس دلخواه</span>
              </button>
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUploadCoverImageFile}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRenderingSlides}
                onClick={() => void handleRenderSlidesForContent(generated)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 border border-white/20"
              >
                {isRenderingSlides ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>به‌روزرسانی پیش‌نمایش اسلایدها</span>
              </button>
              <button
                type="button"
                disabled={isRenderingReel}
                onClick={() => void handleRenderReelVideoClick()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
              >
                {isRenderingReel ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                <span>
                  {isRenderingReel
                    ? `در حال ساخت ریلز (${reelProgressPct.toLocaleString('fa-IR')}٪)...`
                    : renderedReel
                      ? 'ساخت مجدد ویدیوی ریلز ۹:۱۶ (MP4)'
                      : '🎬 ساخت ویدیوی واقعی ریلز ۹:۱۶ (MP4)'}
                </span>
              </button>
            </div>
          </div>

          {isRenderingReel && (
            <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-800 dark:text-rose-200">
                <span>{reelProgressLabel}</span>
                <span className="font-mono">{reelProgressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-rose-200 dark:bg-rose-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-amber-500 transition-all duration-300"
                  style={{ width: `${Math.max(4, reelProgressPct)}%` }}
                />
              </div>
            </div>
          )}

          {/* Live Preview Tabs */}
          <div className="bg-stone-50 dark:bg-stone-800/70 p-2 border-b border-stone-200 dark:border-stone-700 flex items-center gap-1.5 overflow-x-auto text-xs font-bold">
            <button
              type="button"
              onClick={() => setResultTab('instagram')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap ${
                resultTab === 'instagram'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>پیش‌نمایش پست و کاروسل اینستاگرام ({renderedSlides.length.toLocaleString('fa-IR')})</span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('reels')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap ${
                resultTab === 'reels'
                  ? 'bg-fuchsia-700 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>پیش‌نمایش واقعی ویدیو ریلز ۹:۱۶</span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('telegram')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap ${
                resultTab === 'telegram'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>پیش‌نمایش کانال تلگرام</span>
            </button>
            <button
              type="button"
              onClick={() => setResultTab('notebooklm')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap ${
                resultTab === 'notebooklm'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>منبع NotebookLM (.md)</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {resultTab === 'instagram' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Authentic Instagram Post / Carousel Mobile Card Preview */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center justify-between">
                    <span>📱 پیش‌نمایش واقعی فید اینستاگرام (۱۰۸۰×۱۰۸۰)</span>
                    {renderedSlides[activeSlideIdx] && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadDataUrl(
                            renderedSlides[activeSlideIdx],
                            `instagram-slide-${activeSlideIdx + 1}.jpg`
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[10.5px] font-bold flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>دانلود اسلاید</span>
                      </button>
                    )}
                  </div>

                  <div className="max-w-[390px] mx-auto rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 shadow-md overflow-hidden">
                    {/* IG Header */}
                    <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-stone-100 dark:border-stone-800">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 via-rose-500 to-fuchsia-600 p-0.5">
                          <div className="w-full h-full rounded-full bg-emerald-900 flex items-center justify-center text-[11px] font-black text-amber-300">
                            🌿
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 font-mono" dir="ltr">
                            @{instagramUsername.replace(/^@+/, '') || 'fertilier.store'}
                          </div>
                          <div className="text-[10px] text-stone-500 truncate max-w-[180px]">
                            {settings.storeName || settings.workshopName || 'روستار'}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-stone-400">Carousel</span>
                    </div>

                    {/* Square 1:1 Rendered Slide Viewport */}
                    <div className="relative aspect-square bg-stone-900 flex items-center justify-center overflow-hidden">
                      {isRenderingSlides ? (
                        <div className="flex flex-col items-center gap-2 text-xs text-stone-200">
                          <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                          <span>در حال رندر اسلاید با کیفیت اینستاگرام...</span>
                        </div>
                      ) : renderedSlides[activeSlideIdx] ? (
                        <img
                          src={renderedSlides[activeSlideIdx]}
                          alt={generated.postTitle}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-xs text-stone-300 p-4 text-center">
                          در حال آماده‌سازی تصویر اسلاید...
                        </div>
                      )}

                      {renderedSlides.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveSlideIdx((prev) =>
                                prev > 0 ? prev - 1 : renderedSlides.length - 1
                              )
                            }
                            aria-label="اسلاید قبل"
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveSlideIdx((prev) =>
                                prev < renderedSlides.length - 1 ? prev + 1 : 0
                              )
                            }
                            aria-label="اسلاید بعد"
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-mono">
                            {activeSlideIdx + 1}/{renderedSlides.length}
                          </div>
                        </>
                      )}
                    </div>

                    {/* IG Action Row + Dots */}
                    <div className="px-3.5 py-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 text-stone-700 dark:text-stone-200">
                          <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                          <MessageCircle className="w-5 h-5" />
                          <Send className="w-5 h-5" />
                        </div>
                        <div className="flex items-center gap-1">
                          {renderedSlides.map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setActiveSlideIdx(idx)}
                              className={`w-2 h-2 rounded-full transition-all ${
                                activeSlideIdx === idx ? 'bg-sky-500 w-3.5' : 'bg-stone-300 dark:bg-stone-700'
                              }`}
                            />
                          ))}
                        </div>
                        <Bookmark className="w-5 h-5 text-stone-700 dark:text-stone-200" />
                      </div>
                      <div className="text-[11px] leading-relaxed text-stone-800 dark:text-stone-200 line-clamp-4">
                        <span className="font-mono font-bold ml-1.5" dir="ltr">
                          {instagramUsername.replace(/^@+/, '') || 'fertilier.store'}
                        </span>
                        {generated.instagramCaption}
                      </div>
                    </div>
                  </div>

                  {renderedSlides.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        renderedSlides.forEach((sUrl, i) =>
                          setTimeout(() => handleDownloadDataUrl(sUrl, `slide-${i + 1}.jpg`), i * 160)
                        )
                      }
                      className="w-full max-w-[390px] mx-auto min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-300 dark:border-stone-700 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>دانلود همه {renderedSlides.length.toLocaleString('fa-IR')} اسلاید با کیفیت ۱۰۸۰×۱۰۸۰</span>
                    </button>
                  )}
                </div>

                {/* Editable Text & Slides Panel */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-amber-900 dark:text-amber-300">
                        ⚡ عنوان و قلاب ۳ ثانیه اول (Hook):
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('hook', `${generated.postTitle}\n${generated.hook3Sec}`)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-300 text-[10.5px] font-bold flex items-center gap-1"
                      >
                        {copiedKey === 'hook' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'hook' ? 'کپی شد' : 'کپی'}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={generated.postTitle}
                      onChange={(e) => {
                        setAdminApproved(false);
                        setGenerated((prev) => (prev ? { ...prev, postTitle: e.target.value } : prev));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-200 text-xs font-extrabold text-stone-900 dark:text-stone-100"
                    />
                    <input
                      type="text"
                      value={generated.hook3Sec}
                      onChange={(e) => {
                        setAdminApproved(false);
                        setGenerated((prev) => (prev ? { ...prev, hook3Sec: e.target.value } : prev));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-200 text-xs text-amber-950 dark:text-amber-200"
                    />
                  </div>

                  {generated.carouselSlides.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-fuchsia-600" />
                          <span>متن اسلایدهای کاروسل (قابل ویرایش)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('slides', generated.carouselSlides.join('\n'))}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[10.5px] font-bold flex items-center gap-1"
                        >
                          {copiedKey === 'slides' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'slides' ? 'کپی شد' : 'کپی همه اسلایدها'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {generated.carouselSlides.map((slide, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 text-xs leading-relaxed"
                          >
                            <span className="font-mono font-extrabold text-fuchsia-700 dark:text-fuchsia-400 ml-1">
                              #{(idx + 1).toLocaleString('fa-IR')}
                            </span>
                            <span>{slide}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                        کپشن کامل اینستاگرام + هشتگ‌ها
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'caption',
                            `${generated.instagramCaption}\n\n${generated.hashtags.join(' ')}`
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold flex items-center gap-1"
                      >
                        {copiedKey === 'caption' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'caption' ? 'کپی شد ✓' : 'کپی کپشن + هشتگ'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={6}
                      value={generated.instagramCaption}
                      onChange={(e) => {
                        setAdminApproved(false);
                        setGenerated((prev) =>
                          prev ? { ...prev, instagramCaption: e.target.value } : prev
                        );
                      }}
                      className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs leading-relaxed"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {generated.hashtags.map((tag, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-sky-800 dark:text-sky-300"
                        >
                          <Hash className="w-3 h-3 opacity-60" />
                          <span>{tag.replace(/^#+/, '')}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {resultTab === 'reels' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* 9:16 Instagram Reels Phone Player Preview */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center justify-between">
                    <span>🎬 پیش‌نمایش واقعی ویدیوی ریلز ۹:۱۶</span>
                    {renderedReel && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono">
                        {renderedReel.transcodedMp4 ? 'MP4 H.264' : 'WebM'} · {renderedReel.durationSec}s
                      </span>
                    )}
                  </div>

                  <div className="max-w-[300px] mx-auto aspect-[9/16] rounded-[28px] border-4 border-stone-800 bg-black shadow-xl overflow-hidden relative flex items-center justify-center">
                    {renderedReel?.blobUrl ? (
                      <>
                        <video
                          key={renderedReel.blobUrl}
                          src={renderedReel.blobUrl}
                          controls
                          playsInline
                          loop
                          className="w-full h-full object-cover"
                        />
                        <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/55 text-white text-[10px] font-bold backdrop-blur-xs">
                          Reels Preview · 9:16
                        </div>
                      </>
                    ) : (
                      <div className="p-6 text-center space-y-3">
                        <Video className="w-10 h-10 text-amber-400 mx-auto" />
                        <p className="text-xs text-stone-200 leading-relaxed font-bold">
                          هنوز ویدیوی ریلز برای این محتوا رندر نشده است.
                        </p>
                        <button
                          type="button"
                          disabled={isRenderingReel}
                          onClick={() => void handleRenderReelVideoClick()}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 text-white text-xs font-extrabold"
                        >
                          {isRenderingReel ? 'در حال رندر...' : '🎬 ساخت ویدیوی ریلز الان'}
                        </button>
                      </div>
                    )}
                  </div>

                  {renderedReel?.videoDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadDataUrl(
                          renderedReel.videoDataUrl,
                          `instagram-reel.${renderedReel.transcodedMp4 ? 'mp4' : 'webm'}`
                        )
                      }
                      className="w-full max-w-[300px] mx-auto min-h-[40px] px-3 py-2 rounded-xl bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>دانلود ویدیوی ریلز ({renderedReel.transcodedMp4 ? 'MP4' : 'WebM'})</span>
                    </button>
                  )}
                </div>

                {/* Reel Script & Audio Narration Settings */}
                <div className="lg:col-span-7 space-y-4">
                  {(sourceKind === 'product' || sourceKind === 'tip') && (
                    <label className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useExistingVoiceNarration}
                        onChange={(e) => setUseExistingVoiceNarration(e.target.checked)}
                        className="accent-emerald-700 w-4 h-4"
                      />
                      <Mic className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        افزودن خودکار فایل صوتی واقعی{' '}
                        {sourceKind === 'product' ? 'معرفی محصول' : 'نکته طلایی از بانک صوتی تلگرام'} روی ویدیوی ریلز
                      </span>
                    </label>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-rose-600" />
                        <span>اسکریپت و صحنه‌بندی ریلز (قابل ویرایش پیش از رندر)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCopy('script', generated.reelVideoScript)}
                        className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[10.5px] font-bold flex items-center gap-1"
                      >
                        {copiedKey === 'script' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === 'script' ? 'کپی شد' : 'کپی اسکریپت'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={9}
                      value={generated.reelVideoScript}
                      onChange={(e) => {
                        setAdminApproved(false);
                        setGenerated((prev) =>
                          prev ? { ...prev, reelVideoScript: e.target.value } : prev
                        );
                      }}
                      className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            )}

            {resultTab === 'telegram' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Realistic Telegram Channel Card Preview */}
                <div className="lg:col-span-5 space-y-2">
                  <div className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                    ✈️ پیش‌نمایش پیام در کانال تلگرام
                  </div>
                  <div className="rounded-2xl bg-sky-950/90 text-white p-3.5 border border-sky-800 shadow-md space-y-2.5">
                    {publishOutputMode === 'reels' && renderedReel?.blobUrl ? (
                      <video
                        src={renderedReel.blobUrl}
                        controls
                        className="w-full max-h-[300px] rounded-xl bg-black object-contain"
                      />
                    ) : renderedSlides[0] ? (
                      <img
                        src={renderedSlides[0]}
                        alt={generated.postTitle}
                        className="w-full rounded-xl aspect-square object-cover"
                      />
                    ) : null}
                    <div className="text-xs leading-relaxed whitespace-pre-wrap text-sky-50">
                      {generated.telegramPostText.replace(/<\/?[^>]+(>|$)/g, '')}
                    </div>
                    <div className="text-[10px] text-sky-300 font-mono text-left" dir="ltr">
                      {telegramChannelId.trim() || '@fertilierstorebot'}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-bold text-stone-700 dark:text-stone-300">
                      متن آماده انتشار در کانال تلگرام ({telegramChannelId.trim() || 'چت تلگرام مدیر'}):
                    </div>
                    {sourceKind === 'product' && selectedProduct?.imageUrl && (
                      <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeProductPhoto}
                          onChange={(e) => setIncludeProductPhoto(e.target.checked)}
                          className="accent-emerald-700 w-4 h-4"
                        />
                        <span>ارسال همراه با تصویر گرافیکی</span>
                      </label>
                    )}
                  </div>

                  <textarea
                    rows={8}
                    value={generated.telegramPostText}
                    onChange={(e) => {
                      setAdminApproved(false);
                      setGenerated((prev) =>
                        prev ? { ...prev, telegramPostText: e.target.value } : prev
                      );
                    }}
                    className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs leading-relaxed"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isPublishingTg}
                      onClick={handlePublishToTelegramChannel}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm"
                    >
                      {isPublishingTg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>{isPublishingTg ? 'در حال ارسال...' : 'ارسال سریع متن به تلگرام'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('tgPost', generated.telegramPostText)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold flex items-center gap-1.5"
                    >
                      {copiedKey === 'tgPost' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'tgPost' ? 'کپی شد' : 'کپی متن تلگرام'}</span>
                    </button>
                  </div>

                  {publishResult && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      ✓ {publishResult}
                    </div>
                  )}
                </div>
              </div>
            )}

            {resultTab === 'notebooklm' && (
              <div className="space-y-3">
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  این سند ساختاریافته (.md) را دانلود یا کپی کنید و در{' '}
                  <a
                    href="https://notebooklm.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-emerald-700 dark:text-emerald-400 underline"
                  >
                    NotebookLM گوگل
                  </a>{' '}
                  به عنوان Source اضافه کنید تا پادکست صوتی، ویدیو خلاصه یا سوالات اینستاگرامی دقیق تولید شود.
                </p>

                <textarea
                  rows={10}
                  value={generated.notebookLmSourceMarkdown}
                  onChange={(e) =>
                    setGenerated((prev) =>
                      prev ? { ...prev, notebookLmSourceMarkdown: e.target.value } : prev
                    )
                  }
                  className="w-full p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-mono leading-relaxed"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadNotebookMd}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>دانلود فایل منبع (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('notebook', generated.notebookLmSourceMarkdown)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedKey === 'notebook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'notebook' ? 'کپی شد' : 'کپی Markdown'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Admin Approval Gate & Multi-Platform Publisher Bar */}
            <div className="mt-4 pt-4 border-t border-stone-200 dark:border-stone-800 space-y-3">
              <div className="rounded-2xl p-4 bg-gradient-to-l from-emerald-50 via-white to-rose-50 dark:from-emerald-950/30 dark:via-stone-900 dark:to-rose-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>تایید مدیر و انتشار در پلتفرم انتخاب‌شده</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowIgApiConfig((prev) => !prev)}
                    className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline flex items-center gap-1 self-start sm:self-auto"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {igApiConfigured
                        ? `تنظیمات Instagram Graph API (متصل · ${igTokenMasked})`
                        : 'تنظیم اختیاری انتشار مستقیم اینستاگرام (Graph API)'}
                    </span>
                  </button>
                </div>

                {showIgApiConfig && (
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-700 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                          <span>شناسه اکانت تجاری اینستاگرام (IG Business Account ID)</span>
                          <FieldHelpTooltip
                            title="دریافت IG Business Account ID"
                            text="این عدد معرف اکانت بیزنس/کریتور متصل به صفحه فیسبوک شما در Meta Graph API است."
                            steps={[
                              'حساب اینستاگرام را به Business یا Creator تغییر دهید و به یک Facebook Page متصل کنید.',
                              'در developers.facebook.com وارد Graph API Explorer شوید و دستور me/accounts?fields=instagram_business_account را اجرا کنید.',
                              'عدد بخش instagram_business_account.id را اینجا وارد کنید (در تب پاسخگوی هوشمند نیز مشترک است).',
                            ]}
                            example="17841400000000000"
                          />
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={igBusinessAccountId}
                          onChange={(e) => setIgBusinessAccountId(e.target.value)}
                          placeholder="17841400000000000"
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                          <span>توکن دسترسی Meta Graph API (IG Access Token)</span>
                          <FieldHelpTooltip
                            title="دریافت توکن Graph API اینستاگرام"
                            text="توکن امنیتی متا برای انتشار خودکار پست و ریلز مستقیماً از استودیو روی پیج."
                            steps={[
                              'در Graph API Explorer دسترسی‌های instagram_basic و instagram_content_publish را فعال کنید.',
                              'روی Generate Access Token کلیک کرده و توکن بلندمدت (System User / 60-day) بسازید.',
                              'توکن در فایل محرمانه سرور نگهداری می‌شود و هرگز در مرورگر یا کد عمومی افشا نمی‌شود.',
                            ]}
                          />
                        </label>
                        <input
                          type="password"
                          dir="ltr"
                          value={igAccessTokenInput}
                          onChange={(e) => setIgAccessTokenInput(e.target.value)}
                          placeholder={igApiConfigured ? 'توکن جدید برای جایگزینی...' : 'EAAG...'}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10.5px] text-stone-500">
                        بدون توکن نیز اسلایدهای ۱۰۸۰×۱۰۸۰ و ویدیوی MP4 برای انتشار فوری آماده دانلود و ارسال در تلگرام هستند.
                      </span>
                      <div className="flex items-center gap-2">
                        {igApiConfigured && (
                          <button
                            type="button"
                            disabled={isSavingIgApi}
                            onClick={() => void handleSaveIgApiConfig(true)}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold"
                          >
                            حذف توکن IG
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSavingIgApi}
                          onClick={() => void handleSaveIgApiConfig(false)}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold"
                        >
                          {isSavingIgApi ? 'در حال ذخیره...' : 'ذخیره اطلاعات Instagram API'}
                        </button>
                      </div>
                    </div>
                    {igApiFeedback && (
                      <div className={`text-[11px] font-bold ${igApiFeedback.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {igApiFeedback.text}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                      پلتفرم مقصد انتشار:
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
                      {(
                        [
                          { id: 'telegram', label: '✈️ تلگرام' },
                          { id: 'instagram', label: '📸 اینستاگرام' },
                          { id: 'both', label: '🚀 هر دو' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTargetPlatform(opt.id)}
                          className={`py-2 px-2 rounded-lg text-[11px] font-extrabold transition-colors ${
                            targetPlatform === opt.id
                              ? 'bg-emerald-800 text-white shadow-2xs'
                              : 'text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                      فرمت رسانه برای انتشار:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setPublishOutputMode('post')}
                        className={`py-2 px-2 rounded-lg text-[11px] font-extrabold transition-colors ${
                          publishOutputMode === 'post'
                            ? 'bg-rose-600 text-white shadow-2xs'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        🖼️ پست / کاروسل ({renderedSlides.length.toLocaleString('fa-IR')} اسلاید)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublishOutputMode('reels')}
                        className={`py-2 px-2 rounded-lg text-[11px] font-extrabold transition-colors ${
                          publishOutputMode === 'reels'
                            ? 'bg-fuchsia-700 text-white shadow-2xs'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        🎬 ویدیو ریلز ۹:۱۶ {renderedReel ? '✓' : '(نیاز به رندر)'}
                      </button>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-700 cursor-pointer text-xs font-bold text-stone-800 dark:text-stone-100">
                  <input
                    type="checkbox"
                    checked={adminApproved}
                    onChange={(e) => setAdminApproved(e.target.checked)}
                    className="accent-emerald-700 w-4 h-4 shrink-0"
                  />
                  <span>
                    پیش‌نمایش واقعی پست / ریلز اینستاگرام و متن کانال را بررسی کردم و برای انتشار نهایی تایید می‌کنم
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={
                      !adminApproved ||
                      isPublishingMulti ||
                      (publishOutputMode === 'reels' && !renderedReel?.videoDataUrl)
                    }
                    onClick={() => void handlePublishApprovedSocial()}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-l from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all"
                  >
                    {isPublishingMulti ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال انتشار در پلتفرم انتخاب‌شده...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تایید نهایی مدیر و انتشار در پلتفرم انتخاب‌شده</span>
                      </>
                    )}
                  </button>

                  {publishOutputMode === 'reels' && !renderedReel?.videoDataUrl && (
                    <button
                      type="button"
                      disabled={isRenderingReel}
                      onClick={() => void handleRenderReelVideoClick()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                    >
                      ابتدا ویدیوی ریلز ۹:۱۶ را بسازید
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSavingLocalManual || !generated}
                    onClick={() => void handleSaveManualEditsToLocal()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 dark:bg-stone-700 dark:hover:bg-stone-600 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
                  >
                    {isSavingLocalManual ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FolderSync className="w-4 h-4" />
                    )}
                    <span>💾 ذخیره تغییرات در پوشه دسته لوکال</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPublishingEncyclopedia || !generated}
                    onClick={async () => {
                      if (!generated) return;
                      setIsPublishingEncyclopedia(true);
                      setEncyclopediaPublishMsg(null);
                      try {
                        const nowIso = new Date().toISOString().slice(0, 10);
                        const todayFa = new Intl.DateTimeFormat('fa-IR').format(new Date());
                        const slug = `studio-${Date.now()}`;
                        const slides = generated.carouselSlides.filter((s) => s.trim().length > 0);
                        const captionLines = generated.instagramCaption
                          .split(/\r?\n+/)
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const newArticle: EncyclopediaArticleItem = {
                          slug,
                          title: generated.postTitle,
                          subtitle: generated.hook3Sec || generated.postTitle,
                          excerpt: captionLines[0] || generated.hook3Sec || generated.postTitle,
                          categoryLabel:
                            sourceKind === 'product' && selectedProduct
                              ? selectedProduct.categoryLabel
                              : 'دانشنامه کاربردی کارگاه',
                          coverImage: 'img/products/vermicompost-grade-a.webp',
                          coverAlt: generated.postTitle,
                          publishedAt: todayFa,
                          publishedDateIso: nowIso,
                          modifiedDateIso: nowIso,
                          readTimeMinutes: 4,
                          authorName: settings.agronomistName || settings.storeName || settings.workshopName || 'تحریریه علمی روستار',
                          sources: [
                            `تجربه فنی و تولیدات ${settings.storeName || settings.workshopName || 'روستار'}`,
                          ],
                          plainSummary:
                            slides.length > 0
                              ? slides
                              : captionLines.slice(0, 3),
                          scientificAnalysis:
                            captionLines.length > 0
                              ? captionLines
                              : [generated.reelVideoScript || generated.postTitle],
                          relatedProductIds:
                            sourceKind === 'product' && selectedProduct
                              ? [selectedProduct.id]
                              : ['prod-vermicompost-grade-a'],
                          isCustom: true,
                        };
                        const nextArticles = [
                          newArticle,
                          ...(settings.encyclopediaArticles || []),
                        ];
                        const patch = { encyclopediaArticles: nextArticles };
                        const res = await saveStoreSettings(patch, { syncNow: true });
                        if (res.ok) {
                          onSettingsUpdated?.(patch);
                          setEncyclopediaPublishMsg(
                            `مقاله «${generated.postTitle}» با موفقیت در دانشنامه علمی فروشگاه منتشر شد ✓`
                          );
                        } else {
                          setEncyclopediaPublishMsg(
                            res.error || 'خطا در ثبت مقاله در دانشنامه فروشگاه'
                          );
                        }
                      } finally {
                        setIsPublishingEncyclopedia(false);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {isPublishingEncyclopedia
                        ? 'در حال انتشار در دانشنامه...'
                        : '📚 انتشار مستقیم در دانشنامه فروشگاه'}
                    </span>
                  </button>
                </div>

                {localManualSaveMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    {localManualSaveMsg}
                  </div>
                )}

                {encyclopediaPublishMsg && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200">
                    {encyclopediaPublishMsg}
                  </div>
                )}

                {multiPublishOutcome && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 space-y-1.5 text-xs">
                    {multiPublishOutcome.telegramMsg && (
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">
                        • {multiPublishOutcome.telegramMsg}
                      </div>
                    )}
                    {multiPublishOutcome.instagramMsg && (
                      <div className="font-bold text-rose-900 dark:text-rose-200">
                        • {multiPublishOutcome.instagramMsg}
                      </div>
                    )}
                    {multiPublishOutcome.stagedUrls && multiPublishOutcome.stagedUrls.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {multiPublishOutcome.stagedUrls.map((u, i) => (
                          <a
                            key={u}
                            href={resolveApiUrl(u.replace(/^https?:\/\/[^/]+/, ''))}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>فایل آماده #{(i + 1).toLocaleString('fa-IR')}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Categorized Local Archive Viewer (Auto-Loaded from Admin's Local Folder) */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>آرشیو دسته‌بندی‌شده محتواهای تولیدی (بازخوانی‌شده از سیستم لوکال مدیر)</span>
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              تمامی پست‌ها، ریلزها و منابع NotebookLM که در پوشه لوکال ذخیره شده‌اند بر اساس دسته‌بندی مرتب شده‌اند؛ هر مورد را با یک کلیک به ویرایشگر برگردانید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {visibleArchiveItems.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadArchiveZip}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>📦 دانلود آرشیو دسته (ZIP)</span>
              </button>
            )}
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-3" />
              <input
                type="text"
                value={librarySearchQuery}
                onChange={(e) => setLibrarySearchQuery(e.target.value)}
                placeholder="جستجو در عنوان یا دسته..."
                className="w-full min-h-[38px] pr-8 pl-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveLibraryCatKey('all')}
            className={`px-3 py-1.5 rounded-xl whitespace-nowrap border transition-colors ${
              activeLibraryCatKey === 'all'
                ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
            }`}
          >
            همه دسته‌ها ({totalLocalArchiveCount.toLocaleString('fa-IR')})
          </button>
          {localCategories.map((cat) => (
            <button
              key={cat.categoryKey}
              type="button"
              onClick={() => setActiveLibraryCatKey(cat.categoryKey)}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap border transition-colors ${
                activeLibraryCatKey === cat.categoryKey
                  ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                  : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
              }`}
            >
              📁 {cat.categoryLabel} ({cat.count.toLocaleString('fa-IR')})
            </button>
          ))}
        </div>

        {isLoadingLibrary ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>در حال بازخوانی دسته‌بندی‌ها از مسیر لوکال...</span>
          </div>
        ) : visibleArchiveItems.length === 0 ? (
          <div className="p-6 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-dashed border-stone-300 dark:border-stone-700 text-center text-xs text-stone-500">
            هنوز محتوایی در این دسته‌بندی از پوشه لوکال ثبت نشده است. با اولین تولید محتوا، فایل‌ها خودکار در پوشه دسته مربوطه ذخیره و نمایش داده می‌شوند.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleArchiveItems.map((item) => (
              <div
                key={`${item.categoryKey}-${item.folderName}-${item.id}`}
                className="p-3.5 rounded-xl bg-stone-50/80 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex flex-col justify-between gap-2.5 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 text-[10px] font-bold truncate max-w-[175px]">
                      📁 {item.categoryLabel}
                    </span>
                    <span className="text-[10px] font-mono text-stone-400 shrink-0">
                      {new Date(item.createdAt).toLocaleDateString('fa-IR')}
                    </span>
                  </div>
                  <div className="font-extrabold text-stone-900 dark:text-stone-100 line-clamp-2">
                    {item.content.postTitle || item.sourceName || 'محتوای تولیدی'}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 leading-relaxed">
                    {item.content.hook3Sec || item.content.instagramCaption}
                  </p>
                  <div className="text-[10px] text-indigo-700 dark:text-indigo-300 font-mono truncate" dir="ltr">
                    {item.format} · {item.modelUsed || item.providerUsed || 'studio'}
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-700/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadLocalItemIntoEditor(item)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-bold text-center transition-colors"
                  >
                    بازخوانی و نمایش در ویرایشگر
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteLocalItem(item)}
                    title="حذف از پوشه لوکال"
                    className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
