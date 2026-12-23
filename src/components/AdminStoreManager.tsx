import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  ChevronDown,
  ChevronUp,
  Store,
  ShoppingCart,
  BarChart3,
  Tags,
  Boxes,
  Factory,
  Gift,
  BookOpen,
  Bot,
  Settings,
  Send,
  CheckCircle2,
  Clock,
  HelpCircle,
  ExternalLink,
  Save,
  Menu,
  X,
  Building2,
  ShieldCheck,
  Globe,
  Mic,
  Users,
  Flame,
  Award,
  AlertTriangle,
  Calculator,
  FlaskConical,
  Instagram,
  Truck,
  Palette,
  MessageSquare,
  Search,
  Bell,
  PanelRightClose,
  PanelRightOpen,
  ArrowUpLeft,
  TrendingUp,
} from 'lucide-react';
import { CustomerOrder, StoreProduct, PackageOption, OrderStatus, UserAccount, WorkshopStoreSettings, UnitPricingConfig, UnitPriceTier, CartItem, CouponCodeItem, LoyaltyClubTier, CustomerReviewItem, ContactLeadItem, StockNotificationItem, NewsletterSubscriberItem } from '../types/storefront';
import { getStoreProducts } from '../data/storefrontProducts';
import { getProductImageAlt, getProductImageSrc, resolveFallbackProductImagePath } from '../data/productDefaultImages';
import {
  loadCustomerOrders,
  updateOrderStatus,
  updateCustomerOrderFull,
  deleteCustomerOrder,
  loadProductOverrides,
  saveProductOverrides,
  saveProductOverridesLocalOnly,
  loadStoreSettings,
  saveStoreSettings,
  resolveStoreName,
  loadUserAccounts,
  mergeProductsWithOverrides,
  resolveProductBaseUnitPrice,
  getCloudSyncState,
  getPendingCloudSyncState,
  hasAnyPendingCloudSync,
  syncAllToCloudDb,
  publishPendingUpdatesToTelegram,
  uploadMediaUnifiedToTelegram,
  normalizeDigits,
  updateAdminCredentialsAdmin,
  saveUserAccountAdmin,
  deleteUserAccountAdmin,
  getAdminSessionToken,
  getAdminAuthHeaders,
  loginAdminWithServer,
  syncFromTelegramCloudDb,
  applyRestoredBootstrapPayload,
  restoreBackupViaServerAndSync,
  loadGoldenTips,
  fetchAdminLeadsSummary,
  isIsiriStandardVisible,
  DB_SYNC_EVENT,
  SYNC_STATUS_EVENT,
  CloudSyncState,
} from '../utils/storeStorage';
import { evaluateSmartShipping, formatDeliveryMethodFa, VEHICLE_LOADING_STANDARDS, ANNUAL_DEFAULT_FREIGHT_TARIFFS } from '../utils/shippingEngine';
import {
  createDefaultUnitPricingConfig,
  normalizeUnitPricingConfig,
  evaluateUnitPricing,
  formatTierRangeLabel,
  getTierDiscountPercent,
  isProductAvailableForSale,
} from '../utils/pricingEngine';
import { toFa, formatPriceFa } from '../utils/formatFa';
import { calculateIranRoadDistanceKm, resolveCoords } from '../data/iranCityCoords';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import { normalizeWorkshopState } from '../utils/storage';
import { PendingCloudSyncFlags, WorkshopConsultantItem } from '../types/storefront';
import {
  createLocalAppBackup,
  createFullAppBackupWithVoices,
  listLocalAppBackups,
  listLocalAppBackupsAsync,
  deleteLocalAppBackup,
  restoreFullAppBackup,
  downloadBackupWithLatestVoices,
  parseUploadedBackupJson,
  reconcileAndSyncLatestVoiceStudioArchive,
  fetchVoiceBundleFromServer,
  hydrateLocalVoiceCacheFromClips,
  FullAppBackupSnapshot,
} from '../utils/appBackup';
import { StoreSealBadge } from './StoreSealBadge';
import {
  TIP_CATEGORIES,
  GoldenTipItem,
  TipCategory,
} from '../data/agriculturalGoldenTips';
import {
  buildProductVoiceClipId,
  buildTipVoiceClipId,
  buildWeatherVoiceClipId,
  buildProductSpecificVoiceScriptWithBrand,
  buildTipVoiceScript,
  generateAndPersistVoiceClip,
  saveUploadedVoiceClip,
  retrySyncVoiceClipToTelegram,
  syncAllPendingVoicesWithTelegram,
  inferAudioMimeFromFile,
  getAllLocalCachedVoiceClips,
  resolvePreGeneratedVoiceClip,
  downloadVoiceClipAudio,
  buildPersianVoiceDownloadName,
  supportsDirectoryPicker,
  writeVoiceClipToDirectoryHandle,
  fetchReadyVoiceClipIndex,
  deleteVoiceClipsFromStudio,
  base64AudioToBlobUrl,
  getLatestVoiceArchiveDownloadMeta,
  recordVoiceArchiveDownloadMeta,
  fetchAvailableGeminiVoices,
  VOICE_CLIP_UPDATED_EVENT,
  type VoiceClipIndexEntry,
} from '../utils/voiceClipStorage';
import {
  DEFAULT_GEMINI_VOICES,
  getPreferredGeminiVoiceSettings,
  savePreferredGeminiVoiceSettings,
  type GeminiVoiceEngine,
  type GeminiVoiceOption,
} from '../utils/geminiLiveAudio';
import {
  stopGlobalAudio,
  toggleGlobalAudioClip,
  useGlobalAudioState,
} from '../utils/globalAudioManager';
import { UnifiedAudioTimeline } from './UnifiedAudioTimeline';
import { parseJsonResponseSafe } from '../utils/safeFetchJson';
import {
  useDeviceClock,
  buildClientTelegramFileStamp,
  formatClientBackupDateTimeLabel,
} from '../utils/deviceTime';
import { CORE_APP_VERSION } from '../config/coreAppManifest';
import { IranLocationSelector } from './IranLocationSelector';
import { AgriculturalWeatherWidget } from './AgriculturalWeatherWidget';
import {
  fetchVerifiedTelegramUsersFromServer,
  VerifiedTelegramUserEntry,
} from '../utils/telegramWebApp';
import { TelegramBotManagerPanel } from './TelegramBotManagerPanel';
import { AdminAnalyticsDashboard } from './AdminAnalyticsDashboard';
import { InstagramContentStudio } from './InstagramContentStudio';
import { AdminEncyclopediaManager } from './admin/AdminEncyclopediaManager';
import { AdminSmartBotPanel } from './admin/AdminSmartBotPanel';
import { DEFAULT_FOOTER_TRUST_STRIP } from './admin/AdminStorefrontLiveEditorModal';
import { inferProductDefaultsFromName } from '../utils/productSmartDefaults';
import { isRunningInIframe } from '../utils/localStudioFs';
import { resolveManagerProvinceCity } from '../data/iranCities';
import { buildEditableGalleryForProduct, resolveStorefrontGalleryItems } from '../data/seoCatalogMeta';
import { uploadProductPhotoViaUnifiedPipeline } from '../utils/productMediaUpload';
import {
  resolveApiUrl,
  resolveAssetOrApiUrl,
  resolvePublicAssetUrl,
  applyImageFallback,
  parseGithubRepoInput,
  buildGithubPagesUrl,
  normalizeBaseUrl,
  sanitizeSafeHttpUrl,
} from '../utils/apiBase';

// Production OS Components
import { BatchCalculator, ProductionConfirmSyncOptions } from './BatchCalculator';
import { MasoudStation } from './MasoudStation';
import { MohammadStation } from './MohammadStation';
import { LabCertificate } from './LabCertificate';
import { ProcessTimeline } from './ProcessTimeline';
import { TroubleshootingGuide } from './TroubleshootingGuide';
import { AiAssistant } from './AiAssistant';
import { ScienceDeepDive } from './ScienceDeepDive';
import { PayrollDesktopDashboard } from './payroll/PayrollDesktopDashboard';

import { 
  BatchConfig, 
  BioassayChecklist, 
  FeedingCycleLog, 
  LabSignatories, 
  FormulationResult 
} from '../types/vermicompost';

interface AdminStoreManagerProps {
  currentVermiPricePerKg?: number;
  currentUser: UserAccount | null;
  onPreviewCustomerApp: () => void;
  // Factory OS Props
  config: BatchConfig;
  setConfig: React.Dispatch<React.SetStateAction<BatchConfig>>;
  checklist: BioassayChecklist;
  setChecklist: React.Dispatch<React.SetStateAction<BioassayChecklist>>;
  cycles: FeedingCycleLog[];
  setCycles: React.Dispatch<React.SetStateAction<FeedingCycleLog[]>>;
  signatories: LabSignatories;
  setSignatories: React.Dispatch<React.SetStateAction<LabSignatories>>;
  formulation: FormulationResult;
  onConfirmWorkshopFormula?: (
    finalConfig: BatchConfig,
    options?: ProductionConfirmSyncOptions
  ) => Promise<{ ok: boolean; error?: string; syncedCount?: number; createdProductName?: string }>;
  onOpenPersonnelModal: () => void;
  onPrintCertificate: () => void;
}

export function AdminStoreManager({
  currentVermiPricePerKg = 24000,
  currentUser,
  onPreviewCustomerApp,
  config,
  setConfig,
  checklist,
  setChecklist,
  cycles,
  setCycles,
  signatories,
  setSignatories,
  formulation,
  onConfirmWorkshopFormula,
  onOpenPersonnelModal,
  onPrintCertificate,
}: AdminStoreManagerProps) {
  const deviceClock = useDeviceClock(1000);

  // Admin Sub-tabs: 'overview' | 'orders' | 'analytics' | 'products' | 'inventory' | 'production' | 'loyalty' | 'encyclopedia' | 'smart_bot' | 'settings' | 'telegram'
  type AdminTabId =
    | 'overview'
    | 'orders'
    | 'analytics'
    | 'products'
    | 'inventory'
    | 'production'
    | 'loyalty'
    | 'encyclopedia'
    | 'smart_bot'
    | 'settings'
    | 'telegram';
  const [adminTab, setAdminTab] = useState<AdminTabId>('overview');
  const [settingsSubTab, setSettingsSubTab] = useState<'branding' | 'contacts' | 'commerce' | 'security_users' | 'cloud_github' | 'voice_backups'>('branding');
  const [telegramSubTab, setTelegramSubTab] = useState<'bot' | 'social_studio'>('bot');
  const [activeHeaderDropdown, setActiveHeaderDropdown] = useState<string | null>(null);
  const [openNavGroups, setOpenNavGroups] = useState<Record<string, boolean>>({
    sales_group: true,
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('rostar_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [quickPanelSearch, setQuickPanelSearch] = useState<string>('');
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState<boolean>(false);
  const [isNotifPopoverOpen, setIsNotifPopoverOpen] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isSavingStoreNameQuick, setIsSavingStoreNameQuick] = useState<boolean>(false);
  const dropdownRibbonRef = useRef<HTMLDivElement>(null);
  const quickSearchRef = useRef<HTMLDivElement>(null);
  const notifPopoverRef = useRef<HTMLDivElement>(null);
  const [leadsSummary, setLeadsSummary] = useState<{
    loaded: boolean;
    loading: boolean;
    leads: ContactLeadItem[];
    stockNotifications: StockNotificationItem[];
    newsletterSubscribers: NewsletterSubscriberItem[];
    error: string | null;
  }>({
    loaded: false,
    loading: false,
    leads: [],
    stockNotifications: [],
    newsletterSubscribers: [],
    error: null,
  });
  const [smartReviewReplyingId, setSmartReviewReplyingId] = useState<string | null>(null);
  const [newCouponDraft, setNewCouponDraft] = useState<{
    code: string;
    title: string;
    discountType: 'percent' | 'fixed_toman';
    discountValue: number;
    minOrderToman: number;
    maxDiscountToman: number;
    usageLimit: number;
    publicVisible: boolean;
    firstOrderOnly: boolean;
    description: string;
  }>({
    code: '',
    title: '',
    discountType: 'percent',
    discountValue: 10,
    minOrderToman: 0,
    maxDiscountToman: 0,
    usageLimit: 0,
    publicVisible: true,
    firstOrderOnly: false,
    description: '',
  });
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponEditDraft, setCouponEditDraft] = useState<CouponCodeItem | null>(null);
  const [welcomeCouponDraft, setWelcomeCouponDraft] = useState<CouponCodeItem | null>(null);
  const [reviewReplyDrafts, setReviewReplyDrafts] = useState<Record<string, string>>({});
  const [loyaltySaveNotice, setLoyaltySaveNotice] = useState<string | null>(null);
  const [isSavingLoyalty, setIsSavingLoyalty] = useState<boolean>(false);
  const [showNewConsultantForm, setShowNewConsultantForm] = useState<boolean>(false);
  const [newConsultantDraft, setNewConsultantDraft] = useState<{
    name: string;
    roleTitle: string;
    specialty: string;
    phone: string;
    workingHours: string;
  }>({
    name: '',
    roleTitle: '',
    specialty: '',
    phone: '',
    workingHours: '',
  });
  
  // Production station sub-tab
  const [prodStation, setProdStation] = useState<'calculator' | 'personnel' | 'masoud' | 'mohammad' | 'certificate' | 'ai' | 'timeline' | 'troubleshoot' | 'science'>('calculator');

  // Orders State
  const [orders, setOrders] = useState<CustomerOrder[]>(() => loadCustomerOrders());
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);
  const [orderFilterStatus, setOrderFilterStatus] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState<string>('');
  const [editStatus, setEditStatus] = useState<OrderStatus>('registered');
  const [editTracking, setEditTracking] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [isEditingOrderInvoice, setIsEditingOrderInvoice] = useState<boolean>(false);
  const [invoiceDraft, setInvoiceDraft] = useState<CustomerOrder | null>(null);
  const [invoiceAddProductId, setInvoiceAddProductId] = useState<string>('');
  const [invoiceAddPackageId, setInvoiceAddPackageId] = useState<string>('');
  const [invoiceAddQty, setInvoiceAddQty] = useState<number>(1);
  const [isSavingInvoiceEdit, setIsSavingInvoiceEdit] = useState<boolean>(false);
  const [confirmDeleteOrderNumber, setConfirmDeleteOrderNumber] = useState<string | null>(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState<boolean>(false);

  // Products & Inventory State
  const [productOverrides, setProductOverrides] = useState<Record<string, Partial<StoreProduct>>>(() => loadProductOverrides());
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Store Settings & Telegram Cloud Sync State
  const [settings, setSettings] = useState<WorkshopStoreSettings>(() => loadStoreSettings());
  const [isSettingsDirty, setIsSettingsDirty] = useState<boolean>(false);
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [settingsSavedMessage, setSettingsSavedMessage] = useState<string | null>(null);
  const [settingsErrorMessage, setSettingsErrorMessage] = useState<string | null>(null);
  const [newAdminPass, setNewAdminPass] = useState('');
  const [newAdminUser, setNewAdminUser] = useState('');
  const [syncState, setSyncState] = useState<CloudSyncState>(() => getCloudSyncState());
  const [pendingSyncFlags, setPendingSyncFlags] = useState<PendingCloudSyncFlags>(() => getPendingCloudSyncState());
  const [isPublishingTelegram, setIsPublishingTelegram] = useState<boolean>(false);

  // Full App Local Backups Vault (keeps & displays up to 3 previous snapshots)
  const [localBackups, setLocalBackups] = useState<FullAppBackupSnapshot[]>(() => listLocalAppBackups());
  const [backupStatusMsg, setBackupStatusMsg] = useState<string | null>(null);
  const [backupErrorMsg, setBackupErrorMsg] = useState<string | null>(null);
  const [isRestoringBackup, setIsRestoringBackup] = useState<boolean>(false);

  // Refs to prevent async DB_SYNC_EVENT from clobbering active user input
  const isSettingsDirtyRef = useRef(false);
  const isSavingSettingsRef = useRef(false);
  isSettingsDirtyRef.current = isSettingsDirty;
  isSavingSettingsRef.current = isSavingSettings;

  // Local draft map for stock inputs so rapid typing never reverts mid-edit
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const stockDebounceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Print invoice modal state
  const [invoiceToPrint, setInvoiceToPrint] = useState<CustomerOrder | null>(null);

  const activeStoreName = resolveStoreName(settings);

  // Merged products list for Admin (includes both active and disabled products, excludes deleted)
  const products = useMemo(() => {
    const base = getStoreProducts(currentVermiPricePerKg);
    return mergeProductsWithOverrides(base, productOverrides, {
      includeDisabled: true,
      storeName: activeStoreName,
    });
  }, [currentVermiPricePerKg, productOverrides, activeStoreName]);

  // Deleted products list so manager can inspect & restore any deleted item
  const deletedProducts = useMemo(() => {
    const baseMap = new Map(getStoreProducts(currentVermiPricePerKg).map((p) => [p.id, p]));
    return Object.entries(productOverrides)
      .filter(([, ov]) => ov && ov.isDeleted)
      .map(([id, ov]) => {
        const base = baseMap.get(id);
        return {
          id,
          name: ov.name || base?.name || id,
          category: ov.category || base?.category || 'vermicompost',
          categoryLabel: ov.categoryLabel || base?.categoryLabel || 'محصولات کارگاه',
          imageUrl: ov.imageUrl ?? base?.imageUrl ?? '',
        };
      });
  }, [currentVermiPricePerKg, productOverrides]);

  // Registered user accounts list for admin overview + verified Telegram phone directory
  const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>(() => loadUserAccounts());
  const [verifiedTgUsers, setVerifiedTgUsers] = useState<VerifiedTelegramUserEntry[]>([]);

  // Security, Admin Credentials, Users CRUD & Server Secrets state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    fullName: '',
    phoneNumber: '',
    username: '',
    province: 'تهران',
    city: 'تهران',
    address: '',
    farmingType: 'orchard',
    newPassword: '',
  });
  const [isSavingUserEdit, setIsSavingUserEdit] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [usersFeedbackMsg, setUsersFeedbackMsg] = useState<string | null>(null);
  const [usersErrorMsg, setUsersErrorMsg] = useState<string | null>(null);
  const [isUpdatingAdminCreds, setIsUpdatingAdminCreds] = useState(false);
  const [adminCredsFeedback, setAdminCredsFeedback] = useState<string | null>(null);
  const [adminCredsError, setAdminCredsError] = useState<string | null>(null);

  type ServerSecretItem = {
    key: string;
    label: string;
    description: string;
    isSecret: boolean;
    isCustom?: boolean;
    configured: boolean;
    maskedValue: string;
    displayValue: string;
    source: 'file' | 'env' | 'unset';
    placeholder: string;
    guideSteps: string[];
  };

  const DEFAULT_SECRET_KEY_DESCRIPTORS: ServerSecretItem[] = [
    {
      key: 'GEMINI_API_KEY',
      label: 'کلید هوش مصنوعی Google Gemini',
      description: 'برای تولید متن و فایل صوتی معرفی محصولات، مشاور هوشمند و پیش‌بینی صوتی هواشناسی استفاده می‌شود.',
      isSecret: true,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'AIzaSy...',
      guideSteps: [
        'وارد سایت Google AI Studio به آدرس aistudio.google.com شوید و با حساب گوگل وارد شوید.',
        'از بخش Get API key گزینه Create API key را انتخاب کرده و کلید تولیدشده را جای‌گذاری کنید.',
      ],
    },
    {
      key: 'OPENROUTER_API_KEY',
      label: 'کلید رایگان هوش مصنوعی OpenRouter (در همه بخش‌ها)',
      description: 'برای استفاده رایگان یا کم‌هزینه از مدل‌های OpenRouter در استودیو تولید محتوای اینستاگرام، NotebookLM، مشاور باغبانی و اسکریپت محصولات.',
      isSecret: true,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'sk-or-v1-...',
      guideSteps: ['از سایت openrouter.ai/keys کلید API رایگان بسازید و اینجا یا در استودیو محتوا ذخیره کنید.'],
    },
    {
      key: 'OPENROUTER_MODEL',
      label: 'مدل رایگان پیش‌فرض OpenRouter',
      description: 'شناسه مدل OpenRouter (مثال: openrouter/free یا google/gemma-3-27b-it:free).',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: 'openrouter/free',
      source: 'unset',
      placeholder: 'openrouter/free',
      guideSteps: ['مقدار openrouter/free به صورت خودکار بین مدل‌های رایگان فعال مسیریابی می‌کند.'],
    },
    {
      key: 'AI_TEXT_PROVIDER',
      label: 'موتور اولویت‌دار هوش مصنوعی متنی بخش‌ها',
      description: 'مقدار auto (خودکار)، openrouter (اولویت OpenRouter رایگان) یا gemini (اولویت Gemini).',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: 'auto',
      source: 'unset',
      placeholder: 'auto',
      guideSteps: ['مقدار openrouter باعث استفاده مستقیم از کلید OpenRouter در بخش‌های تولید محتوا و مشاوره می‌شود.'],
    },
    {
      key: 'TELEGRAM_BOT_TOKEN',
      label: 'توکن ربات تلگرام (BotFather)',
      description: 'ربات فروشگاه، مینی‌اپ، ذخیره و بازیابی دیتابیس پین‌شده تلگرام و ارسال رسید سفارش‌ها به این توکن متصل است.',
      isSecret: true,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: '123456789:AAH...',
      guideSteps: [
        'در تلگرام وارد ربات @BotFather شوید و دستور /newbot را ارسال کنید.',
        'کد HTTP API Token دریافت‌شده را کپی کرده و در این فیلد وارد نمایید.',
      ],
    },
    {
      key: 'TELEGRAM_ADMIN_CHAT_ID',
      label: 'شناسه عددی تلگرام مدیر (Admin Chat ID)',
      description: 'تمامی هشدارهای سفارش جدید، فیش‌های واریزی و نسخه‌های پشتیبان دیتابیس به این چت ارسال می‌شوند.',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: '123456789',
      guideSteps: ['در ربات فروشگاه خود دستور /myid را بزنید و عدد نمایش‌داده‌شده را اینجا وارد کنید.'],
    },
    {
      key: 'TELEGRAM_STORAGE_CHAT_ID',
      label: 'شناسه کانال/چت آرشیو دیتابیس تلگرام (اختیاری)',
      description: 'در صورت تمایل به نگهداری بک‌آپ جامع و فایل‌های صوتی در یک کانال خصوصی مجزا به‌جای چت شخصی مدیر.',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: '-1001234567890',
      guideSteps: ['ربات را ادمین کانال خصوصی کرده و شناسه منفی (-100...) کانال را وارد نمایید.'],
    },
    {
      key: 'GITHUB_TOKEN',
      label: 'توکن دسترسی شخصی گیت‌هاب (Personal Access Token)',
      description: 'برای انتشار یک‌کلیک GitHub Pages و همگام‌سازی خودکار live-db.json در مخزن گیت‌هاب.',
      isSecret: true,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'ghp_... یا github_pat_...',
      guideSteps: ['از GitHub > Settings > Developer settings > Personal access tokens با دسترسی repo و workflow تولید کنید.'],
    },
    {
      key: 'GITHUB_OWNER',
      label: 'نام کاربری یا سازمان گیت‌هاب (GitHub Owner)',
      description: 'نام اکانت مالک مخزن گیت‌هاب (بخش اول آدرس github.com/owner/repo).',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'ali136640',
      guideSteps: ['بخش بلافاصله بعد از github.com/ در نشانی مخزن خود را وارد کنید.'],
    },
    {
      key: 'GITHUB_REPO',
      label: 'نام مخزن گیت‌هاب (Repository Name)',
      description: 'نام مخزن کد برنامه در گیت‌هاب برای استقرار GitHub Pages و فایل داده زنده.',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'rostar',
      guideSteps: ['بخش دوم نشانی مخزن در GitHub را وارد کنید.'],
    },
    {
      key: 'PUBLIC_APP_URL',
      label: 'آدرس سرور بک‌اند و API (Backend Server URL)',
      description: 'منحصراً نشانی HTTPS سرور بک‌اند برای ارتباط API، خروجی live-db.json و اتصال سایت استاتیک GitHub Pages (لینک‌های عمومی فروشگاه و دکمه‌های مینی‌اپ در بخش «ربات تلگرام» تنظیم می‌شوند).',
      isSecret: false,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'https://your-backend-server.run.app',
      guideSteps: ['نشانی HTTPS سرور بک‌اند (میزبان API و ربات) را بدون اسلش پایانی وارد کنید.'],
    },
    {
      key: 'ADMIN_PASSCODE',
      label: 'رمز عبور جایگزین سرور مدیریت (اختیاری)',
      description: 'در صورت تنظیم، ورود مدیریت همیشه با این رمز عبور سطح سرور نیز معتبر خواهد بود.',
      isSecret: true,
      configured: false,
      maskedValue: '',
      displayValue: '',
      source: 'unset',
      placeholder: 'رمز عبور قوی مدیریت',
      guideSteps: ['در صورت نیاز رمز عبور اضطراری/جایگزین سطح سرور را تعیین کنید.'],
    },
  ];

  const [secretsList, setSecretsList] = useState<ServerSecretItem[]>(() => DEFAULT_SECRET_KEY_DESCRIPTORS);
  const [secretInputs, setSecretInputs] = useState<Record<string, string>>({});
  const [secretVisibleMap, setSecretVisibleMap] = useState<Record<string, boolean>>({});
  const [secretGuideOpen, setSecretGuideOpen] = useState<Record<string, boolean>>({});
  const [isLoadingSecrets, setIsLoadingSecrets] = useState(false);
  const [isSavingSecrets, setIsSavingSecrets] = useState(false);
  const [secretsNeedsUnlock, setSecretsNeedsUnlock] = useState(false);
  const [secretsUnlockPass, setSecretsUnlockPass] = useState('');
  const [isUnlockingSecrets, setIsUnlockingSecrets] = useState(false);
  const [secretsFeedbackMsg, setSecretsFeedbackMsg] = useState<string | null>(null);
  const [secretsErrorMsg, setSecretsErrorMsg] = useState<string | null>(null);
  const [newCustomSecretKey, setNewCustomSecretKey] = useState('');
  const [newCustomSecretLabel, setNewCustomSecretLabel] = useState('');
  const [newCustomSecretDesc, setNewCustomSecretDesc] = useState('');
  const [newCustomSecretVal, setNewCustomSecretVal] = useState('');
  const [newCustomSecretIsPrivate, setNewCustomSecretIsPrivate] = useState(true);

  // Manual Telegram Pinned Backups Discovery & Restore state
  type PinnedBackupItem = {
    fileId: string;
    messageId?: number;
    filename: string;
    createdAt: string;
    summary?: string;
  };
  const [pinnedBackups, setPinnedBackups] = useState<PinnedBackupItem[]>([]);
  const [selectedPinnedFileId, setSelectedPinnedFileId] = useState('');
  const [isLoadingPinnedBackups, setIsLoadingPinnedBackups] = useState(false);
  const [isRestoringFromTelegram, setIsRestoringFromTelegram] = useState(false);
  const [isPushingTelegramBackup, setIsPushingTelegramBackup] = useState(false);
  const [pinnedBackupMsg, setPinnedBackupMsg] = useState<string | null>(null);
  const [pinnedBackupError, setPinnedBackupError] = useState<string | null>(null);

  // Live Freight Tariff & Weight/Distance/Volume Simulator state
  const [simWeightKg, setSimWeightKg] = useState<number>(1500);
  const [simCategory, setSimCategory] = useState<'vermicompost' | 'mineral' | 'liquid' | 'substrate'>('vermicompost');
  const [simDestProvince, setSimDestProvince] = useState<string>('تهران');
  const [simDestCity, setSimDestCity] = useState<string>('تهران');

  // GitHub & GitHub Pages deployment configuration state
  const [githubServerStatus, setGithubServerStatus] = useState<{
    hasServerToken: boolean;
    autoConfigured?: boolean;
    envOwner?: string;
    envRepo?: string;
    pagesUrl?: string | null;
    liveDbUrl?: string | null;
    liveDbSyncedAt?: string | null;
    liveDbError?: string | null;
    lastSourcePushAt?: string | null;
    lastSourcePushCommitSha?: string | null;
    lastSourcePushBranch?: string | null;
    defaultApiBaseUrl?: string;
    workflowExists?: boolean;
  } | null>(null);
  const [githubRepoQuickInput, setGithubRepoQuickInput] = useState('');
  const [githubCheckResult, setGithubCheckResult] = useState<{
    repoFound?: boolean;
    repoFullName?: string;
    defaultBranch?: string;
    visibility?: string;
    pushedAt?: string | null;
    repoHtmlUrl?: string;
    pages?: { enabled: boolean; status?: string; htmlUrl?: string; buildType?: string; cname?: string };
    latestRun?: { status?: string; conclusion?: string | null; htmlUrl?: string; updatedAt?: string } | null;
    pagesUrl?: string;
    liveSiteReachable?: boolean;
    liveStatusCode?: number;
    assetCheckOk?: boolean;
    diagnosis?: 'healthy' | 'raw_branch_source' | 'broken_asset_404' | 'not_published_yet';
    diagnosisMessage?: string;
  } | null>(null);
  const [isCheckingGithub, setIsCheckingGithub] = useState(false);
  const [isDeployingGithub, setIsDeployingGithub] = useState(false);
  const [isSyncingGithubLiveDb, setIsSyncingGithubLiveDb] = useState(false);
  const [isPushingGithubSource, setIsPushingGithubSource] = useState(false);
  const [confirmPushGithubSource, setConfirmPushGithubSource] = useState(false);
  const [pushTargetBranch, setPushTargetBranch] = useState<'main' | 'gh-pages'>('main');
  const [githubCommitMessageInput, setGithubCommitMessageInput] = useState('');
  const [githubSourcePushResult, setGithubSourcePushResult] = useState<{
    commitSha?: string;
    commitUrl?: string;
    branch?: string;
    totalFiles?: number;
    uploadedBlobs?: number;
    reusedBlobs?: number;
    pushedAt?: string;
  } | null>(null);
  const [githubFeedbackMsg, setGithubFeedbackMsg] = useState<string | null>(null);
  const [githubErrorMsg, setGithubErrorMsg] = useState<string | null>(null);
  const [copiedGithubKey, setCopiedGithubKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchVerifiedTelegramUsersFromServer().then((entries) => {
      if (!cancelled) setVerifiedTgUsers(entries);
    });
    void fetch(resolveApiUrl('/api/github/status'), {
      headers: getAdminAuthHeaders(),
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) {
          const defaultUrl =
            data.defaultApiBaseUrl ||
            (typeof window !== 'undefined' &&
            window.location.origin.startsWith('https://') &&
            !window.location.hostname.endsWith('.github.io')
              ? window.location.origin
              : '');
          setGithubServerStatus({
            hasServerToken: Boolean(data.hasServerToken),
            autoConfigured: Boolean(data.autoConfigured),
            envOwner: data.envOwner || '',
            envRepo: data.envRepo || '',
            pagesUrl: data.pagesUrl || null,
            liveDbUrl: data.liveDbUrl || null,
            liveDbSyncedAt: data.liveDbSyncedAt || null,
            liveDbError: data.liveDbError || null,
            lastSourcePushAt: data.lastSourcePushAt || null,
            lastSourcePushCommitSha: data.lastSourcePushCommitSha || null,
            lastSourcePushBranch: data.lastSourcePushBranch || null,
            defaultApiBaseUrl: defaultUrl,
            workflowExists: Boolean(data.workflowExists),
          });
          setSettings((prev) => {
            const nextOwner = prev.githubOwner || data.envOwner || '';
            const nextRepo = prev.githubRepo || data.envRepo || '';
            const nextApi = normalizeBaseUrl(prev.githubApiBaseUrl) || normalizeBaseUrl(defaultUrl) || '';
            const nextEnabled = Boolean(prev.githubPagesEnabled || data.autoConfigured);
            if (
              nextOwner === (prev.githubOwner || '') &&
              nextRepo === (prev.githubRepo || '') &&
              nextApi === (prev.githubApiBaseUrl || '') &&
              nextEnabled === Boolean(prev.githubPagesEnabled)
            ) {
              return prev;
            }
            return {
              ...prev,
              githubOwner: nextOwner,
              githubRepo: nextRepo,
              githubApiBaseUrl: nextApi,
              githubBranch: prev.githubBranch || 'main',
              githubPagesEnabled: nextEnabled,
            };
          });
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchServerSecretsReport = async () => {
    setSecretsErrorMsg(null);
    if (!getAdminSessionToken()) {
      setSecretsNeedsUnlock(true);
      return;
    }
    setIsLoadingSecrets(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      if (resp.status === 401) {
        setSecretsNeedsUnlock(true);
        return;
      }
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.secrets)) {
        setSecretsNeedsUnlock(false);
        setSecretsList(data.secrets);
        setSecretInputs((prev) => {
          const next = { ...prev };
          for (const item of data.secrets) {
            if (!item.isSecret && item.displayValue && next[item.key] === undefined) {
              next[item.key] = item.displayValue;
            }
          }
          return next;
        });
      } else {
        setSecretsErrorMsg(data?.error || 'دریافت وضعیت کلیدهای سرور ناموفق بود.');
      }
    } catch {
      setSecretsErrorMsg('خطا در برقراری ارتباط با سرور برای دریافت کلیدها.');
    } finally {
      setIsLoadingSecrets(false);
    }
  };

  const fetchPinnedTelegramBackups = async () => {
    setIsLoadingPinnedBackups(true);
    setPinnedBackupError(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/db/pinned-backups'), {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.backups)) {
        setPinnedBackups(data.backups);
        if (data.backups.length > 0) {
          setSelectedPinnedFileId((prev) => prev || data.backups[0].fileId);
        }
      } else {
        setPinnedBackupError(data?.error || 'بررسی پیام‌های پین‌شده تلگرام ناموفق بود.');
      }
    } catch {
      setPinnedBackupError('خطا در ارتباط با سرور برای بررسی پیام‌های پین‌شده تلگرام.');
    } finally {
      setIsLoadingPinnedBackups(false);
    }
  };

  useEffect(() => {
    if (adminTab === 'settings' && settingsSubTab === 'security_users') {
      void fetchServerSecretsReport();
    } else if (adminTab === 'settings' && settingsSubTab === 'voice_backups') {
      void fetchPinnedTelegramBackups();
    }
  }, [adminTab, settingsSubTab]);

  const handleUnlockAdminSessionInline = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!secretsUnlockPass.trim()) return;
    setIsUnlockingSecrets(true);
    setSecretsErrorMsg(null);
    setAdminCredsError(null);
    try {
      const identifier = settings.adminUsername || currentUser?.username || 'Vafaii';
      const res = await loginAdminWithServer(identifier, secretsUnlockPass.trim());
      if (!res.ok) {
        setSecretsErrorMsg(res.error || 'رمز عبور مدیریت اشتباه است.');
        return;
      }
      setSecretsUnlockPass('');
      setSecretsNeedsUnlock(false);
      await fetchServerSecretsReport();
    } finally {
      setIsUnlockingSecrets(false);
    }
  };

  const handleUpdateAdminCredsDirect = async () => {
    setAdminCredsFeedback(null);
    setAdminCredsError(null);
    if (!newAdminUser.trim() && !newAdminPass.trim()) {
      setAdminCredsError('لطفاً نام کاربری جدید یا رمز عبور جدید مدیریت را وارد کنید.');
      return;
    }
    setIsUpdatingAdminCreds(true);
    try {
      const res = await updateAdminCredentialsAdmin({
        username: newAdminUser.trim() || undefined,
        password: newAdminPass.trim() || undefined,
      });
      if (!res.ok) {
        setAdminCredsError(res.error || 'تغییر اطلاعات مدیریت ناموفق بود.');
        if (res.error?.includes('منقضی') || !getAdminSessionToken()) {
          setSecretsNeedsUnlock(true);
        }
        return;
      }
      setSettings((prev) => ({
        ...prev,
        adminUsername: res.username || prev.adminUsername,
      }));
      setNewAdminUser('');
      setNewAdminPass('');
      setAdminCredsFeedback('نام کاربری و رمز عبور مدیریت به‌صورت رمزنگاری‌شده روی سرور ذخیره شد ✓');
    } finally {
      setIsUpdatingAdminCreds(false);
    }
  };

  const handleOpenEditUser = (u: UserAccount) => {
    setUsersFeedbackMsg(null);
    setUsersErrorMsg(null);
    setConfirmDeleteUserId(null);
    setEditingUser(u);
    setEditUserForm({
      fullName: u.fullName || '',
      phoneNumber: u.phoneNumber || '',
      username: u.username || '',
      province: u.province || 'تهران',
      city: u.city || 'تهران',
      address: u.address || '',
      farmingType: u.farmingType || 'orchard',
      newPassword: '',
    });
  };

  const handleSaveUserEdit = async () => {
    if (!editingUser) return;
    setUsersFeedbackMsg(null);
    setUsersErrorMsg(null);
    const cleanPhone = normalizeDigits(editUserForm.phoneNumber.trim());
    if (!editUserForm.fullName.trim() || cleanPhone.length < 10) {
      setUsersErrorMsg('نام کامل و شماره همراه معتبر (حداقل ۱۰ رقم) الزامی است.');
      return;
    }
    setIsSavingUserEdit(true);
    try {
      const payload: UserAccount = {
        ...editingUser,
        fullName: editUserForm.fullName.trim(),
        phoneNumber: cleanPhone,
        username: editUserForm.username.trim() || undefined,
        province: editUserForm.province.trim() || 'تهران',
        city: editUserForm.city.trim() || 'تهران',
        address: editUserForm.address.trim(),
        farmingType: editUserForm.farmingType,
        role: 'customer',
        password: editUserForm.newPassword.trim(),
        updatedAtMs: Date.now(),
      };
      const res = await saveUserAccountAdmin(payload);
      if (!res.ok) {
        setUsersErrorMsg(res.error || 'ذخیره اطلاعات کاربر ناموفق بود.');
        if (!getAdminSessionToken()) setSecretsNeedsUnlock(true);
        return;
      }
      setRegisteredUsers(loadUserAccounts());
      setEditingUser(null);
      setUsersFeedbackMsg(`اطلاعات کاربر «${payload.fullName}» با موفقیت ویرایش و در دیتابیس تلگرام ثبت شد ✓`);
    } finally {
      setIsSavingUserEdit(false);
    }
  };

  const handleDeleteCustomerUser = async (userIdOrPhone: string) => {
    setUsersFeedbackMsg(null);
    setUsersErrorMsg(null);
    setIsDeletingUser(true);
    try {
      const res = await deleteUserAccountAdmin(userIdOrPhone);
      if (!res.ok) {
        setUsersErrorMsg(res.error || 'حذف کاربر ناموفق بود.');
        if (!getAdminSessionToken()) setSecretsNeedsUnlock(true);
        return;
      }
      setConfirmDeleteUserId(null);
      setRegisteredUsers(loadUserAccounts());
      setUsersFeedbackMsg('حساب کاربر با موفقیت از سامانه و دیتابیس تلگرام حذف شد ✓');
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleSaveServerSecrets = async () => {
    setSecretsFeedbackMsg(null);
    setSecretsErrorMsg(null);
    if (!getAdminSessionToken()) {
      setSecretsNeedsUnlock(true);
      return;
    }
    const updates: Record<string, string> = {};
    for (const item of secretsList) {
      const val = (secretInputs[item.key] || '').trim();
      if (val) {
        updates[item.key] = val;
      }
    }
    if (Object.keys(updates).length === 0) {
      setSecretsErrorMsg('تغییری برای ذخیره وارد نشده است؛ مقدار کلید جدید را وارد کنید.');
      return;
    }
    setIsSavingSecrets(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ updates }),
      });
      if (resp.status === 401) {
        setSecretsNeedsUnlock(true);
        setSecretsErrorMsg('نشست مدیریت منقضی شده است؛ لطفاً دوباره رمز مدیریت را وارد کنید.');
        return;
      }
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        setSecretsErrorMsg(data?.error || 'ذخیره کلیدهای سرور ناموفق بود.');
        return;
      }
      if (Array.isArray(data.secrets)) {
        setSecretsList(data.secrets);
      }
      setSecretInputs((prev) => {
        const next = { ...prev };
        for (const item of data.secrets || []) {
          if (item.isSecret) {
            delete next[item.key];
          } else {
            next[item.key] = item.displayValue || '';
          }
        }
        return next;
      });
      setSecretsFeedbackMsg(data.message || 'کلیدهای امن سرور ذخیره و بلافاصله فعال شدند ✓');
    } catch {
      setSecretsErrorMsg('خطا در ارسال کلیدها به سرور.');
    } finally {
      setIsSavingSecrets(false);
    }
  };

  const handleAddCustomServerSecret = async () => {
    setSecretsFeedbackMsg(null);
    setSecretsErrorMsg(null);
    if (!getAdminSessionToken()) {
      setSecretsNeedsUnlock(true);
      setSecretsErrorMsg('ابتدا در کادر بالا رمز مدیریت را وارد و تایید کنید.');
      return;
    }
    const cleanKey = newCustomSecretKey.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{2,48}$/.test(cleanKey)) {
      setSecretsErrorMsg('نام کلید باید فقط شامل حروف بزرگ انگلیسی، عدد و خط زیر (_) باشد (مثلاً SMS_API_KEY).');
      return;
    }
    setIsSavingSecrets(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          updates: {},
          addCustom: {
            key: cleanKey,
            label: newCustomSecretLabel.trim() || cleanKey,
            description: newCustomSecretDesc.trim() || 'کلید اختصاصی تعریف‌شده توسط مدیریت',
            isSecret: newCustomSecretIsPrivate,
            value: newCustomSecretVal.trim(),
          },
        }),
      });
      if (resp.status === 401) {
        setSecretsNeedsUnlock(true);
        return;
      }
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.secrets)) {
        setSecretsList(data.secrets);
        setNewCustomSecretKey('');
        setNewCustomSecretLabel('');
        setNewCustomSecretDesc('');
        setNewCustomSecretVal('');
        setSecretsFeedbackMsg(`کلید جدید «${cleanKey}» با موفقیت به سرور اضافه و فعال شد ✓`);
      } else {
        setSecretsErrorMsg(data?.error || 'افزودن کلید جدید سرور ناموفق بود.');
      }
    } finally {
      setIsSavingSecrets(false);
    }
  };

  const handleRemoveCustomServerSecret = async (keyName: string) => {
    setSecretsFeedbackMsg(null);
    setSecretsErrorMsg(null);
    if (!getAdminSessionToken()) {
      setSecretsNeedsUnlock(true);
      return;
    }
    setIsSavingSecrets(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ updates: {}, removeCustomKeys: [keyName] }),
      });
      if (resp.status === 401) {
        setSecretsNeedsUnlock(true);
        return;
      }
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.secrets)) {
        setSecretsList(data.secrets);
        setSecretsFeedbackMsg(`کلید اختصاصی «${keyName}» به‌طور کامل حذف شد.`);
      } else {
        setSecretsErrorMsg(data?.error || 'حذف کلید اختصاصی ناموفق بود.');
      }
    } finally {
      setIsSavingSecrets(false);
    }
  };

  const handleClearServerSecretKey = async (keyName: string) => {
    setSecretsFeedbackMsg(null);
    setSecretsErrorMsg(null);
    setIsSavingSecrets(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/admin/secrets'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ updates: {}, clearKeys: [keyName] }),
      });
      if (resp.status === 401) {
        setSecretsNeedsUnlock(true);
        return;
      }
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.secrets)) {
        setSecretsList(data.secrets);
        setSecretInputs((prev) => {
          const next = { ...prev };
          delete next[keyName];
          return next;
        });
        setSecretsFeedbackMsg(`مقدار ذخیره‌شده کلید ${keyName} پاک شد.`);
      } else {
        setSecretsErrorMsg(data?.error || 'پاک‌سازی کلید ناموفق بود.');
      }
    } finally {
      setIsSavingSecrets(false);
    }
  };

  const handleRestoreFromTelegramPinned = async () => {
    setPinnedBackupMsg(null);
    setPinnedBackupError(null);
    setIsRestoringFromTelegram(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/telegram/db/restore-from-telegram'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          fileId: selectedPinnedFileId || undefined,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok || !data?.restored) {
        setPinnedBackupError(data?.error || data?.message || 'فایل بکاپ پین‌شده‌ای در تلگرام پیدا نشد یا بازیابی نشد.');
        return;
      }
      if (data.bootstrap) {
        applyRestoredBootstrapPayload(data.bootstrap);
        if (data.bootstrap.workshop) {
          const normW = normalizeWorkshopState(data.bootstrap.workshop);
          setConfig(normW.config);
          setChecklist(normW.checklist);
          setCycles(normW.cycles);
          setSignatories(normW.signatories);
        }
      }
      await syncFromTelegramCloudDb(true, { fresh: true });
      const serverBundle = await fetchVoiceBundleFromServer();
      if (serverBundle.length > 0) {
        await hydrateLocalVoiceCacheFromClips(serverBundle);
      }
      const freshVoiceIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(freshVoiceIdx);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(VOICE_CLIP_UPDATED_EVENT));
      }

      setSettings(loadStoreSettings());
      setProductOverrides(loadProductOverrides());
      setOrders(loadCustomerOrders());
      setRegisteredUsers(loadUserAccounts());
      const restoredVoiceCount = Math.max(serverBundle.length, Object.keys(freshVoiceIdx).length);
      setPinnedBackupMsg(
        `کل دیتابیس (همراه با ${restoredVoiceCount.toLocaleString('fa-IR')} فایل صوتی) بازیابی شد و به صورت ریل‌تایم به تلگرام و تمام کاربران ارسال گردید ✓`
      );
      showSuccessToast('دیتابیس و فایل‌های صوتی بازیابی و ریل‌تایم منتشر شد ✓');
    } catch {
      setPinnedBackupError('خطا در بازیابی دیتابیس از پیام پین‌شده تلگرام.');
    } finally {
      setIsRestoringFromTelegram(false);
    }
  };

  const handlePushTelegramJsonBackup = async () => {
    setPinnedBackupMsg(null);
    setPinnedBackupError(null);
    setBackupStatusMsg(null);
    setBackupErrorMsg(null);
    setIsPushingTelegramBackup(true);
    try {
      let uploadedMediaCount = 0;

      // Always reconcile & sync the latest Comprehensive Voice Studio archive before creating a Telegram backup
      const voiceSyncRes = await reconcileAndSyncLatestVoiceStudioArchive({
        syncUnsyncedToServer: true,
      });
      const freshVoiceIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(freshVoiceIdx);

      if (isSettingsDirty) {
        const saved = await saveStoreSettings({ ...settings }, { syncNow: false });
        uploadedMediaCount += Number(saved.uploadedMediaCount || 0);
        setSettings(saved.settings);
        setIsSettingsDirty(false);
        isSettingsDirtyRef.current = false;
      }

      if (isSettingsDirty || hasAnyPendingCloudSync()) {
        const syncRes = await syncAllToCloudDb();
        if (!syncRes.ok) {
          throw new Error(syncRes.error || 'خطا در همگام‌سازی و ثبت بکاپ در تلگرام');
        }
        uploadedMediaCount += Number(syncRes.uploadedMediaCount || 0);
      } else {
        const now = new Date();
        const resp = await fetch(resolveApiUrl('/api/telegram/db/pin-master'), {
          method: 'POST',
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            clientFileStamp: buildClientTelegramFileStamp(now),
            clientDateTimeLabel: formatClientBackupDateTimeLabel(now),
          }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok || !data?.ok) {
          throw new Error(data?.error || 'ثبت بکاپ در دیتابیس تلگرام ناموفق بود.');
        }
        uploadedMediaCount += Number(data.uploadedMediaCount || 0);
      }

      setSettings(loadStoreSettings());
      setProductOverrides(loadProductOverrides());
      setOrders(loadCustomerOrders());
      setPendingSyncFlags(getPendingCloudSyncState());
      await fetchPinnedTelegramBackups();

      const voiceCount = Math.max(voiceSyncRes.clips.length, Object.keys(freshVoiceIdx).length);
      const voiceNote = ` (با لحاظ ${voiceCount.toLocaleString('fa-IR')} فایل استودیو ویس${
        voiceSyncRes.syncedToServerCount > 0
          ? ` / ${voiceSyncRes.syncedToServerCount.toLocaleString('fa-IR')} صوت جدید همگام شد`
          : ''
      })`;

      const msg =
        uploadedMediaCount > 0
          ? `${uploadedMediaCount.toLocaleString('fa-IR')} تصویر جدید فقط یک‌بار در دیتابیس تلگرام بارگذاری و بکاپ جیسون (JSON) همراه با آخرین آرشیو ویس ثبت شد${voiceNote} ✓`
          : `فایل یا تصویر جدیدی ویرایش نشده بود؛ بکاپ جیسون (JSON) همراه با آخرین آرشیو استودیو ویس بدون آپلود مجدد عکس‌ها در تلگرام ثبت شد${voiceNote} ✓`;
      setPinnedBackupMsg(msg);
      setBackupStatusMsg(msg);
      showSuccessToast(
        uploadedMediaCount > 0
          ? 'تصاویر جدید + آخرین استودیو ویس در بکاپ تلگرام ثبت شد ✓'
          : 'بکاپ تلگرام همراه با آخرین آرشیو استودیو ویس ثبت شد ✓'
      );
    } catch (err: any) {
      const errMsg = err?.message || 'خطا در ثبت بکاپ در دیتابیس تلگرام.';
      setPinnedBackupError(errMsg);
      setBackupErrorMsg(errMsg);
    } finally {
      setIsPushingTelegramBackup(false);
    }
  };

  const tgEntryByPhone = useMemo(() => {
    const map = new Map<string, VerifiedTelegramUserEntry>();
    for (const entry of verifiedTgUsers) {
      const norm = normalizeDigits(entry.phoneNumber);
      if (norm) map.set(norm, entry);
    }
    return map;
  }, [verifiedTgUsers]);

  // Product currently being edited or created in modal
  const editingProduct = useMemo(() => {
    if (!editingProductId) return null;
    return (
      products.find(p => p.id === editingProductId) || {
        id: editingProductId,
        name: '',
        category: 'vermicompost',
        categoryLabel: 'بیوکود تخصصی',
        tagline: '',
        description: '',
        highlights: [],
        specs: [],
        packagingOptions: [],
        rating: 4.9,
        reviewCount: 1,
        deliveryTimeDays: '۱ الی ۳ روز کاری',
        colorScheme: 'emerald' as const,
        imageUrl: '',
        isDisabled: false,
        baseUnitPriceToman: 24000,
        baseUnitLabel: 'کیلوگرم',
        inStock: true,
        stockQuantity: 100,
        stockUnit: 'کیسه',
        isCustomProduct: true,
      }
    );
  }, [editingProductId, products]);

  // Local state for full product editor modal
  const [editModalTab, setEditModalTab] = useState<'info' | 'packaging' | 'specs'>('info');
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [modalProdName, setModalProdName] = useState('');
  const [modalProdCategory, setModalProdCategory] = useState('vermicompost');
  const [modalProdCategoryLabel, setModalProdCategoryLabel] = useState('بیوکود تخصصی');
  const [modalProdBadge, setModalProdBadge] = useState('');
  const [modalProdDeliveryDays, setModalProdDeliveryDays] = useState('۱ الی ۳ روز کاری');
  const [modalProdTagline, setModalProdTagline] = useState('');
  const [modalProdDescription, setModalProdDescription] = useState('');
  const [modalProdImageUrl, setModalProdImageUrl] = useState('');
  const [modalGalleryImages, setModalGalleryImages] = useState<{ src: string; alt: string; caption?: string }[]>([]);
  const [modalShowLabCertificate, setModalShowLabCertificate] = useState<boolean>(true);
  const [modalCoaStandard, setModalCoaStandard] = useState<string>('');
  const [modalCoaBatchCode, setModalCoaBatchCode] = useState<string>('');
  const [modalProdIsDisabled, setModalProdIsDisabled] = useState(false);
  const [modalProdInStock, setModalProdInStock] = useState(true);
  const [modalProdStockQty, setModalProdStockQty] = useState(0);
  const [modalProdStockUnit, setModalProdStockUnit] = useState('کیسه');
  const [modalBaseUnitPrice, setModalBaseUnitPrice] = useState(0);
  const [modalBaseUnitLabel, setModalBaseUnitLabel] = useState('کیلوگرم');
  const [modalPackaging, setModalPackaging] = useState<PackageOption[]>([]);
  const [modalUnitPricingConfig, setModalUnitPricingConfig] = useState<UnitPricingConfig>(() =>
    createDefaultUnitPricingConfig({ baseUnitPriceToman: 24000, baseUnitLabel: 'کیلوگرم' })
  );
  const [pricingSimQty, setPricingSimQty] = useState<number>(150);
  const [modalSpecs, setModalSpecs] = useState<{ label: string; value: string }[]>([]);
  const [modalHighlights, setModalHighlights] = useState<string[]>([]);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);
  const [showDeletedProducts, setShowDeletedProducts] = useState(false);
  const [aiImagePrompt, setAiImagePrompt] = useState('');
  const [isProcessingAiImage, setIsProcessingAiImage] = useState(false);
  const [aiImageError, setAiImageError] = useState<string | null>(null);

  // Product & Golden Tips Pre-Generated Voice Studio State
  const [modalProdVoiceText, setModalProdVoiceText] = useState('');
  const [isGeneratingProductVoice, setIsGeneratingProductVoice] = useState(false);
  const [isGeneratingProductScript, setIsGeneratingProductScript] = useState(false);
  const [productVoiceMessage, setProductVoiceMessage] = useState<string | null>(null);
  const [productVoiceError, setProductVoiceError] = useState<string | null>(null);
  const [failedProductVoiceSyncClipId, setFailedProductVoiceSyncClipId] = useState<string | null>(null);
  const [readyVoiceClips, setReadyVoiceClips] = useState<Record<string, VoiceClipIndexEntry>>({});
  const globalAudio = useGlobalAudioState();
  const playingVoiceClipId =
    globalAudio.isPlaying && !globalAudio.isExternalSession ? globalAudio.clipId : null;
  const loadedVoiceClipId =
    (globalAudio.isPlaying || globalAudio.isPaused) && !globalAudio.isExternalSession
      ? globalAudio.clipId
      : null;
  const [adminPreparedVoiceUrls, setAdminPreparedVoiceUrls] = useState<Record<string, string>>({});
  const adminVoiceUrlCacheRef = useRef<Map<string, string>>(new Map());
  const [availableGeminiVoices, setAvailableGeminiVoices] = useState<GeminiVoiceOption[]>(DEFAULT_GEMINI_VOICES);
  const [selectedGeminiVoice, setSelectedGeminiVoice] = useState<string>(
    () => getPreferredGeminiVoiceSettings().voiceName || 'Charon'
  );
  const [selectedGeminiVoiceEngine, setSelectedGeminiVoiceEngine] = useState<GeminiVoiceEngine>('gemini-4-live');

  useEffect(() => {
    let active = true;
    void fetchAvailableGeminiVoices().then((res) => {
      if (active && res.voices.length > 0) {
        setAvailableGeminiVoices(res.voices);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Batch Voice Studio & Weather Voice Briefing State in Settings
  const [goldenTips, setGoldenTips] = useState<GoldenTipItem[]>(() => loadGoldenTips());
  const [voiceStudioCategory, setVoiceStudioCategory] = useState<'all' | TipCategory>('all');
  const [isBatchGeneratingVoice, setIsBatchGeneratingVoice] = useState(false);
  const [batchVoiceProgress, setBatchVoiceProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const batchVoiceCancelRef = useRef(false);
  const [voiceStudioStatusMsg, setVoiceStudioStatusMsg] = useState<string | null>(null);
  const [voiceStudioErrorMsg, setVoiceStudioErrorMsg] = useState<string | null>(null);
  const [failedVoiceSyncClipId, setFailedVoiceSyncClipId] = useState<string | null>(null);
  const [isRetryingVoiceSync, setIsRetryingVoiceSync] = useState(false);
  const [isSyncingAllVoices, setIsSyncingAllVoices] = useState(false);
  const [isDeletingVoice, setIsDeletingVoice] = useState(false);
  const [pendingDeleteVoiceRequest, setPendingDeleteVoiceRequest] = useState<{
    title: string;
    description: string;
    clipIds?: string[];
    deleteAll?: boolean;
    kind?: 'product' | 'tip' | 'weather';
    inProductModal?: boolean;
    affectedProductIds?: string[];
  } | null>(null);
  const [weatherVoiceScript, setWeatherVoiceScript] = useState<string>(
    'سلام و وقت بخیر خدمت باغداران و کشاورزان گرامی. گزارش هواشناسی کشاورزی امروز نشان می‌دهد بهترین زمان سمپاشی و محلول‌پاشی، ساعات خنک صبح یا غروب با سرعت باد زیر ۱۰ کیلومتر بر ساعت است. پیش از سمپاشی حتماً دمای محیط و احتمال بارش ۶ ساعت آینده را بررسی کنید.'
  );
  const [isGeneratingWeatherVoice, setIsGeneratingWeatherVoice] = useState<boolean>(false);
  const [selectedProductVoiceIds, setSelectedProductVoiceIds] = useState<string[]>([]);
  const [selectedTipVoiceIds, setSelectedTipVoiceIds] = useState<string[]>([]);
  const [isBatchDownloadingVoice, setIsBatchDownloadingVoice] = useState<boolean>(false);
  const [batchDownloadProgress, setBatchDownloadProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const batchDownloadCancelRef = useRef(false);
  const [savedVoiceDirHandle, setSavedVoiceDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [customDownloadPathInput, setCustomDownloadPathInput] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('safari_admin_voice_save_path_v1');
      return !saved || /صفری/.test(saved) ? 'صوت-کارگاه-رُستار' : saved;
    } catch {
      return 'صوت-کارگاه-رُستار';
    }
  });
  const [organizeByCategoryFolders, setOrganizeByCategoryFolders] = useState<boolean>(true);
  const [pendingDownloadRequest, setPendingDownloadRequest] = useState<{
    title: string;
    inProductModal?: boolean;
    items: {
      clipId: string;
      fileBaseName: string;
      label: string;
      subfolder: string;
    }[];
  } | null>(null);
  const [downloadPathModalNotice, setDownloadPathModalNotice] = useState<string | null>(null);
  const [showAdminLiveWeather, setShowAdminLiveWeather] = useState<boolean>(false);

  const adminWeatherLocation = useMemo(
    () => resolveManagerProvinceCity(settings, currentUser),
    [settings, currentUser]
  );

  useEffect(() => {
    let mounted = true;
    const refreshVoiceIndex = () => {
      fetchReadyVoiceClipIndex().then((idx) => {
        if (mounted) setReadyVoiceClips(idx);
      });
    };
    const voiceUrlCache = adminVoiceUrlCacheRef.current;
    const handleVoiceClipUpdated = () => {
      stopGlobalAudio();
      voiceUrlCache.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      voiceUrlCache.clear();
      setAdminPreparedVoiceUrls({});
      refreshVoiceIndex();
    };
    const initialVoiceTimer = window.setTimeout(refreshVoiceIndex, 600);
    window.addEventListener(VOICE_CLIP_UPDATED_EVENT, handleVoiceClipUpdated);
    listLocalAppBackupsAsync().then((snaps) => {
      if (mounted && snaps.length > 0) setLocalBackups(snaps);
    });
    return () => {
      mounted = false;
      window.clearTimeout(initialVoiceTimer);
      window.removeEventListener(VOICE_CLIP_UPDATED_EVENT, handleVoiceClipUpdated);
      stopGlobalAudio();
      voiceUrlCache.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      voiceUrlCache.clear();
    };
  }, []);

  // Telegram Cloud DB pushes every settings, product, and order update directly to the Telegram Bot snapshot on the server.

  const showSuccessToast = (msg: string) => {
    setSettingsErrorMessage(null);
    setSettingsSavedMessage(msg);
    setTimeout(() => setSettingsSavedMessage(null), 4000);
  };

  const showErrorToast = (msg: string) => {
    setSettingsSavedMessage(null);
    setSettingsErrorMessage(msg);
    setTimeout(() => setSettingsErrorMessage(null), 5000);
  };

  const STANDARD_CATEGORIES = [
    { id: 'vermicompost', label: 'بیوکود تخصصی (ورمیکمپوست)' },
    { id: 'compost', label: 'اصلاح‌کننده فیزیکی خاک (کمپوست)' },
    { id: 'liquid', label: 'کود مایع بیولوژیک' },
    { id: 'mineral', label: 'مکمل معدنی اصلاح خاک' },
    { id: 'substrate', label: 'بستر تخصصی کشت' },
    { id: 'starter', label: 'موجود زنده و استارتر' },
  ];

  // Open edit modal for existing product
  const handleOpenEditProduct = (prod: StoreProduct, initialTab: 'info' | 'packaging' | 'specs' = 'info') => {
    const unitPrice = prod.baseUnitPriceToman && prod.baseUnitPriceToman > 0
      ? prod.baseUnitPriceToman
      : resolveProductBaseUnitPrice(prod);
    const unitLabel = prod.baseUnitLabel || (prod.category === 'liquid' ? 'لیتر' : 'کیلوگرم');

    setIsCreatingProduct(false);
    setEditModalTab(initialTab);
    setEditingProductId(prod.id);
    setModalProdName(prod.name);
    setModalProdCategory(prod.category);
    setModalProdCategoryLabel(prod.categoryLabel);
    setModalProdBadge(prod.badge || '');
    setModalProdDeliveryDays(prod.deliveryTimeDays || '۱ الی ۳ روز کاری');
    setModalProdTagline(prod.tagline);
    setModalProdDescription(prod.description || '');
    setModalProdImageUrl(prod.imageUrl || '');
    setModalGalleryImages(buildEditableGalleryForProduct(prod, getProductImageSrc(prod)));
    setModalShowLabCertificate(prod.showLabCertificate !== false);
    setModalCoaStandard(prod.coaStandard || '');
    setModalCoaBatchCode(prod.coaBatchCode || '');
    setModalProdIsDisabled(Boolean(prod.isDisabled));
    setModalProdInStock(prod.inStock);
    setModalProdStockQty(prod.stockQuantity);
    setModalProdStockUnit(prod.stockUnit || 'کیسه');
    setModalBaseUnitPrice(unitPrice);
    setModalBaseUnitLabel(unitLabel);
    const normalizedUnitCfg = normalizeUnitPricingConfig(prod.unitPricingConfig, unitPrice, unitLabel);
    setModalUnitPricingConfig(normalizedUnitCfg);
    setPricingSimQty(normalizedUnitCfg.minQuantity || 100);
    setModalProdVoiceText(
      prod.voiceIntroText?.trim() || buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName)
    );
    setProductVoiceMessage(null);
    setProductVoiceError(null);
    setFailedProductVoiceSyncClipId(null);
    setAiImagePrompt('');
    setAiImageError(null);
    setModalPackaging(
      JSON.parse(JSON.stringify(prod.packagingOptions)).map((pkg: PackageOption) => {
        const expected = unitPrice > 0 && pkg.nominalWeightKg > 0 ? Math.round(unitPrice * pkg.nominalWeightKg) : 0;
        const orig = pkg.originalPriceToman && pkg.originalPriceToman > pkg.priceToman ? pkg.originalPriceToman : expected;
        const discToman = orig > pkg.priceToman ? orig - pkg.priceToman : (pkg.discountToman || 0);
        const discPct = orig > pkg.priceToman ? Math.round(((orig - pkg.priceToman) / orig) * 1000) / 10 : (pkg.discountPercent || 0);
        return {
          ...pkg,
          originalPriceToman: orig > 0 ? orig : undefined,
          discountToman: discToman,
          discountPercent: discPct,
        };
      })
    );
    setModalSpecs(JSON.parse(JSON.stringify(prod.specs || [])));
    setModalHighlights(JSON.parse(JSON.stringify(prod.highlights || [])));
  };

  // Open modal to create a brand new product in catalog
  const handleOpenCreateProduct = () => {
    const newId = `prod-custom-${Date.now()}`;
    setIsCreatingProduct(true);
    setEditModalTab('info');
    setEditingProductId(newId);
    setModalProdName('');
    setModalProdCategory('vermicompost');
    setModalProdCategoryLabel('بیوکود تخصصی');
    setModalProdBadge('محصول جدید');
    setModalProdDeliveryDays('۱ الی ۳ روز کاری');
    setModalProdTagline('');
    setModalProdDescription('');
    setModalProdImageUrl('');
    setModalGalleryImages([]);
    setModalShowLabCertificate(true);
    setModalCoaStandard('استاندارد ملی ISIRI 13724');
    setModalCoaBatchCode('');
    setModalProdIsDisabled(false);
    setModalProdInStock(true);
    setModalProdStockQty(100);
    setModalProdStockUnit('کیسه');
    setModalBaseUnitPrice(24000);
    setModalBaseUnitLabel('کیلوگرم');
    setModalUnitPricingConfig(createDefaultUnitPricingConfig({ baseUnitPriceToman: 24000, baseUnitLabel: 'کیلوگرم' }));
    setPricingSimQty(100);
    setModalProdVoiceText('');
    setProductVoiceMessage(null);
    setProductVoiceError(null);
    setFailedProductVoiceSyncClipId(null);
    setAiImagePrompt('');
    setAiImageError(null);
    setModalPackaging([
      {
        id: `pkg-${Date.now()}-1`,
        title: 'کیسه ۲۵ کیلوگرمی استاندارد',
        weightOrVolume: '۲۵ کیلوگرم',
        nominalWeightKg: 25,
        priceToman: 600000,
        originalPriceToman: 600000,
        discountToman: 0,
        discountPercent: 0,
        isPopular: true,
      },
    ]);
    setModalSpecs([
      { label: 'ماده آلی کل (OM)', value: '> ۴۵٪' },
      { label: 'میزان اسیدیته (pH)', value: '۷.۰' },
    ]);
    setModalHighlights([`تضمین کیفیت مستقیم از کارگاه ${activeStoreName}`]);
  };

  const moveModalPackage = (idx: number, dir: -1 | 1) => {
    setModalPackaging((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  // Recalculate discount amount & percentage for a package against base unit price
  const syncPackageMetricsFromPrice = (pkg: PackageOption, newPrice: number, unitPrice: number): PackageOption => {
    const expectedRef = unitPrice > 0 && pkg.nominalWeightKg > 0 ? Math.round(unitPrice * pkg.nominalWeightKg) : 0;
    if (expectedRef > 0 && newPrice < expectedRef) {
      const discToman = expectedRef - newPrice;
      const discPct = Math.round((discToman / expectedRef) * 1000) / 10;
      return {
        ...pkg,
        priceToman: newPrice,
        originalPriceToman: expectedRef,
        discountToman: discToman,
        discountPercent: discPct,
      };
    }
    return {
      ...pkg,
      priceToman: newPrice,
      originalPriceToman: expectedRef > 0 ? expectedRef : undefined,
      discountToman: 0,
      discountPercent: 0,
    };
  };

  const syncPackageMetricsFromDiscountPct = (pkg: PackageOption, pct: number, unitPrice: number): PackageOption => {
    const clampedPct = Math.max(0, Math.min(99, pct));
    const expectedRef = unitPrice > 0 && pkg.nominalWeightKg > 0 ? Math.round(unitPrice * pkg.nominalWeightKg) : pkg.priceToman;
    const newPrice = Math.round(expectedRef * (1 - clampedPct / 100));
    const discToman = Math.max(0, expectedRef - newPrice);
    return {
      ...pkg,
      priceToman: newPrice,
      originalPriceToman: expectedRef,
      discountToman: discToman,
      discountPercent: clampedPct,
    };
  };

  const handleRecalcAllPackagesFromUnitPrice = () => {
    if (modalBaseUnitPrice <= 0) return;
    setModalPackaging((prev) =>
      prev.map((pkg) => {
        const pct = pkg.discountPercent || 0;
        if (pkg.nominalWeightKg > 0) {
          const ref = Math.round(modalBaseUnitPrice * pkg.nominalWeightKg);
          const price = Math.round(ref * (1 - pct / 100));
          return {
            ...pkg,
            originalPriceToman: ref,
            priceToman: price,
            discountToman: Math.max(0, ref - price),
            discountPercent: pct,
          };
        }
        return pkg;
      })
    );
  };

  // Listen for Telegram Cloud DB realtime sync & status events
  useEffect(() => {
    const handleDbSync = () => {
      setOrders(loadCustomerOrders());
      setProductOverrides(loadProductOverrides());
      setRegisteredUsers(loadUserAccounts());
      setPendingSyncFlags(getPendingCloudSyncState());
      setLocalBackups(listLocalAppBackups());
      setGoldenTips(loadGoldenTips());
      void fetchVerifiedTelegramUsersFromServer().then((entries) => {
        setVerifiedTgUsers(entries);
      });
      // Never overwrite settings form inputs while manager is editing or saving
      if (!isSettingsDirtyRef.current && !isSavingSettingsRef.current) {
        setSettings(loadStoreSettings());
      }
    };

    const handleSyncStatus = (e: Event) => {
      const detail = (e as CustomEvent<CloudSyncState>).detail;
      if (detail) {
        setSyncState(detail);
      } else {
        setSyncState(getCloudSyncState());
      }
      setPendingSyncFlags(getPendingCloudSyncState());
    };

    window.addEventListener(DB_SYNC_EVENT, handleDbSync);
    window.addEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
    return () => {
      window.removeEventListener(DB_SYNC_EVENT, handleDbSync);
      window.removeEventListener(SYNC_STATUS_EVENT, handleSyncStatus);
      Object.values(stockDebounceTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  // Close top dropdowns, quick search, and notification popover on outside click or Escape
  useEffect(() => {
    if (!activeHeaderDropdown && !isQuickSearchOpen && !isNotifPopoverOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (activeHeaderDropdown && dropdownRibbonRef.current && !dropdownRibbonRef.current.contains(target)) {
        setActiveHeaderDropdown(null);
      }
      if (isQuickSearchOpen && quickSearchRef.current && !quickSearchRef.current.contains(target)) {
        setIsQuickSearchOpen(false);
      }
      if (isNotifPopoverOpen && notifPopoverRef.current && !notifPopoverRef.current.contains(target)) {
        setIsNotifPopoverOpen(false);
      }
    };
    const handleEscKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveHeaderDropdown(null);
        setIsQuickSearchOpen(false);
        setIsNotifPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscKey);
    };
  }, [activeHeaderDropdown, isQuickSearchOpen, isNotifPopoverOpen]);

  // Update a local settings field safely (marks form dirty so remote snapshots don't overwrite)
  const handleSettingChange = <K extends keyof WorkshopStoreSettings>(field: K, value: WorkshopStoreSettings[K]) => {
    isSettingsDirtyRef.current = true;
    setIsSettingsDirty(true);
    setSettings((prev) => {
      if (field === 'storeName' || field === 'workshopName') {
        const syncedVal = String(value ?? '');
        return { ...prev, storeName: syncedVal, workshopName: syncedVal };
      }
      return { ...prev, [field]: value };
    });
  };

  // One-click global Store Name update applied across catalog, weather widget, loyalty gallery, and encyclopedia
  const handleQuickSaveStoreName = async () => {
    const cleanName = resolveStoreName(settings);
    setIsSavingStoreNameQuick(true);
    isSavingSettingsRef.current = true;
    try {
      const res = await saveStoreSettings(
        {
          storeName: cleanName,
          workshopName: cleanName,
          appTagline: (settings.appTagline || '').trim(),
        },
        { syncNow: false }
      );
      setSettings(res.settings);
      setSignatories((prev) => ({
        ...prev,
        workshopName: resolveStoreName(res.settings),
      }));
      isSettingsDirtyRef.current = false;
      setIsSettingsDirty(false);
      setPendingSyncFlags(getPendingCloudSyncState());
      if (res.ok) {
        showSuccessToast(`نام فروشگاه به «${cleanName}» تغییر یافت و در تمام بخش‌ها اعمال شد ✓`);
      } else {
        showErrorToast(res.error || 'خطا در ذخیره نام فروشگاه');
      }
    } finally {
      setIsSavingStoreNameQuick(false);
      isSavingSettingsRef.current = false;
    }
  };

  // Save full product changes (including packaging titles, unit rates, specs, categories) to Telegram Cloud DB
  const handleSaveProductEdit = async () => {
    if (!editingProductId) return;
    if (!modalProdName.trim()) {
      showErrorToast('لطفاً نام محصول را وارد کنید.');
      return;
    }

    const sanitizedPackaging = modalPackaging
      .filter((p) => p.title.trim() || p.weightOrVolume.trim())
      .map((p) => ({
        ...p,
        title: p.title.trim() || p.weightOrVolume.trim(),
        weightOrVolume: p.weightOrVolume.trim() || p.title.trim(),
      }));

    const latestOverrides = loadProductOverrides();
    const cleanSpecs = modalSpecs.filter((s) => s.label.trim() && s.value.trim());
    const cleanHighlights = modalHighlights.filter((h) => h.trim());

    const updatedOverrides = {
      ...latestOverrides,
      [editingProductId]: {
        ...(latestOverrides[editingProductId] || {}),
        name: modalProdName.trim(),
        category: modalProdCategory.trim() || 'vermicompost',
        categoryLabel: modalProdCategoryLabel.trim() || 'محصولات کارگاه',
        badge: modalProdBadge.trim() || undefined,
        deliveryTimeDays: modalProdDeliveryDays.trim() || '۱ الی ۳ روز کاری',
        tagline: modalProdTagline.trim(),
        description: modalProdDescription.trim(),
        imageUrl: modalProdImageUrl.trim(),
        galleryImages: modalGalleryImages.filter((g) => g.src.trim()),
        galleryCustomInitialized: true,
        showLabCertificate: modalShowLabCertificate,
        coaStandard: modalCoaStandard.trim() || undefined,
        coaBatchCode: modalCoaBatchCode.trim() || undefined,
        voiceIntroText: modalProdVoiceText.trim() || undefined,
        isDisabled: modalProdIsDisabled,
        inStock: modalProdInStock,
        stockQuantity: modalProdStockQty,
        stockUnit: modalProdStockUnit.trim() || 'کیسه',
        baseUnitPriceToman: modalBaseUnitPrice,
        baseUnitLabel: modalBaseUnitLabel.trim() || 'کیلوگرم',
        unitPricingConfig: normalizeUnitPricingConfig(
          modalUnitPricingConfig,
          modalBaseUnitPrice,
          modalBaseUnitLabel.trim() || 'کیلوگرم'
        ),
        packagingOptions: sanitizedPackaging,
        specs: cleanSpecs,
        highlights: cleanHighlights,
        isCustomProduct: editingProduct?.isCustomProduct || isCreatingProduct,
        isDeleted: false,
      },
    };
    setProductOverrides(updatedOverrides);
    setStockDrafts((prev) => {
      const next = { ...prev };
      delete next[editingProductId];
      return next;
    });
    setEditingProductId(null);
    setIsCreatingProduct(false);

    const res = await saveProductOverrides(updatedOverrides);
    setProductOverrides(loadProductOverrides());
    setPendingSyncFlags(getPendingCloudSyncState());
    if (res.ok) {
      showSuccessToast(
        isCreatingProduct
          ? 'محصول جدید ذخیره و آماده انتشار شد ✓ برای ارسال به تلگرام دکمه «انتشار تغییرات» را بزنید.'
          : 'تغییرات کامل محصول در فروشگاه ذخیره شد ✓ (برای ارسال نهایی به تلگرام دکمه انتشار را بزنید)'
      );
    } else {
      showErrorToast('خطا در ذخیره تغییرات کالا: ' + (res.error || 'نامشخص'));
    }
  };

  // Delete a product from catalog (soft-mark deleted in overrides — works for ALL products)
  const handleDeleteProduct = async (prodId: string) => {
    const latestOverrides = loadProductOverrides();
    const updatedOverrides = {
      ...latestOverrides,
      [prodId]: {
        ...(latestOverrides[prodId] || {}),
        isDeleted: true,
      },
    };
    setProductOverrides(updatedOverrides);
    setConfirmDeleteProdId(null);
    if (editingProductId === prodId) {
      setEditingProductId(null);
    }
    const res = await saveProductOverrides(updatedOverrides);
    setPendingSyncFlags(getPendingCloudSyncState());
    if (res.ok) {
      showSuccessToast('محصول از کاتالوگ حذف و در لحظه برای مشتریان و ربات تلگرام بروزرسانی شد ✓');
    } else {
      showErrorToast('خطا در حذف محصول: ' + (res.error || 'نامشخص'));
    }
  };

  // Restore a previously deleted product back into the catalog
  const handleRestoreProduct = async (prodId: string) => {
    const latestOverrides = loadProductOverrides();
    const updatedOverrides = {
      ...latestOverrides,
      [prodId]: {
        ...(latestOverrides[prodId] || {}),
        isDeleted: false,
      },
    };
    setProductOverrides(updatedOverrides);
    const res = await saveProductOverrides(updatedOverrides);
    setPendingSyncFlags(getPendingCloudSyncState());
    if (res.ok) {
      showSuccessToast('محصول به کاتالوگ بازگردانده و در لحظه منتشر شد ✓');
    } else {
      showErrorToast('خطا در بازیابی محصول: ' + (res.error || 'نامشخص'));
    }
  };

  // Disable / Enable a product in customer storefront without deleting it
  const handleToggleProductDisabled = async (prodId: string) => {
    const current = products.find((p) => p.id === prodId);
    if (!current) return;
    const nextDisabled = !current.isDisabled;
    const latestOverrides = loadProductOverrides();
    const updatedOverrides = {
      ...latestOverrides,
      [prodId]: {
        ...(latestOverrides[prodId] || {}),
        isDisabled: nextDisabled,
      },
    };
    setProductOverrides(updatedOverrides);
    const res = await saveProductOverrides(updatedOverrides);
    setPendingSyncFlags(getPendingCloudSyncState());
    if (res.ok) {
      showSuccessToast(
        nextDisabled
          ? `کالای «${current.name}» مخفی و در لحظه در کل برنامه و ربات تلگرام اعمال شد ✓`
          : `کالای «${current.name}» فعال و در لحظه در کل برنامه و ربات تلگرام منتشر شد ✓`
      );
    } else {
      showErrorToast('خطا در تغییر وضعیت نمایش کالا: ' + (res.error || 'نامشخص'));
    }
  };

  // Canvas helpers: compress 4:3 product visuals under ~45KB so Firestore catalog_overrides stays lightweight
  const loadHtmlImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('بارگذاری تصویر ناموفق بود.'));
      img.src = src;
    });
  };

  const compressCanvasToProductDataUrl = (canvas: HTMLCanvasElement): string => {
    const qualities = [0.8, 0.68, 0.56];
    for (const q of qualities) {
      const webp = canvas.toDataURL('image/webp', q);
      if (webp.startsWith('data:image/webp') && webp.length <= 62000) {
        return webp;
      }
    }
    const fallbackWebp = canvas.toDataURL('image/webp', 0.48);
    if (fallbackWebp.startsWith('data:image/webp')) {
      return fallbackWebp;
    }
    return canvas.toDataURL('image/jpeg', 0.72);
  };

  const renderCoverCanvas = (
    img: HTMLImageElement,
    width = 400,
    height = 300,
    opts?: {
      brightness?: number;
      contrast?: number;
      saturate?: number;
      warmth?: number;
      accentHex?: string;
      badgeText?: string;
      bottomCaption?: string;
    }
  ): string => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const scale = Math.max(width / img.width, height / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    if (opts && (opts.brightness || opts.contrast || opts.saturate)) {
      ctx.filter = `brightness(${opts.brightness ?? 1}) contrast(${opts.contrast ?? 1}) saturate(${opts.saturate ?? 1})`;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.filter = 'none';

    if (opts?.warmth && opts.warmth !== 0) {
      ctx.fillStyle =
        opts.warmth > 0
          ? `rgba(245, 158, 11, ${Math.min(0.22, opts.warmth * 0.28)})`
          : `rgba(16, 185, 129, ${Math.min(0.2, Math.abs(opts.warmth) * 0.25)})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle studio vignette
    const grad = ctx.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, width * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (opts?.badgeText && opts.badgeText.trim()) {
      const text = opts.badgeText.trim().slice(0, 26);
      ctx.font = 'bold 13px Tahoma, sans-serif';
      const metrics = ctx.measureText(text);
      const pillW = Math.min(width - 28, metrics.width + 24);
      const pillH = 26;
      const rx = width - pillW - 12;
      const ry = 12;

      ctx.fillStyle = opts.accentHex || '#059669';
      ctx.beginPath();
      ctx.roundRect(rx, ry, pillW, pillH, 13);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, rx + pillW / 2, ry + pillH / 2 + 1);
    }

    if (opts?.bottomCaption && opts.bottomCaption.trim()) {
      const cap = opts.bottomCaption.trim().slice(0, 38);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, height - 34, width, 34);
      ctx.font = 'bold 12px Tahoma, sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cap, width / 2, height - 16);
    }

    return compressCanvasToProductDataUrl(canvas);
  };

  // Smart auto-fill product defaults from typed product name
  const handleAutoFillProductFromName = (nameInput?: string) => {
    const rawName = (nameInput ?? modalProdName).trim();
    if (!rawName) return;
    const inferred = inferProductDefaultsFromName(rawName, editingProductId || 'prod-custom');
    setModalProdCategory(inferred.category);
    setModalProdCategoryLabel(inferred.categoryLabel);
    setModalProdTagline(inferred.tagline);
    setModalProdDescription(inferred.description);
    setModalBaseUnitLabel(inferred.baseUnitLabel);
    setModalBaseUnitPrice(inferred.baseUnitPriceToman);
    setModalProdStockUnit(inferred.stockUnit);
    setModalHighlights(inferred.highlights);
    setModalSpecs(inferred.specs);
    setModalPackaging(inferred.packagingOptions);
    setModalCoaStandard(inferred.coaStandard);
    setModalUnitPricingConfig(
      createDefaultUnitPricingConfig({
        baseUnitPriceToman: inferred.baseUnitPriceToman,
        baseUnitLabel: inferred.baseUnitLabel,
      })
    );
    showSuccessToast('مشخصات فنی، بسته‌بندی و استاندارد محصول از روی نام تکمیل هوشمند شد ✓');
  };

  // Handle manager uploading a custom primary photo via unified pipeline (same formula as gallery)
  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAiImageError(null);
    const up = await uploadProductPhotoViaUnifiedPipeline({
      file,
      productId: editingProductId || 'item',
      productName: modalProdName || undefined,
      kind: 'primary',
    });
    if (up.ok && up.url) {
      setModalProdImageUrl(up.url);
      showSuccessToast(
        up.warning ||
          (up.deduplicated
            ? 'تصویر اصلی از آرشیو یکتای تلگرام بازیابی شد (بدون آپلود تکراری) ✓'
            : 'تصویر اصلی با کیفیت بهینه در آرشیو تلگرام ذخیره شد؛ برای اعمال نهایی ذخیره را بزنید ✓')
      );
    } else {
      setAiImageError(up.error || 'آپلود تصویر اصلی با خطا مواجه شد.');
    }
  };

  // Multi-image gallery upload routed through the exact same unified upload formula as primary image
  const handleProductGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;
    setAiImageError(null);
    const added: { src: string; alt: string; caption?: string }[] = [];
    let lastWarn: string | undefined;
    for (const file of Array.from(files)) {
      const up = await uploadProductPhotoViaUnifiedPipeline({
        file,
        productId: editingProductId || 'item',
        productName: modalProdName || undefined,
        kind: 'gallery',
      });
      if (up.ok && up.url) {
        if (up.warning) lastWarn = up.warning;
        added.push({
          src: up.url,
          alt: modalProdName || 'نمای محصول',
          caption: '',
        });
      }
    }
    if (added.length > 0) {
      setModalGalleryImages((prev) => [...prev, ...added]);
      showSuccessToast(
        lastWarn ||
          `${added.length.toLocaleString('fa-IR')} تصویر جدید با همان استاندارد تصویر اصلی به گالری اضافه و در آرشیو تلگرام ثبت شد ✓`
      );
    } else {
      setAiImageError('تصاویر انتخابی قابل پردازش یا آپلود نبودند.');
    }
  };

  // AI Studio Enhance on current product photo (uses free/standard /api/ai/product-visual)
  const handleAiEnhanceProductImage = async () => {
    if (!editingProductId) return;
    setIsProcessingAiImage(true);
    setAiImageError(null);
    try {
      const currentSrc =
        modalProdImageUrl.trim() ||
        getProductImageSrc({
          id: editingProductId,
          category: modalProdCategory,
          imageUrl: '',
        });
      const img = await loadHtmlImage(currentSrc);

      // Extract lightweight base64 snapshot for Gemini analysis
      const prepCanvas = document.createElement('canvas');
      prepCanvas.width = 480;
      prepCanvas.height = 360;
      const pCtx = prepCanvas.getContext('2d');
      let base64 = '';
      if (pCtx) {
        const scale = Math.max(480 / img.width, 360 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        pCtx.drawImage(img, (480 - w) / 2, (360 - h) / 2, w, h);
        base64 = prepCanvas.toDataURL('image/jpeg', 0.8).split(',')[1] || '';
      }

      const resp = await fetch(resolveApiUrl('/api/ai/product-visual'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          mode: 'enhance',
          productName: modalProdName || 'محصول تخصصی کارگاه',
          categoryLabel: modalProdCategoryLabel,
          tagline: modalProdTagline,
          prompt: aiImagePrompt.trim(),
          imageBase64: base64,
          imageMimeType: 'image/jpeg',
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp, 'خطا در ویرایش هوشمند تصویر');
      const data = parsed.data;
      if (!parsed.ok || !data) {
        throw new Error(parsed.errorMessage || data?.error || 'خطا در ویرایش هوشمند تصویر');
      }

      const editedDataUrl = renderCoverCanvas(img, 400, 300, {
        brightness: data.brightness,
        contrast: data.contrast,
        saturate: data.saturate,
        warmth: data.warmth,
        accentHex: data.accentHex,
        badgeText: data.badgeText,
        bottomCaption: data.bottomCaption,
      });

      if (editedDataUrl) {
        setModalProdImageUrl(editedDataUrl);
        showSuccessToast('ویرایش و نورپردازی هوشمند تصویر انجام شد ✓');
      }
    } catch (err) {
      setAiImageError(err instanceof Error ? err.message : 'خطا در ارتباط با هوش مصنوعی');
    } finally {
      setIsProcessingAiImage(false);
    }
  };

  // AI Generate fresh bespoke product packaging visual from prompt & metadata
  const handleAiGenerateProductImage = async () => {
    if (!editingProductId) return;
    setIsProcessingAiImage(true);
    setAiImageError(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/ai/product-visual'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          mode: 'generate_svg',
          productName: modalProdName || `کود ارگانیک ${activeStoreName}`,
          categoryLabel: modalProdCategoryLabel,
          tagline: modalProdTagline,
          prompt: aiImagePrompt.trim(),
        }),
      });
      const parsed = await parseJsonResponseSafe<{ svg?: string; error?: string }>(
        resp,
        'خطا در طراحی تصویر توسط هوش مصنوعی'
      );
      const data = parsed.data;
      if (!parsed.ok || !data?.svg) {
        throw new Error(parsed.errorMessage || data?.error || 'خطا در طراحی تصویر توسط هوش مصنوعی');
      }

      const svgBlob = new Blob([data.svg], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        const img = await loadHtmlImage(blobUrl);
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 400, 300);
          const generatedDataUrl = compressCanvasToProductDataUrl(canvas);
          setModalProdImageUrl(generatedDataUrl);
          showSuccessToast('تصویر جدید محصول با هوش مصنوعی طراحی و آماده ثبت شد ✓');
        }
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch (err) {
      setAiImageError(err instanceof Error ? err.message : 'خطا در طراحی هوش مصنوعی تصویر');
    } finally {
      setIsProcessingAiImage(false);
    }
  };

  // Update order status handler
  const handleUpdateOrderStatus = async (orderNumber: string) => {
    const res = await updateOrderStatus(orderNumber, editStatus, editAdminNotes, editTracking);
    const reloaded = loadCustomerOrders();
    setOrders(reloaded);
    const updated = reloaded.find((o) => o.orderNumber === orderNumber);
    if (updated) setSelectedOrder(updated);
    if (res.ok) {
      showSuccessToast(`وضعیت سفارش ${orderNumber} با موفقیت در پایگاه داده ابری ثبت و به‌روزرسانی شد ✓`);
    } else {
      showErrorToast('خطا در ثبت وضعیت سفارش: ' + (res.error || 'نامشخص'));
    }
  };

  // Invoice Editor helpers (Edit Items, Prices, Shipping & Admin Discount)
  const computeRecalculatedInvoice = (baseDraft: CustomerOrder): CustomerOrder => {
    const cleanItems = (baseDraft.items || []).map((it) => {
      const qty = Math.max(0.1, Number(it.quantity) || 1);
      const unitP = Math.max(0, Math.round(Number(it.unitPrice) || 0));
      return {
        ...it,
        quantity: qty,
        unitPrice: unitP,
        totalPrice: Math.round(qty * unitP),
      };
    });
    const subtotalToman = cleanItems.reduce((sum, it) => sum + it.totalPrice, 0);
    const totalWeightKg =
      Math.round(
        cleanItems.reduce((sum, it) => sum + (it.selectedPackage?.nominalWeightKg || 0) * it.quantity, 0) * 100
      ) / 100;
    const adminDiscountToman = Math.max(0, Math.min(subtotalToman, Math.round(Number(baseDraft.adminDiscountToman || 0))));
    const shippingEstimateToman = Math.max(0, Math.round(Number(baseDraft.shippingEstimateToman || 0)));
    const adminDiscountPercent =
      subtotalToman > 0 && adminDiscountToman > 0
        ? Math.round((adminDiscountToman / subtotalToman) * 1000) / 10
        : 0;
    const finalPayableToman = Math.max(0, subtotalToman - adminDiscountToman + shippingEstimateToman);
    return {
      ...baseDraft,
      items: cleanItems,
      totalWeightKg,
      subtotalToman,
      adminDiscountToman,
      adminDiscountPercent,
      shippingEstimateToman,
      finalPayableToman,
    };
  };

  const handleOpenInvoiceEditor = (order: CustomerOrder) => {
    const cloned: CustomerOrder = JSON.parse(JSON.stringify(order));
    const firstProd = products.find((p) => !p.isDisabled) || products[0];
    setInvoiceDraft(computeRecalculatedInvoice(cloned));
    setInvoiceAddProductId(firstProd?.id || '');
    setInvoiceAddPackageId(firstProd?.packagingOptions?.[0]?.id || '');
    setInvoiceAddQty(1);
    setIsEditingOrderInvoice(true);
  };

  const handleRecalcDraftShippingByWeightDistance = () => {
    if (!invoiceDraft) return;
    const rec = computeRecalculatedInvoice(invoiceDraft);
    const smart = evaluateSmartShipping({
      items: rec.items,
      totalWeightKg: rec.totalWeightKg,
      subtotalToman: Math.max(0, rec.subtotalToman - (rec.adminDiscountToman || 0)),
      selectedMethod: rec.deliveryMethod,
      destinationProvince: rec.province,
      destinationCity: rec.city,
      settings,
    });
    setInvoiceDraft(
      computeRecalculatedInvoice({
        ...rec,
        shippingEstimateToman: smart.shippingEstimate,
        distanceKm: smart.distanceKm,
        originCityLabel: smart.distanceOriginLabel,
      })
    );
  };

  const handleSaveInvoiceEdit = async () => {
    if (!invoiceDraft) return;
    setIsSavingInvoiceEdit(true);
    try {
      const origin = resolveManagerProvinceCity(settings);
      const autoDist = calculateIranRoadDistanceKm(origin, {
        province: invoiceDraft.province,
        city: invoiceDraft.city,
      });
      const finalOrder = computeRecalculatedInvoice({
        ...invoiceDraft,
        status: editStatus,
        trackingNumber: editTracking,
        adminNotes: editAdminNotes,
        distanceKm: invoiceDraft.distanceKm ?? autoDist.distanceKm,
        originCityLabel: invoiceDraft.originCityLabel || autoDist.originLabel,
      });
      const res = await updateCustomerOrderFull(finalOrder);
      const reloaded = loadCustomerOrders();
      setOrders(reloaded);
      const updated = reloaded.find((o) => o.orderNumber === finalOrder.orderNumber) || finalOrder;
      setSelectedOrder(updated);
      if (invoiceToPrint?.orderNumber === updated.orderNumber) {
        setInvoiceToPrint(updated);
      }
      setIsEditingOrderInvoice(false);
      setInvoiceDraft(null);
      if (res.ok) {
        showSuccessToast(`فاکتور سفارش ${updated.orderNumber} ویرایش و در دیتابیس ذخیره شد ✓`);
      } else {
        showErrorToast('فاکتور به‌صورت محلی ذخیره شد؛ خطا در همگام‌سازی ابری: ' + (res.error || 'نامشخص'));
      }
    } finally {
      setIsSavingInvoiceEdit(false);
    }
  };

  // Delete order permanently from Cloud Database
  const handleDeleteOrder = async (orderNumber: string) => {
    setIsDeletingOrder(true);
    try {
      const res = await deleteCustomerOrder(orderNumber);
      const reloaded = loadCustomerOrders();
      setOrders(reloaded);
      setConfirmDeleteOrderNumber(null);
      if (selectedOrder?.orderNumber === orderNumber) {
        setSelectedOrder(null);
      }
      if (invoiceToPrint?.orderNumber === orderNumber) {
        setInvoiceToPrint(null);
      }
      if (res.ok) {
        showSuccessToast(`سفارش ${orderNumber} با موفقیت از پایگاه داده حذف گردید ✓`);
      } else {
        showErrorToast('خطا در حذف سفارش: ' + (res.error || 'نامشخص'));
      }
    } finally {
      setIsDeletingOrder(false);
    }
  };

  // Quick toggle stock
  const handleToggleStock = async (prodId: string) => {
    const current = products.find((p) => p.id === prodId);
    if (!current) return;
    const latestOverrides = loadProductOverrides();
    const updatedOverrides = {
      ...latestOverrides,
      [prodId]: {
        ...(latestOverrides[prodId] || {}),
        inStock: !current.inStock,
      },
    };
    setProductOverrides(updatedOverrides);
    const res = await saveProductOverrides(updatedOverrides);
    setPendingSyncFlags(getPendingCloudSyncState());
    if (res.ok) {
      showSuccessToast(`وضعیت موجودی «${current.name}» ذخیره و همگام شد ✓`);
    } else {
      showErrorToast('خطا در تغییر وضعیت موجودی: ' + (res.error || 'نامشخص'));
    }
  };

  // Quick update stock quantity (draft-protected + realtime sync to Telegram Cloud DB)
  const commitStockQuantity = async (prodId: string, qty: number) => {
    const cleanQty = Math.max(0, qty);
    const latestOverrides = loadProductOverrides();
    const updatedOverrides = {
      ...latestOverrides,
      [prodId]: {
        ...(latestOverrides[prodId] || {}),
        stockQuantity: cleanQty,
        inStock: cleanQty > 0,
      },
    };
    setProductOverrides(updatedOverrides);
    const res = await saveProductOverrides(updatedOverrides);
    setPendingSyncFlags(getPendingCloudSyncState());
    setStockDrafts((prev) => {
      const next = { ...prev };
      delete next[prodId];
      return next;
    });
    if (res.ok) {
      showSuccessToast('موجودی انبار ذخیره شد و به‌صورت زنده در کل برنامه منتشر گردید ✓');
    } else {
      showErrorToast('خطا در ذخیره موجودی انبار: ' + (res.error || 'نامشخص'));
    }
  };

  const handleUpdateStockQuantity = (prodId: string, qty: number) => {
    const cleanQty = Math.max(0, qty);
    setStockDrafts((prev) => ({ ...prev, [prodId]: cleanQty }));

    // Immediately update overrides in UI list
    setProductOverrides((prev) => ({
      ...prev,
      [prodId]: {
        ...(prev[prodId] || {}),
        stockQuantity: cleanQty,
        inStock: cleanQty > 0,
      },
    }));

    if (stockDebounceTimersRef.current[prodId]) {
      clearTimeout(stockDebounceTimersRef.current[prodId]);
    }
    stockDebounceTimersRef.current[prodId] = setTimeout(() => {
      commitStockQuantity(prodId, cleanQty);
    }, 350);
  };

  // Handle app logo file upload -> resize/compress cleanly at 512x512 for crisp PWA icons & branding
  const resizeBrandingImageFile = (file: File, onDone: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, size, size);
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 220000) {
          dataUrl = canvas.toDataURL('image/webp', 0.88);
        }
        onDone(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    resizeBrandingImageFile(file, (dataUrl) => {
      handleSettingChange('appLogoDataUrl', dataUrl);
      showSuccessToast('لوگو بارگذاری شد! برای انتشار در کل برنامه و مهر فاکتور «ذخیره تنظیمات» را بزنید.');
    });
    e.target.value = '';
  };

  const handlePwaIconFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    resizeBrandingImageFile(file, (dataUrl) => {
      handleSettingChange('pwaAppIconDataUrl', dataUrl);
      showSuccessToast('آیکون اختصاصی نسخه نصب‌شده بارگذاری شد! برای اعمال دکمه «ذخیره تنظیمات» را بزنید.');
    });
    e.target.value = '';
  };

  const handleCustomSealImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    resizeBrandingImageFile(file, (dataUrl) => {
      isSettingsDirtyRef.current = true;
      setIsSettingsDirty(true);
      setSettings((prev) => ({
        ...prev,
        invoiceSealImageDataUrl: dataUrl,
        invoiceSealMode: 'custom_image',
        enableInvoiceSeal: true,
        useLogoAsInvoiceSeal: false,
      }));
      showSuccessToast('تصویر مهر اختصاصی بارگذاری شد! برای ثبت در سیستم «ذخیره تنظیمات» را بزنید.');
    });
    e.target.value = '';
  };

  const handleTrustBadgeImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    resizeBrandingImageFile(file, (dataUrl) => {
      isSettingsDirtyRef.current = true;
      setIsSettingsDirty(true);
      setSettings((prev) => ({
        ...prev,
        trustBadgeImageDataUrl: dataUrl,
        trustBadgeMode: 'custom_image',
      }));
      showSuccessToast('تصویر نشان اعتبار فروشگاه بارگذاری شد! برای ثبت «ذخیره تنظیمات» را بزنید.');
    });
    e.target.value = '';
  };

  const stopAdminVoicePreview = () => {
    stopGlobalAudio();
  };

  const playAdminVoiceClip = async (clipId: string) => {
    let url = adminVoiceUrlCacheRef.current.get(clipId) || adminPreparedVoiceUrls[clipId];
    if (!url) {
      const clip = await resolvePreGeneratedVoiceClip(clipId);
      if (!clip) {
        setProductVoiceError('فایل صوتی آماده یافت نشد. ابتدا دکمه «تولید و ذخیره صدا» را بزنید.');
        return;
      }
      url = base64AudioToBlobUrl(clip.audioBase64, clip.mimeType || 'audio/mpeg');
      adminVoiceUrlCacheRef.current.set(clipId, url);
      setAdminPreparedVoiceUrls((prev) => ({ ...prev, [clipId]: url! }));
    }
    await toggleGlobalAudioClip({
      clipId,
      url,
      title: readyVoiceClips[clipId]?.targetId || 'پیش‌نمایش صوتی',
      kind: readyVoiceClips[clipId]?.kind || 'other',
    });
  };

  const openVoiceDownloadPrompt = (
    items: { clipId: string; fileBaseName: string; label: string; subfolder: string }[],
    title: string,
    inProductModal = false
  ) => {
    setDownloadPathModalNotice(null);
    if (inProductModal) {
      setProductVoiceError(null);
      setProductVoiceMessage(null);
    } else {
      setVoiceStudioErrorMsg(null);
      setVoiceStudioStatusMsg(null);
    }
    if (items.length === 0) {
      const msg = 'هنوز فایل صوتی تولید یا آپلودشده‌ای برای دانلود انتخاب نشده است.';
      if (inProductModal) setProductVoiceError(msg);
      else setVoiceStudioErrorMsg(msg);
      return;
    }
    setPendingDownloadRequest({
      title,
      inProductModal,
      items,
    });
  };

  const executePendingVoiceDownloads = async (
    method: 'directory_handle' | 'pick_directory' | 'browser_downloads'
  ) => {
    if (!pendingDownloadRequest) return;
    const req = pendingDownloadRequest;
    setDownloadPathModalNotice(null);

    try {
      localStorage.setItem('safari_admin_voice_save_path_v1', customDownloadPathInput.trim() || 'صوت-کارگاه-رُستار');
    } catch {
      // ignore
    }

    let dirHandle: FileSystemDirectoryHandle | null =
      method === 'directory_handle' ? savedVoiceDirHandle : null;

    if (method === 'pick_directory') {
      if (!supportsDirectoryPicker() || isRunningInIframe()) {
        setDownloadPathModalNotice(
          'در این محیط پیش‌نمایش یا مرورگر، انتخابگر مستقیم پوشه در دسترس نیست. لطفاً از گزینه «دانلود مستقیم در پوشه پیش‌فرض مرورگر» استفاده کنید.'
        );
        return;
      }
      try {
        const pickerFn = (
          window as unknown as {
            showDirectoryPicker: (opts?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
          }
        ).showDirectoryPicker;
        dirHandle = await pickerFn({ id: 'safari-voice-downloads', mode: 'readwrite' });
        setSavedVoiceDirHandle(dirHandle);
      } catch (err: unknown) {
        const errName = err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name) : '';
        if (errName === 'AbortError') {
          return;
        }
        setDownloadPathModalNotice(
          'در این محیط پیش‌نمایش یا مرورگر، دسترسی مستقیم به انتخابگر پوشه محدود شده است. برای ذخیره بدون خطا، گزینه «دانلود در پوشه پیش‌فرض مرورگر» را بزنید.'
        );
        return;
      }
    }

    setPendingDownloadRequest(null);
    batchDownloadCancelRef.current = false;
    setIsBatchDownloadingVoice(true);

    let savedCount = 0;
    let missingCount = 0;
    const customLabel = (customDownloadPathInput || '').trim();

    try {
      for (let i = 0; i < req.items.length; i++) {
        if (batchDownloadCancelRef.current) break;
        const item = req.items[i];

        if (req.items.length > 1) {
          setBatchDownloadProgress({
            current: i + 1,
            total: req.items.length,
            label: item.label,
          });
        }

        const clip = await resolvePreGeneratedVoiceClip(
          item.clipId,
          readyVoiceClips[item.clipId]?.updatedAt
        );
        if (!clip) {
          missingCount += 1;
          continue;
        }

        if (dirHandle) {
          const subfolders: string[] = [];
          if (organizeByCategoryFolders && item.subfolder) {
            subfolders.push(item.subfolder);
          }
          try {
            await writeVoiceClipToDirectoryHandle(dirHandle, clip, item.fileBaseName, subfolders);
          } catch {
            const fallbackPrefix =
              organizeByCategoryFolders && customLabel
                ? `${customLabel}-${item.subfolder}`
                : organizeByCategoryFolders
                ? item.subfolder
                : customLabel || undefined;
            downloadVoiceClipAudio(clip, item.fileBaseName, fallbackPrefix);
          }
          savedCount += 1;
        } else {
          const prefix =
            organizeByCategoryFolders && customLabel
              ? `${customLabel}-${item.subfolder}`
              : organizeByCategoryFolders
              ? item.subfolder
              : customLabel || undefined;
          downloadVoiceClipAudio(clip, item.fileBaseName, prefix);
          savedCount += 1;
          if (i < req.items.length - 1 && !batchDownloadCancelRef.current) {
            await new Promise((r) => setTimeout(r, 420));
          }
        }
      }

      const locationLabel = dirHandle
        ? `پوشه «${dirHandle.name}»`
        : customLabel
        ? `مسیر/برچسب «${customLabel}» در پوشه Downloads`
        : 'پوشه پیش‌فرض Downloads مرورگر';

      if (savedCount > 0) {
        recordVoiceArchiveDownloadMeta({
          clipCount: savedCount,
          locationLabel,
        });
      }

      const statusText = batchDownloadCancelRef.current
        ? `عملیات پس از ذخیره ${savedCount} فایل در ${locationLabel} متوقف شد.`
        : savedCount === 0
        ? 'هیچ فایل صوتی آماده‌ای برای دانلود یافت نشد.'
        : savedCount === 1
        ? `فایل صوتی «${req.items[0].fileBaseName}» با موفقیت در ${locationLabel} ذخیره شد ✓`
        : `تعداد ${savedCount} فایل صوتی با نام فارسی با موفقیت در ${locationLabel} ذخیره شد ✓${
            missingCount > 0 ? ` (${missingCount} مورد هنوز تولید نشده بود)` : ''
          }`;

      if (savedCount === 0) {
        if (req.inProductModal) setProductVoiceError(statusText);
        else setVoiceStudioErrorMsg(statusText);
      } else {
        if (req.inProductModal) setProductVoiceMessage(statusText);
        else setVoiceStudioStatusMsg(statusText);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'خطا در ذخیره‌سازی فایل‌های صوتی.';
      if (req.inProductModal) setProductVoiceError(errMsg);
      else setVoiceStudioErrorMsg(errMsg);
    } finally {
      setIsBatchDownloadingVoice(false);
      setBatchDownloadProgress(null);
    }
  };

  const handleDownloadVoiceClip = async (
    clipId: string,
    fileBaseName: string,
    inProductModal = false,
    subfolder = 'فایل-صوتی'
  ) => {
    const clip = await resolvePreGeneratedVoiceClip(clipId);
    if (!clip) {
      const msg = 'هنوز فایل صوتی برای دانلود تولید یا آپلود نشده است.';
      if (inProductModal) setProductVoiceError(msg);
      else setVoiceStudioErrorMsg(msg);
      return;
    }
    openVoiceDownloadPrompt(
      [
        {
          clipId,
          fileBaseName,
          label: fileBaseName,
          subfolder,
        },
      ],
      `ذخیره فایل صوتی: ${fileBaseName}`,
      inProductModal
    );
  };

  const readyProductVoices = useMemo(
    () => products.filter((p) => Boolean(readyVoiceClips[buildProductVoiceClipId(p.id)])),
    [products, readyVoiceClips]
  );

  const readySelectedProductVoiceCount = useMemo(
    () => readyProductVoices.filter((p) => selectedProductVoiceIds.includes(p.id)).length,
    [readyProductVoices, selectedProductVoiceIds]
  );

  const toggleProductVoiceSelection = (productId: string) => {
    setSelectedProductVoiceIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleToggleSelectAllProductVoices = () => {
    if (readyProductVoices.length === 0) return;
    if (readySelectedProductVoiceCount === readyProductVoices.length) {
      setSelectedProductVoiceIds([]);
    } else {
      setSelectedProductVoiceIds(readyProductVoices.map((p) => p.id));
    }
  };

  const handleBatchDownloadProductVoices = (mode: 'selected' | 'all') => {
    const targets =
      mode === 'all'
        ? readyProductVoices
        : readyProductVoices.filter((p) => selectedProductVoiceIds.includes(p.id));

    if (targets.length === 0) {
      setVoiceStudioErrorMsg(
        mode === 'all'
          ? 'هنوز هیچ فایل صوتی برای محصولات تولید یا آپلود نشده است.'
          : 'لطفاً ابتدا حداقل یک محصول دارای فایل صوتی را با تیک انتخاب کنید.'
      );
      return;
    }

    openVoiceDownloadPrompt(
      targets.map((prod) => ({
        clipId: buildProductVoiceClipId(prod.id),
        fileBaseName: buildPersianVoiceDownloadName('product', prod.name),
        label: prod.name,
        subfolder: 'معرفی-محصولات',
      })),
      mode === 'all'
        ? `دانلود کلی همه فایل‌های صوتی محصولات (${targets.length} فایل)`
        : `دانلود فایل‌های صوتی انتخاب‌شده محصولات (${targets.length} فایل)`
    );
  };

  const visibleTipsInVoiceStudio = useMemo(
    () =>
      goldenTips.filter(
        (t) => voiceStudioCategory === 'all' || t.category === voiceStudioCategory
      ),
    [goldenTips, voiceStudioCategory]
  );

  const readyVisibleTipVoices = useMemo(
    () =>
      visibleTipsInVoiceStudio.filter((t) =>
        Boolean(readyVoiceClips[buildTipVoiceClipId(t.id)])
      ),
    [visibleTipsInVoiceStudio, readyVoiceClips]
  );

  const allReadyTipVoices = useMemo(
    () =>
      goldenTips.filter((t) =>
        Boolean(readyVoiceClips[buildTipVoiceClipId(t.id)])
      ),
    [goldenTips, readyVoiceClips]
  );

  const readySelectedTipVoiceCount = useMemo(
    () => readyVisibleTipVoices.filter((t) => selectedTipVoiceIds.includes(t.id)).length,
    [readyVisibleTipVoices, selectedTipVoiceIds]
  );

  const toggleTipVoiceSelection = (tipId: string) => {
    setSelectedTipVoiceIds((prev) =>
      prev.includes(tipId) ? prev.filter((id) => id !== tipId) : [...prev, tipId]
    );
  };

  const handleToggleSelectAllTipVoices = () => {
    if (readyVisibleTipVoices.length === 0) return;
    const allVisibleSelected = readyVisibleTipVoices.every((t) =>
      selectedTipVoiceIds.includes(t.id)
    );
    if (allVisibleSelected) {
      const visibleIds = new Set(readyVisibleTipVoices.map((t) => t.id));
      setSelectedTipVoiceIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      setSelectedTipVoiceIds((prev) =>
        Array.from(new Set([...prev, ...readyVisibleTipVoices.map((t) => t.id)]))
      );
    }
  };

  const handleBatchDownloadTipVoices = (mode: 'selected' | 'all') => {
    const targets =
      mode === 'all'
        ? readyVisibleTipVoices
        : readyVisibleTipVoices.filter((t) => selectedTipVoiceIds.includes(t.id));

    if (targets.length === 0) {
      setVoiceStudioErrorMsg(
        mode === 'all'
          ? 'هنوز هیچ فایل صوتی برای نکات طلایی این دسته تولید یا آپلود نشده است.'
          : 'لطفاً ابتدا حداقل یک نکته طلایی دارای فایل صوتی را با تیک انتخاب کنید.'
      );
      return;
    }

    openVoiceDownloadPrompt(
      targets.map((tip) => ({
        clipId: buildTipVoiceClipId(tip.id),
        fileBaseName: buildPersianVoiceDownloadName('tip', tip.title),
        label: tip.title,
        subfolder: 'نکات-طلایی',
      })),
      mode === 'all'
        ? `دانلود کلی همه فایل‌های صوتی نکات طلایی (${targets.length} فایل)`
        : `دانلود فایل‌های صوتی انتخاب‌شده نکات طلایی (${targets.length} فایل)`
    );
  };

  const handleBatchDownloadAllVoiceArchive = () => {
    const items: { clipId: string; fileBaseName: string; label: string; subfolder: string }[] = [
      ...readyProductVoices.map((prod) => ({
        clipId: buildProductVoiceClipId(prod.id),
        fileBaseName: buildPersianVoiceDownloadName('product', prod.name),
        label: prod.name,
        subfolder: 'معرفی-محصولات',
      })),
      ...allReadyTipVoices.map((tip) => ({
        clipId: buildTipVoiceClipId(tip.id),
        fileBaseName: buildPersianVoiceDownloadName('tip', tip.title),
        label: tip.title,
        subfolder: 'نکات-طلایی',
      })),
    ];

    const weatherCid = buildWeatherVoiceClipId('general');
    if (readyVoiceClips[weatherCid]) {
      items.push({
        clipId: weatherCid,
        fileBaseName: buildPersianVoiceDownloadName('weather', 'گزارش-هواشناسی-کشاورزی'),
        label: 'گزارش هواشناسی کشاورزی',
        subfolder: 'هواشناسی',
      });
    }

    if (items.length === 0) {
      setVoiceStudioErrorMsg('هنوز هیچ فایل صوتی تولید یا آپلودشده‌ای برای دانلود کلی موجود نیست.');
      return;
    }

    openVoiceDownloadPrompt(
      items,
      `دانلود یکجای کل آرشیو صوتی کارگاه (${items.length} فایل: محصولات، نکات طلایی و هواشناسی)`
    );
  };

  const requestDeleteVoiceClips = (req: {
    title: string;
    description: string;
    clipIds?: string[];
    deleteAll?: boolean;
    kind?: 'product' | 'tip' | 'weather';
    inProductModal?: boolean;
    affectedProductIds?: string[];
  }) => {
    if (isDeletingVoice || isBatchGeneratingVoice) return;
    if (req.inProductModal) {
      setProductVoiceError(null);
      setProductVoiceMessage(null);
    } else {
      setVoiceStudioErrorMsg(null);
      setVoiceStudioStatusMsg(null);
    }
    setPendingDeleteVoiceRequest(req);
  };

  const executePendingVoiceDelete = async () => {
    if (!pendingDeleteVoiceRequest || isDeletingVoice) return;
    const req = pendingDeleteVoiceRequest;
    setIsDeletingVoice(true);
    try {
      const res = await deleteVoiceClipsFromStudio({
        clipIds: req.clipIds,
        deleteAll: req.deleteAll,
        kind: req.kind,
      });

      if (!res.ok) {
        const errMsg = res.error || 'حذف فایل صوتی ناموفق بود.';
        if (req.inProductModal) setProductVoiceError(errMsg);
        else setVoiceStudioErrorMsg(errMsg);
        return;
      }

      const deletedSet = new Set(res.deletedClipIds || []);
      for (const cid of deletedSet) {
        const cachedUrl = adminVoiceUrlCacheRef.current.get(cid);
        if (cachedUrl) {
          try {
            URL.revokeObjectURL(cachedUrl);
          } catch {
            // ignore
          }
          adminVoiceUrlCacheRef.current.delete(cid);
        }
      }
      setAdminPreparedVoiceUrls((prev) => {
        const next = { ...prev };
        for (const cid of deletedSet) {
          delete next[cid];
        }
        return next;
      });

      if (
        (req.deleteAll && (!req.kind || req.kind === 'product')) ||
        (req.affectedProductIds && req.affectedProductIds.length > 0)
      ) {
        const latestOverrides = loadProductOverrides();
        const nextOverrides = { ...latestOverrides };
        const targetPids =
          req.deleteAll && (!req.kind || req.kind === 'product')
            ? Object.keys(nextOverrides)
            : req.affectedProductIds || [];
        let changedOverrides = false;
        for (const pid of targetPids) {
          if (nextOverrides[pid] && 'voiceUpdatedAt' in nextOverrides[pid]) {
            const copy = { ...nextOverrides[pid] };
            delete copy.voiceUpdatedAt;
            nextOverrides[pid] = copy;
            changedOverrides = true;
          }
        }
        if (changedOverrides) {
          setProductOverrides(nextOverrides);
          saveProductOverridesLocalOnly(nextOverrides);
        }
      }

      setSelectedProductVoiceIds((prev) =>
        prev.filter((pid) => !deletedSet.has(buildProductVoiceClipId(pid)))
      );
      setSelectedTipVoiceIds((prev) =>
        prev.filter((tid) => !deletedSet.has(buildTipVoiceClipId(tid)))
      );

      if (failedVoiceSyncClipId && deletedSet.has(failedVoiceSyncClipId)) {
        setFailedVoiceSyncClipId(null);
      }
      if (failedProductVoiceSyncClipId && deletedSet.has(failedProductVoiceSyncClipId)) {
        setFailedProductVoiceSyncClipId(null);
      }

      const freshIdx = await fetchReadyVoiceClipIndex(false);
      setReadyVoiceClips(freshIdx);

      const countLabel = (res.deletedCount || deletedSet.size).toLocaleString('fa-IR');
      const okMsg =
        req.deleteAll && !req.kind
          ? `تمامی فایل‌های صوتی استودیو (${countLabel} فایل) به‌صورت کامل حذف و پاک‌سازی شدند ✓`
          : res.deletedCount === 1
          ? `${req.title} با موفقیت انجام شد ✓`
          : `تعداد ${countLabel} فایل صوتی انتخاب‌شده با موفقیت حذف شدند ✓`;

      if (req.inProductModal) {
        setProductVoiceMessage(okMsg);
      } else {
        setVoiceStudioStatusMsg(okMsg);
      }
    } finally {
      setIsDeletingVoice(false);
      setPendingDeleteVoiceRequest(null);
    }
  };

  const handleRetryFailedVoiceSync = async (clipId: string, inProductModal = false) => {
    setIsRetryingVoiceSync(true);
    try {
      const res = await retrySyncVoiceClipToTelegram(clipId);
      if (res.telegramSynced) {
        if (inProductModal) {
          setFailedProductVoiceSyncClipId(null);
          setProductVoiceError(null);
          setProductVoiceMessage('ارسال فایل صوتی به دیتابیس تلگرام با موفقیت انجام شد ✓');
        } else {
          setFailedVoiceSyncClipId(null);
          setVoiceStudioErrorMsg(null);
          setVoiceStudioStatusMsg('فایل صوتی با موفقیت در دیتابیس تلگرام ثبت و همگام شد ✓');
        }
        const updatedIdx = await fetchReadyVoiceClipIndex(true);
        setReadyVoiceClips(updatedIdx);
      } else {
        const errTxt = res.error || 'ارسال مجدد به تلگرام ناموفق بود.';
        if (inProductModal) {
          setProductVoiceError(errTxt);
        } else {
          setVoiceStudioErrorMsg(errTxt);
        }
      }
    } finally {
      setIsRetryingVoiceSync(false);
    }
  };

  const handleSyncAllPendingVoicesToTelegram = async () => {
    if (isSyncingAllVoices || isRetryingVoiceSync) return;
    setIsSyncingAllVoices(true);
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);
    try {
      const res = await syncAllPendingVoicesWithTelegram();
      const updatedIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(updatedIdx);
      const totalSynced = res.serverSyncedCount + res.browserUploadedCount;
      if (res.ok) {
        setFailedVoiceSyncClipId(null);
        setVoiceStudioStatusMsg(
          totalSynced > 0
            ? `${totalSynced.toLocaleString('fa-IR')} فایل صوتی همگام‌نشده با موفقیت به تلگرام ارسال و ثبت شد ✓`
            : 'تمام فایل‌های صوتی استودیو هم‌اکنون در دیتابیس تلگرام همگام هستند ✓'
        );
      } else {
        const errHint = res.errors.slice(0, 2).join(' | ');
        if (totalSynced > 0) {
          setVoiceStudioStatusMsg(
            `${totalSynced.toLocaleString('fa-IR')} فایل صوتی به تلگرام ارسال شد؛ ${res.remainingPendingCount.toLocaleString('fa-IR')} مورد باقی مانده است.`
          );
        }
        setVoiceStudioErrorMsg(
          errHint ||
            `${res.remainingPendingCount.toLocaleString('fa-IR')} فایل صوتی هنوز در تلگرام همگام نشده است. لطفاً چند لحظه بعد دوباره تلاش کنید.`
        );
      }
    } catch (err: any) {
      setVoiceStudioErrorMsg(err?.message || 'خطا در همگام‌سازی گروهی فایل‌های صوتی با تلگرام');
    } finally {
      setIsSyncingAllVoices(false);
    }
  };

  const handleUploadCustomVoiceClip = (params: {
    file: File;
    clipId: string;
    kind: 'product' | 'tip' | 'weather';
    targetId: string;
    scriptText: string;
    label: string;
  }) => {
    const { file, clipId, kind, targetId, scriptText, label } = params;
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);
    setFailedVoiceSyncClipId(null);

    if (file.size > 2 * 1024 * 1024) {
      setVoiceStudioErrorMsg(`حجم فایل «${file.name}» بیش از ۲ مگابایت است. لطفاً فایل صوتی فشرده‌تر انتخاب کنید.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = String(reader.result || '');
        const commaIdx = resultStr.indexOf(',');
        const rawBase64 = commaIdx >= 0 ? resultStr.slice(commaIdx + 1) : resultStr;
        const mime = inferAudioMimeFromFile(file);
        const clip = await saveUploadedVoiceClip({
          clipId,
          kind,
          targetId,
          scriptText,
          audioBase64: rawBase64,
          mimeType: mime,
          productMeta: kind === 'product' ? { voiceIntroText: scriptText } : undefined,
        });

        if (kind === 'product') {
          const latestOverrides = loadProductOverrides();
          const updatedOverrides = {
            ...latestOverrides,
            [targetId]: {
              ...(latestOverrides[targetId] || {}),
              voiceIntroText: scriptText,
              voiceUpdatedAt: clip.updatedAt,
            },
          };
          setProductOverrides(updatedOverrides);
          saveProductOverridesLocalOnly(updatedOverrides);
        }

        const updatedIdx = await fetchReadyVoiceClipIndex(true);
        setReadyVoiceClips(updatedIdx);
        if (clip.telegramSynced) {
          setVoiceStudioStatusMsg(`فایل صوتی «${label}» با موفقیت در مرورگر و دیتابیس تلگرام ذخیره شد ✓`);
        } else {
          setFailedVoiceSyncClipId(clip.id);
          setVoiceStudioErrorMsg(
            `فایل صوتی «${label}» روی مرورگر ذخیره شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای شبکه تلگرام'}`
          );
        }
      } catch (err) {
        setVoiceStudioErrorMsg(err instanceof Error ? err.message : 'خطا در بارگذاری فایل صوتی');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateWeatherVoice = async () => {
    setIsGeneratingWeatherVoice(true);
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);
    setFailedVoiceSyncClipId(null);
    try {
      const clipId = buildWeatherVoiceClipId('general');
      const clip = await generateAndPersistVoiceClip({
        clipId,
        kind: 'weather',
        targetId: 'general',
        productName: 'گزارش صوتی هواشناسی کشاورزی',
        categoryLabel: 'هواشناسی و سمپاشی',
        customScriptText: weatherVoiceScript.trim(),
      });
      setWeatherVoiceScript(clip.scriptText);
      const updatedIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(updatedIdx);
      if (clip.telegramSynced) {
        setVoiceStudioStatusMsg('فایل صوتی گزارش هواشناسی تولید و در دیتابیس تلگرام و مرورگر ذخیره شد ✓');
      } else {
        setFailedVoiceSyncClipId(clip.id);
        setVoiceStudioErrorMsg(
          `فایل صوتی تولید شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای اتصال به تلگرام'}`
        );
      }
    } catch (err) {
      setVoiceStudioErrorMsg(err instanceof Error ? err.message : 'خطا در تولید صوت گزارش هواشناسی');
    } finally {
      setIsGeneratingWeatherVoice(false);
    }
  };

  const handleSuggestProductVoiceScript = async () => {
    if (!modalProdName.trim()) {
      setProductVoiceError('ابتدا نام محصول را وارد کنید.');
      return;
    }
    setIsGeneratingProductScript(true);
    setProductVoiceError(null);
    try {
      const resp = await fetch(resolveApiUrl('/api/ai/product-voice'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          productId: editingProductId,
          productName: modalProdName.trim(),
          categoryLabel: modalProdCategoryLabel,
          tagline: modalProdTagline,
          description: modalProdDescription,
          highlights: modalHighlights.filter((h) => h.trim()),
          specs: modalSpecs.filter((s) => s.label.trim() && s.value.trim()),
          priceSummary: modalPackaging
            .filter((p) => !p.isOutOfStock)
            .slice(0, 3)
            .map((p) => `${p.weightOrVolume} برابر ${p.priceToman.toLocaleString('fa-IR')} تومان`)
            .join('، '),
          mode: 'script_only',
        }),
      });
      const parsed = await parseJsonResponseSafe<{ scriptText?: string; error?: string }>(
        resp,
        'خطا در پیشنهاد متن معرفی'
      );
      if (parsed.ok && parsed.data?.scriptText) {
        setModalProdVoiceText(parsed.data.scriptText);
        setProductVoiceMessage('متن معرفی اختصاصی این محصول با هوش مصنوعی تنظیم شد. می‌توانید ویرایش و سپس صدا را تولید کنید.');
      } else {
        const localScript = buildProductSpecificVoiceScriptWithBrand({
          ...(editingProduct as StoreProduct),
          name: modalProdName.trim(),
          category: modalProdCategory,
          categoryLabel: modalProdCategoryLabel,
          tagline: modalProdTagline,
          description: modalProdDescription,
          highlights: modalHighlights.filter((h) => h.trim()),
          specs: modalSpecs.filter((s) => s.label.trim() && s.value.trim()),
          packagingOptions: modalPackaging,
        }, activeStoreName);
        setModalProdVoiceText(localScript);
        setProductVoiceMessage('متن معرفی اختصاصی محصول بر اساس مشخصات فنی آماده شد. می‌توانید آن را ویرایش و سپس صدا را تولید کنید.');
      }
    } catch (err) {
      setProductVoiceError(err instanceof Error ? err.message : 'خطا در تولید متن پیشنهادی');
    } finally {
      setIsGeneratingProductScript(false);
    }
  };

  const handleGenerateAndSaveProductVoice = async () => {
    if (!editingProductId) return;
    if (!modalProdName.trim()) {
      setProductVoiceError('لطفاً نام محصول را وارد کنید.');
      return;
    }
    setIsGeneratingProductVoice(true);
    setProductVoiceError(null);
    setProductVoiceMessage(null);
    setFailedProductVoiceSyncClipId(null);
    try {
      const scriptToSpeak =
        modalProdVoiceText.trim() ||
        buildProductSpecificVoiceScriptWithBrand({
          ...(editingProduct as StoreProduct),
          name: modalProdName.trim(),
          category: modalProdCategory,
          categoryLabel: modalProdCategoryLabel,
          tagline: modalProdTagline,
          description: modalProdDescription,
          highlights: modalHighlights.filter((h) => h.trim()),
          specs: modalSpecs.filter((s) => s.label.trim() && s.value.trim()),
          packagingOptions: modalPackaging,
        }, activeStoreName);
      const clipId = buildProductVoiceClipId(editingProductId);
      const clip = await generateAndPersistVoiceClip({
        clipId,
        kind: 'product',
        targetId: editingProductId,
        productName: modalProdName.trim(),
        categoryLabel: modalProdCategoryLabel,
        tagline: modalProdTagline,
        description: modalProdDescription,
        highlights: modalHighlights.filter((h) => h.trim()),
        specs: modalSpecs.filter((s) => s.label.trim() && s.value.trim()),
        customScriptText: scriptToSpeak,
      });
      setModalProdVoiceText(clip.scriptText);
      const latestOverrides = loadProductOverrides();
      const updatedOverrides = {
        ...latestOverrides,
        [editingProductId]: {
          ...(latestOverrides[editingProductId] || {}),
          voiceIntroText: clip.scriptText,
          voiceUpdatedAt: clip.updatedAt,
        },
      };
      setProductOverrides(updatedOverrides);
      saveProductOverridesLocalOnly(updatedOverrides);
      setReadyVoiceClips((prev) => ({
        ...prev,
        [clip.id]: {
          kind: clip.kind,
          targetId: clip.targetId,
          scriptText: clip.scriptText,
          updatedAt: clip.updatedAt,
          telegramFileId: clip.telegramFileId || '',
          telegramSynced: clip.telegramSynced,
          source: clip.telegramSynced ? 'telegram' : 'local',
        },
      }));
      if (clip.telegramSynced) {
        setProductVoiceMessage('صدا و متن معرفی محصول تولید و به‌صورت کامل در مرورگر و دیتابیس تلگرام ذخیره شد ✓');
      } else {
        setFailedProductVoiceSyncClipId(clip.id);
        setProductVoiceError(
          `فایل صوتی روی مرورگر ذخیره شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای اتصال تلگرام'}`
        );
      }
    } catch (err) {
      setProductVoiceError(err instanceof Error ? err.message : 'تولید فایل صوتی ناموفق بود.');
    } finally {
      setIsGeneratingProductVoice(false);
    }
  };

  const handleUploadProductVoiceAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProductId) return;
    setProductVoiceError(null);
    setProductVoiceMessage(null);
    setFailedProductVoiceSyncClipId(null);

    if (file.size > 2 * 1024 * 1024) {
      setProductVoiceError('حجم فایل صوتی نباید بیش از ۲ مگابایت باشد.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = String(reader.result || '');
        const commaIdx = resultStr.indexOf(',');
        const rawBase64 = commaIdx >= 0 ? resultStr.slice(commaIdx + 1) : resultStr;
        const mime = inferAudioMimeFromFile(file);
        const clipId = buildProductVoiceClipId(editingProductId);
        const scriptToSave = modalProdVoiceText.trim() || `معرفی اختصاصی محصول ${modalProdName.trim()}`;
        const clip = await saveUploadedVoiceClip({
          clipId,
          kind: 'product',
          targetId: editingProductId,
          scriptText: scriptToSave,
          audioBase64: rawBase64,
          mimeType: mime,
        });
        const latestOverrides = loadProductOverrides();
        const updatedOverrides = {
          ...latestOverrides,
          [editingProductId]: {
            ...(latestOverrides[editingProductId] || {}),
            voiceIntroText: scriptToSave,
            voiceUpdatedAt: clip.updatedAt,
          },
        };
        setProductOverrides(updatedOverrides);
        saveProductOverridesLocalOnly(updatedOverrides);
        setReadyVoiceClips((prev) => ({
          ...prev,
          [clip.id]: {
            kind: clip.kind,
            targetId: clip.targetId,
            scriptText: clip.scriptText,
            updatedAt: clip.updatedAt,
            telegramFileId: clip.telegramFileId || '',
            telegramSynced: clip.telegramSynced,
            source: clip.telegramSynced ? 'telegram' : 'local',
          },
        }));
        if (clip.telegramSynced) {
          setProductVoiceMessage('فایل صوتی اختصاصی در مرورگر و دیتابیس تلگرام ثبت و آماده پخش فوری شد ✓');
        } else {
          setFailedProductVoiceSyncClipId(clip.id);
          setProductVoiceError(
            `فایل صوتی در مرورگر ذخیره شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای اتصال تلگرام'}`
          );
        }
      } catch (err) {
        setProductVoiceError(err instanceof Error ? err.message : 'خطا در بارگذاری فایل صوتی');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBatchGenerateProductVoices = async (onlyMissing: boolean) => {
    const targets = products.filter((p) => {
      if (!onlyMissing) return true;
      return !readyVoiceClips[buildProductVoiceClipId(p.id)];
    });
    if (targets.length === 0) {
      setVoiceStudioStatusMsg('فایل صوتی تمام محصولات هم‌اکنون آماده و در پایگاه داده تلگرام ذخیره است ✓');
      return;
    }
    batchVoiceCancelRef.current = false;
    setIsBatchGeneratingVoice(true);
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);

    let successCount = 0;
    const failedNames: string[] = [];
    let haltedReason: string | null = null;
    const latestOverrides = loadProductOverrides();

    for (let i = 0; i < targets.length; i++) {
      if (batchVoiceCancelRef.current) break;
      const prod = targets[i];
      setBatchVoiceProgress({
        current: i + 1,
        total: targets.length,
        label: `محصول: ${prod.name}`,
      });

      let clip = null;
      let itemFatalStop = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (batchVoiceCancelRef.current) break;
        try {
          const script = buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName);
          clip = await generateAndPersistVoiceClip({
            clipId: buildProductVoiceClipId(prod.id),
            kind: 'product',
            targetId: prod.id,
            productName: prod.name,
            categoryLabel: prod.categoryLabel,
            tagline: prod.tagline,
            description: prod.description,
            highlights: prod.highlights,
            specs: prod.specs,
            customScriptText: script,
          });
          break;
        } catch (err: any) {
          const code = String(err?.code || '');
          const errMsg = err instanceof Error ? err.message : 'خطای سرور';
          const isUnrecoverable =
            code === 'API_KEY_INVALID' ||
            code === 'DAILY_QUOTA_EXCEEDED' ||
            /کلید API نامعتبر|سهمیه روزانه کلید رایگان/i.test(errMsg);

          if (isUnrecoverable) {
            haltedReason = `توقف روی «${prod.name}»: ${errMsg}`;
            itemFatalStop = true;
            break;
          }

          if (attempt < 2) {
            const waitSec = Math.min(14, Math.max(4, Number(err?.retryAfterSec || (attempt === 0 ? 5 : 9))));
            setBatchVoiceProgress({
              current: i + 1,
              total: targets.length,
              label: `مکث ${waitSec.toLocaleString('fa-IR')} ثانیه برای محدودیت سرعت سرویس روی «${prod.name}»...`,
            });
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            continue;
          }

          failedNames.push(`${prod.name} (${errMsg})`);
        }
      }

      if (clip) {
        latestOverrides[prod.id] = {
          ...(latestOverrides[prod.id] || {}),
          voiceIntroText: clip.scriptText,
          voiceUpdatedAt: clip.updatedAt,
        };
        if (clip.telegramSynced) {
          successCount++;
        } else {
          failedNames.push(`${prod.name} (تلگرام: ${clip.telegramError || 'خطای اتصال'})`);
        }
        // Update UI cache without firing competing state POST while /voice-clip already saved productMeta
        setReadyVoiceClips((prev) => ({
          ...prev,
          [clip!.id]: {
            kind: clip!.kind,
            targetId: clip!.targetId,
            scriptText: clip!.scriptText,
            updatedAt: clip!.updatedAt,
            telegramFileId: clip!.telegramFileId || '',
            telegramSynced: clip!.telegramSynced,
            source: clip!.telegramSynced ? 'telegram' : 'local',
          },
        }));
        setProductOverrides({ ...latestOverrides });
        saveProductOverridesLocalOnly({ ...latestOverrides });
      }

      if (itemFatalStop || batchVoiceCancelRef.current) {
        break;
      }

      // Gentle 2.2s spacing between TTS generations to prevent hitting per-minute RPM rate limits
      if (i < targets.length - 1) {
        await new Promise((r) => setTimeout(r, 2200));
      }
    }

    const updatedIdx = await fetchReadyVoiceClipIndex(true);
    setReadyVoiceClips(updatedIdx);
    setIsBatchGeneratingVoice(false);
    setBatchVoiceProgress(null);

    if (haltedReason) {
      setVoiceStudioErrorMsg(haltedReason);
    } else if (failedNames.length > 0) {
      setVoiceStudioErrorMsg(
        `${failedNames.length.toLocaleString('fa-IR')} مورد پس از تلاش مجدد ناموفق بود: ${failedNames.slice(0, 3).join('، ')}`
      );
    }

    setVoiceStudioStatusMsg(
      batchVoiceCancelRef.current
        ? `عملیات متوقف شد (${successCount.toLocaleString('fa-IR')} فایل تولید و در پایگاه داده تلگرام ذخیره گردید).`
        : `${successCount.toLocaleString('fa-IR')} فایل معرفی صوتی محصولات با موفقیت تولید و به صورت آنی در تلگرام و مرورگر ذخیره شدند ✓`
    );
  };

  const handleBatchGenerateTipVoices = async (onlyMissing: boolean) => {
    const filteredTips = goldenTips.filter(
      (t) => voiceStudioCategory === 'all' || t.category === voiceStudioCategory
    );
    const targets = filteredTips.filter((t) => {
      if (!onlyMissing) return true;
      return !readyVoiceClips[buildTipVoiceClipId(t.id)];
    });
    if (targets.length === 0) {
      setVoiceStudioStatusMsg('صوت تمامی نکات طلایی این بخش هم‌اکنون تولید و ذخیره شده است ✓');
      return;
    }

    batchVoiceCancelRef.current = false;
    setIsBatchGeneratingVoice(true);
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);

    let successCount = 0;
    const failedNames: string[] = [];
    let haltedReason: string | null = null;

    for (let i = 0; i < targets.length; i++) {
      if (batchVoiceCancelRef.current) break;
      const tip = targets[i];
      setBatchVoiceProgress({
        current: i + 1,
        total: targets.length,
        label: `نکته طلایی: ${tip.title}`,
      });

      let generatedClip = null;
      let itemFatalStop = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (batchVoiceCancelRef.current) break;
        try {
          generatedClip = await generateAndPersistVoiceClip({
            clipId: buildTipVoiceClipId(tip.id),
            kind: 'tip',
            targetId: tip.id,
            productName: tip.title,
            categoryLabel: tip.categoryLabel,
            description: tip.summary,
            customScriptText: buildTipVoiceScript(tip, activeStoreName),
          });
          break;
        } catch (err: any) {
          const code = String(err?.code || '');
          const errMsg = err instanceof Error ? err.message : 'موقتاً شلوغ است';
          const isUnrecoverable =
            code === 'API_KEY_INVALID' ||
            code === 'DAILY_QUOTA_EXCEEDED' ||
            /کلید API نامعتبر|سهمیه روزانه کلید رایگان/i.test(errMsg);

          if (isUnrecoverable) {
            haltedReason = `توقف روی نکته «${tip.title}»: ${errMsg}`;
            itemFatalStop = true;
            break;
          }

          if (attempt < 2) {
            const waitSec = Math.min(14, Math.max(4, Number(err?.retryAfterSec || (attempt === 0 ? 5 : 9))));
            setBatchVoiceProgress({
              current: i + 1,
              total: targets.length,
              label: `مکث ${waitSec.toLocaleString('fa-IR')} ثانیه برای محدودیت سرعت سرویس روی «${tip.title}»...`,
            });
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            continue;
          }

          failedNames.push(`${tip.title} (${errMsg})`);
        }
      }

      if (generatedClip) {
        if (generatedClip.telegramSynced) {
          successCount++;
        } else {
          failedNames.push(`${tip.title} (تلگرام: ${generatedClip.telegramError || 'خطای اتصال'})`);
        }
        setReadyVoiceClips((prev) => ({
          ...prev,
          [generatedClip!.id]: {
            kind: generatedClip!.kind,
            targetId: generatedClip!.targetId,
            scriptText: generatedClip!.scriptText,
            updatedAt: generatedClip!.updatedAt,
            telegramFileId: generatedClip!.telegramFileId || '',
            telegramSynced: generatedClip!.telegramSynced,
            source: generatedClip!.telegramSynced ? 'telegram' : 'local',
          },
        }));
      }

      if (itemFatalStop || batchVoiceCancelRef.current) {
        break;
      }

      if (i < targets.length - 1) {
        await new Promise((r) => setTimeout(r, 2200));
      }
    }

    const updatedIdx = await fetchReadyVoiceClipIndex(true);
    setReadyVoiceClips(updatedIdx);
    setIsBatchGeneratingVoice(false);
    setBatchVoiceProgress(null);

    if (haltedReason) {
      setVoiceStudioErrorMsg(haltedReason);
    } else if (failedNames.length > 0) {
      setVoiceStudioErrorMsg(
        `${failedNames.length.toLocaleString('fa-IR')} نکته طلایی ناموفق بود: ${failedNames.slice(0, 3).join('، ')}`
      );
    }

    setVoiceStudioStatusMsg(
      batchVoiceCancelRef.current
        ? `تولید دسته‌ای متوقف شد (${successCount.toLocaleString('fa-IR')} نکته طلایی ذخیره شد).`
        : `${successCount.toLocaleString('fa-IR')} فایل صوتی نکات طلایی با موفقیت برای همیشه در پایگاه داده تلگرام ذخیره شدند ✓`
    );
  };

  const handleGenerateSingleProductVoice = async (prod: StoreProduct) => {
    setIsBatchGeneratingVoice(true);
    setBatchVoiceProgress({ current: 1, total: 1, label: prod.name });
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);
    setFailedVoiceSyncClipId(null);
    try {
      const script = buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName);
      const clip = await generateAndPersistVoiceClip({
        clipId: buildProductVoiceClipId(prod.id),
        kind: 'product',
        targetId: prod.id,
        productName: prod.name,
        categoryLabel: prod.categoryLabel,
        tagline: prod.tagline,
        description: prod.description,
        highlights: prod.highlights,
        specs: prod.specs,
        customScriptText: script,
      });
      const latestOverrides = loadProductOverrides();
      const updatedOverrides = {
        ...latestOverrides,
        [prod.id]: {
          ...(latestOverrides[prod.id] || {}),
          voiceIntroText: clip.scriptText,
          voiceUpdatedAt: clip.updatedAt,
        },
      };
      setProductOverrides(updatedOverrides);
      saveProductOverridesLocalOnly(updatedOverrides);
      const updatedIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(updatedIdx);
      if (clip.telegramSynced) {
        setVoiceStudioStatusMsg(`صدای محصول «${prod.name}» تولید و در مرورگر و دیتابیس تلگرام ذخیره شد ✓`);
      } else {
        setFailedVoiceSyncClipId(clip.id);
        setVoiceStudioErrorMsg(
          `صدای محصول «${prod.name}» روی مرورگر ذخیره شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای تلگرام'}`
        );
      }
    } catch (err) {
      setVoiceStudioErrorMsg(err instanceof Error ? err.message : 'خطا در تولید صدای محصول');
    } finally {
      setIsBatchGeneratingVoice(false);
      setBatchVoiceProgress(null);
    }
  };

  const handleGenerateSingleTipVoice = async (tip: GoldenTipItem) => {
    setIsBatchGeneratingVoice(true);
    setBatchVoiceProgress({ current: 1, total: 1, label: tip.title });
    setVoiceStudioErrorMsg(null);
    setVoiceStudioStatusMsg(null);
    setFailedVoiceSyncClipId(null);
    try {
      const clip = await generateAndPersistVoiceClip({
        clipId: buildTipVoiceClipId(tip.id),
        kind: 'tip',
        targetId: tip.id,
        productName: tip.title,
        categoryLabel: tip.categoryLabel,
        description: tip.summary,
        customScriptText: buildTipVoiceScript(tip, activeStoreName),
      });
      const updatedIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(updatedIdx);
      if (clip.telegramSynced) {
        setVoiceStudioStatusMsg(`صدای نکته «${tip.title}» تولید و در دیتابیس تلگرام ذخیره شد ✓`);
      } else {
        setFailedVoiceSyncClipId(clip.id);
        setVoiceStudioErrorMsg(
          `صدای نکته «${tip.title}» روی مرورگر ذخیره شد اما ارسال به تلگرام ناموفق بود: ${clip.telegramError || 'خطای تلگرام'}`
        );
      }
    } catch (err) {
      setVoiceStudioErrorMsg(err instanceof Error ? err.message : 'خطا در تولید صدای نکته');
    } finally {
      setIsBatchGeneratingVoice(false);
      setBatchVoiceProgress(null);
    }
  };

  // Save Store Settings to Telegram Cloud DB & sync GitHub Pages live feed
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    isSavingSettingsRef.current = true;

    const resolvedSealMode = settings.invoiceSealMode || 'text_stamp';
    const resolvedBrandName = resolveStoreName(settings);
    const payload: Partial<WorkshopStoreSettings> = {
      storeName: resolvedBrandName,
      workshopName: resolvedBrandName,
      appTagline: settings.appTagline || '',
      appLogoDataUrl: settings.appLogoDataUrl || '',
      pwaAppName: (settings.pwaAppName || '').trim().slice(0, 60),
      pwaAppIconDataUrl: settings.pwaAppIconDataUrl || '',
      useLogoAsInvoiceSeal: resolvedSealMode === 'logo',
      enableInvoiceSeal: settings.enableInvoiceSeal ?? true,
      invoiceSealMode: resolvedSealMode,
      invoiceSealImageDataUrl: settings.invoiceSealImageDataUrl || '',
      invoiceSealTitle: (settings.invoiceSealTitle || settings.workshopName || '').trim().slice(0, 80),
      invoiceSealSubtitle: (settings.invoiceSealSubtitle || 'مهر معتبر تایید فروش و بارگیری').trim().slice(0, 80),
      invoiceSealCode: (settings.invoiceSealCode || '').trim().slice(0, 50),
      invoiceSealColor: settings.invoiceSealColor || '#065f46',
      trustBadgeMode: settings.trustBadgeMode || 'app_logo',
      trustBadgeImageDataUrl: settings.trustBadgeImageDataUrl || '',
      trustBadgeTitle: (settings.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه').trim().slice(0, 120),
      managerFullName: settings.managerFullName || '',
      managerTitle: settings.managerTitle || '',
      managerPhone: settings.managerPhone || '',
      managerEmail: settings.managerEmail || '',
      managerLicenseCode: settings.managerLicenseCode || '',
      managerProvince: adminWeatherLocation.province,
      managerCity: adminWeatherLocation.city,
      managerProvinceCity: `${adminWeatherLocation.province} / ${adminWeatherLocation.city}`,
      managerAddress: settings.managerAddress || '',
      managerBioNote: settings.managerBioNote || '',
      supportPhone: settings.supportPhone,
      salesAdvisorName: (settings.salesAdvisorName || 'مهندس اصغری').trim().slice(0, 80),
      agronomistName: settings.agronomistName,
      agronomistPhone: settings.agronomistPhone,
      agronomistTitle: settings.agronomistTitle,
      workshopConsultants: (settings.workshopConsultants || []).filter((c) => c.name.trim() || c.phone.trim()),
      workshopAddress: settings.workshopAddress || '',
      workingHours: settings.workingHours || '',
      minOrderNotice: settings.minOrderNotice,
      storeHeroBadgeText: (settings.storeHeroBadgeText || 'تولید استاندارد ISIRI · ارسال مستقیم از کارگاه').trim().slice(0, 200),
      paymentCardNumber: normalizeDigits(settings.paymentCardNumber || '').trim().slice(0, 32),
      paymentIban: normalizeDigits(settings.paymentIban || '').toUpperCase().trim().slice(0, 36),
      paymentCardHolder: (settings.paymentCardHolder || '').trim().slice(0, 80),
      paymentBankName: (settings.paymentBankName || '').trim().slice(0, 60),
      paymentTermsNotice: settings.paymentTermsNotice || '',
      invoiceFooterNote: settings.invoiceFooterNote || '',
      shippingSmallFee: Number(settings.shippingSmallFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingSmallFee),
      shippingLightPickupFee: Number(settings.shippingLightPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingLightPickupFee),
      shippingHeavyPickupFee: Number(settings.shippingHeavyPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingHeavyPickupFee),
      shippingMediumBaseFee: Number(settings.shippingMediumBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingMediumBaseFee),
      shippingPerKgMediumRate: Number(settings.shippingPerKgMediumRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKgMediumRate),
      shippingTonFee: Number(settings.shippingTonFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTonFee),
      shippingKhavarBaseFee: Number(settings.shippingKhavarBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingKhavarBaseFee),
      shippingTruckBaseFee: Number(settings.shippingTruckBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTruckBaseFee),
      shippingTrailerBaseFee: Number(settings.shippingTrailerBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTrailerBaseFee),
      shippingBaseDistanceKm: Number(settings.shippingBaseDistanceKm ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBaseDistanceKm),
      shippingPerKmPickupRate: Number(settings.shippingPerKmPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPickupRate),
      shippingPerKmHeavyPickupRate: Number(settings.shippingPerKmHeavyPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmHeavyPickupRate),
      shippingPerKmPerTonRate: Number(settings.shippingPerKmPerTonRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPerTonRate),
      shippingBulkTonDiscountPercent: Number(settings.shippingBulkTonDiscountPercent ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBulkTonDiscountPercent),
      autoRecommendShipping: settings.autoRecommendShipping ?? true,
      freeShippingThresholdToman: Number(settings.freeShippingThresholdToman ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.freeShippingThresholdToman),
      enableCalculator: settings.enableCalculator ?? true,
      showStockCountToCustomers: settings.showStockCountToCustomers ?? true,
      autoRealtimeSync: settings.autoRealtimeSync,
      coreAppVersion: (settings.coreAppVersion || CORE_APP_VERSION).trim().slice(0, 40),
      coreUpdateSummary: (settings.coreUpdateSummary || '').trim().slice(0, 300),
      githubPagesEnabled: Boolean(settings.githubPagesEnabled),
      githubOwner: (settings.githubOwner || '').trim(),
      githubRepo: (settings.githubRepo || '').trim(),
      githubBranch: (settings.githubBranch || 'main').trim() || 'main',
      githubCustomDomain: (settings.githubCustomDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, ''),
      githubApiBaseUrl: normalizeBaseUrl(settings.githubApiBaseUrl),
      telegramMenuOpenUrl: (() => {
        const raw = String(settings.telegramMenuOpenUrl || '').trim();
        if (!raw) return '';
        if (/^https?:\/\/ali136640\.github\.io\/(?:fertilierstore|rostar)\/?$/i.test(raw)) {
          return 'https://ali136640.github.io/Rostar/';
        }
        return raw;
      })(),
      telegramWebAppUrl: normalizeBaseUrl(settings.telegramWebAppUrl),
      telegramShareBaseUrl: normalizeBaseUrl(settings.telegramShareBaseUrl),
      workshopLat:
        settings.workshopLat !== undefined && Number.isFinite(Number(settings.workshopLat))
          ? Number(settings.workshopLat)
          : undefined,
      workshopLng:
        settings.workshopLng !== undefined && Number.isFinite(Number(settings.workshopLng))
          ? Number(settings.workshopLng)
          : undefined,
      qualityGuaranteeTitle: (settings.qualityGuaranteeTitle || '').trim().slice(0, 140),
      qualityGuaranteeSubtitle: (settings.qualityGuaranteeSubtitle || '').trim().slice(0, 260),
      showWorkshopQualityAssurance: settings.showWorkshopQualityAssurance ?? true,
      isiriStandardCode:
        settings.showWorkshopQualityAssurance === false || settings.isiriBadgeEnabled === false
          ? (settings.isiriStandardCode ?? '').trim().slice(0, 60)
          : (settings.isiriStandardCode || 'ISIRI 13724').trim().slice(0, 60),
      isiriBadgeEnabled:
        settings.showWorkshopQualityAssurance === false ? false : (settings.isiriBadgeEnabled ?? true),
      enamadId: (settings.enamadId || '').trim().slice(0, 64),
      enamadLinkUrl: (settings.enamadLinkUrl || '').trim().slice(0, 400),
      enamadShowCode: settings.enamadShowCode ?? true,
      enamadDisplayCode: (settings.enamadDisplayCode || '').trim().slice(0, 120),
      enamadEmbedHtml: (settings.enamadEmbedHtml || '').trim().slice(0, 2000),
      seoTitleTemplate: (settings.seoTitleTemplate || '').trim().slice(0, 180),
      seoDefaultDescription: (settings.seoDefaultDescription || '').trim().slice(0, 320),
      seoKeywords: (settings.seoKeywords || '').trim().slice(0, 400),
      seoOgImageUrl: (settings.seoOgImageUrl || '').trim().slice(0, 260),
      analyticsGa4Id: (settings.analyticsGa4Id || '').trim().slice(0, 60),
      analyticsMatomoUrl: (settings.analyticsMatomoUrl || '').trim().slice(0, 200),
      analyticsMatomoSiteId: (settings.analyticsMatomoSiteId || '').trim().slice(0, 30),
      analyticsMetaPixelId: (settings.analyticsMetaPixelId || '').trim().slice(0, 60),
      footerCopyrightText: (settings.footerCopyrightText || '').trim().slice(0, 240),
      footerBottomCopyrightText: (settings.footerBottomCopyrightText || '').trim().slice(0, 240),
      footerAboutText: (settings.footerAboutText || '').trim().slice(0, 500),
      footerContactHeading: (settings.footerContactHeading || '').trim().slice(0, 100),
      footerServicesHeading: (settings.footerServicesHeading || '').trim().slice(0, 100),
      footerToolsHeading: (settings.footerToolsHeading || '').trim().slice(0, 100),
      footerLegalHeading: (settings.footerLegalHeading || '').trim().slice(0, 100),
      footerSocialHeading: (settings.footerSocialHeading || '').trim().slice(0, 100),
      footerBadgeHeading: (settings.footerBadgeHeading || '').trim().slice(0, 100),
      footerNewsletterTitle: (settings.footerNewsletterTitle || '').trim().slice(0, 140),
      footerSocialCardSubtitle: (settings.footerSocialCardSubtitle || '').trim().slice(0, 140),
      androidAppDownloadUrl:
        settings.androidAppDownloadUrl !== undefined
          ? settings.androidAppDownloadUrl.trim() === ''
            ? ''
            : sanitizeSafeHttpUrl(settings.androidAppDownloadUrl).slice(0, 400)
          : 'https://958qdeqf.qwenwork.page/',
      androidAppButtonLabel: (settings.androidAppButtonLabel ?? 'دانلود اپلیکیشن اندروید').trim().slice(0, 80),
      footerTrustStripItems:
        Array.isArray(settings.footerTrustStripItems) && settings.footerTrustStripItems.length > 0
          ? settings.footerTrustStripItems
          : undefined,
    };

    if (newAdminUser.trim()) {
      payload.adminUsername = newAdminUser.trim();
    }
    if (newAdminPass.trim()) {
      payload.adminPassword = newAdminPass.trim();
    }

    const res = await saveStoreSettings(payload, { syncNow: false });
    setSettings(res.settings);

    // Sync store/workshop name & manager profile into signatories cleanly
    setSignatories((prev) => ({
      ...prev,
      workshopName: resolveStoreName(res.settings) || prev.workshopName,
      technicalManager: res.settings.managerFullName || prev.technicalManager,
      technicalTitle: res.settings.managerTitle || prev.technicalTitle,
    }));

    if (newAdminUser.trim() || newAdminPass.trim()) {
      await updateAdminCredentialsAdmin({
        username: newAdminUser.trim() || undefined,
        password: newAdminPass.trim() || undefined,
      }).catch(() => null);
    }

    setNewAdminPass('');
    setNewAdminUser('');
    setIsSettingsDirty(false);
    isSettingsDirtyRef.current = false;
    setIsSavingSettings(false);
    isSavingSettingsRef.current = false;
    setPendingSyncFlags(getPendingCloudSyncState());

    if (res.ok) {
      showSuccessToast('تنظیمات و فوتر با موفقیت ذخیره شد ✓ برای ارسال نهایی به تلگرام، دکمه «انتشار تغییرات» را بزنید.');
    } else {
      showErrorToast('خطا در ذخیره تنظیمات: ' + (res.error || 'نامشخص'));
    }
  };

  const resolvedBackendApiUrl =
    normalizeBaseUrl(settings.githubApiBaseUrl) ||
    normalizeBaseUrl(githubServerStatus?.defaultApiBaseUrl) ||
    (typeof window !== 'undefined' && window.location.origin.startsWith('https://') && !window.location.hostname.endsWith('.github.io')
      ? normalizeBaseUrl(window.location.origin)
      : '');

  const computedGithubPagesUrl = buildGithubPagesUrl({
    owner: settings.githubOwner || githubServerStatus?.envOwner,
    repo: settings.githubRepo || githubServerStatus?.envRepo,
    customDomain: settings.githubCustomDomain,
  });

  const computedGithubPagesConnectedUrl = buildGithubPagesUrl({
    owner: settings.githubOwner || githubServerStatus?.envOwner,
    repo: settings.githubRepo || githubServerStatus?.envRepo,
    customDomain: settings.githubCustomDomain,
    apiBaseUrl: resolvedBackendApiUrl,
    includeApiQuery: Boolean(resolvedBackendApiUrl),
  });

  const handleCopyGithubText = (key: string, value: string) => {
    if (!value) return;
    try {
      navigator.clipboard.writeText(value);
      setCopiedGithubKey(key);
      setTimeout(() => setCopiedGithubKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCheckGithubPages = async () => {
    setGithubErrorMsg(null);
    setGithubFeedbackMsg(null);
    setIsCheckingGithub(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/github/check'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          owner: (settings.githubOwner || githubServerStatus?.envOwner || '').trim(),
          repo: (settings.githubRepo || githubServerStatus?.envRepo || '').trim(),
          branch: (settings.githubBranch || 'main').trim() || 'main',
          customDomain: (settings.githubCustomDomain || '').trim(),
          apiBaseUrl: resolvedBackendApiUrl,
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp, 'خطا در بررسی مخزن گیت‌هاب');
      if (!parsed.ok || !parsed.data?.ok) {
        setGithubCheckResult(null);
        setGithubErrorMsg(parsed.data?.error || parsed.errorMessage || 'بررسی وضعیت گیت‌هاب ناموفق بود.');
        return;
      }
      setGithubCheckResult(parsed.data);
      setGithubFeedbackMsg(
        parsed.data.liveSiteReachable
          ? `مخزن ${parsed.data.repoFullName} و سایت GitHub Pages آنلاین و قابل دسترس است ✓`
          : `مخزن ${parsed.data.repoFullName} متصل است؛ وضعیت انتشار GitHub Pages بررسی شد.`
      );
    } catch (err: any) {
      setGithubErrorMsg(err?.message || 'خطا در ارتباط با سرور گیت‌هاب');
    } finally {
      setIsCheckingGithub(false);
    }
  };

  const handleDirectPublishGithubPages = async () => {
    setGithubErrorMsg(null);
    setGithubFeedbackMsg(null);
    setIsDeployingGithub(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/github/publish-direct'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          owner: (settings.githubOwner || githubServerStatus?.envOwner || '').trim(),
          repo: (settings.githubRepo || githubServerStatus?.envRepo || '').trim(),
          customDomain: (settings.githubCustomDomain || '').trim(),
          apiBaseUrl: resolvedBackendApiUrl,
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp, 'خطا در ساخت و انتشار مستقیم GitHub Pages');
      if (parsed.ok && parsed.data?.ok) {
        setGithubFeedbackMsg(parsed.data.message || 'سایت با موفقیت روی شاخه gh-pages منتشر و فعال شد ✓');
        void handleCheckGithubPages();
      } else {
        setGithubErrorMsg(parsed.data?.error || parsed.errorMessage || 'انتشار مستقیم انجام نشد.');
      }
    } catch (err: any) {
      setGithubErrorMsg(err?.message || 'خطا در ارتباط با سرور');
    } finally {
      setIsDeployingGithub(false);
    }
  };

  const handleSyncGithubLiveDbNow = async () => {
    setGithubErrorMsg(null);
    setGithubFeedbackMsg(null);
    setIsSyncingGithubLiveDb(true);
    try {
      const resp = await fetch(resolveApiUrl('/api/github/sync-live-db'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          owner: (settings.githubOwner || githubServerStatus?.envOwner || '').trim(),
          repo: (settings.githubRepo || githubServerStatus?.envRepo || '').trim(),
          customDomain: (settings.githubCustomDomain || '').trim(),
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(resp, 'خطا در همگام‌سازی پایگاه داده سایت گیت‌هاب');
      if (parsed.ok && parsed.data?.ok) {
        setGithubServerStatus((prev) => ({
          ...(prev || { hasServerToken: true }),
          liveDbSyncedAt: parsed.data.syncedAt || new Date().toISOString(),
          liveDbError: null,
          liveDbUrl: parsed.data.liveDbUrl || prev?.liveDbUrl || null,
          pagesUrl: parsed.data.pagesUrl || prev?.pagesUrl || null,
        }));
        setGithubFeedbackMsg('قیمت‌ها، کالاها و تنظیمات با فایل زنده GitHub Pages (live-db.json) همگام شد ✓');
      } else {
        setGithubErrorMsg(parsed.data?.error || parsed.errorMessage || 'همگام‌سازی با GitHub Pages انجام نشد.');
      }
    } catch (err: any) {
      setGithubErrorMsg(err?.message || 'خطا در ارتباط با سرور گیت‌هاب');
    } finally {
      setIsSyncingGithubLiveDb(false);
    }
  };

  // Strictly ONE-WAY push of updated app source code to GitHub (NEVER pulls anything back into app)
  const handlePushSourceToGithub = async (explicitBranch?: string) => {
    setGithubErrorMsg(null);
    setGithubFeedbackMsg(null);
    setConfirmPushGithubSource(false);
    setIsPushingGithubSource(true);
    try {
      const targetBranch = (explicitBranch || pushTargetBranch || settings.githubBranch || 'main').trim() || 'main';
      const resp = await fetch(resolveApiUrl('/api/github/push-source'), {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({
          owner: (settings.githubOwner || githubServerStatus?.envOwner || '').trim(),
          repo: (settings.githubRepo || githubServerStatus?.envRepo || '').trim(),
          branch: targetBranch,
          commitMessage: githubCommitMessageInput.trim() || undefined,
        }),
      });
      const parsed = await parseJsonResponseSafe<any>(
        resp,
        'خطا در ارسال یک‌طرفه کدهای بروزشده به مخزن گیت‌هاب'
      );
      if (parsed.ok && parsed.data?.ok) {
        setGithubSourcePushResult({
          commitSha: parsed.data.commitSha,
          commitUrl: parsed.data.commitUrl,
          branch: parsed.data.branch || targetBranch,
          totalFiles: parsed.data.totalFiles,
          uploadedBlobs: parsed.data.uploadedBlobs,
          reusedBlobs: parsed.data.reusedBlobs,
          pushedAt: parsed.data.pushedAt,
        });
        setGithubServerStatus((prev) => ({
          ...(prev || { hasServerToken: true }),
          lastSourcePushAt: parsed.data.pushedAt || prev?.lastSourcePushAt || null,
          lastSourcePushCommitSha: parsed.data.commitSha || prev?.lastSourcePushCommitSha || null,
          lastSourcePushBranch: parsed.data.branch || targetBranch,
        }));
        setGithubFeedbackMsg(
          parsed.data.message ||
            'کدهای بروزشده برنامه به‌صورت کاملاً یک‌طرفه روی مخزن گیت‌هاب قرار گرفت ✓'
        );
        setGithubCommitMessageInput('');
      } else {
        setGithubErrorMsg(
          parsed.data?.error ||
            parsed.errorMessage ||
            'ارسال یک‌طرفه کدهای بروزشده به گیت‌هاب انجام نشد.'
        );
      }
    } catch (err: any) {
      setGithubErrorMsg(err?.message || 'خطا در ارتباط با سرور گیت‌هاب');
    } finally {
      setIsPushingGithubSource(false);
    }
  };

  const handleDownloadGithubWorkflow = async () => {
    try {
      const branch = encodeURIComponent((settings.githubBranch || 'main').trim() || 'main');
      const resp = await fetch(resolveApiUrl(`/api/github/workflow-yaml?branch=${branch}`), {
        headers: getAdminAuthHeaders(),
      });
      const data = await resp.json().catch(() => null);
      if (!data?.content) return;
      const blob = new Blob([data.content], { type: 'text/yaml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'deploy-pages.yml';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore download errors
    }
  };

  // Local Full App Backup & Restore Handlers (Maintains last 3 backups + Full Voice Archive)
  const handleCreateLocalBackup = async () => {
    setBackupErrorMsg(null);
    setBackupStatusMsg(null);
    try {
      const created = await createFullAppBackupWithVoices(
        {
          config,
          checklist,
          cycles,
          signatories,
          lastUpdated: new Date().toISOString(),
        },
        undefined,
        localBackups
      );
      setLocalBackups(created.backups);
      const freshVoiceIdx = await fetchReadyVoiceClipIndex(true).catch(() => null);
      if (freshVoiceIdx) setReadyVoiceClips(freshVoiceIdx);
      const vCount = created.backup.summary.voiceClipsCount || 0;
      const syncedVoices = Number(created.syncedVoicesToServerCount || 0);
      setBackupStatusMsg(
        `نسخه پشتیبان کامل تاریخ ${created.backup.createdAtFa} (همراه با ${vCount.toLocaleString('fa-IR')} فایل صوتی استودیو ویس${
          syncedVoices > 0 ? ` · ${syncedVoices.toLocaleString('fa-IR')} صوت جدید همگام شد` : ''
        }) ذخیره شد ✓`
      );
    } catch (err) {
      setBackupErrorMsg(err instanceof Error ? err.message : 'خطا در ایجاد فایل پشتیبان');
    }
  };

  const handleRestoreLocalBackup = async (snapshot: FullAppBackupSnapshot) => {
    setIsRestoringBackup(true);
    setBackupErrorMsg(null);
    setBackupStatusMsg(null);
    try {
      const localCachedVoices = await getAllLocalCachedVoiceClips();
      const inlineVoices = Array.isArray(snapshot?.data?.voiceClips) ? snapshot.data.voiceClips : [];
      const fallbackMap = new Map<string, import('../types/storefront').VoiceClip>();
      for (const vc of [...inlineVoices, ...localCachedVoices]) {
        if (vc?.id && vc.audioBase64 && !fallbackMap.has(vc.id)) {
          fallbackMap.set(vc.id, vc);
        }
      }

      const res = await restoreBackupViaServerAndSync(snapshot, Array.from(fallbackMap.values()));
      if (!res.ok) {
        throw new Error(res.error || 'خطا در بازگردانی نسخه پشتیبان');
      }

      if (inlineVoices.length > 0) {
        await hydrateLocalVoiceCacheFromClips(inlineVoices);
      }
      const serverVoices = await fetchVoiceBundleFromServer();
      if (serverVoices.length > 0) {
        await hydrateLocalVoiceCacheFromClips(serverVoices);
      }
      const freshVoiceIdx = await fetchReadyVoiceClipIndex(true);
      setReadyVoiceClips(freshVoiceIdx);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(VOICE_CLIP_UPDATED_EVENT));
      }

      setSettings(res.settings || loadStoreSettings());
      setProductOverrides(loadProductOverrides());
      setOrders(loadCustomerOrders());
      setRegisteredUsers(loadUserAccounts());
      setPendingSyncFlags(getPendingCloudSyncState());
      setIsSettingsDirty(false);
      isSettingsDirtyRef.current = false;

      if (res.workshopState) {
        setConfig(res.workshopState.config);
        setChecklist(res.workshopState.checklist);
        setCycles(res.workshopState.cycles);
        setSignatories(res.workshopState.signatories);
      }

      void listLocalAppBackupsAsync().then((snaps) => {
        if (snaps.length > 0) setLocalBackups(snaps);
      });

      const restoredVoicesTotal = Math.max(res.restoredVoicesCount || 0, serverVoices.length, Object.keys(freshVoiceIdx).length);
      setBackupStatusMsg(
        `بازگردانی کامل نسخه ${snapshot.createdAtFa} همراه با ${restoredVoicesTotal.toLocaleString('fa-IR')} فایل صوتی انجام و به دیتابیس تلگرام ارسال گردید ✓`
      );
      showSuccessToast('کل اطلاعات و فایل‌های صوتی از نسخه پشتیبان بازگردانی شد ✓');
    } catch (err) {
      setBackupErrorMsg(err instanceof Error ? err.message : 'خطا در بازگردانی نسخه پشتیبان');
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const handleUploadBackupJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupErrorMsg(null);
    setBackupStatusMsg(null);
    try {
      const rawText = await (typeof file.text === 'function'
        ? file.text()
        : new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('خواندن فایل انتخاب‌شده امکان‌پذیر نبود.'));
            reader.readAsText(file, 'utf-8');
          }));
      const snap = parseUploadedBackupJson(rawText);
      await handleRestoreLocalBackup(snap);
    } catch (err) {
      setBackupErrorMsg(err instanceof Error ? err.message : 'فایل انتخاب‌شده یک بک‌آپ معتبر سیستم رُستار نیست.');
    }
  };

  const handleDeleteLocalBackup = (backupId: string) => {
    const remaining = deleteLocalAppBackup(backupId, localBackups);
    setLocalBackups(remaining);
    setBackupStatusMsg('نسخه پشتیبان انتخاب‌شده حذف شد.');
  };

  // Filtered orders
  const filteredOrders = orders.filter(o => {
    const matchStatus = orderFilterStatus === 'all' || o.status === orderFilterStatus;
    const matchSearch = !orderSearch.trim() || 
      o.orderNumber.includes(orderSearch.trim()) ||
      o.customerName.includes(orderSearch.trim()) ||
      o.phoneNumber.includes(orderSearch.trim()) ||
      o.city.includes(orderSearch.trim());
    return matchStatus && matchSearch;
  });

  // Order status badge styling
  const getStatusBadge = (st: OrderStatus) => {
    switch (st) {
      case 'registered':
        return { label: 'در انتظار بررسی', color: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300' };
      case 'confirmed':
        return { label: 'تأیید و صدور پیش‌فاکتور', color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300' };
      case 'processing':
        return { label: 'در حال بارگیری', color: 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-300' };
      case 'shipped':
        return { label: 'ارسال شده (باربری)', color: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-300' };
      case 'delivered':
        return { label: 'تحویل مشتری ✓', color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300' };
      case 'cancelled':
        return { label: 'لغو شده', color: 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-300' };
      default:
        return { label: 'نامشخص', color: 'bg-stone-100 text-stone-800 border-stone-300' };
    }
  };

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'registered').length,
    [orders]
  );
  const nonCancelledOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled'),
    [orders]
  );
  const totalSalesToman = useMemo(
    () => nonCancelledOrders.reduce((sum, o) => sum + (Number(o.finalPayableToman) || 0), 0),
    [nonCancelledOrders]
  );
  const activeCatalogCount = useMemo(
    () => products.filter((p) => !p.isDisabled).length,
    [products]
  );
  const stockAlertStats = useMemo(() => {
    const enabled = products.filter((p) => !p.isDisabled);
    const outOfStock = enabled.filter((p) => !isProductAvailableForSale(p));
    const lowStock = enabled.filter(
      (p) =>
        isProductAvailableForSale(p) &&
        typeof p.stockQuantity === 'number' &&
        p.stockQuantity > 0 &&
        p.stockQuantity <= 10
    );
    return {
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
      totalAlertCount: outOfStock.length + lowStock.length,
    };
  }, [products]);
  const pendingQuestionsCount = useMemo(
    () => (settings.customerQuestions || []).filter((q) => q.status === 'pending').length,
    [settings.customerQuestions]
  );
  const answeredQuestionsCount = useMemo(
    () => (settings.customerQuestions || []).filter((q) => q.status === 'answered').length,
    [settings.customerQuestions]
  );
  const pendingReviewsCount = useMemo(
    () => (settings.customerReviews || []).filter((r) => !r.approved).length,
    [settings.customerReviews]
  );
  const pendingModerationCount = pendingQuestionsCount + pendingReviewsCount;
  const totalNotificationsCount =
    pendingOrdersCount + pendingQuestionsCount + pendingReviewsCount + stockAlertStats.totalAlertCount;

  const urgentRecentOrders = useMemo(() => {
    const registered = orders.filter((o) => o.status === 'registered');
    const others = orders.filter((o) => o.status !== 'registered');
    return [...registered, ...others].slice(0, 6);
  }, [orders]);

  const productionLiveSummary = useMemo(() => {
    const masoudFlags = [
      checklist.tempBelow25,
      checklist.odorClean,
      checklist.moistureTested,
      checklist.wormBioassay24h,
    ];
    const masoudDone = masoudFlags.filter(Boolean).length;
    const masoudTotal = masoudFlags.length;
    const mohammadTotal = cycles.length;
    const mohammadDone = cycles.filter((c) => c.isApplied).length;
    const nextCycle = cycles.find((c) => !c.isApplied) || null;
    return {
      masoudDone,
      masoudTotal,
      masoudPercent: masoudTotal > 0 ? Math.round((masoudDone / masoudTotal) * 100) : 0,
      mohammadDone,
      mohammadTotal,
      mohammadPercent: mohammadTotal > 0 ? Math.round((mohammadDone / mohammadTotal) * 100) : 0,
      nextCycle,
    };
  }, [checklist, cycles]);

  const hasPendingTelegramPublish = Boolean(
    pendingSyncFlags.settings ||
      pendingSyncFlags.products ||
      pendingSyncFlags.workshop ||
      syncState.pendingDomains?.settings ||
      syncState.pendingDomains?.products ||
      syncState.pendingDomains?.workshop
  );
  const githubPagesConnected = Boolean(
    githubServerStatus?.autoConfigured || settings.githubPagesEnabled
  );
  const telegramConnected = syncState.status === 'synced';
  const telegramSyncing = syncState.status === 'syncing';

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('rostar_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  type ProdStationId = typeof prodStation;
  type SettingsSubTabId = typeof settingsSubTab;
  type TelegramSubTabId = typeof telegramSubTab;

  interface CorporateNavLeaf {
    key: string;
    label: string;
    subtitle?: string;
    tab: AdminTabId;
    prodStation?: ProdStationId;
    settingsSubTab?: SettingsSubTabId;
    telegramSubTab?: TelegramSubTabId;
    badge?: string;
    icon: React.ReactNode;
  }

  interface CorporateNavGroup {
    id: string;
    label: string;
    shortDesc: string;
    icon: React.ReactNode;
    badge?: string;
    items: CorporateNavLeaf[];
  }

  const adminDepartmentGroups: CorporateNavGroup[] = [
    {
      id: 'sales_group',
      label: 'فروش و مشتریان',
      shortDesc: 'سفارشات، گزارش مالی، باشگاه و نظرات',
      icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount.toLocaleString('fa-IR') : undefined,
      items: [
        {
          key: 'orders',
          label: 'مدیریت سفارشات و فاکتورها',
          subtitle: 'بررسی، تغییر وضعیت، ویرایش فاکتور و چاپ',
          tab: 'orders',
          badge: orders.length.toLocaleString('fa-IR'),
          icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'analytics',
          label: 'گزارش‌گیری و تحلیل فروش',
          subtitle: 'نمودار درآمد، شهرها و عملکرد اقلام',
          tab: 'analytics',
          icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'loyalty',
          label: 'باشگاه، کد تخفیف و گالری',
          subtitle: 'کدهای تخفیف، سطح وفاداری و پاسخ نظرات',
          tab: 'loyalty',
          badge:
            (settings.customerReviews || []).length > 0
              ? (settings.customerReviews || []).length.toLocaleString('fa-IR')
              : undefined,
          icon: <Gift className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      id: 'store_group',
      label: 'فروشگاه و انبار',
      shortDesc: 'نام فروشگاه، کاتالوگ و موجودی انبار',
      icon: <Store className="w-4 h-4 shrink-0" />,
      badge: activeCatalogCount.toLocaleString('fa-IR'),
      items: [
        {
          key: 'products',
          label: 'کاتالوگ محصولات و قیمت‌ها',
          subtitle: 'بسته‌بندی، قیمت پلکانی و مشخصات فنی',
          tab: 'products',
          badge: activeCatalogCount.toLocaleString('fa-IR'),
          icon: <Tags className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'inventory',
          label: 'کنترل موجودی انبار',
          subtitle: 'به‌روزرسانی سریع موجودی و وضعیت کالاها',
          tab: 'inventory',
          badge:
            stockAlertStats.totalAlertCount > 0
              ? toFa(stockAlertStats.totalAlertCount)
              : undefined,
          icon: <Boxes className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'branding',
          label: 'نام فروشگاه، لوگو و برندینگ',
          subtitle: 'تغییر سراسری نام فروشگاه در کل برنامه',
          tab: 'settings',
          settingsSubTab: 'branding',
          icon: <Palette className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      id: 'content_group',
      label: 'محتوا و پاسخگویی',
      shortDesc: 'سوالات مشتریان، دانشنامه و استودیو صوت',
      icon: <MessageSquare className="w-4 h-4 shrink-0" />,
      badge: pendingQuestionsCount > 0 ? pendingQuestionsCount.toLocaleString('fa-IR') : undefined,
      items: [
        {
          key: 'smart_bot',
          label: 'سوالات مشتریان و پاسخ هوشمند',
          subtitle: 'ثبت جواب مدیر برای نکات طلایی و تنظیمات پاسخ',
          tab: 'smart_bot',
          badge: pendingQuestionsCount > 0 ? pendingQuestionsCount.toLocaleString('fa-IR') : undefined,
          icon: <Bot className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'encyclopedia',
          label: 'دانشنامه و مقالات علمی',
          subtitle: 'مدیریت مقالات باغبانی و نکات طلایی',
          tab: 'encyclopedia',
          icon: <BookOpen className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'voice_backups',
          label: 'استودیو صوت و نسخه‌های پشتیبان',
          subtitle: 'تولید صوت جمنای ۴ لایو، هواشناسی و بکاپ',
          tab: 'settings',
          settingsSubTab: 'voice_backups',
          icon: <Mic className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      id: 'production_group',
      label: 'خط تولید و پرسنل',
      shortDesc: 'بچ فرمولاسیون، پرسنل و ایستگاه‌های کارگاه',
      icon: <Factory className="w-4 h-4 shrink-0" />,
      items: [
        {
          key: 'prod_calculator',
          label: 'ماشین‌حساب بچ و فرمولاسیون',
          subtitle: 'تنظیم خوراک و ظرفیت تولید کارگاه',
          tab: 'production',
          prodStation: 'calculator',
          icon: <Calculator className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_personnel',
          label: 'حقوق، دستمزد و پرسنل',
          subtitle: 'محاسبه حقوق کارگاه و اضافه تولید',
          tab: 'production',
          prodStation: 'personnel',
          icon: <Users className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_masoud',
          label: `ایستگاه ${signatories.precompostSupervisor.split(' ')[0]} (دپو ۵۵°)`,
          subtitle: 'کنترل دپو و پیش‌کمپوست حرارتی',
          tab: 'production',
          prodStation: 'masoud',
          icon: <Flame className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_mohammad',
          label: `ایستگاه ${signatories.bedSupervisor.split(' ')[0]} (بستر کرم)`,
          subtitle: 'گزارش دوره‌های تغذیه و رطوبت بستر',
          tab: 'production',
          prodStation: 'mohammad',
          icon: <FlaskConical className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_certificate',
          label: 'شناسنامه و آنالیز ISIRI',
          subtitle: 'چاپ گواهی آزمایشگاهی و تأییدیه کیفی',
          tab: 'production',
          prodStation: 'certificate',
          icon: <Award className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_timeline',
          label: 'شبیه‌ساز دوره تولید',
          subtitle: 'زمان‌بندی دقیق مراحل تبدیل بستر',
          tab: 'production',
          prodStation: 'timeline',
          icon: <Clock className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_troubleshoot',
          label: 'عیب‌یابی آفات بستر',
          subtitle: 'تشخیص سریع و کنترل آفات کارگاه',
          tab: 'production',
          prodStation: 'troubleshoot',
          icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_ai',
          label: 'دستیار هوش مصنوعی تولید',
          subtitle: 'تحلیل و راهنمای تخصصی فرآیند تولید',
          tab: 'production',
          prodStation: 'ai',
          icon: <Bot className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'prod_science',
          label: 'دانشنامه بیوشیمی کارگاه',
          subtitle: 'مستندات علمی میکروبی و تغذیه‌ای',
          tab: 'production',
          prodStation: 'science',
          icon: <BookOpen className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      id: 'system_group',
      label: 'تنظیمات و شبکه‌ها',
      shortDesc: 'تلگرام، اینستاگرام، حمل‌ونقل، امنیت و گیت‌هاب',
      icon: <Settings className="w-4 h-4 shrink-0" />,
      items: [
        {
          key: 'tg_bot',
          label: 'ربات تلگرام و لینک‌ها',
          subtitle: 'اتصال مینی‌اپ، دستورات ربات و کانال',
          tab: 'telegram',
          telegramSubTab: 'bot',
          icon: <Send className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'social_studio',
          label: 'استودیو اینستاگرام و محتوا',
          subtitle: 'تولید و زمان‌بندی پست کانال و اینستاگرام',
          tab: 'telegram',
          telegramSubTab: 'social_studio',
          icon: <Instagram className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'contacts',
          label: 'اطلاعات تماس، کارگاه و فوتر',
          subtitle: 'موقعیت نقشه، ساعات کاری و متن فوتر',
          tab: 'settings',
          settingsSubTab: 'contacts',
          icon: <Building2 className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'commerce',
          label: 'فروش، حمل‌ونقل و پرداخت',
          subtitle: 'تعرفه باربری، کارت بانکی و ماشین‌حساب',
          tab: 'settings',
          settingsSubTab: 'commerce',
          icon: <Truck className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'security_users',
          label: 'امنیت، کاربران و کلیدهای سرور',
          subtitle: 'مدیریت دسترسی مدیران، مشتریان و API Keys',
          tab: 'settings',
          settingsSubTab: 'security_users',
          icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
        },
        {
          key: 'cloud_github',
          label: 'دیتابیس تلگرام و GitHub Pages',
          subtitle: 'همگام‌سازی ابری و وضعیت استقرار سایت',
          tab: 'settings',
          settingsSubTab: 'cloud_github',
          icon: <Globe className="w-4 h-4 shrink-0" />,
        },
      ],
    },
  ];

  const isLeafActive = (leaf: CorporateNavLeaf): boolean => {
    if (adminTab !== leaf.tab) return false;
    if (leaf.tab === 'production' && leaf.prodStation) return prodStation === leaf.prodStation;
    if (leaf.tab === 'settings' && leaf.settingsSubTab) return settingsSubTab === leaf.settingsSubTab;
    if (leaf.tab === 'telegram' && leaf.telegramSubTab) return telegramSubTab === leaf.telegramSubTab;
    return true;
  };

  const navigateToMenuEntry = (leaf: CorporateNavLeaf, groupId?: string) => {
    setAdminTab(leaf.tab);
    if (leaf.prodStation) setProdStation(leaf.prodStation);
    if (leaf.settingsSubTab) setSettingsSubTab(leaf.settingsSubTab);
    if (leaf.telegramSubTab) setTelegramSubTab(leaf.telegramSubTab);
    if (groupId) {
      setOpenNavGroups({ [groupId]: true });
    }
    setActiveHeaderDropdown(null);
    setMobileMenuOpen(false);
    setIsQuickSearchOpen(false);
    setIsNotifPopoverOpen(false);
  };

  const quickSearchResults = useMemo(() => {
    const q = normalizeDigits(quickPanelSearch.trim()).toLowerCase();
    if (!q) return { sections: [] as Array<{ groupId: string; groupLabel: string; leaf: CorporateNavLeaf }>, orders: [] as CustomerOrder[], products: [] as StoreProduct[] };

    const sections: Array<{ groupId: string; groupLabel: string; leaf: CorporateNavLeaf }> = [];
    for (const grp of adminDepartmentGroups) {
      for (const leaf of grp.items) {
        const hay = `${grp.label} ${leaf.label} ${leaf.subtitle || ''}`.toLowerCase();
        if (hay.includes(q)) {
          sections.push({ groupId: grp.id, groupLabel: grp.label, leaf });
        }
      }
    }
    const matchedOrders = orders
      .filter((o) => {
        const hay = normalizeDigits(
          `${o.orderNumber} ${o.customerName} ${o.phoneNumber} ${o.city}`
        ).toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 4);
    const matchedProducts = products
      .filter((p) => {
        const hay = normalizeDigits(`${p.name} ${p.categoryLabel}`).toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 4);

    return {
      sections: sections.slice(0, 5),
      orders: matchedOrders,
      products: matchedProducts,
    };
  }, [quickPanelSearch, orders, products, pendingOrdersCount, pendingQuestionsCount, activeCatalogCount, stockAlertStats.totalAlertCount, signatories]);

  const activeBreadcrumbText = useMemo(() => {
    if (adminTab === 'overview') return 'داشبورد تحلیلی و عملیاتی';
    for (const grp of adminDepartmentGroups) {
      for (const item of grp.items) {
        if (isLeafActive(item)) {
          return `${grp.label} / ${item.label}`;
        }
      }
    }
    if (adminTab === 'production') return `خط تولید و پرسنل / ایستگاه ${prodStation}`;
    if (adminTab === 'settings') return 'تنظیمات و شبکه‌ها / تنظیمات یکپارچه';
    if (adminTab === 'telegram') return 'تنظیمات و شبکه‌ها / ربات تلگرام و اینستاگرام';
    return 'پنل مدیریت';
  }, [adminTab, prodStation, settingsSubTab, telegramSubTab, signatories]);

  return (
    <div className="space-y-4 text-right animate-fade-in" dir="rtl">
      {/* Unified Executive Top Bar */}
      <header className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs">
        <div
          ref={dropdownRibbonRef}
          className="px-3.5 py-3 sm:px-4 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3"
        >
          {/* Right: Collapse Toggle + Brand + Active Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0 transition-colors"
              aria-label="باز و بسته کردن منو"
              title="منوهای پنل مدیریت"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:inline-flex w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 items-center justify-center shrink-0 transition-colors cursor-pointer"
              aria-label={isSidebarCollapsed ? 'باز کردن منوی کناری' : 'جمع کردن منوی کناری'}
              title={isSidebarCollapsed ? 'باز کردن منوی کناری' : 'جمع کردن منوی کناری'}
            >
              {isSidebarCollapsed ? (
                <PanelRightOpen className="w-4 h-4" />
              ) : (
                <PanelRightClose className="w-4 h-4" />
              )}
            </button>

            <img
              src={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
              alt={activeStoreName}
              onError={(e) => {
                const fallback = resolvePublicAssetUrl('pwa-192x192.png');
                if (!e.currentTarget.dataset.fallbackApplied) {
                  e.currentTarget.dataset.fallbackApplied = '1';
                  e.currentTarget.src = fallback;
                }
              }}
              className="w-9 h-9 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-emerald-950 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold text-stone-900 dark:text-stone-50 truncate max-w-[160px] sm:max-w-[220px]">
                  {activeStoreName}
                </h1>
                <span className="hidden sm:inline text-stone-300 dark:text-stone-700">·</span>
                <span className="hidden sm:inline text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                  مدیریت
                </span>
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-[200px] sm:max-w-[260px]">
                {activeBreadcrumbText}
              </div>
            </div>
          </div>

          {/* Center: Quick Search Input */}
          <div ref={quickSearchRef} className="relative order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:max-w-md min-w-0">
            <Search className="w-4 h-4 text-stone-400 dark:text-stone-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={quickPanelSearch}
              onFocus={() => setIsQuickSearchOpen(true)}
              onChange={(e) => {
                setQuickPanelSearch(e.target.value);
                setIsQuickSearchOpen(true);
              }}
              placeholder="جستجوی سریع در پنل... (بخش، سفارش، کالا)"
              className="w-full h-9 pr-9 pl-8 rounded-xl bg-stone-50 dark:bg-stone-800/90 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500 transition-colors"
            />
            {quickPanelSearch && (
              <button
                type="button"
                onClick={() => setQuickPanelSearch('')}
                className="w-6 h-6 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {isQuickSearchOpen && quickPanelSearch.trim().length > 0 && (
              <div className="absolute right-0 left-0 top-full mt-2 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xl p-2 z-50 max-h-80 overflow-y-auto space-y-2">
                {quickSearchResults.sections.length === 0 &&
                quickSearchResults.orders.length === 0 &&
                quickSearchResults.products.length === 0 ? (
                  <div className="py-5 text-center text-xs text-stone-500 dark:text-stone-400">
                    نتیجه‌ای برای «{quickPanelSearch}» یافت نشد.
                  </div>
                ) : (
                  <>
                    {quickSearchResults.sections.length > 0 && (
                      <div className="space-y-0.5">
                        <div className="px-2.5 py-1 text-[10px] font-bold text-stone-400 dark:text-stone-500">
                          بخش‌های پنل
                        </div>
                        {quickSearchResults.sections.map(({ groupId, groupLabel, leaf }) => (
                          <button
                            key={leaf.key}
                            type="button"
                            onClick={() => {
                              navigateToMenuEntry(leaf, groupId);
                              setQuickPanelSearch('');
                            }}
                            className="w-full text-right px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="flex items-center gap-2 min-w-0 text-xs font-bold text-stone-800 dark:text-stone-100">
                              <span className="text-emerald-700 dark:text-emerald-400">{leaf.icon}</span>
                              <span className="truncate">{leaf.label}</span>
                            </span>
                            <span className="text-[10px] text-stone-400 shrink-0">{groupLabel}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {quickSearchResults.orders.length > 0 && (
                      <div className="space-y-0.5 border-t border-stone-100 dark:border-stone-800 pt-1.5">
                        <div className="px-2.5 py-1 text-[10px] font-bold text-stone-400 dark:text-stone-500">
                          سفارش‌ها
                        </div>
                        {quickSearchResults.orders.map((order) => (
                          <button
                            key={order.orderNumber}
                            type="button"
                            onClick={() => {
                              setSelectedOrder(order);
                              setAdminTab('orders');
                              setOpenNavGroups({ sales_group: true });
                              setIsQuickSearchOpen(false);
                              setQuickPanelSearch('');
                            }}
                            className="w-full text-right px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="min-w-0 text-xs">
                              <span className="font-bold text-stone-800 dark:text-stone-100">{order.customerName}</span>
                              <span className="text-stone-400 mx-1.5">·</span>
                              <span className="text-stone-500 dark:text-stone-400 tabular-nums">#{toFa(order.orderNumber)}</span>
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                              {formatPriceFa(order.finalPayableToman, 'ت')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {quickSearchResults.products.length > 0 && (
                      <div className="space-y-0.5 border-t border-stone-100 dark:border-stone-800 pt-1.5">
                        <div className="px-2.5 py-1 text-[10px] font-bold text-stone-400 dark:text-stone-500">
                          کالاها
                        </div>
                        {quickSearchResults.products.map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            onClick={() => {
                              setAdminTab('products');
                              setOpenNavGroups({ store_group: true });
                              setIsQuickSearchOpen(false);
                              setQuickPanelSearch('');
                            }}
                            className="w-full text-right px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                              {product.name}
                            </span>
                            <span className="text-[10px] text-stone-400 shrink-0">{product.categoryLabel}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Left: Compact Connection Dots, Sync, Notifications, Storefront Button */}
          <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
            {/* Compact Live Status Indicators */}
            <div className="hidden xl:flex items-center gap-2.5 px-2.5 h-9 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700/80 text-[10px] font-semibold text-stone-600 dark:text-stone-300">
              <span
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
                title={githubPagesConnected ? 'GitHub Pages متصل است' : 'GitHub Pages متصل نیست'}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    githubPagesConnected ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <span>GitHub</span>
              </span>
              <span className="w-px h-3 bg-stone-200 dark:bg-stone-700" />
              <span
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
                title={
                  telegramConnected
                    ? 'دیتابیس تلگرام متصل است'
                    : telegramSyncing
                    ? 'در حال همگام‌سازی تلگرام'
                    : 'دیتابیس تلگرام روی ذخیره محلی است'
                }
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    telegramConnected
                      ? 'bg-emerald-500'
                      : telegramSyncing
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                />
                <span>تلگرام</span>
              </span>
            </div>

            {/* Compact Telegram Publish/Sync */}
            <button
              type="button"
              disabled={isPublishingTelegram}
              onClick={async () => {
                setIsPublishingTelegram(true);
                try {
                  const pub = await publishPendingUpdatesToTelegram();
                  setPendingSyncFlags(getPendingCloudSyncState());
                  if (pub.ok) {
                    showSuccessToast('تمامی تغییرات کاتالوگ، تنظیمات و کارگاه در تلگرام منتشر شد ✓');
                  } else {
                    showErrorToast(pub.error || 'خطا در انتشار تغییرات در تلگرام');
                  }
                } finally {
                  setIsPublishingTelegram(false);
                }
              }}
              className={`h-9 px-2.5 sm:px-3 rounded-xl text-[11px] font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 ${
                hasPendingTelegramPublish
                  ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                  : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
              }`}
              title={
                hasPendingTelegramPublish
                  ? 'انتشار تغییرات ذخیره‌شده به تلگرام'
                  : 'همگام‌سازی با تلگرام'
              }
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                {isPublishingTelegram
                  ? 'انتشار...'
                  : hasPendingTelegramPublish
                  ? 'انتشار تلگرام'
                  : 'همگام‌سازی'}
              </span>
            </button>

            {/* Notifications Bell */}
            <div ref={notifPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setIsNotifPopoverOpen((v) => !v)}
                className="relative w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="اعلان‌ها"
                title="اعلان‌های فوری پنل"
              >
                <Bell className="w-4 h-4" />
                {totalNotificationsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none border-2 border-white dark:border-stone-900">
                    {toFa(totalNotificationsCount > 99 ? '99+' : totalNotificationsCount)}
                  </span>
                )}
              </button>

              {isNotifPopoverOpen && (
                <div className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xl p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-2">
                    <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      اعلان‌های عملیاتی
                    </span>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      {toFa(totalNotificationsCount)} مورد
                    </span>
                  </div>

                  {totalNotificationsCount === 0 ? (
                    <div className="py-5 text-center text-xs text-stone-500 dark:text-stone-400">
                      هیچ مورد فوری در انتظار اقدام نیست.
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {pendingOrdersCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setOrderFilterStatus('registered');
                            setAdminTab('orders');
                            setOpenNavGroups({ sales_group: true });
                            setIsNotifPopoverOpen(false);
                          }}
                          className="w-full text-right p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="font-bold text-amber-900 dark:text-amber-300">
                            سفارش‌های در انتظار تماس
                          </span>
                          <span className="font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                            {toFa(pendingOrdersCount)}
                          </span>
                        </button>
                      )}
                      {stockAlertStats.totalAlertCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdminTab('inventory');
                            setOpenNavGroups({ store_group: true });
                            setIsNotifPopoverOpen(false);
                          }}
                          className="w-full text-right p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="font-bold text-rose-900 dark:text-rose-300">
                            کالاهای ناموجود یا کم‌موجود
                          </span>
                          <span className="font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                            {toFa(stockAlertStats.totalAlertCount)}
                          </span>
                        </button>
                      )}
                      {pendingQuestionsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdminTab('smart_bot');
                            setOpenNavGroups({ content_group: true });
                            setIsNotifPopoverOpen(false);
                          }}
                          className="w-full text-right p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 hover:bg-sky-100 dark:hover:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="font-bold text-sky-900 dark:text-sky-300">
                            سوالات بی‌پاسخ مشتریان
                          </span>
                          <span className="font-extrabold text-sky-700 dark:text-sky-400 tabular-nums">
                            {toFa(pendingQuestionsCount)}
                          </span>
                        </button>
                      )}
                      {pendingReviewsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdminTab('loyalty');
                            setOpenNavGroups({ sales_group: true });
                            setIsNotifPopoverOpen(false);
                          }}
                          className="w-full text-right p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="font-bold text-stone-800 dark:text-stone-200">
                            نظرات در انتظار تأیید
                          </span>
                          <span className="font-extrabold text-stone-700 dark:text-stone-300 tabular-nums">
                            {toFa(pendingReviewsCount)}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* View Storefront Button */}
            <button
              type="button"
              onClick={onPreviewCustomerApp}
              className="h-9 whitespace-nowrap shrink-0 px-3 sm:px-3.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              title="مشاهده فروشگاه مشتریان"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">مشاهده فروشگاه</span>
              <span className="sm:hidden">فروشگاه</span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Expandable Menu Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-stone-200 dark:border-stone-800 p-3 bg-white dark:bg-stone-900 rounded-b-2xl space-y-2">
            <button
              type="button"
              onClick={() => {
                setAdminTab('overview');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-colors ${
                adminTab === 'overview'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-100'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>داشبورد اصلی</span>
            </button>

            {adminDepartmentGroups.map((group) => {
              const isExpanded = Boolean(openNavGroups[group.id]);
              return (
                <div
                  key={group.id}
                  className="rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenNavGroups(isExpanded ? {} : { [group.id]: true })
                    }
                    className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800/70 flex items-center justify-between text-xs font-bold text-stone-900 dark:text-stone-100"
                  >
                    <span className="flex items-center gap-2">
                      {group.icon}
                      <span>{group.label}</span>
                      {group.badge && (
                        <span className="tabular-nums text-[10px] text-amber-700 dark:text-amber-400">
                          ({group.badge})
                        </span>
                      )}
                    </span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {isExpanded && (
                    <div className="p-1.5 space-y-1 bg-white dark:bg-stone-900">
                      {group.items.map((leaf) => {
                        const active = isLeafActive(leaf);
                        return (
                          <button
                            key={leaf.key}
                            type="button"
                            onClick={() => navigateToMenuEntry(leaf, group.id)}
                            className={`w-full text-right px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-2 ${
                              active
                                ? 'bg-emerald-700 text-white'
                                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0 truncate">
                              {leaf.icon}
                              <span className="truncate">{leaf.label}</span>
                            </span>
                            {leaf.badge && (
                              <span className="tabular-nums text-[10px] shrink-0">
                                {leaf.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-300">
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${githubPagesConnected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span>GitHub Pages</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    telegramConnected ? 'bg-emerald-500' : telegramSyncing ? 'bg-amber-400' : 'bg-rose-500'
                  }`}
                />
                <span>{telegramConnected ? 'تلگرام متصل' : telegramSyncing ? 'در حال همگام‌سازی' : 'ذخیره محلی'}</span>
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Global Realtime Sync Toast / Confirmation Banner */}
      {settingsSavedMessage && (
        <div className="p-3 bg-emerald-700 text-white rounded-2xl text-xs font-bold flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{settingsSavedMessage}</span>
          </div>
          <span className="text-[10px] bg-emerald-800 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
            همگام با تلگرام و گیت‌هاب
          </span>
        </div>
      )}

      {settingsErrorMessage && (
        <div className="p-3 bg-rose-700 text-white rounded-2xl text-xs font-bold flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{settingsErrorMessage}</span>
          </div>
        </div>
      )}

      {/* Desktop Two-Column Workspace: Collapsible Single-Open Accordion Sidebar + Main Workspace */}
      <div className="flex flex-col lg:flex-row gap-4 sm:gap-5 items-start">
        <aside
          className={`hidden lg:flex flex-col shrink-0 sticky top-20 transition-all duration-200 ${
            isSidebarCollapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-2 border border-stone-200 dark:border-stone-800 space-y-1.5">
            <button
              type="button"
              onClick={() => setAdminTab('overview')}
              title="داشبورد اصلی"
              className={`w-full rounded-xl text-xs font-extrabold transition-colors flex items-center cursor-pointer ${
                isSidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5 gap-2'
              } ${
                adminTab === 'overview'
                  ? 'bg-emerald-700 text-white'
                  : 'text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">داشبورد اصلی</span>}
              </span>
            </button>

            <div className="border-t border-stone-100 dark:border-stone-800 pt-1.5 space-y-1">
              {adminDepartmentGroups.map((group) => {
                const isExpanded = !isSidebarCollapsed && Boolean(openNavGroups[group.id]);
                const hasActiveLeaf = adminTab !== 'overview' && group.items.some((it) => isLeafActive(it));
                return (
                  <div key={group.id} className="space-y-0.5">
                    <button
                      type="button"
                      title={group.label}
                      onClick={() => {
                        if (isSidebarCollapsed) {
                          setIsSidebarCollapsed(false);
                          try {
                            window.localStorage.setItem('rostar_admin_sidebar_collapsed', '0');
                          } catch {
                            // ignore storage errors
                          }
                          setOpenNavGroups({ [group.id]: true });
                          return;
                        }
                        setOpenNavGroups(isExpanded ? {} : { [group.id]: true });
                      }}
                      className={`w-full rounded-xl text-[11px] font-extrabold transition-colors flex items-center cursor-pointer ${
                        isSidebarCollapsed ? 'justify-center px-2 py-2.5 relative' : 'justify-between px-2.5 py-2 gap-2'
                      } ${
                        hasActiveLeaf
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          : isExpanded
                          ? 'bg-stone-100 dark:bg-stone-800/80 text-stone-900 dark:text-stone-100'
                          : 'text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        {group.icon}
                        {!isSidebarCollapsed && <span className="truncate">{group.label}</span>}
                      </span>
                      {!isSidebarCollapsed && (
                        <span className="flex items-center gap-1.5 shrink-0">
                          {group.badge && (
                            <span className="tabular-nums text-[10px] text-amber-700 dark:text-amber-400">
                              {group.badge}
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                      )}
                      {isSidebarCollapsed && group.badge && (
                        <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-amber-500" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="pr-2 space-y-0.5 pt-0.5">
                        {group.items.map((leaf) => {
                          const active = isLeafActive(leaf);
                          return (
                            <button
                              key={leaf.key}
                              type="button"
                              onClick={() => navigateToMenuEntry(leaf, group.id)}
                              className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? leaf.tab === 'telegram'
                                    ? 'bg-sky-700 text-white'
                                    : 'bg-emerald-700 text-white'
                                  : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/80'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0 truncate">
                                {leaf.icon}
                                <span className="truncate">{leaf.label}</span>
                              </span>
                              {leaf.badge && (
                                <span
                                  className={`text-[10px] tabular-nums shrink-0 ${
                                    active ? 'text-white' : 'text-stone-500 dark:text-stone-400'
                                  }`}
                                >
                                  {leaf.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Compact Single-Line GitHub Pages Status Footer */}
            <div className="border-t border-stone-100 dark:border-stone-800 pt-2 mt-1">
              {computedGithubPagesUrl ? (
                <a
                  href={computedGithubPagesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={
                    githubPagesConnected
                      ? 'سایت GitHub Pages متصل است — باز کردن لینک'
                      : 'سایت GitHub Pages'
                  }
                  className={`w-full rounded-xl px-2.5 py-2 text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors flex items-center ${
                    isSidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        githubPagesConnected ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    {!isSidebarCollapsed && (
                      <span className="truncate">GitHub Pages</span>
                    )}
                  </span>
                  {!isSidebarCollapsed && (
                    <ExternalLink className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  )}
                </a>
              ) : (
                <div
                  className={`w-full px-2.5 py-2 text-[11px] font-semibold text-stone-500 dark:text-stone-400 flex items-center ${
                    isSidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
                  }`}
                  title="GitHub Pages پیکربندی نشده"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                    {!isSidebarCollapsed && <span className="truncate">GitHub Pages</span>}
                  </span>
                  {!isSidebarCollapsed && <span className="text-[10px]">غیرفعال</span>}
                </div>
              )}
            </div>
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full space-y-5">

      {/* ===================== TAB 0: EXECUTIVE DASHBOARD OVERVIEW ===================== */}
      {adminTab === 'overview' && (
        <div className="space-y-5">
          {/* Row 1: 4 Equal Symmetric KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
            <button
              type="button"
              onClick={() => {
                setOrderFilterStatus('registered');
                setAdminTab('orders');
                setOpenNavGroups({ sales_group: true });
              }}
              className="text-right h-full bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 hover:border-amber-500/70 dark:hover:border-amber-600/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-stone-600 dark:text-stone-400 leading-snug">
                  سفارش‌های جدید / در انتظار تماس
                </div>
                <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                  {toFa(pendingOrdersCount)}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  از مجموع {toFa(orders.length)} سفارش ثبت‌شده
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminTab('analytics');
                setOpenNavGroups({ sales_group: true });
              }}
              className="text-right h-full bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 hover:border-emerald-500/70 dark:hover:border-emerald-600/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-stone-600 dark:text-stone-400 leading-snug">
                  جمع فروش ثبت‌شده
                </div>
                <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                  {formatPriceFa(totalSalesToman, 'تومان')}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {toFa(nonCancelledOrders.length)} سفارش فعال (بدون لغوشده)
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminTab('inventory');
                setOpenNavGroups({ store_group: true });
              }}
              className={`text-right h-full bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border transition-colors flex flex-col justify-between gap-3 cursor-pointer ${
                stockAlertStats.outOfStockCount > 0
                  ? 'border-rose-300 dark:border-rose-800/80 hover:border-rose-500'
                  : stockAlertStats.lowStockCount > 0
                  ? 'border-amber-300 dark:border-amber-800/80 hover:border-amber-500'
                  : 'border-stone-200 dark:border-stone-800 hover:border-emerald-500/70'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-stone-600 dark:text-stone-400 leading-snug">
                  کالاهای ناموجود یا کم‌موجود
                </div>
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    stockAlertStats.outOfStockCount > 0
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                      : stockAlertStats.lowStockCount > 0
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {stockAlertStats.totalAlertCount > 0 ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Boxes className="w-4 h-4" />
                  )}
                </span>
              </div>
              <div className="space-y-1">
                <div
                  className={`text-2xl font-extrabold tabular-nums ${
                    stockAlertStats.outOfStockCount > 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : stockAlertStats.lowStockCount > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-stone-900 dark:text-stone-100'
                  }`}
                >
                  {toFa(stockAlertStats.totalAlertCount)}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {stockAlertStats.totalAlertCount > 0
                    ? `${toFa(stockAlertStats.outOfStockCount)} ناموجود · ${toFa(stockAlertStats.lowStockCount)} کم‌موجود`
                    : `${toFa(activeCatalogCount)} کالای فعال با موجودی مناسب`}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (pendingQuestionsCount > 0) {
                  setAdminTab('smart_bot');
                  setOpenNavGroups({ content_group: true });
                } else {
                  setAdminTab('loyalty');
                  setOpenNavGroups({ sales_group: true });
                }
              }}
              className="text-right h-full bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 hover:border-sky-500/70 dark:hover:border-sky-600/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-stone-600 dark:text-stone-400 leading-snug">
                  نظرات و سوالات در انتظار تأیید
                </div>
                <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-2xl font-extrabold text-sky-700 dark:text-sky-400 tabular-nums">
                  {toFa(pendingModerationCount)}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                  {toFa(pendingQuestionsCount)} سوال · {toFa(pendingReviewsCount)} نظر · {toFa(answeredQuestionsCount)} منتشرشده
                </div>
              </div>
            </button>
          </div>

          {/* Row 2: 70/30 Split — Urgent Tasks & Recent Orders (Right) + Live Production Status (Left) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Right Column (~67%): Urgent Actions & Recent Orders */}
            <section className="xl:col-span-8 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                    کارهای فوری و سفارش‌های اخیر
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    اولویت‌بندی‌شده بر اساس سفارش‌های در انتظار تماس و جدیدترین ثبت‌ها
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOrderFilterStatus('all');
                    setAdminTab('orders');
                    setOpenNavGroups({ sales_group: true });
                  }}
                  className="shrink-0 whitespace-nowrap text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>همه سفارش‌ها</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {(pendingQuestionsCount > 0 || pendingReviewsCount > 0) && (
                <div className="px-4 sm:px-5 py-2.5 bg-stone-50 dark:bg-stone-800/40 border-b border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-stone-700 dark:text-stone-300 font-semibold tabular-nums">
                    کارهای فوری محتوا: {pendingQuestionsCount > 0 ? `${toFa(pendingQuestionsCount)} سوال بی‌پاسخ` : ''}
                    {pendingQuestionsCount > 0 && pendingReviewsCount > 0 ? ' · ' : ''}
                    {pendingReviewsCount > 0 ? `${toFa(pendingReviewsCount)} نظر در انتظار تأیید` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {pendingQuestionsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdminTab('smart_bot');
                          setOpenNavGroups({ content_group: true });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        پاسخ به سوالات
                      </button>
                    )}
                    {pendingReviewsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdminTab('loyalty');
                          setOpenNavGroups({ sales_group: true });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        بررسی نظرات
                      </button>
                    )}
                  </div>
                </div>
              )}

              {urgentRecentOrders.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12 px-4 text-center space-y-2">
                  <ShoppingCart className="w-8 h-8 text-stone-300 dark:text-stone-700" />
                  <div className="text-xs font-bold text-stone-600 dark:text-stone-400">
                    هنوز سفارشی ثبت نشده است.
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-500">
                    به‌محض ثبت سفارش توسط مشتریان، فهرست پیگیری فوری این‌جا نمایش داده می‌شود.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-stone-800/80 flex-1">
                  {urgentRecentOrders.map((order) => {
                    const badge = getStatusBadge(order.status);
                    return (
                      <div
                        key={order.orderNumber}
                        className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                              {order.customerName}
                            </span>
                            <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                              #{toFa(order.orderNumber)}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${badge.color}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                            <span>{order.city}</span>
                            <span>·</span>
                            <span>{toFa(order.orderDate)}</span>
                            <span>·</span>
                            <span className="font-bold text-stone-700 dark:text-stone-300">
                              {formatPriceFa(order.finalPayableToman, 'تومان')}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(order);
                            setAdminTab('orders');
                            setOpenNavGroups({ sales_group: true });
                          }}
                          className={`self-start sm:self-center shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                            order.status === 'registered'
                              ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                              : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200'
                          }`}
                        >
                          {order.status === 'registered' ? 'بررسی و اقدام' : 'مشاهده فاکتور'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Left Column (~33%): Live Production Line Status */}
            <section className="xl:col-span-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                      وضعیت زنده خط تولید
                    </h2>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                      بچ فعال: {toFa(config.batchCode || 'ثبت‌نشده')}
                    </div>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Factory className="w-4 h-4" />
                  </span>
                </div>

                {/* Station Masoud */}
                <div className="space-y-2.5 pb-4 border-b border-stone-100 dark:border-stone-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          ایستگاه {signatories.precompostSupervisor.split(' ')[0]} (دپو ۵۵°)
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                        {toFa(productionLiveSummary.masoudDone)} از {toFa(productionLiveSummary.masoudTotal)} شاخص کنترل کیفی تکمیل
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                        checklist.isApproved
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {checklist.isApproved ? 'تأیید شده' : 'در حال پایش'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${productionLiveSummary.masoudPercent}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProdStation('masoud');
                      setAdminTab('production');
                      setOpenNavGroups({ production_group: true });
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-[11px] font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>ورود به ایستگاه {signatories.precompostSupervisor.split(' ')[0]}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Station Mohammad */}
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                        <FlaskConical className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          ایستگاه {signatories.bedSupervisor.split(' ')[0]} (بستر کرم)
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                        {toFa(productionLiveSummary.mohammadDone)} از {toFa(productionLiveSummary.mohammadTotal)} دوره تغذیه انجام شده
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg border bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 tabular-nums">
                      {toFa(productionLiveSummary.mohammadPercent)}٪
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${productionLiveSummary.mohammadPercent}%` }}
                    />
                  </div>
                  {productionLiveSummary.nextCycle && (
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      دوره بعدی: نوبت {toFa(productionLiveSummary.nextCycle.cycleNumber)} · روز {toFa(productionLiveSummary.nextCycle.targetDay)} · {toFa(productionLiveSummary.nextCycle.feedKg)} کیلوگرم
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProdStation('mohammad');
                      setAdminTab('production');
                      setOpenNavGroups({ production_group: true });
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-[11px] font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>ورود به ایستگاه {signatories.bedSupervisor.split(' ')[0]}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                <span>زمان دستگاه</span>
                <span>{toFa(deviceClock.timeWithSecStr)} · {toFa(deviceClock.weekdayDateStr)}</span>
              </div>
            </section>
          </div>

          {/* Row 3: Compact Horizontal Quick-Access Tools Bar */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-extrabold text-stone-700 dark:text-stone-300">
                دسترسی سریع به ابزارهای پرکاربرد
              </h2>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                {
                  key: 'quick_calc',
                  title: 'ماشین‌حساب بچ',
                  subtitle: 'فرمولاسیون و ظرفیت',
                  icon: <Calculator className="w-4 h-4 shrink-0" />,
                  onClick: () => {
                    setProdStation('calculator');
                    setAdminTab('production');
                    setOpenNavGroups({ production_group: true });
                  },
                },
                {
                  key: 'quick_inventory',
                  title: 'کنترل موجودی',
                  subtitle: 'موجودی انبار و هشدارها',
                  icon: <Boxes className="w-4 h-4 shrink-0" />,
                  onClick: () => {
                    setAdminTab('inventory');
                    setOpenNavGroups({ store_group: true });
                  },
                },
                {
                  key: 'quick_instagram',
                  title: 'استودیو اینستاگرام',
                  subtitle: 'تولید محتوای شبکه‌ها',
                  icon: <Instagram className="w-4 h-4 shrink-0" />,
                  onClick: () => {
                    setTelegramSubTab('social_studio');
                    setAdminTab('telegram');
                    setOpenNavGroups({ system_group: true });
                  },
                },
                {
                  key: 'quick_analytics',
                  title: 'گزارش فروش',
                  subtitle: 'تحلیل درآمد و اقلام',
                  icon: <BarChart3 className="w-4 h-4 shrink-0" />,
                  onClick: () => {
                    setAdminTab('analytics');
                    setOpenNavGroups({ sales_group: true });
                  },
                },
              ].map((tool) => (
                <button
                  key={tool.key}
                  type="button"
                  onClick={tool.onClick}
                  className="text-right px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-stone-200 dark:border-stone-700/80 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    {tool.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                      {tool.title}
                    </div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                      {tool.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 1: ORDERS MANAGEMENT ===================== */}
      {adminTab === 'orders' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white dark:bg-stone-900 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col md:flex-row items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2 w-full md:w-auto">
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="جستجو با نام خریدار، شماره همراه، شهر، شماره سفارش..."
                className="px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs w-full md:w-80"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto text-xs font-semibold">
              <span className="text-stone-400 text-[11px] whitespace-nowrap">وضعیت:</span>
              {[
                { id: 'all', label: 'همه' },
                { id: 'registered', label: 'در انتظار' },
                { id: 'confirmed', label: 'تایید پیش‌فاکتور' },
                { id: 'processing', label: 'در حال بارگیری' },
                { id: 'shipped', label: 'ارسال شده' },
                { id: 'delivered', label: 'تحویل شد' },
              ].map(st => (
                <button
                  key={st.id}
                  onClick={() => setOrderFilterStatus(st.id)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap text-xs transition-all ${
                    orderFilterStatus === st.id
                      ? 'bg-emerald-800 text-white font-bold'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Orders Table */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-stone-50 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-800">
                  <tr>
                    <th className="p-3.5">عنوان سفارش (تاریخ)</th>
                    <th className="p-3.5">نام خریدار</th>
                    <th className="p-3.5">شماره همراه</th>
                    <th className="p-3.5">مقصد</th>
                    <th className="p-3.5">اقلام سفارش</th>
                    <th className="p-3.5">وزن بار</th>
                    <th className="p-3.5">مبلغ نهایی</th>
                    <th className="p-3.5">وضعیت</th>
                    <th className="p-3.5 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-stone-400">
                        سفارشی یافت نشد.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map(order => {
                      const badge = getStatusBadge(order.status);
                      return (
                        <tr key={order.orderNumber} className="hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors">
                          <td className="p-3.5 font-bold text-stone-800 dark:text-stone-200">
                            <div>سفارش تاریخ {order.orderDate}</div>
                            <div className="text-[10px] text-stone-400 font-mono font-normal mt-0.5">{order.orderNumber}</div>
                          </td>
                          <td className="p-3.5 font-bold text-stone-900 dark:text-stone-100">
                            {order.customerName}
                          </td>
                          <td className="p-3.5 font-mono text-left" dir="ltr">
                            {order.phoneNumber}
                          </td>
                          <td className="p-3.5">
                            {order.city} ({order.province})
                          </td>
                          <td className="p-3.5">
                            <span className="font-bold">{order.items.length} قلم:</span>{' '}
                            {order.items.map(it => `${it.product.name.slice(0, 16)}.. (×${it.quantity})`).join('، ')}
                          </td>
                          <td className="p-3.5 font-mono">
                            {order.totalWeightKg > 1000 
                              ? `${(order.totalWeightKg / 1000).toFixed(2)} تن`
                              : `${order.totalWeightKg} kg`}
                          </td>
                          <td className="p-3.5 font-mono font-bold text-emerald-800 dark:text-emerald-400">
                            {order.finalPayableToman.toLocaleString('fa-IR')} ت
                          </td>
                          <td className="p-3.5">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${badge.color}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setEditStatus(order.status);
                                  setEditTracking(order.trackingNumber || '');
                                  setEditAdminNotes(order.adminNotes || '');
                                  setIsEditingOrderInvoice(false);
                                  setInvoiceDraft(null);
                                  setConfirmDeleteOrderNumber(null);
                                }}
                                className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-300 rounded-lg text-xs font-bold border border-emerald-200"
                              >
                                مدیریت / ویرایش فاکتور
                              </button>
                              <button
                                onClick={() => setInvoiceToPrint(order)}
                                className="px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-700 dark:text-stone-200 rounded-lg text-xs border border-stone-300"
                                title="چاپ پیش‌فاکتور فروش"
                              >
                                🖨️ فاکتور
                              </button>

                              {confirmDeleteOrderNumber === order.orderNumber ? (
                                <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-lg px-1.5 py-0.5">
                                  <button
                                    onClick={() => handleDeleteOrder(order.orderNumber)}
                                    disabled={isDeletingOrder}
                                    className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold disabled:opacity-60"
                                  >
                                    {isDeletingOrder ? '...' : 'حذف قطعی'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteOrderNumber(null)}
                                    disabled={isDeletingOrder}
                                    className="px-1.5 py-0.5 text-stone-600 dark:text-stone-300 text-[10px] font-bold hover:underline"
                                  >
                                    لغو
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteOrderNumber(order.orderNumber)}
                                  className="px-2 py-1 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-400 rounded-lg text-xs font-bold border border-red-200 dark:border-red-800"
                                  title="حذف سفارش"
                                >
                                  🗑️ حذف
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 1B: COMPREHENSIVE ANALYTICS & REPORTING ===================== */}
      {adminTab === 'analytics' && (
        <AdminAnalyticsDashboard
          orders={orders}
          products={products}
          registeredUsers={registeredUsers}
          verifiedTgUsers={verifiedTgUsers}
          formulation={formulation}
          config={config}
          onOpenOrdersTab={() => setAdminTab('orders')}
        />
      )}

      {/* ===================== TAB 2: PRODUCTS & PRICING ===================== */}
      {adminTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                کاتالوگ، تصاویر، وضعیت نمایش، بسته‌بندی و آنالیز فنی محصولات
              </h2>
              <p className="text-xs text-stone-500">
                ویرایش تصویر (آپلود یا هوش مصنوعی)، غیرفعال‌سازی موقت یا حذف کالا، و مدیریت کامل نرخ‌ها و آنالیز فنی.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {deletedProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDeletedProducts((v) => !v)}
                  className="px-3 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-bold border border-stone-300 dark:border-stone-700 flex items-center gap-1.5"
                >
                  <span>♻️</span>
                  <span>کالاهای حذف‌شده ({deletedProducts.length})</span>
                </button>
              )}

              <button
                onClick={handleOpenCreateProduct}
                className="px-4 py-2.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 shrink-0"
              >
                <span>➕</span>
                <span>افزودن محصول جدید به کاتالوگ</span>
              </button>
            </div>
          </div>

          {showDeletedProducts && deletedProducts.length > 0 && (
            <div className="bg-stone-100 dark:bg-stone-900/90 rounded-2xl p-4 border border-stone-300 dark:border-stone-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-stone-800 dark:text-stone-200">
                  ♻️ سطل بازیابی کالاهای حذف‌شده از کاتالوگ
                </h3>
                <button
                  onClick={() => setShowDeletedProducts(false)}
                  className="text-xs text-stone-500 hover:text-stone-800"
                >
                  بستن ✕
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {deletedProducts.map((dp) => (
                  <div
                    key={dp.id}
                    className="bg-white dark:bg-stone-800 rounded-xl p-2.5 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-stone-800 dark:text-stone-200 truncate">{dp.name}</div>
                      <div className="text-[10px] text-stone-400">{dp.categoryLabel}</div>
                    </div>
                    <button
                      onClick={() => handleRestoreProduct(dp.id)}
                      className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-bold shrink-0"
                    >
                      بازگردانی ✓
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map(prod => {
              const unitPrice = prod.baseUnitPriceToman || resolveProductBaseUnitPrice(prod);
              const imgSrc = getProductImageSrc(prod);
              const allCardPhotos = resolveStorefrontGalleryItems(
                prod,
                imgSrc,
                getProductImageAlt(prod, activeStoreName),
                activeStoreName
              );
              return (
                <div
                  key={prod.id}
                  className={`bg-white dark:bg-stone-900 rounded-2xl overflow-hidden border shadow-sm flex flex-col justify-between transition-all ${
                    prod.isDisabled
                      ? 'border-amber-300 dark:border-amber-800 opacity-85'
                      : 'border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div>
                    {/* Product 4:3 Catalog Image Banner */}
                    <div className="relative w-full aspect-[4/3] bg-stone-100 dark:bg-stone-800 overflow-hidden border-b border-stone-200 dark:border-stone-800">
                      <img
                        src={imgSrc}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(prod))}
                        className={`w-full h-full object-cover ${prod.isDisabled ? 'grayscale opacity-75' : ''}`}
                      />
                      <div className="absolute top-2 right-2 flex items-center gap-1 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-950/80 text-emerald-100 backdrop-blur-xs">
                          {prod.categoryLabel}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-900/75 text-amber-200 backdrop-blur-xs">
                          📸 {allCardPhotos.length.toLocaleString('fa-IR')} عکس
                        </span>
                        {prod.isDisabled && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500 text-stone-950 shadow-xs">
                            غیرفعال (مخفی برای مشتری)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenEditProduct(prod, 'info')}
                        className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-stone-900/75 hover:bg-stone-900 text-white text-[10px] font-bold backdrop-blur-xs flex items-center gap-1 shadow-xs"
                        title="تغییر یا ویرایش هوشمند عکس‌های محصول"
                      >
                        <span>🖼️</span>
                        <span>مدیریت عکس‌ها ({allCardPhotos.length.toLocaleString('fa-IR')})</span>
                      </button>
                    </div>
                    {allCardPhotos.length > 1 && (
                      <div className="px-3 pt-2 flex items-center gap-1.5 overflow-x-auto">
                        {allCardPhotos.map((photo, pIdx) => (
                          <button
                            key={`${photo.src}-${pIdx}`}
                            type="button"
                            onClick={() => handleOpenEditProduct(prod, 'info')}
                            className={`relative w-10 h-8 rounded-md overflow-hidden border shrink-0 transition-transform hover:scale-105 ${
                              pIdx === 0
                                ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                                : 'border-stone-200 dark:border-stone-700'
                            }`}
                            title={photo.caption || `تصویر ${(pIdx + 1).toLocaleString('fa-IR')}`}
                          >
                            <img
                              src={photo.src}
                              alt={photo.alt || prod.name}
                              onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(prod))}
                              className="w-full h-full object-cover"
                            />
                            {pIdx === 0 && (
                              <span className="absolute bottom-0 right-0 px-0.5 bg-emerald-700/90 text-white text-[7px] font-bold leading-tight">
                                اصلی
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="p-4 pb-0">
                      <div className="flex items-center justify-between mb-2 gap-1 flex-wrap">
                        <button
                          onClick={() => handleToggleProductDisabled(prod.id)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                            prod.isDisabled
                              ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700 hover:bg-stone-200'
                          }`}
                          title={prod.isDisabled ? 'فعال‌سازی در فروشگاه مشتریان' : 'مخفی کردن از دید مشتریان بدون حذف'}
                        >
                          {prod.isDisabled ? '👁️ فعال‌سازی نمایش' : '🚫 غیرفعال کردن'}
                        </button>
                        <button
                          onClick={() => handleToggleStock(prod.id)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                            prod.inStock
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-red-100 text-red-800 border-red-300'
                          }`}
                        >
                          {prod.inStock ? 'موجود در انبار ✓' : 'اتمام موجودی ✕'}
                        </button>
                      </div>

                      <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        {prod.name}
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-1 line-clamp-2">
                        {prod.tagline}
                      </p>

                      {unitPrice > 0 && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800 font-mono">
                          <span>قیمت پایه هر {prod.baseUnitLabel || 'کیلوگرم'}:</span>
                          <span>{unitPrice.toLocaleString('fa-IR')} ت</span>
                        </div>
                      )}

                      {/* Packaging List preview */}
                      <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 space-y-1.5">
                        <div className="text-[10px] font-bold text-stone-400">بسته‌بندی‌ها و نرخ مصوب:</div>
                        {prod.packagingOptions.map(pkg => {
                          const refOrig = pkg.originalPriceToman && pkg.originalPriceToman > pkg.priceToman
                            ? pkg.originalPriceToman
                            : unitPrice > 0 && pkg.nominalWeightKg > 0 && unitPrice * pkg.nominalWeightKg > pkg.priceToman
                            ? Math.round(unitPrice * pkg.nominalWeightKg)
                            : 0;
                          const discPct = pkg.discountPercent || (refOrig > pkg.priceToman ? Math.round(((refOrig - pkg.priceToman) / refOrig) * 1000) / 10 : 0);

                          return (
                            <div key={pkg.id} className="flex justify-between items-center text-xs bg-stone-50 dark:bg-stone-800/60 p-1.5 rounded-lg gap-2">
                              <span className="text-stone-700 dark:text-stone-300 truncate">{pkg.title || pkg.weightOrVolume}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {discPct > 0 && (
                                  <span className="text-[9px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-mono">
                                    {discPct}٪ تخفیف
                                  </span>
                                )}
                                <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">
                                  {pkg.priceToman.toLocaleString('fa-IR')} ت
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Specs quick summary */}
                      <div className="mt-2.5 text-[10px] text-stone-500 flex items-center justify-between">
                        <span>آنالیز فنی: <strong>{prod.specs.length}</strong> شاخص</span>
                        <button
                          onClick={() => handleOpenEditProduct(prod, 'specs')}
                          className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline"
                        >
                          ویرایش آنالیز فنی
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="m-4 mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-stone-400 font-mono">
                      موجودی: {prod.stockQuantity} {prod.stockUnit}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {confirmDeleteProdId === prod.id ? (
                        <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-xl px-1.5 py-1">
                          <button
                            onClick={() => handleDeleteProduct(prod.id)}
                            className="px-2 py-0.5 bg-red-600 text-white rounded-lg text-[10px] font-bold"
                          >
                            حذف قطعی؟
                          </button>
                          <button
                            onClick={() => setConfirmDeleteProdId(null)}
                            className="px-1.5 py-0.5 text-stone-500 text-[10px] font-bold"
                          >
                            لغو
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteProdId(prod.id)}
                          className="px-2.5 py-1.5 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-400 rounded-xl text-xs font-bold border border-red-200 dark:border-red-800"
                          title="حذف کالا از کاتالوگ"
                        >
                          🗑️ حذف
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenEditProduct(prod, 'info')}
                        className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                      >
                        <span>✏️</span>
                        <span>ویرایش کامل</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: INVENTORY CONTROL ===================== */}
      {adminTab === 'inventory' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-sm">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-1">
              کنترل فیزیکی موجودی انبار کارگاه {activeStoreName}
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              تمامی تغییرات نام، قیمت و موجودی انبار (تعداد کیسه، تن یا گالن) بلافاصله و به صورت ریل‌تایم در پایگاه داده تلگرام ثبت و در لحظه برای مشتریان وب‌اپ، ربات و مینی‌اپ منتشر می‌گردد.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                  <tr>
                    <th className="p-3">نام فرآورده</th>
                    <th className="p-3">دسته‌بندی</th>
                    <th className="p-3">واحد انبارداری</th>
                    <th className="p-3">تعداد / مقدار موجود</th>
                    <th className="p-3">وضعیت فروش و نمایش</th>
                    <th className="p-3 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {products.map(prod => (
                    <tr key={prod.id} className={`hover:bg-stone-50 dark:hover:bg-stone-800/40 ${prod.isDisabled ? 'opacity-70' : ''}`}>
                      <td className="p-3 font-bold text-stone-900 dark:text-stone-100">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={getProductImageSrc(prod)}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(prod))}
                            className="w-10 h-8 rounded-lg object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                          />
                          <div>
                            <div>{prod.name}</div>
                            {prod.isDisabled && (
                              <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                                غیرفعال (مخفی برای مشتری)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                          {prod.categoryLabel}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-stone-600 dark:text-stone-400">
                        {prod.stockUnit || 'کیسه'}
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={stockDrafts[prod.id] !== undefined ? stockDrafts[prod.id] : prod.stockQuantity}
                          onChange={(e) => {
                            const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                            handleUpdateStockQuantity(prod.id, cleaned === '' ? 0 : parseInt(cleaned, 10));
                          }}
                          onFocus={(e) => e.target.select()}
                          onBlur={() => {
                            if (stockDebounceTimersRef.current[prod.id]) {
                              clearTimeout(stockDebounceTimersRef.current[prod.id]);
                              delete stockDebounceTimersRef.current[prod.id];
                              const val = stockDrafts[prod.id] !== undefined ? stockDrafts[prod.id] : prod.stockQuantity;
                              commitStockQuantity(prod.id, val);
                            }
                          }}
                          className="w-24 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono font-bold text-xs text-center"
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => handleToggleStock(prod.id)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                              prod.inStock
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-red-100 text-red-800 border-red-300'
                            }`}
                          >
                            {prod.inStock ? '✓ موجود' : '✕ ناموجود'}
                          </button>
                          <button
                            onClick={() => handleToggleProductDisabled(prod.id)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                              prod.isDisabled
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-stone-100 text-stone-700 border-stone-300'
                            }`}
                          >
                            {prod.isDisabled ? 'مخفی در فروشگاه' : 'نمایش عمومی'}
                          </button>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => handleOpenEditProduct(prod)}
                          className="text-emerald-800 dark:text-emerald-400 hover:underline font-bold"
                        >
                          ویرایش جزییات
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 4: PRODUCTION & FORMULATION SUITE (Sub-module) ===================== */}
      {adminTab === 'production' && (
        <div className="space-y-4">
          {/* Station Sub-Navigation Pills */}
          <div className="bg-white dark:bg-stone-900 p-2 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center gap-1.5 overflow-x-auto text-xs font-semibold shadow-xs">
            {[
              { id: 'calculator', label: 'ماشین‌حساب بچ و فرمولاسیون', icon: '🧮' },
              { id: 'personnel', label: 'حقوق و دستمزد و پرسنل', icon: '💼' },
              { id: 'masoud', label: `ایستگاه ${signatories.precompostSupervisor.split(' ')[0]} (دپو ۵۵°)`, icon: '🔥' },
              { id: 'mohammad', label: `ایستگاه ${signatories.bedSupervisor.split(' ')[0]} (بستر کرم)`, icon: '🪱' },
              { id: 'certificate', label: 'شناسنامه و آنالیز ISIRI', icon: '📜' },
              { id: 'timeline', label: 'شبیه‌ساز دوره تولید', icon: '⏱️' },
              { id: 'troubleshoot', label: 'عیب‌یابی آفات بستر', icon: '⚠️' },
              { id: 'ai', label: 'دستیار هوش مصنوعی', icon: '🤖' },
              { id: 'science', label: 'دانشنامه بیوشیمی', icon: '📖' },
            ].map(st => (
              <button
                key={st.id}
                onClick={() => setProdStation(st.id as any)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  prodStation === st.id
                    ? 'bg-emerald-800 text-white font-bold shadow-sm'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <span>{st.icon}</span>
                <span>{st.label}</span>
              </button>
            ))}
          </div>

          {/* Active Station View */}
          <div className="mt-2">
            {prodStation === 'calculator' && (
              <BatchCalculator
                config={config}
                setConfig={setConfig}
                formulation={formulation}
                products={products}
                onConfirmSaveFormula={onConfirmWorkshopFormula}
                onNavigateToMasoud={() => setProdStation('masoud')}
                onNavigateToMohammad={() => setProdStation('mohammad')}
                onOpenPersonnelModal={onOpenPersonnelModal}
              />
            )}

            {prodStation === 'personnel' && (
              <PayrollDesktopDashboard
                personnelList={config.personnelList || []}
                laborLawConfig={config.laborLawConfig}
                payrollPeriod={config.payrollPeriod}
                monthlyProductionCapacityKg={config.monthlyProductionCapacityKg}
                workshopName={activeStoreName}
                onUpdatePayrollState={(next) => {
                  setConfig((prev) => ({
                    ...prev,
                    personnelList: next.personnelList,
                    laborLawConfig: next.laborLawConfig,
                    payrollPeriod: next.payrollPeriod,
                  }));
                }}
              />
            )}

            {prodStation === 'masoud' && (
              <MasoudStation
                formulation={formulation}
                batchCode={config.batchCode}
                checklist={checklist}
                setChecklist={setChecklist}
                supervisorName={signatories.precompostSupervisor}
                onProceedToMohammad={() => setProdStation('mohammad')}
              />
            )}

            {prodStation === 'mohammad' && (
              <MohammadStation
                formulation={formulation}
                batchCode={config.batchCode}
                isMasoudApproved={checklist.isApproved}
                cycles={cycles}
                setCycles={setCycles}
                supervisorName={signatories.bedSupervisor}
                onNavigateToCertificate={() => setProdStation('certificate')}
                onNavigateToTroubleshoot={() => setProdStation('troubleshoot')}
              />
            )}

            {prodStation === 'certificate' && (
              <LabCertificate
                config={config}
                formulation={formulation}
                signatories={signatories}
                setSignatories={setSignatories}
                onPrint={onPrintCertificate}
              />
            )}

            {prodStation === 'timeline' && (
              <ProcessTimeline formulation={formulation} />
            )}

            {prodStation === 'troubleshoot' && (
              <TroubleshootingGuide />
            )}

            {prodStation === 'ai' && (
              <AiAssistant
                config={config}
                formulation={formulation}
              />
            )}

            {prodStation === 'science' && (
              <ScienceDeepDive />
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 5: INTEGRATED SETTINGS & TELEGRAM REALTIME DB ===================== */}
      {adminTab === 'settings' && (
        <div className="space-y-4">
          {/* Structured 5 Sub-Tabs Navigation for Settings */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-2 border border-stone-200 dark:border-stone-800 flex items-center gap-1.5 overflow-x-auto scrollbar-none text-xs font-bold">
            {[
              { id: 'branding' as const, icon: '🎨', label: 'هویت، لوگو و مهر' },
              { id: 'contacts' as const, icon: '👔', label: 'مدیریت، تماس و کارگاه' },
              { id: 'commerce' as const, icon: '🚚', label: 'فروش، حمل‌ونقل و پرداخت' },
              { id: 'security_users' as const, icon: '🔒', label: 'امنیت، کاربران و Secrets' },
              { id: 'cloud_github' as const, icon: '🌐', label: 'دیتابیس تلگرام و GitHub Pages' },
              { id: 'voice_backups' as const, icon: '🎙️', label: 'استودیو صوت و بکاپ' },
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSettingsSubTab(sub.id)}
                className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 ${
                  settingsSubTab === sub.id
                    ? 'bg-emerald-800 text-white'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <span>{sub.icon}</span>
                <span>{sub.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSaveSettings} className="bg-white dark:bg-stone-900 rounded-2xl p-5 sm:p-6 border border-stone-200 dark:border-stone-800 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
              <div>
                <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>⚙️</span>
                  <span>تنظیمات یکپارچه فروشگاه، امنیت و پایگاه داده زنده تلگرام</span>
                </h2>
                <p className="text-xs text-stone-500 mt-1">
                  کلیه تغییرات محصولات، قیمت‌ها، تنظیمات و سفارشات به صورت ریل‌تایم و بدون محدودیت در پایگاه داده تلگرام مدیر و نسخه GitHub Pages همگام می‌شوند.
                </p>
              </div>
              {isSettingsDirty && (
                <span className="px-3 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 text-[11px] font-bold whitespace-nowrap shrink-0">
                  تغییرات ذخیره نشده — دکمه ذخیره را بزنید
                </span>
              )}
            </div>

            {/* Section 1: App Branding & Publish Logo */}
            {settingsSubTab === 'branding' && (
            <div className="space-y-4 pt-1">
              <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                <span>🎨</span>
                <span>۱. هویت بصری، عنوان و لوگوی برنامه (بخش انتشار / Publish)</span>
                <FieldHelpTooltip text="تنظیمات هویت بصری شامل نام فروشگاه، شعار هدر، لوگوی اصلی، مهر پیش‌فاکتور، نشان اعتبار و مشخصات آیکون برنامه نصب‌شده (PWA) است و به‌صورت زنده در کل سامانه اعمال می‌شود." />
              </h3>

              {/* Global Store Name Control Panel (Moved from Overview to Branding Tab) */}
              <div className="bg-stone-50/70 dark:bg-stone-800/40 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-700 space-y-4">
                <div className="flex items-center gap-2.5 border-b border-stone-200/80 dark:border-stone-700 pb-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                      نام فروشگاه (تنظیم سراسری در کل بخش‌های برنامه)
                    </h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      با تغییر نام فروشگاه در این بخش، عنوان فروشگاه هم‌زمان در محصولات، هواشناسی، باشگاه گالری، دانشنامه و مقالات به‌روزرسانی می‌شود.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
                  <div className="md:col-span-5">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      نام رسمی فروشگاه
                    </label>
                    <input
                      type="text"
                      value={settings.storeName ?? settings.workshopName}
                      onChange={(e) => handleSettingChange('storeName', e.target.value)}
                      placeholder="مثال: فروشگاه و کارگاه رُستار"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      شعار زیرعنوان هدر (Tagline)
                    </label>
                    <input
                      type="text"
                      value={settings.appTagline || ''}
                      onChange={(e) => handleSettingChange('appTagline', e.target.value)}
                      placeholder="بیش از ۱۵ سال تجربه"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="button"
                      disabled={isSavingStoreNameQuick}
                      onClick={handleQuickSaveStoreName}
                      className="w-full px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Save className="w-4 h-4 shrink-0" />
                      <span>{isSavingStoreNameQuick ? 'در حال ذخیره...' : 'ذخیره و اعمال سراسری'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                  {[
                    { label: 'بخش محصولات و سبد خرید', value: activeStoreName },
                    { label: 'ویجت هواشناسی کشاورزی', value: activeStoreName },
                    { label: 'باشگاه مشتریان و گالری', value: activeStoreName },
                    { label: 'دانشنامه، مقالات و نکات طلایی', value: activeStoreName },
                  ].map((target) => (
                    <div
                      key={target.label}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700/80"
                    >
                      <div className="text-[10px] text-stone-500 dark:text-stone-400">{target.label}</div>
                      <div className="font-bold text-stone-800 dark:text-stone-200 truncate mt-0.5">
                        {target.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                  alt="لوگوی برنامه"
                  onError={(e) => {
                    const fallback = resolvePublicAssetUrl('pwa-192x192.png');
                    if (!e.currentTarget.dataset.fallbackApplied) {
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = fallback;
                    }
                  }}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-600/40 bg-emerald-950 shadow-md shrink-0"
                />
                <div className="flex-1 space-y-2 text-xs">
                  <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <span>لوگوی اصلی سامانه، آیکون کل برنامه و مهر فروشگاه</span>
                    <FieldHelpTooltip text="تصویر لوگو را به فرمت PNG یا JPG آپلود کنید. این تصویر در نوار بالای سایت، پنجره ورود، فاکتورها و فایل پیام‌رسان نمایش داده می‌شود." />
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                    این لوگو به صورت یکپارچه در نوار بالای سایت، پنجره‌های ورود و نصب، آیکون مرورگر/موبایل (PWA)، اپلیکیشن مشتریان و در صورت انتخاب به عنوان مهر فروشگاه در پیش‌فاکتورها نمایش داده می‌شود.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors inline-flex items-center gap-1.5">
                      <span>📤</span>
                      <span>آپلود لوگوی جدید</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileUpload}
                        className="hidden"
                      />
                    </label>
                    {settings.appLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => handleSettingChange('appLogoDataUrl', '')}
                        className="px-3 py-2 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-700 dark:text-stone-200 font-bold rounded-xl text-xs"
                      >
                        بازگردانی به لوگوی پیش‌فرض Publish
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Editable Independent Store Seal Section (Not tied to app logo by default) */}
              <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <span>🔖</span>
                      <span>مهر معتبر فروشگاه در پیش‌فاکتورها (قابل ویرایش و مستقل از لوگو)</span>
                      <FieldHelpTooltip text="مهر پایین پیش‌فاکتورهای چاپی مشتریان و مدیریت. می‌توانید مهر متنی با جوهر رنگی بسازید یا تصویر مهر اسکن‌شده مجموعه را آپلود کنید." />
                    </div>
                    <p className="text-[11px] text-emerald-800/80 dark:text-emerald-400 mt-0.5">
                      می‌توانید عنوان، متن خط دوم، شناسه، رنگ جوهر یا تصویر مهر فروشگاه را به دلخواه بدون وابستگی به لوگوی برنامه ویرایش کنید.
                    </p>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-stone-900 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 shrink-0">
                    <input
                      type="checkbox"
                      checked={settings.enableInvoiceSeal ?? true}
                      onChange={(e) => handleSettingChange('enableInvoiceSeal', e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    <span>درج مهر در فاکتورها</span>
                    <FieldHelpTooltip text="در صورت فعال بودن، مهر فروشگاه در قسمت پایانی تمام پیش‌فاکتورهای قابل چاپ مشتریان و پنل مدیر درج می‌شود." />
                  </label>
                </div>

                {(settings.enableInvoiceSeal ?? true) && (
                  <div className="flex flex-col md:flex-row items-center gap-5 pt-2 border-t border-emerald-200/60 dark:border-emerald-800/60">
                    {/* Live Preview */}
                    <div className="shrink-0 flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800">
                      <span className="text-[10px] font-bold text-stone-500">پیش‌نمایش زنده مهر</span>
                      <StoreSealBadge
                        settings={settings}
                        appLogoSrc={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                        size="md"
                      />
                    </div>

                    {/* Stamp Mode & Editable Fields */}
                    <div className="flex-1 w-full space-y-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { id: 'text_stamp' as const, label: 'مهر نوشتاری قابل ویرایش (بدون لوگو)' },
                          { id: 'custom_image' as const, label: 'تصویر مهر اختصاصی آپلودی' },
                          { id: 'logo' as const, label: 'استفاده از لوگوی برنامه در مهر' },
                        ].map((m) => {
                          const currentMode = settings.invoiceSealMode || 'text_stamp';
                          const active = currentMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                handleSettingChange('invoiceSealMode', m.id);
                                handleSettingChange('useLogoAsInvoiceSeal', m.id === 'logo');
                              }}
                              className={`px-3 py-1.5 rounded-xl font-bold border transition-all text-[11px] ${
                                active
                                  ? 'bg-emerald-800 border-emerald-800 text-white shadow-xs'
                                  : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50'
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                        <FieldHelpTooltip text="انتخاب کنید مهر پیش‌فاکتور به‌صورت نوشتاری و کد استاندارد رسم شود یا از تصویر مهر آپلودی/لوگوی فروشگاه استفاده شود." />
                      </div>

                      {(settings.invoiceSealMode || 'text_stamp') === 'custom_image' ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <label className="cursor-pointer px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs inline-flex items-center gap-1.5">
                            <span>📤</span>
                            <span>آپلود تصویر مهر اختصاصی</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleCustomSealImageUpload}
                              className="hidden"
                            />
                          </label>
                          {settings.invoiceSealImageDataUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                handleSettingChange('invoiceSealImageDataUrl', '');
                                handleSettingChange('invoiceSealMode', 'text_stamp');
                              }}
                              className="px-3 py-2 bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold rounded-xl text-xs"
                            >
                              حذف تصویر مهر
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                              <span>عنوان اصلی داخل مهر</span>
                              <FieldHelpTooltip text="نام مجموعه یا برند که در خط بالا یا وسط دایره مهر چاپ می‌شود." />
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceSealTitle ?? settings.workshopName}
                              onChange={(e) => handleSettingChange('invoiceSealTitle', e.target.value)}
                              placeholder="رُستار"
                              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                              <span>متن خط دوم مهر</span>
                              <FieldHelpTooltip text="عبارت تکمیلی زیر عنوان مهر (مثلاً مهر معتبر تایید فروش و بارگیری)." />
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceSealSubtitle ?? 'مهر معتبر تایید فروش و بارگیری'}
                              onChange={(e) => handleSettingChange('invoiceSealSubtitle', e.target.value)}
                              placeholder="مهر معتبر تایید فروش و بارگیری"
                              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                              <span>کد ثبت / شماره مجوز مهر</span>
                              <FieldHelpTooltip text="شماره استاندارد ملی یا کد مجوز که در پایین کادر مهر درج می‌شود." />
                            </label>
                            <input
                              type="text"
                              value={settings.invoiceSealCode ?? 'ISIRI 13724'}
                              onChange={(e) => handleSettingChange('invoiceSealCode', e.target.value)}
                              placeholder="ISIRI 13724"
                              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-mono"
                            />
                          </div>
                        </div>
                      )}

                      {(settings.invoiceSealMode || 'text_stamp') !== 'custom_image' && (
                        <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                          <span className="text-[10.5px] font-bold text-stone-600 dark:text-stone-400 flex items-center gap-1">
                            <span>رنگ جوهر مهر:</span>
                            <FieldHelpTooltip text="رنگ خطوط و نوشته‌های مهر در پیش‌فاکتور چاپی." />
                          </span>
                          {[
                            { hex: '#065f46', label: 'سبز تیره' },
                            { hex: '#1d4ed8', label: 'آبی اداری' },
                            { hex: '#9f1239', label: 'زرشکی' },
                            { hex: '#1c1917', label: 'مشکی' },
                          ].map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => handleSettingChange('invoiceSealColor', c.hex)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 ${
                                (settings.invoiceSealColor || '#065f46') === c.hex
                                  ? 'ring-2 ring-emerald-500 border-stone-900 dark:border-white bg-white dark:bg-stone-900'
                                  : 'bg-white/70 dark:bg-stone-800 border-stone-300 dark:border-stone-700'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full inline-block"
                                style={{ backgroundColor: c.hex }}
                              />
                              <span>{c.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Editable Storefront Trust Badge (Defaults to App Logo, customizable) */}
              <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 space-y-4">
                <div>
                  <div className="text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <span>🛡️</span>
                    <span>نشان اعتبار پایین صفحه محصولات (بخش نشان اعتبار و نصب اپلیکیشن)</span>
                    <FieldHelpTooltip text="تصویر یا لوگویی که در فوتر فروشگاه کنار لینک نصب سریع اپلیکیشن به مشتریان نمایش داده می‌شود (مثلاً لوگوی برند یا نماد اعتماد)." />
                  </div>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                    به صورت پیش‌فرض لوگوی اصلی برنامه به عنوان نشان اعتبار نمایش داده می‌شود و در صورت نیاز می‌توانید تصویر دلخواه (مثل ای‌نماد یا لوگوی مجوز) یا مهر کارگاه را جایگزین کنید.
                  </p>
                </div>

                <div className="flex flex-col md:flex-row items-center gap-5 pt-2 border-t border-amber-200/60 dark:border-amber-800/60">
                  {/* Live Trust Badge Preview */}
                  <div className="shrink-0 flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800 min-w-[128px]">
                    <span className="text-[10px] font-bold text-stone-500">پیش‌نمایش نشان اعتبار</span>
                    {(settings.trustBadgeMode || 'app_logo') === 'invoice_seal' ? (
                      <StoreSealBadge
                        settings={settings}
                        appLogoSrc={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                        size="sm"
                      />
                    ) : (
                      <img
                        src={
                          (settings.trustBadgeMode || 'app_logo') === 'custom_image' && settings.trustBadgeImageDataUrl
                            ? resolveAssetOrApiUrl(settings.trustBadgeImageDataUrl, 'pwa-192x192.png')
                            : resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')
                        }
                        alt={settings.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه'}
                        onError={(e) => applyImageFallback(e, 'pwa-192x192.png')}
                        className="w-16 h-16 rounded-2xl object-contain bg-white border border-stone-200 dark:border-stone-700 p-1 shadow-xs"
                      />
                    )}
                    <span className="text-[10px] font-bold text-stone-700 dark:text-stone-300 text-center max-w-[120px] truncate">
                      {settings.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه'}
                    </span>
                  </div>

                  {/* Mode Selection & Upload Controls */}
                  <div className="flex-1 w-full space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { id: 'app_logo' as const, label: 'لوگوی برنامه (پیش‌فرض)' },
                        { id: 'custom_image' as const, label: 'آپلود تصویر نشان اختصاصی' },
                        { id: 'invoice_seal' as const, label: 'استفاده از مهر فاکتور کارگاه' },
                      ].map((m) => {
                        const active = (settings.trustBadgeMode || 'app_logo') === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSettingChange('trustBadgeMode', m.id)}
                            className={`px-3 py-1.5 rounded-xl font-bold border transition-all text-[11px] ${
                              active
                                ? 'bg-emerald-800 border-emerald-800 text-white shadow-xs'
                                : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                      <FieldHelpTooltip text="منبع تصویر بخش نشان اعتبار پایین فروشگاه را مشخص کنید." />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                          <span>عنوان زیر نشان اعتبار</span>
                          <FieldHelpTooltip text="متن توضیح کوتاهی که زیر تصویر نشان اعتبار نمایش داده می‌شود." />
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={settings.trustBadgeTitle ?? 'نشان اعتبار و اصالت فروشگاه'}
                          onChange={(e) => handleSettingChange('trustBadgeTitle', e.target.value)}
                          placeholder="نشان اعتبار و اصالت فروشگاه"
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="cursor-pointer px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs inline-flex items-center gap-1.5">
                          <span>📤</span>
                          <span>آپلود تصویر نشان اعتبار</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleTrustBadgeImageUpload}
                            className="hidden"
                          />
                        </label>
                        {settings.trustBadgeImageDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSettingChange('trustBadgeImageDataUrl', '');
                              handleSettingChange('trustBadgeMode', 'app_logo');
                            }}
                            className="px-3 py-2 bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold rounded-xl text-xs"
                          >
                            بازگردانی به لوگو برنامه
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نام فروشگاه / عنوان اصلی برنامه (تغییر سراسری)</span>
                    <FieldHelpTooltip text="تغییر این فیلد هم‌زمان نام فروشگاه را در محصولات، هواشناسی، باشگاه گالری، دانشنامه و مقالات و سربرگ فاکتورها تغییر می‌دهد." />
                  </label>
                  <input
                    type="text"
                    value={settings.storeName ?? settings.workshopName}
                    onChange={(e) => handleSettingChange('storeName', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-bold"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>شعار و عنوان فرعی برنامه (Tagline)</span>
                    <FieldHelpTooltip text="توضیح یک‌خطی زیر نام برند در هدر فروشگاه و پیش‌فاکتورهای فروش." />
                  </label>
                  <input
                    type="text"
                    value={settings.appTagline || ''}
                    onChange={(e) => handleSettingChange('appTagline', e.target.value)}
                    placeholder="سامانه جامع فروشگاه و کارگاه زیست‌فناوری"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>متن نوار استاندارد بالای فروشگاه مشتریان (نمایش در بنر کاتالوگ)</span>
                    <FieldHelpTooltip text="متن نشان بالای صفحه نخست فروشگاه مشتریان برای اعلام استاندارد کیفی و ارسال مستقیم." />
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={settings.storeHeroBadgeText ?? 'تولید استاندارد ISIRI · ارسال مستقیم از کارگاه'}
                    onChange={(e) => handleSettingChange('storeHeroBadgeText', e.target.value)}
                    placeholder="تولید استاندارد ISIRI · ارسال مستقیم از کارگاه"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>
              </div>

              {/* Installed App (PWA) Dedicated Name & Icon Settings */}
              <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-bold text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
                    <span>📲</span>
                    <span>ویرایش نام و آیکون نسخه نصب‌شده برنامه (آیکون صفحه اصلی موبایل / PWA)</span>
                    <FieldHelpTooltip text="نام کوتاه و آیکونی که هنگام افزودن وب‌اپلیکیشن به صفحه اصلی گوشی (Add to Home Screen) نمایش داده می‌شود." />
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-semibold">
                    نمای آیکون گوشی
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Live Home-Screen App Shortcut Mock Preview */}
                  <div className="shrink-0 flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white/90 dark:bg-stone-900 border border-sky-200 dark:border-sky-800 min-w-[116px] shadow-xs">
                    <img
                      src={resolveAssetOrApiUrl(settings.pwaAppIconDataUrl || settings.appLogoDataUrl, 'pwa-192x192.png')}
                      alt="آیکون نسخه نصب‌شده"
                      onError={(e) => applyImageFallback(e, 'pwa-192x192.png')}
                      className="w-14 h-14 rounded-2xl object-cover border border-stone-200 dark:border-stone-700 shadow-sm bg-emerald-950"
                    />
                    <span className="text-[10px] font-bold text-stone-800 dark:text-stone-200 max-w-[100px] truncate text-center">
                      {(settings.pwaAppName || activeStoreName || 'ورمیکمپوست رُستار').slice(0, 24)}
                    </span>
                  </div>

                  <div className="flex-1 w-full space-y-2.5">
                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>نام نمایشی برنامه پس از نصب روی گوشی (زیر آیکون برنامه):</span>
                        <FieldHelpTooltip text="بهتر است زیر ۲۴ کاراکتر و خوانا باشد تا روی صفحه اصلی موبایل قطع نشود." />
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={settings.pwaAppName || ''}
                        onChange={(e) => handleSettingChange('pwaAppName', e.target.value)}
                        placeholder="مثال: ورمیکمپوست رُستار"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-3.5 py-2 bg-sky-700 hover:bg-sky-600 text-white font-bold rounded-xl text-xs shadow-xs transition-colors inline-flex items-center gap-1.5">
                        <span>🖼️</span>
                        <span>آپلود آیکون اختصاصی نسخه نصب‌شده</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePwaIconFileUpload}
                          className="hidden"
                        />
                      </label>
                      {settings.pwaAppIconDataUrl && (
                        <button
                          type="button"
                          onClick={() => handleSettingChange('pwaAppIconDataUrl', '')}
                          className="px-3 py-2 bg-white dark:bg-stone-800 hover:bg-stone-100 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold rounded-xl text-xs"
                        >
                          همسان‌سازی با لوگوی اصلی برنامه
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              {/* Guarantee, ISIRI & SEO/Analytics Config */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700 space-y-4 text-xs">
                <div className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                  <span>🏅</span>
                  <span>ضمانت کیفیت، کد استاندارد ISIRI، ای‌نماد و سئو/آنالیتیکس</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      تیتر ضمانت کیفیت بنر صفحه نخست
                    </label>
                    <input
                      type="text"
                      value={settings.qualityGuaranteeTitle ?? ''}
                      onChange={(e) => handleSettingChange('qualityGuaranteeTitle', e.target.value)}
                      placeholder="ورمیکمپوست غنی‌شده، کمپوست سنتی و بیوکودها"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      زیرتیتر ضمانت و شرایط سفارش
                    </label>
                    <input
                      type="text"
                      value={settings.qualityGuaranteeSubtitle ?? ''}
                      onChange={(e) => handleSettingChange('qualityGuaranteeSubtitle', e.target.value)}
                      placeholder="تحویل مستقیم از کارگاه گلبهار با ضمانت آنالیز آزمایشگاهی..."
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      کد استاندارد ملی (ISIRI)
                    </label>
                    <input
                      type="text"
                      value={settings.isiriStandardCode ?? 'ISIRI 13724'}
                      onChange={(e) => handleSettingChange('isiriStandardCode', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showWorkshopQualityAssurance !== false && settings.isiriBadgeEnabled !== false}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          setSettings((prev) => ({
                            ...prev,
                            showWorkshopQualityAssurance: enabled,
                            isiriBadgeEnabled: enabled,
                            isiriStandardCode:
                              enabled && (!prev.isiriStandardCode || prev.isiriStandardCode === '0')
                                ? 'ISIRI 13724'
                                : prev.isiriStandardCode,
                          }));
                          setIsSettingsDirty(true);
                        }}
                        className="accent-emerald-600"
                      />
                      <span>نمایش «تضمین کیفیت کارگاهی + ISIRI 13724» در کل برنامه</span>
                      <FieldHelpTooltip text="با غیرفعال کردن این گزینه، عبارت‌ها، کارت‌ها و نشان‌های «تضمین کیفیت کارگاهی» و «استاندارد ISIRI 13724» در کل فروشگاه، فوتر، برگه محصول، فاکتور و بخش‌های اعتماد مشتری مخفی می‌شوند." />
                    </label>
                    <div className="flex-1">
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>شناسه اینماد (اختیاری)</span>
                        <FieldHelpTooltip
                          title="دریافت شناسه نماد اعتماد الکترونیکی (اینماد)"
                          text="پس از تایید دامنه در سامانه enamad.ir، عدد id یا کد اختصاصی نماد را اینجا وارد کنید. می‌توانید لینک تایید را خالی بگذارید تا فقط کد/نشان نمایش داده شود."
                          steps={[
                            'وارد پنل کاربری خود در enamad.ir شوید.',
                            'در بخش «دریافت کد نماد»، عدد id داخل لینک trustseal.enamad.ir را کپی کنید.',
                          ]}
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.enamadId ?? ''}
                        onChange={(e) => handleSettingChange('enamadId', e.target.value)}
                        placeholder="شناسه ای‌نماد (اختیاری)"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                  </div>

                  {/* Flexible Enamad Link (can be empty) + Show Code Toggle + Custom Display Code + Embed Snippet */}
                  <div className="md:col-span-2 p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                        <span>🛡️ تنظیمات پیشرفته «نماد اعتماد و اصالت» (امکان خالی بودن لینک و نمایش کد)</span>
                        <FieldHelpTooltip
                          title="تنظیم لینک و کد نماد اعتماد و اصالت"
                          text="اگر هنوز لینک رسمی اینماد دریافت نشده یا نمی‌خواهید نشان قابل کلیک باشد، فیلد لینک را خالی بگذارید. همچنین می‌توانید کد تایید سفارشی یا کد HTML رسمی اینماد را بدون نیاز به ویرایش کد سایت قرار دهید."
                        />
                      </div>
                      <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.enamadShowCode !== false}
                          onChange={(e) => handleSettingChange('enamadShowCode', e.target.checked)}
                          className="accent-emerald-600"
                        />
                        <span>نمایش کد / شناسه زیر نماد</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="flex items-center justify-between gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                          <span>لینک تایید نماد (می‌تواند کاملاً خالی باشد)</span>
                          <div className="flex items-center gap-1.5">
                            {settings.enamadId?.trim() && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSettingChange(
                                    'enamadLinkUrl',
                                    `https://trustseal.enamad.ir/?id=${encodeURIComponent(settings.enamadId!.trim())}&Code=${encodeURIComponent(settings.enamadId!.trim())}`
                                  )
                                }
                                className="text-[10px] text-emerald-700 hover:underline font-bold"
                              >
                                ساخت لینک خودکار
                              </button>
                            )}
                            {settings.enamadLinkUrl && (
                              <button
                                type="button"
                                onClick={() => handleSettingChange('enamadLinkUrl', '')}
                                className="text-[10px] text-rose-600 hover:underline font-bold"
                              >
                                خالی کردن لینک
                              </button>
                            )}
                          </div>
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={settings.enamadLinkUrl ?? ''}
                          onChange={(e) => handleSettingChange('enamadLinkUrl', e.target.value)}
                          placeholder="خالی = بدون لینک (یا https://trustseal.enamad.ir/...)"
                          className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left text-[11px]"
                        />
                      </div>

                      <div>
                        <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                          <span>کد یا شناسه نمایشی زیر نماد (اختیاری)</span>
                          <FieldHelpTooltip text="کد اختصاصی (مثلاً شناسه صنفی، کد پروانه یا کد تایید اینماد) که وقتی گزینه «نمایش کد» روشن باشد زیر نشان اعتماد نمایش داده می‌شود." />
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={settings.enamadDisplayCode ?? ''}
                          onChange={(e) => handleSettingChange('enamadDisplayCode', e.target.value)}
                          placeholder={settings.enamadId || 'مثال: 4829105 یا کد صنفی'}
                          className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left text-[11px]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>کد اسنیپت رسمی اینماد (اختیاری — استخراج امن تصویر و کد)</span>
                        <FieldHelpTooltip text="کد دریافتی از پنل اینماد را اینجا قرار دهید تا تصویر و کد آن به‌صورت کاملاً امن (بدون اجرای اسکریپت ناامن) استخراج شود." />
                      </label>
                      <textarea
                        rows={2}
                        dir="ltr"
                        value={settings.enamadEmbedHtml ?? ''}
                        onChange={(e) => handleSettingChange('enamadEmbedHtml', e.target.value)}
                        placeholder='<a referrerpolicy="origin" target="_blank" href="https://trustseal.enamad.ir/?id=..."><img ...></a>'
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left text-[10.5px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>قالب عنوان سئو (SEO Title Template)</span>
                      <FieldHelpTooltip
                        title="الگوی تگ title صفحات"
                        text="از متغیر {title} برای جای‌گذاری نام محصول، مقاله یا صفحه جاری استفاده کنید."
                        example="{title} | رُستار"
                      />
                    </label>
                    <input
                      type="text"
                      value={settings.seoTitleTemplate ?? ''}
                      onChange={(e) => handleSettingChange('seoTitleTemplate', e.target.value)}
                      placeholder="{title} | رُستار"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>توضیحات متا پیش‌فرض (Meta Description)</span>
                      <FieldHelpTooltip
                        title="توضیحات نمایشی در نتایج گوگل"
                        text="متنی کوتاه (حداکثر ۱۵۵ کاراکتر) شامل مزایای محصول، آنالیز و شماره تماس جهت نرخ کلیک بالاتر در گوگل."
                      />
                    </label>
                    <input
                      type="text"
                      value={settings.seoDefaultDescription ?? ''}
                      onChange={(e) => handleSettingChange('seoDefaultDescription', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>کلمات کلیدی سئو (Meta Keywords)</span>
                      <FieldHelpTooltip
                        title="کلیدواژه‌های تخصصی"
                        text="کلمات اصلی جستجوی مشتریان را با ویرگول انگلیسی یا فارسی جدا کنید (مثل ورمی‌کمپوست، زئولیت، رُستار)."
                      />
                    </label>
                    <input
                      type="text"
                      value={settings.seoKeywords ?? ''}
                      onChange={(e) => handleSettingChange('seoKeywords', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>آدرس تصویر اشتراک‌گذاری (og:image)</span>
                      <FieldHelpTooltip
                        title="تصویر پیش‌نمایش در شبکه‌های اجتماعی"
                        text="عکسی که هنگام ارسال لینک فروشگاه در تلگرام، واتساپ یا اینستاگرام نمایش داده می‌شود (ترجیحاً ۱۲۰۰×۶۳۰)."
                        example="img/og-store-cover.jpg"
                      />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.seoOgImageUrl ?? ''}
                      onChange={(e) => handleSettingChange('seoOgImageUrl', e.target.value)}
                      placeholder="img/og-store-cover.jpg"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-left font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>شناسه گوگل آنالیتیکس (GA4 ID)</span>
                        <FieldHelpTooltip
                          title="نحوه دریافت شناسه G-XXXX گوگل آنالیتیکس"
                          text="برای رصد رایگان تعداد بازدید، شهر کاربران و منبع ورودی فروشگاه اختیاری است."
                          steps={[
                            'وارد analytics.google.com شوید و یک Property و Web Data Stream بسازید.',
                            'در بخش Stream Details شناسه Measurement ID که با G- شروع می‌شود را کپی کنید.',
                          ]}
                          example="G-ABC123XYZ9"
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.analyticsGa4Id ?? ''}
                        onChange={(e) => handleSettingChange('analyticsGa4Id', e.target.value)}
                        placeholder="GA4 ID (G-XXXX)"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-left font-mono"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>شناسه پیکسل متا/اینستاگرام (Meta Pixel ID)</span>
                        <FieldHelpTooltip
                          title="دریافت شناسه Meta Pixel"
                          text="برای پیگیری تبدیل و آمار تبلیغات اینستاگرامی (در صورت استفاده از تبلیغات متا) عدد ۱۵ تا ۱۶ رقمی پیکسل را وارد کنید."
                          steps={[
                            'وارد business.facebook.com/events_manager شوید.',
                            'بخش Data Sources را باز کرده و کد عددی Dataset/Pixel ID را کپی کنید.',
                          ]}
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.analyticsMetaPixelId ?? ''}
                        onChange={(e) => handleSettingChange('analyticsMetaPixelId', e.target.value)}
                        placeholder="Meta Pixel ID"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-left font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>آدرس سرور آمار Matomo (اختیاری)</span>
                        <FieldHelpTooltip
                          title="آمارگیر متن‌باز و مستقل Matomo"
                          text="در صورت نصب Matomo روی هاست شخصی برای آمارگیری بدون وابستگی به گوگل، آدرس کامل آن را وارد کنید."
                          example="https://stats.example.com/"
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.analyticsMatomoUrl ?? ''}
                        onChange={(e) => handleSettingChange('analyticsMatomoUrl', e.target.value)}
                        placeholder="Matomo URL"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-left font-mono"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>شماره سایت در Matomo (Site ID)</span>
                        <FieldHelpTooltip
                          title="شماره سایت Matomo"
                          text="عدد idSite از پنل مدیریت Matomo (بخش Websites > Manage) که معمولاً عدد ۱ است."
                          example="1"
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.analyticsMatomoSiteId ?? ''}
                        onChange={(e) => handleSettingChange('analyticsMatomoSiteId', e.target.value)}
                        placeholder="Matomo Site ID"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-left font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Section 2 & 3: Complete Management Profile, Agronomist & Contact Details */}
            {settingsSubTab === 'contacts' && (
            <div className="space-y-6">
            <div className="space-y-3 pt-1">
              <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                <span>👔</span>
                <span>۱. ویرایش مشخصات کامل مدیریت کارگاه و فروشگاه</span>
                <FieldHelpTooltip text="مشخصات مدیر، شماره مجوز، شهر مبدا و امضای مدیریت که در فاکتورها، هواشناسی مدیر و محاسبه مسافت حمل‌ونقل استفاده می‌شوند." />
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نام و نام خانوادگی مدیر عامل / صاحب امتیاز</span>
                    <FieldHelpTooltip text="این نام در قسمت تاییدیه مدیریت زیر پیش‌فاکتورهای مشتریان و فوتر چاپ می‌شود." />
                  </label>
                  <input
                    type="text"
                    value={settings.managerFullName || ''}
                    onChange={(e) => handleSettingChange('managerFullName', e.target.value)}
                    placeholder="مثال: مهندس علی وفایی"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>سمت و عنوان شغلی مدیریت</span>
                    <FieldHelpTooltip text="عنوان سازمانی یا تخصصی مدیر که زیر نام مدیر در فاکتورها نمایش داده می‌شود." />
                  </label>
                  <input
                    type="text"
                    value={settings.managerTitle || ''}
                    onChange={(e) => handleSettingChange('managerTitle', e.target.value)}
                    placeholder="مدیریت کل مجموعه، نظارت کیفی و فروش"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>شماره تماس مستقیم مدیریت</span>
                    <FieldHelpTooltip text="شماره تماس مستقیم مدیریت که در بخش اطلاعات فاکتور چاپی درج می‌گردد." />
                  </label>
                  <input
                    type="text"
                    value={settings.managerPhone || ''}
                    onChange={(e) => handleSettingChange('managerPhone', e.target.value)}
                    placeholder="09151182490"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>ایمیل / پست الکترونیک مدیریت</span>
                    <FieldHelpTooltip text="نشانی ایمیل معتبر یا سازمانی برای نمایش در فوتر فروشگاه و ارتباطات." />
                  </label>
                  <input
                    type="email"
                    value={settings.managerEmail || ''}
                    onChange={(e) => handleSettingChange('managerEmail', e.target.value)}
                    placeholder="manager@domain.com"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>شماره پروانه بهره‌برداری / شناسه ملی / کد استاندارد</span>
                    <FieldHelpTooltip text="کد پروانه تولیدی یا استاندارد ISIRI که به عنوان پشتوانه قانونی مجموعه درج می‌شود." />
                  </label>
                  <input
                    type="text"
                    value={settings.managerLicenseCode || ''}
                    onChange={(e) => handleSettingChange('managerLicenseCode', e.target.value)}
                    placeholder="جهاد کشاورزی · ISIRI 13724"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div className="md:col-span-2 p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-1 font-bold text-stone-800 dark:text-stone-200">
                      <span>استان و شهر مبدا استقرار کارگاه و مدیریت (مبنای هواشناسی و مسافت باربری)</span>
                      <FieldHelpTooltip text="این شهر هم مبنای هواشناسی بخش مدیریت است و هم نقطه مبدا (کیلومتر صفر) برای محاسبه فاصله مسافت تا شهر خریدار در برآورد خودکار کرایه حمل محسوب می‌شود." />
                    </label>
                    <span className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                      📍 {adminWeatherLocation.province} / {adminWeatherLocation.city}
                    </span>
                  </div>
                  <IranLocationSelector
                    compact
                    province={adminWeatherLocation.province}
                    city={adminWeatherLocation.city}
                    onProvinceChange={(prov) => {
                      const nextProv = prov;
                      const nextCity = adminWeatherLocation.city || '';
                      setSettings((prev) => ({
                        ...prev,
                        managerProvince: nextProv,
                        managerProvinceCity: `${nextProv} / ${nextCity}`,
                      }));
                      setIsSettingsDirty(true);
                    }}
                    onCityChange={(cty) => {
                      const nextProv = adminWeatherLocation.province || '';
                      setSettings((prev) => ({
                        ...prev,
                        managerProvince: nextProv,
                        managerCity: cty,
                        managerProvinceCity: `${nextProv} / ${cty}`,
                      }));
                      setIsSettingsDirty(true);
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>آدرس دقیق دفتر / محل استقرار مدیریت</span>
                  <FieldHelpTooltip text="آدرس دفتر فروش یا محل استقرار مدیریت که در پروفایل، فوتر و پیش‌فاکتورها نمایش داده می‌شود." />
                </label>
                <input
                  type="text"
                  value={settings.managerAddress || ''}
                  onChange={(e) => handleSettingChange('managerAddress', e.target.value)}
                  placeholder="استان، شهر، خیابان، پلاک یا نشانی دقیق دفتر مدیریت..."
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>متن امضای مدیریت و تعهدنامه کیفی (درج در زیر فاکتورها و تاییدیه‌ها)</span>
                  <FieldHelpTooltip text="یادداشت کوتاه تضمین کیفیت که در پاورقی فروشگاه و پایین پیش‌فاکتورهای صادرشده قرار می‌گیرد." />
                </label>
                <input
                  type="text"
                  value={settings.managerBioNote || ''}
                  onChange={(e) => handleSettingChange('managerBioNote', e.target.value)}
                  placeholder="تضمین اصالت، آنالیز آزمایشگاهی و ارسال مستقیم از کارگاه"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                />
              </div>
            </div>

            {/* Section 3: Store, Agronomist & Contact Details */}
            <div className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
              <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                <span>📞</span>
                <span>۳. اطلاعات تماس، مشاور باغبانی و نشانی کارگاه</span>
                <FieldHelpTooltip text="شماره‌های تماس پشتیبانی و مشاور فنی که در فروشگاه، ربات تلگرام و بخش راهنمای خریداران نمایش داده می‌شوند." />
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>شماره تماس مستقیم مشاور کارگاه</span>
                    <FieldHelpTooltip text="شماره تلفن کارشناس گیاه‌پزشکی/باغبانی برای پاسخگویی به سوالات تغذیه گیاه و دوز مصرف." />
                  </label>
                  <input
                    type="text"
                    value={settings.agronomistPhone}
                    onChange={(e) => handleSettingChange('agronomistPhone', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>شماره تماس پشتیبانی و فروش فروشگاه</span>
                    <FieldHelpTooltip text="شماره واحد فروش و پیگیری باربری که در ربات تلگرام، فاکتور و فوتر سایت درج می‌شود." />
                  </label>
                  <input
                    type="text"
                    value={settings.supportPhone}
                    onChange={(e) => handleSettingChange('supportPhone', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نام مشاور واحد فروش و پشتیبانی (پایین صفحه محصولات)</span>
                    <FieldHelpTooltip text="نام مسئول یا کارشناس پاسخگویی فروش در بخش تماس سریع فروشگاه مشتریان." />
                  </label>
                  <input
                    type="text"
                    value={settings.salesAdvisorName ?? 'مهندس اصغری'}
                    onChange={(e) => handleSettingChange('salesAdvisorName', e.target.value)}
                    placeholder="مهندس اصغری"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نام مشاور اختصاصی باغبانی کارگاه</span>
                    <FieldHelpTooltip text="نام کارشناس اصلی توصیه‌های تغذیه، محاسبه‌گر دوز کود و مشاوره تخصصی." />
                  </label>
                  <input
                    type="text"
                    value={settings.agronomistName}
                    onChange={(e) => handleSettingChange('agronomistName', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>سمت و عنوان مشاور</span>
                    <FieldHelpTooltip text="عنوان شغلی مشاور (مثلاً کارشناس ارشد زیست‌فناوری و باغبانی)." />
                  </label>
                  <input
                    type="text"
                    value={settings.agronomistTitle}
                    onChange={(e) => handleSettingChange('agronomistTitle', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>ساعات پاسخگویی و بارگیری کارگاه</span>
                    <FieldHelpTooltip text="بازه زمانی فعالیت انبار برای هماهنگی تحویل حضوری یا تماس مشتریان." />
                  </label>
                  <input
                    type="text"
                    value={settings.workingHours || ''}
                    onChange={(e) => handleSettingChange('workingHours', e.target.value)}
                    placeholder="شنبه تا پنجشنبه، ۸:۰۰ تا ۱۸:۰۰"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نشانی کارگاه (نمایش در پروفایل و فاکتور)</span>
                    <FieldHelpTooltip text="آدرس کامل محل کارگاه تولیدی جهت مراجعه حضوری یا بارگیری ماشین‌های باربری." />
                  </label>
                  <input
                    type="text"
                    value={settings.workshopAddress || ''}
                    onChange={(e) => handleSettingChange('workshopAddress', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>
              </div>

              {/* Workshop Consultants Team (Add / Edit / Remove Consultants) */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <span>🧑‍🌾</span>
                      <span>تیم مشاوران کارگاه (افزودن مشاور جدید)</span>
                    </h4>
                    <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80 mt-0.5">
                      علاوه بر مشاور اصلی، می‌توانید مشاوران تغذیه، فروش یا پشتیبانی جدید با شماره تماس اختصاصی اضافه کنید تا در بخش مشاوره کارگاه و تماس مشتریان نمایش داده شوند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewConsultantForm((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span>{showNewConsultantForm ? 'بستن فرم' : '➕ افزودن مشاور جدید'}</span>
                  </button>
                </div>

                {showNewConsultantForm && (
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={newConsultantDraft.name}
                        onChange={(e) => setNewConsultantDraft((p) => ({ ...p, name: e.target.value }))}
                        placeholder="نام و نام خانوادگی مشاور *"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                      <input
                        type="text"
                        value={newConsultantDraft.roleTitle}
                        onChange={(e) => setNewConsultantDraft((p) => ({ ...p, roleTitle: e.target.value }))}
                        placeholder="سمت / عنوان (مثلاً مشاور باغات پسته) *"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={newConsultantDraft.phone}
                        onChange={(e) => setNewConsultantDraft((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="شماره تماس مستقیم (مثلاً 09151234567) *"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                      <input
                        type="text"
                        value={newConsultantDraft.specialty}
                        onChange={(e) => setNewConsultantDraft((p) => ({ ...p, specialty: e.target.value }))}
                        placeholder="تخصص کلیدی (اختیاری: چالکود، گلخانه، خاک‌شناسی)"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={newConsultantDraft.workingHours}
                        onChange={(e) => setNewConsultantDraft((p) => ({ ...p, workingHours: e.target.value }))}
                        placeholder="ساعات پاسخگویی (اختیاری)"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewConsultantForm(false);
                          setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-200 font-bold"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cleanName = newConsultantDraft.name.trim();
                          const cleanPhone = normalizeDigits(newConsultantDraft.phone).trim();
                          if (!cleanName || !cleanPhone) {
                            alert('لطفاً نام مشاور و شماره تماس مستقیم را وارد کنید.');
                            return;
                          }
                          const created: WorkshopConsultantItem = {
                            id: `cons-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            name: cleanName,
                            roleTitle: newConsultantDraft.roleTitle.trim() || 'مشاور تخصصی کارگاه',
                            specialty: newConsultantDraft.specialty.trim(),
                            phone: cleanPhone,
                            workingHours: newConsultantDraft.workingHours.trim(),
                            isActive: true,
                          };
                          handleSettingChange('workshopConsultants', [...(settings.workshopConsultants || []), created]);
                          setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });
                          setShowNewConsultantForm(false);
                        }}
                        className="px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                      >
                        ثبت و اضافه کردن به تیم مشاوران
                      </button>
                    </div>
                  </div>
                )}

                {(settings.workshopConsultants || []).length === 0 ? (
                  <div className="text-[11px] text-stone-600 dark:text-stone-400 bg-white/70 dark:bg-stone-900/60 px-3 py-2.5 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800">
                    هنوز مشاور اضافه‌ای ثبت نشده است؛ برای اضافه کردن کارشناس فروش یا مشاور باغبانی جدید، دکمه «➕ افزودن مشاور جدید» را بزنید و سپس تنظیمات را ذخیره کنید.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(settings.workshopConsultants || []).map((cons, idx) => (
                      <div
                        key={cons.id}
                        className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-stone-800 dark:text-stone-100">
                            مشاور #{(idx + 1).toLocaleString('fa-IR')}: {cons.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const updated = (settings.workshopConsultants || []).map((item) =>
                                  item.id === cons.id ? { ...item, isActive: item.isActive === false } : item
                                );
                                handleSettingChange('workshopConsultants', updated);
                              }}
                              className={`px-2.5 py-1 rounded-lg font-bold text-[10.5px] ${
                                cons.isActive !== false
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                              }`}
                            >
                              {cons.isActive !== false ? 'فعال در فروشگاه' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updated = (settings.workshopConsultants || []).filter((item) => item.id !== cons.id);
                                handleSettingChange('workshopConsultants', updated);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 font-bold text-[10.5px]"
                            >
                              حذف
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <input
                            type="text"
                            value={cons.name}
                            onChange={(e) => {
                              const updated = (settings.workshopConsultants || []).map((item) =>
                                item.id === cons.id ? { ...item, name: e.target.value } : item
                              );
                              handleSettingChange('workshopConsultants', updated);
                            }}
                            placeholder="نام مشاور"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                          />
                          <input
                            type="text"
                            value={cons.roleTitle}
                            onChange={(e) => {
                              const updated = (settings.workshopConsultants || []).map((item) =>
                                item.id === cons.id ? { ...item, roleTitle: e.target.value } : item
                              );
                              handleSettingChange('workshopConsultants', updated);
                            }}
                            placeholder="سمت / عنوان"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={cons.phone}
                            onChange={(e) => {
                              const updated = (settings.workshopConsultants || []).map((item) =>
                                item.id === cons.id ? { ...item, phone: e.target.value } : item
                              );
                              handleSettingChange('workshopConsultants', updated);
                            }}
                            placeholder="شماره تماس"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                          />
                          <input
                            type="text"
                            value={cons.specialty || ''}
                            onChange={(e) => {
                              const updated = (settings.workshopConsultants || []).map((item) =>
                                item.id === cons.id ? { ...item, specialty: e.target.value } : item
                              );
                              handleSettingChange('workshopConsultants', updated);
                            }}
                            placeholder="تخصص / حوزه مشاوره"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <span>📍 مختصات جغرافیایی دقیق کارگاه روی نقشه OpenStreetMap (درج در صفحه تماس با ما)</span>
                    <FieldHelpTooltip
                      title="نحوه دریافت مختصات دقیق کارگاه"
                      text="این دو عدد نقطه دقیق مزرعه یا کارگاه را روی نقشه OpenStreetMap در صفحه تماس با ما و مسیریاب مشتری نمایش می‌دهد."
                      steps={[
                        'در گوگل مپس یا نشان روی محل کارگاه کلیک راست کرده و گزینه «مختصات» را کپی کنید.',
                        'عدد اول عرض جغرافیایی (Latitude حدود 36.xx) و عدد دوم طول جغرافیایی (Longitude حدود 59.xx) است.',
                      ]}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const c = resolveCoords({
                        province: adminWeatherLocation.province,
                        city: adminWeatherLocation.city,
                      }) || { lat: 36.5644, lng: 59.1705 };
                      setSettings((prev) => ({
                        ...prev,
                        workshopLat: c.lat,
                        workshopLng: c.lng,
                      }));
                      setIsSettingsDirty(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                  >
                    تکمیل خودکار مختصات شهر انتخاب‌شده
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold mb-1">عرض جغرافیایی (Latitude)</label>
                    <input
                      type="number"
                      step="0.0001"
                      dir="ltr"
                      value={settings.workshopLat ?? 36.5644}
                      onChange={(e) => handleSettingChange('workshopLat', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">طول جغرافیایی (Longitude)</label>
                    <input
                      type="number"
                      step="0.0001"
                      dir="ltr"
                      value={settings.workshopLng ?? 59.1705}
                      onChange={(e) => handleSettingChange('workshopLng', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>پیام بنر بالای فروشگاه مشتریان (شرایط ارسال)</span>
                  <FieldHelpTooltip text="اعلان مهم بالای لیست محصولات برای اطلاع‌رسانی تخفیف‌ها، شرایط ارسال یا حداقل سفارش." />
                </label>
                <textarea
                  rows={2}
                  value={settings.minOrderNotice}
                  onChange={(e) => handleSettingChange('minOrderNotice', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                />
              </div>

              {/* Complete Storefront Footer Settings (1:1 Parity with Live Editor) */}
              <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/70 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <span>🧩</span>
                      <span>۴. تنظیمات کامل فوتر فروشگاه (متن معرفی، عناوین ستون‌ها، نوار اعتماد و کپی‌رایت)</span>
                      <FieldHelpTooltip
                        title="مدیریت کامل فوتر فروشگاه"
                        text="تمامی عناوین ستون‌ها، کادر خبرنامه، ۵ کارت ضمانت بالای فوتر و متون کپی‌رایت با ویرایشگر زنده داخل صفحه فروشگاه یکپارچه است."
                      />
                    </h4>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      تغییرات این بخش عیناً با ویرایشگر زنده فروشگاه مشتریان همگام می‌شود.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSettingChange(
                        'footerTrustStripItems',
                        DEFAULT_FOOTER_TRUST_STRIP.map((x) => ({ ...x }))
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[10.5px] font-bold"
                  >
                    ↺ بازنشانی ۵ کارت نوار اعتماد
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold mb-1">عنوان ستون تماس</label>
                    <input
                      type="text"
                      value={settings.footerContactHeading || ''}
                      onChange={(e) => handleSettingChange('footerContactHeading', e.target.value)}
                      placeholder="دفتر مرکزی و کارگاه"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان ستون خدمات و دسترسی</label>
                    <input
                      type="text"
                      value={settings.footerServicesHeading || ''}
                      onChange={(e) => handleSettingChange('footerServicesHeading', e.target.value)}
                      placeholder="دسترسی سریع و خدمات"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان ستون ابزارهای کشاورزی</label>
                    <input
                      type="text"
                      value={settings.footerToolsHeading || ''}
                      onChange={(e) => handleSettingChange('footerToolsHeading', e.target.value)}
                      placeholder="ابزارهای هوشمند کشاورزی"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان ستون قوانین و راهنما</label>
                    <input
                      type="text"
                      value={settings.footerLegalHeading || ''}
                      onChange={(e) => handleSettingChange('footerLegalHeading', e.target.value)}
                      placeholder="ضمانت کیفیت و اطلاعات قانونی"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان کارت شبکه‌های اجتماعی</label>
                    <input
                      type="text"
                      value={settings.footerSocialHeading || ''}
                      onChange={(e) => handleSettingChange('footerSocialHeading', e.target.value)}
                      placeholder="همراه ما در شبکه‌های اجتماعی"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">زیرعنوان کارت تلگرام/اینستاگرام</label>
                    <input
                      type="text"
                      value={settings.footerSocialCardSubtitle || ''}
                      onChange={(e) => handleSettingChange('footerSocialCardSubtitle', e.target.value)}
                      placeholder="مشاوره، لیست قیمت روز و پیگیری سفارش"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 font-bold mb-1">
                      <span>لینک دانلود اپلیکیشن اندروید (کارت شبکه‌ها)</span>
                      <FieldHelpTooltip text="نشانی صفحه دانلود اپلیکیشن اندروید در کارت ویزیت شبکه‌های اجتماعی و ارتباط آنلاین فوتر (پیش‌فرض: https://958qdeqf.qwenwork.page/)." />
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={
                        settings.androidAppDownloadUrl !== undefined
                          ? settings.androidAppDownloadUrl
                          : 'https://958qdeqf.qwenwork.page/'
                      }
                      onChange={(e) => handleSettingChange('androidAppDownloadUrl', e.target.value)}
                      placeholder="https://958qdeqf.qwenwork.page/"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 font-bold mb-1">
                      <span>متن دکمه اپلیکیشن اندروید</span>
                      <FieldHelpTooltip text="متن نمایشی دکمه دانلود اپلیکیشن اندروید در کارت ویزیت شبکه‌های اجتماعی و ارتباط آنلاین." />
                    </label>
                    <input
                      type="text"
                      value={settings.androidAppButtonLabel ?? 'دانلود اپلیکیشن اندروید'}
                      onChange={(e) => handleSettingChange('androidAppButtonLabel', e.target.value)}
                      placeholder="دانلود اپلیکیشن اندروید"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">عنوان ستون نشان اصالت و مجوزها</label>
                    <input
                      type="text"
                      value={settings.footerBadgeHeading || ''}
                      onChange={(e) => handleSettingChange('footerBadgeHeading', e.target.value)}
                      placeholder="نشان اصالت و مجوزها"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold mb-1">تیتر کادر خبرنامه / اعلام موجودی</label>
                    <input
                      type="text"
                      value={settings.footerNewsletterTitle || ''}
                      onChange={(e) => handleSettingChange('footerNewsletterTitle', e.target.value)}
                      placeholder="دریافت قیمت روز و موجودی بچ‌های جدید کارگاه"
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">متن معرفی فوتر (درباره گروه)</label>
                    <textarea
                      rows={2}
                      value={settings.footerAboutText || ''}
                      onChange={(e) => handleSettingChange('footerAboutText', e.target.value)}
                      placeholder="معرفی کوتاه مجموعه در ستون اول فوتر..."
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                    />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="block font-bold mb-1">متن کپی‌رایت ردیف بالا</label>
                      <input
                        type="text"
                        value={settings.footerCopyrightText || ''}
                        onChange={(e) => handleSettingChange('footerCopyrightText', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">متن کپی‌رایت انتهایی صفحه</label>
                      <input
                        type="text"
                        value={settings.footerBottomCopyrightText || ''}
                        onChange={(e) => handleSettingChange('footerBottomCopyrightText', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                  </div>
                </div>

                {/* 5 Trust Strip Cards */}
                <div className="space-y-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/60">
                  <div className="font-bold text-stone-800 dark:text-stone-200">
                    ۵ کارت نوار اعتماد بالای فوتر:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {(settings.footerTrustStripItems && settings.footerTrustStripItems.length > 0
                      ? settings.footerTrustStripItems
                      : DEFAULT_FOOTER_TRUST_STRIP
                    ).map((item, idx) => (
                      <div key={item.id || idx} className="p-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1.5">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => {
                            const base =
                              settings.footerTrustStripItems && settings.footerTrustStripItems.length > 0
                                ? [...settings.footerTrustStripItems]
                                : DEFAULT_FOOTER_TRUST_STRIP.map((x) => ({ ...x }));
                            base[idx] = { ...base[idx], title: e.target.value };
                            handleSettingChange('footerTrustStripItems', base);
                          }}
                          placeholder="تیتر کارت"
                          className="w-full px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold"
                        />
                        <input
                          type="text"
                          value={item.subtitle}
                          onChange={(e) => {
                            const base =
                              settings.footerTrustStripItems && settings.footerTrustStripItems.length > 0
                                ? [...settings.footerTrustStripItems]
                                : DEFAULT_FOOTER_TRUST_STRIP.map((x) => ({ ...x }));
                            base[idx] = { ...base[idx], subtitle: e.target.value };
                            handleSettingChange('footerTrustStripItems', base);
                          }}
                          placeholder="توضیح کوتاه"
                          className="w-full px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[10.5px]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Customer Contact Leads, Back-in-Stock Alerts & Newsletter Inbox */}
              <div className="p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/70 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sky-950 dark:text-sky-200">
                      📬 صندوق پیام‌های تماس با ما، درخواست‌های «خبرم کن» و اعضای خبرنامه
                    </div>
                    <p className="text-[11px] text-stone-500">
                      تمام درخواست‌های ثبت‌شده توسط مشتریان از فرم تماس با ما، موجودی ناموجود و فوتر اینجا لیست می‌شوند.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={leadsSummary.loading}
                    onClick={async () => {
                      setLeadsSummary((prev) => ({ ...prev, loading: true, error: null }));
                      const res = await fetchAdminLeadsSummary();
                      setLeadsSummary({
                        loaded: true,
                        loading: false,
                        leads: res.leads,
                        stockNotifications: res.stockNotifications,
                        newsletterSubscribers: res.newsletterSubscribers,
                        error: res.ok ? null : res.error || 'خطا در دریافت لیست',
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
                  >
                    {leadsSummary.loading ? 'در حال دریافت...' : leadsSummary.loaded ? '🔄 بروزرسانی صندوق پیام‌ها' : '📥 مشاهده پیام‌ها و درخواست‌ها'}
                  </button>
                </div>
                {leadsSummary.error && <p className="text-rose-600 font-bold">{leadsSummary.error}</p>}
                {leadsSummary.loaded && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2 max-h-56 overflow-y-auto">
                      <div className="font-black text-stone-900 dark:text-white">
                        پیام‌های تماس ({leadsSummary.leads.length.toLocaleString('fa-IR')})
                      </div>
                      {leadsSummary.leads.length === 0 ? (
                        <div className="text-[11px] text-stone-400">پیامی ثبت نشده است.</div>
                      ) : (
                        leadsSummary.leads.slice(0, 15).map((l) => (
                          <div key={l.id} className="p-2 rounded-lg bg-stone-50 dark:bg-stone-800 space-y-0.5 text-[11px]">
                            <div className="font-bold">{l.fullName} — <span dir="ltr">{l.phoneNumber}</span></div>
                            {l.subject && <div className="text-emerald-700 dark:text-emerald-400">{l.subject}</div>}
                            <div className="text-stone-600 dark:text-stone-300">{l.message}</div>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2 max-h-56 overflow-y-auto">
                      <div className="font-black text-stone-900 dark:text-white">
                        خبرم کن موجودی ({leadsSummary.stockNotifications.length.toLocaleString('fa-IR')})
                      </div>
                      {leadsSummary.stockNotifications.length === 0 ? (
                        <div className="text-[11px] text-stone-400">موردی ثبت نشده است.</div>
                      ) : (
                        leadsSummary.stockNotifications.slice(0, 15).map((s) => (
                          <div key={s.id} className="p-2 rounded-lg bg-amber-50/70 dark:bg-stone-800 space-y-0.5 text-[11px]">
                            <div className="font-bold">{s.productName}</div>
                            <div dir="ltr" className="font-mono text-stone-700 dark:text-stone-300">{s.phoneNumber}</div>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2 max-h-56 overflow-y-auto">
                      <div className="font-black text-stone-900 dark:text-white">
                        اعضای خبرنامه ({leadsSummary.newsletterSubscribers.length.toLocaleString('fa-IR')})
                      </div>
                      {leadsSummary.newsletterSubscribers.length === 0 ? (
                        <div className="text-[11px] text-stone-400">عضوی ثبت نشده است.</div>
                      ) : (
                        leadsSummary.newsletterSubscribers.slice(0, 20).map((n) => (
                          <div key={n.id} className="p-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 text-[11px] font-mono" dir="ltr">
                            {n.contact}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
            )}

            {/* Section 4 & 5: Shipping Rates, Payment, Checkout & Security */}
            {settingsSubTab === 'commerce' && (
            <div className="space-y-6">
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>🚚</span>
                  <span>۱. تنظیمات فروش، تعرفه وزن و مسافت حمل‌ونقل، فاکتور و ماژول‌های مشتریان</span>
                  <FieldHelpTooltip text="هزینه حمل در فروشگاه و ربات به‌صورت ترکیبی از وزن، حجم بار و مسافت جاده‌ای بین شهر مبدا کارگاه و شهر مقصد خریدار بر اساس نرخ‌نامه سال هر خودرو محاسبه می‌شود." />
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setSettings((prev) => ({
                      ...prev,
                      ...ANNUAL_DEFAULT_FREIGHT_TARIFFS,
                    }));
                    setIsSettingsDirty(true);
                    isSettingsDirtyRef.current = true;
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-[11px] transition-colors shrink-0"
                >
                  🔄 اعمال نرخ‌نامه پایه سال بر اساس نوع خودرو
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>کرایه پایه پیک / پست (≤ ۴۰kg · ۰.۱۵m³)</span>
                    <FieldHelpTooltip text="نرخ پایه ارسال بسته‌های سبک زیر ۴۰ کیلوگرم با پیک یا تیپاکس بر اساس نرخ‌نامه سال؛ برای مسافت‌های دور مبلغ مسافت اضافه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingSmallFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingSmallFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingSmallFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پایه وانت سبک (تا ۸۰۰kg · ۱.۸m³)</span>
                    <FieldHelpTooltip text="ورودی پایه وانت سبک (پیکان‌وانت/آریسان) مطابق نرخ‌نامه سال در مسافت پایه؛ برای مسیرهای بین‌شهری هزینه هر کیلومتر مازاد افزوده می‌گردد." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingLightPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingLightPickupFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingLightPickupFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پایه نیسان آبی (تا ۲ تن · ۴m³)</span>
                    <FieldHelpTooltip text="ورودی پایه وانت سنگین نیسان مطابق نرخ‌نامه سال برای بارهای تا ۲ تن و مسافت پایه؛ تعرفه کیلومتر مازاد نیسان جداگانه قابل ویرایش است." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingHeavyPickupFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingHeavyPickupFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingHeavyPickupFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پایه باربری بین‌شهری (تومان)</span>
                    <FieldHelpTooltip text="هزینه ثابت بارنامه و تحویل به ترمینال باربری بین‌شهری؛ به همراه نرخ هر کیلوگرم و هزینه مسافت محاسبه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingMediumBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingMediumBaseFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingMediumBaseFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>نرخ متغیر هر کیلوگرم باربری</span>
                    <FieldHelpTooltip text="مبلغ اضافه‌شده به ازای هر کیلوگرم بار در روش باربری بین‌شهری (قبل از اعمال ضریب مسافت)." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingPerKgMediumRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKgMediumRate}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingPerKgMediumRate', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>تعرفه حمل هر تن کالا (تناژ بالا)</span>
                    <FieldHelpTooltip text="نرخ پایه هر ۱۰۰۰ کیلوگرم (۱ تن) بار برای ناوگان دربستی شامل خاور، کامیون تک/جفت و تریلی." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingTonFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTonFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingTonFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پایه خاور / کامیونت (۲ تا ۵.۵ تن)</span>
                    <FieldHelpTooltip text="مبلغ ورودی پایه اعزام خاور یا کامیونت دربستی مطابق نرخ‌نامه سال برای محموله‌های ۲ تا ۵.۵ تن یا تا ۱۵ مترمکعب." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingKhavarBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingKhavarBaseFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingKhavarBaseFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پایه کامیون تک/جفت (۵.۵ تا ۱۵ تن)</span>
                    <FieldHelpTooltip text="ورودی پایه کامیون تک یا جفت دربستی مطابق نرخ‌نامه سال برای سفارش‌های سنگین ۵.۵ تا ۱۵ تن یا تا ۳۰ مترمکعب." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingTruckBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTruckBaseFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingTruckBaseFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                    <span>🚛 پایه تریلی (۱۵ تا ۲۴ تن · ۵۵m³)</span>
                    <FieldHelpTooltip text="ورودی پایه اعزام تریلی کفی/بغل‌دار مطابق نرخ‌نامه سال برای سفارش‌های عمده بالای ۱۵ تن تا ۲۴ تن." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingTrailerBaseFee ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingTrailerBaseFee}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingTrailerBaseFee', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-400 dark:border-emerald-700 font-mono text-center font-bold"
                  />
                </div>

                {/* Distance-Based Tariffs */}
                <div>
                  <label className="flex items-center gap-1 font-bold text-sky-900 dark:text-sky-300 mb-1">
                    <span>📍 مسافت پایه بدون مازاد (km)</span>
                    <FieldHelpTooltip text="حداکثر مسافت (کیلومتر) که مشمول نرخ پایه درون‌محدوده است؛ برای مسیرهای طولانی‌تر از این مقدار، کرایه مسافت محاسبه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingBaseDistanceKm ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBaseDistanceKm}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingBaseDistanceKm', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-700 font-mono text-center font-bold"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-sky-900 dark:text-sky-300 mb-1">
                    <span>🛣️ نرخ هر کیلومتر وانت سبک (ت)</span>
                    <FieldHelpTooltip text="مبلغی که به ازای هر کیلومتر مسافت مازاد بر مسافت پایه برای وانت سبک اضافه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingPerKmPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPickupRate}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingPerKmPickupRate', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-sky-900 dark:text-sky-300 mb-1">
                    <span>🛣️ نرخ هر کیلومتر نیسان آبی (ت)</span>
                    <FieldHelpTooltip text="مبلغی که به ازای هر کیلومتر مسافت مازاد بر مسافت پایه برای نیسان آبی اضافه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingPerKmHeavyPickupRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmHeavyPickupRate}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingPerKmHeavyPickupRate', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-sky-900 dark:text-sky-300 mb-1">
                    <span>🛣️ نرخ هر تن-کیلومتر باربری و سنگین</span>
                    <FieldHelpTooltip text="تعرفه متغیر به ازای هر ۱ تن وزن بار در هر ۱ کیلومتر مسافت مازاد برای خاور، کامیون، تریلی و باربری بین‌شهری." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingPerKmPerTonRate ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingPerKmPerTonRate}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('shippingPerKmPerTonRate', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>تخفیف حمل تناژ ≥ ۵ تن (٪)</span>
                    <FieldHelpTooltip text="درصد تخفیف تشویقی خودکار روی هزینه حمل بارهای با تناژ ۵ تن به بالا (حداکثر ۴۰٪)." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.shippingBulkTonDiscountPercent ?? ANNUAL_DEFAULT_FREIGHT_TARIFFS.shippingBulkTonDiscountPercent}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      const num = cleaned === '' ? 0 : Math.min(40, parseInt(cleaned, 10));
                      handleSettingChange('shippingBulkTonDiscountPercent', num);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>سقف ارسال رایگان (۰ = غیرفعال)</span>
                    <FieldHelpTooltip text="در صورتی که مبلغ سبد خرید مشتری از این عدد (تومان) بیشتر شود و بار تا ۲ تن باشد، ارسال رایگان محاسبه می‌شود." />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={settings.freeShippingThresholdToman ?? 0}
                    onChange={(e) => {
                      const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      handleSettingChange('freeShippingThresholdToman', cleaned === '' ? 0 : parseInt(cleaned, 10));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-1 flex items-center">
                  <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer w-full">
                    <input
                      type="checkbox"
                      checked={settings.autoRecommendShipping ?? true}
                      onChange={(e) => handleSettingChange('autoRecommendShipping', e.target.checked)}
                      className="w-4 h-4 accent-emerald-700 shrink-0"
                    />
                    <span className="text-[10.5px] font-bold text-emerald-950 dark:text-emerald-200 leading-snug">
                      پیشنهاد خودکار ناوگان بر اساس وزن، حجم و مسافت
                    </span>
                    <FieldHelpTooltip text="با فعال بودن، سیستم در لحظه ثبت سفارش متناسب با وزن، حجم و مسافت مسیر بهترین وسیله نقلیه را انتخاب می‌کند." />
                  </label>
                </div>
              </div>

              {/* Standard Vehicle Loading Capacities Reference Table */}
              <div className="p-3.5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/70 space-y-2 text-xs">
                <div className="font-extrabold text-sky-950 dark:text-sky-200 flex items-center justify-between gap-2 flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <span>⚖️ جدول استاندارد بارگیری ناوگان و تشخیص هوشمند در سفارش مشتری</span>
                    <FieldHelpTooltip text="ظرفیت وزنی و حجمی مجاز هر ناوگان که ملاک انتخاب خودکار خودرو است." />
                  </span>
                  <span className="text-[10px] font-normal text-sky-700 dark:text-sky-300">
                    در صورت عبور وزن یا حجم بار از حد استاندارد، وسیله بزرگ‌تر به‌صورت خودکار پیشنهاد می‌شود
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {VEHICLE_LOADING_STANDARDS.filter((v) => v.method !== 'pickup_factory').map((std) => (
                    <div
                      key={std.method}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-200/80 dark:border-sky-800/60 space-y-0.5"
                    >
                      <div className="font-bold text-stone-900 dark:text-stone-100 text-[11px]">
                        {std.shortTitleFa}
                      </div>
                      <div className="text-[10.5px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                        {std.weightRangeFa} · {std.volumeLimitFa}
                      </div>
                      <div className="text-[9.5px] text-stone-500 dark:text-stone-400">
                        {std.dimensionsHintFa}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Smart Shipping Formula & Weight/Distance/Volume Simulator */}
              {(() => {
                const simOrigin = resolveManagerProvinceCity(settings);
                const simResult = evaluateSmartShipping({
                  items: [
                    {
                      product: {
                        id: 'sim-prod',
                        name: 'بار آزمایشی',
                        category: simCategory,
                        categoryLabel: simCategory,
                        tagline: '',
                        description: '',
                        highlights: [],
                        specs: [],
                        packagingOptions: [],
                        rating: 5,
                        reviewCount: 1,
                        deliveryTimeDays: '۱ روز',
                        colorScheme: 'emerald',
                        inStock: true,
                        stockQuantity: 100,
                        stockUnit: 'کیسه',
                      },
                      selectedPackage: {
                        id: 'sim-pkg',
                        title: `${simWeightKg} kg`,
                        weightOrVolume: `${simWeightKg} kg`,
                        nominalWeightKg: simWeightKg,
                        priceToman: simWeightKg * 24000,
                      },
                      quantity: 1,
                    },
                  ],
                  totalWeightKg: simWeightKg,
                  subtotalToman: simWeightKg * 24000,
                  originProvince: simOrigin.province,
                  originCity: simOrigin.city,
                  destinationProvince: simDestProvince,
                  destinationCity: simDestCity,
                  settings,
                });
                return (
                  <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                        <span>📐</span>
                        <span>شبیه‌ساز زنده تعرفه وزن، حجم، مسافت و پیشنهاد خودرو</span>
                        <FieldHelpTooltip text="قبل از ذخیره تنظیمات، وزن تست و شهر مقصد دلخواه را انتخاب کنید تا کرایه بر اساس مسافت از مبدا کارگاه شبیه‌سازی شود." />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[30, 500, 1500, 4000, 10000, 20000, 30000].map((presetKg) => (
                          <button
                            key={presetKg}
                            type="button"
                            onClick={() => setSimWeightKg(presetKg)}
                            className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] font-bold border ${
                              simWeightKg === presetKg
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {presetKg >= 1000 ? `${presetKg / 1000} تن` : `${presetKg}kg`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                          وزن تست (کیلوگرم):
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={simWeightKg}
                          onChange={(e) => setSimWeightKg(Math.max(1, Number(e.target.value) || 1))}
                          dir="ltr"
                          className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                          نوع و چگالی محصول:
                        </label>
                        <select
                          value={simCategory}
                          onChange={(e) => setSimCategory(e.target.value as any)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                        >
                          <option value="vermicompost">ورمیکمپوست (حجمی · ۱.۴۵m³/ton)</option>
                          <option value="mineral">زئولیت معدنی (متراکم · ۰.۸۵m³/ton)</option>
                          <option value="liquid">مایع ورمی‌تی (۱.۰۵m³/ton)</option>
                          <option value="substrate">بستر کشت سبک (۱.۶۵m³/ton)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-stone-600 dark:text-stone-400 mb-1">
                          شهر مقصد شبیه‌سازی (مبدا: {simResult.distanceOriginLabel}):
                        </label>
                        <IranLocationSelector
                          compact
                          province={simDestProvince}
                          city={simDestCity}
                          onProvinceChange={setSimDestProvince}
                          onCityChange={setSimDestCity}
                        />
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-100/70 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex flex-col justify-center">
                        <div className="text-[10px] text-emerald-800 dark:text-emerald-300 font-bold">
                          ⭐ بهترین انتخاب ({simResult.distanceKm.toLocaleString('fa-IR')} km):
                        </div>
                        <div className="font-extrabold text-emerald-950 dark:text-emerald-100 mt-0.5">
                          {simResult.recommendedOption.label} · {simResult.recommendedOption.costToman.toLocaleString('fa-IR')} ت
                        </div>
                        <div className="text-[10px] text-emerald-800/90 dark:text-emerald-300 font-mono">
                          حجم: {simResult.dimensions.estimatedVolumeM3} m³ · {simResult.distanceNoteFa}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {simResult.options.map((opt) => (
                        <div
                          key={opt.method}
                          className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                            opt.isRecommended
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 font-bold'
                              : !opt.isSuitable
                              ? 'bg-stone-100/70 dark:bg-stone-900/40 border-stone-200 dark:border-stone-800 opacity-65'
                              : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{opt.isRecommended ? '⭐ ' : !opt.isSuitable ? '⚠️ ' : ''}{opt.label}</span>
                            <span className="font-mono text-emerald-800 dark:text-emerald-300 shrink-0">
                              {opt.costToman === 0 ? 'رایگان' : `${opt.costToman.toLocaleString('fa-IR')} ت`}
                            </span>
                          </div>
                          <div className="text-[9.5px] font-mono text-sky-800 dark:text-sky-300">
                            {opt.vehicleBadge}
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-stone-400 font-normal leading-relaxed">
                            {opt.formulaSummaryFa}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Bank Card & Sheba Payment Configuration for Telegram Bot & Checkout */}
              <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="text-xs font-extrabold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                    <span>💳</span>
                    <span>اطلاعات واریز بانکی (شماره کارت و شبا برای نمایش در ربات تلگرام و فاکتور)</span>
                    <FieldHelpTooltip text="مشخصات حساب بانکی مجموعه که هنگام ثبت سفارش در سایت و دکمه «شماره کارت و شبا» ربات تلگرام به مشتری نمایش داده می‌شود." />
                  </div>
                  <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    بلافاصله پس از ذخیره در دکمه «شماره کارت و شبا» ربات و سبد خرید نمایش داده می‌شود
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>شماره کارت ۱۶ رقمی</span>
                      <FieldHelpTooltip text="شماره کارت بانکی برای واریز پیش‌پرداخت یا تسویه سفارش‌ها." />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      value={settings.paymentCardNumber || ''}
                      onChange={(e) => handleSettingChange('paymentCardNumber', e.target.value)}
                      placeholder="6037-9970-0000-0000"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800 font-mono text-left"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>شماره شبا (با پیشوند IR)</span>
                      <FieldHelpTooltip text="شماره شبا ۲۴ رقمی همراه با IR برای واریز مبالغ بالای کارت‌به‌کارت (پایا/ساتنا)." />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.paymentIban || ''}
                      onChange={(e) => handleSettingChange('paymentIban', e.target.value.toUpperCase())}
                      placeholder="IR000170000000000000000000"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800 font-mono text-left"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>نام و نام خانوادگی صاحب کارت / حساب</span>
                      <FieldHelpTooltip text="نام صاحب حساب جهت تطبیق توسط خریدار هنگام انتقال وجه." />
                    </label>
                    <input
                      type="text"
                      value={settings.paymentCardHolder || ''}
                      onChange={(e) => handleSettingChange('paymentCardHolder', e.target.value)}
                      placeholder="مثلاً مهندس علی وفایی"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>نام بانک صادرکننده</span>
                      <FieldHelpTooltip text="نام بانک حساب (مثلاً ملت، ملی، کشاورزی) برای نمایش کنار شماره کارت." />
                    </label>
                    <input
                      type="text"
                      value={settings.paymentBankName || ''}
                      onChange={(e) => handleSettingChange('paymentBankName', e.target.value)}
                      placeholder="مثلاً بانک ملی / ملت / کشاورزی"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>متن شرایط پرداخت در سبد خرید مشتریان و ربات</span>
                    <FieldHelpTooltip text="توضیح نحوه تسویه، اعتبار پیش‌فاکتور یا زمان بارگیری که در سبد خرید و پایین ربات دیده می‌شود." />
                  </label>
                  <textarea
                    rows={2}
                    value={settings.paymentTermsNotice || ''}
                    onChange={(e) => handleSettingChange('paymentTermsNotice', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>پاورقی و شماره استاندارد در پیش‌فاکتور فروش</span>
                    <FieldHelpTooltip text="متن زیر عنوان فروشگاه در پیش‌فاکتورهای چاپی (مانند شماره استاندارد ملی و پروانه تولید)." />
                  </label>
                  <textarea
                    rows={2}
                    value={settings.invoiceFooterNote || ''}
                    onChange={(e) => handleSettingChange('invoiceFooterNote', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                      <span>فعال بودن ماژول محاسبه‌گر هوشمند کود</span>
                      <FieldHelpTooltip text="در صورت غیرفعال شدن، تب محاسبه تخصصی دوز مصرف از منوی مشتریان پنهان می‌شود." />
                    </div>
                    <div className="text-[10px] text-stone-500">نمایش تب محاسبه دوز کود بر اساس سن درخت برای مشتریان</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableCalculator ?? true}
                    onChange={(e) => handleSettingChange('enableCalculator', e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                      <span>نمایش تعداد موجودی دقیق انبار به خریداران</span>
                      <FieldHelpTooltip text="تعیین می‌کند مشتری عدد دقیق موجودی انبار را ببیند یا فقط برچسب «موجود در انبار»." />
                    </div>
                    <div className="text-[10px] text-stone-500">اگر غیرفعال شود، فقط وضعیت «موجود» یا «ناموجود» نشان داده می‌شود</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showStockCountToCustomers ?? true}
                    onChange={(e) => handleSettingChange('showStockCountToCustomers', e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 cursor-pointer">
                  <div>
                    <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                      <span>درج مهر و امضای تایید فروش روی پیش‌فاکتور</span>
                      <FieldHelpTooltip text="نمایش یا عدم نمایش مهر چاپی مجموعه روی پیش‌فاکتور مشتریان (متن و تصویر مهر در تب هویت بصری و مهر قابل تنظیم است)." />
                    </div>
                    <div className="text-[10px] text-stone-500">چاپ مهر اختصاصی در پایین پیش‌فاکتور مشتریان و فایل چاپ</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.enableInvoiceSeal ?? true}
                    onChange={(e) => handleSettingChange('enableInvoiceSeal', e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>
              </div>
            </div>

            {/* Section 5: Admin Security & Registered Customers Overview */}
            </div>
            )}

            {/* Section 5: Security Access, Registered Users CRUD & Server Secrets */}
            {settingsSubTab === 'security_users' && (
            <div className="space-y-6 pt-1">
              {/* Inline Admin Unlock Gate if page reloaded and Bearer token is not in memory */}
              {secretsNeedsUnlock && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 space-y-2.5 text-xs">
                  <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <span>🔐</span>
                    <span>تایید مجدد رمز مدیریت برای دسترسی امن به تغییر رمز، ویرایش/حذف کاربران و کلیدهای Secrets سرور</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      dir="ltr"
                      value={secretsUnlockPass}
                      onChange={(e) => setSecretsUnlockPass(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleUnlockAdminSessionInline();
                        }
                      }}
                      placeholder="رمز عبور فعلی مدیریت را وارد کنید"
                      className="flex-1 min-w-[210px] px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono text-left"
                    />
                    <button
                      type="button"
                      disabled={isUnlockingSecrets || !secretsUnlockPass.trim()}
                      onClick={() => void handleUnlockAdminSessionInline()}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold"
                    >
                      {isUnlockingSecrets ? 'در حال تایید...' : '🔓 تایید و باز کردن دسترسی امن'}
                    </button>
                  </div>
                </div>
              )}

              {/* 5A: Admin Username & Password */}
              <div className="space-y-3 p-4 rounded-2xl bg-stone-50/80 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <span>🔒</span>
                    <span>۱. امنیت دسترسی و تغییر نام کاربری / رمز عبور مدیریت</span>
                    <FieldHelpTooltip text="تغییر نام کاربری و رمز ورود به پنل مدیریت؛ رمز به صورت هش امن در سرور نگهداری می‌شود." />
                  </h3>
                  <span className="text-[10.5px] font-mono text-stone-500">
                    نام کاربری فعلی: <b>{settings.adminUsername || 'Vafaii'}</b>
                  </span>
                </div>

                {adminCredsFeedback && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                    ✓ {adminCredsFeedback}
                  </div>
                )}
                {adminCredsError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-bold">
                    ⚠️ {adminCredsError}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>نام کاربری جدید مدیریت (اختیاری)</span>
                      <FieldHelpTooltip text="در صورت خالی گذاشتن، نام کاربری فعلی مدیریت تغییر نمی‌کند." />
                    </label>
                    <input
                      type="text"
                      value={newAdminUser}
                      onChange={(e) => setNewAdminUser(e.target.value)}
                      placeholder={settings.adminUsername || 'Vafaii'}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                      dir="ltr"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>رمز عبور جدید مدیریت (هش‌شده روی سرور)</span>
                      <FieldHelpTooltip text="رمز جدید حداقل ۶ کاراکتر قوی انتخاب کنید." />
                    </label>
                    <input
                      type="password"
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder="رمز عبور جدید را وارد کنید"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isUpdatingAdminCreds || (!newAdminUser.trim() && !newAdminPass.trim())}
                    onClick={handleUpdateAdminCredsDirect}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs"
                  >
                    {isUpdatingAdminCreds ? 'در حال ثبت رمزنگاری‌شده...' : '🔐 ذخیره امن نام کاربری / رمز عبور مدیریت'}
                  </button>
                </div>
              </div>

              {/* 5B: Registered Users Management (View, Edit, Delete) */}
              {(() => {
                const customerAccounts = registeredUsers.filter((u) => u.role === 'customer');
                const tgConnectedCount = customerAccounts.filter((u) => {
                  const matched = tgEntryByPhone.get(normalizeDigits(u.phoneNumber));
                  return Boolean(u.telegramLinked || u.telegramUserId || u.telegramUsername || matched);
                }).length;

                return (
                  <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <span>👥</span>
                          <span>۲. مدیریت کاربران و خریداران عضو سامانه ({customerAccounts.length.toLocaleString('fa-IR')} کاربر)</span>
                          <FieldHelpTooltip text="مشاهده تمام خریداران عضو‌شده از سایت و ربات تلگرام؛ می‌توانید مشخصات، شهر، آدرس یا رمز هر کاربر را ویرایش یا حساب را حذف کنید." />
                        </h3>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          امکان ویرایش مشخصات، تغییر شهر و آدرس، بازنشانی رمز عبور و حذف هر کاربر به‌صورت زنده روی دیتابیس تلگرام فراهم است.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[10.5px] font-bold flex items-center gap-1">
                        <span>✈️</span>
                        <span>متصل به تلگرام: {tgConnectedCount.toLocaleString('fa-IR')} نفر</span>
                      </span>
                    </div>

                    {usersFeedbackMsg && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                        ✓ {usersFeedbackMsg}
                      </div>
                    )}
                    {usersErrorMsg && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-bold">
                        ⚠️ {usersErrorMsg}
                      </div>
                    )}

                    {/* Inline Edit User Drawer/Card */}
                    {editingUser && (
                      <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border-2 border-emerald-500/70 space-y-3 text-xs shadow-sm">
                        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-2">
                          <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                            ✏️ ویرایش اطلاعات کاربر: {editingUser.fullName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingUser(null)}
                            className="text-stone-400 hover:text-stone-700 font-bold"
                          >
                            ✕ بستن
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="flex items-center gap-1 font-bold mb-1">
                              <span>نام و نام خانوادگی</span>
                              <FieldHelpTooltip text="نام خریدار در فاکتورها و ربات تلگرام" />
                            </label>
                            <input
                              type="text"
                              value={editUserForm.fullName}
                              onChange={(e) => setEditUserForm((p) => ({ ...p, fullName: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 font-bold mb-1">
                              <span>شماره همراه</span>
                              <FieldHelpTooltip text="کلید شناسایی اصلی مشتری و اتصال به تلگرام" />
                            </label>
                            <input
                              type="tel"
                              dir="ltr"
                              value={editUserForm.phoneNumber}
                              onChange={(e) => setEditUserForm((p) => ({ ...p, phoneNumber: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 font-bold mb-1">
                              <span>نام کاربری (اختیاری)</span>
                              <FieldHelpTooltip text="نام کاربری ورود مشتری به وب‌اپ" />
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={editUserForm.username}
                              onChange={(e) => setEditUserForm((p) => ({ ...p, username: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                            />
                          </div>
                        </div>

                        <IranLocationSelector
                          province={editUserForm.province}
                          city={editUserForm.city}
                          onProvinceChange={(prov) => setEditUserForm((p) => ({ ...p, province: prov }))}
                          onCityChange={(ct) => setEditUserForm((p) => ({ ...p, city: ct }))}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="flex items-center gap-1 font-bold mb-1">
                              <span>آدرس دقیق</span>
                              <FieldHelpTooltip text="نشانی پیش‌فرض تخلیه بار هنگام ثبت سفارش" />
                            </label>
                            <input
                              type="text"
                              value={editUserForm.address}
                              onChange={(e) => setEditUserForm((p) => ({ ...p, address: e.target.value }))}
                              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                            />
                          </div>
                          <div>
                            <label className="flex items-center gap-1 font-bold mb-1">
                              <span>رمز عبور جدید کاربر (در صورت تغییر)</span>
                              <FieldHelpTooltip text="در صورت خالی بودن، رمز فعلی کاربر حفظ می‌شود." />
                            </label>
                            <input
                              type="password"
                              dir="ltr"
                              value={editUserForm.newPassword}
                              onChange={(e) => setEditUserForm((p) => ({ ...p, newPassword: e.target.value }))}
                              placeholder="در صورت خالی بودن، رمز فعلی حفظ می‌شود"
                              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingUser(null)}
                            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-bold"
                          >
                            انصراف
                          </button>
                          <button
                            type="button"
                            disabled={isSavingUserEdit}
                            onClick={handleSaveUserEdit}
                            className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold"
                          >
                            {isSavingUserEdit ? 'در حال ذخیره...' : '💾 ثبت ویرایش کاربر'}
                          </button>
                        </div>
                      </div>
                    )}

                    {customerAccounts.length === 0 ? (
                      <div className="p-4 rounded-xl bg-white dark:bg-stone-900 border border-dashed border-stone-300 dark:border-stone-700 text-center text-xs text-stone-500">
                        هنوز مشتری‌ای ثبت‌نام نکرده است.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {customerAccounts.map((u) => {
                          const matchedTg = tgEntryByPhone.get(normalizeDigits(u.phoneNumber));
                          const hasTelegram = Boolean(
                            u.telegramLinked || u.telegramUserId || u.telegramUsername || matchedTg
                          );
                          const tgUsername = u.telegramUsername || matchedTg?.username;
                          const isConfirmDelete = confirmDeleteUserId === u.id;
                          return (
                            <div
                              key={u.id}
                              className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                hasTelegram
                                  ? 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200 dark:border-sky-800/70'
                                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-stone-900 dark:text-stone-100">{u.fullName}</span>
                                  <span className="font-mono text-stone-600 dark:text-stone-400" dir="ltr">
                                    {u.phoneNumber}
                                  </span>
                                  {hasTelegram && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white font-bold text-[10px] flex items-center gap-1">
                                      <span>✈️</span>
                                      <span>{tgUsername ? `@${tgUsername}` : 'تلگرام متصل'}</span>
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                  {u.province || 'تهران'} / {u.city || 'تهران'}
                                  {u.address ? ` — ${u.address}` : ''}
                                  {u.createdAt ? ` · عضویت: ${u.createdAt}` : ''}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditUser(u)}
                                  className="px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-800 dark:text-stone-200 font-bold text-[11px]"
                                >
                                  ✏️ ویرایش
                                </button>
                                {!isConfirmDelete ? (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(u.id)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold text-[11px]"
                                  >
                                    🗑️ حذف
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={isDeletingUser}
                                      onClick={() => void handleDeleteCustomerUser(u.id)}
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10.5px]"
                                    >
                                      {isDeletingUser ? '...' : 'تایید حذف'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="px-2 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold text-[10.5px]"
                                    >
                                      لغو
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 5C: Server Secrets Management Panel (Always Displays All Keys + Edit & Add New Keys) */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700 space-y-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                      <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                        <span>🗝️</span>
                        <span>۳. مدیریت کلیدهای سرور، توکن‌ها و آدرس بک‌اند ({secretsList.length.toLocaleString('fa-IR')} کلید)</span>
                        <FieldHelpTooltip text="تنظیم توکن‌های حساس سمت سرور (Gemini، ربات تلگرام، توکن گیت‌هاب و آدرس سرور بک‌اند). آدرس‌های عمومی فروشگاه و مینی‌اپ منحصراً در بخش ربات تلگرام مدیریت می‌شوند." />
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                        این بخش مخصوص کلیدهای امنیتی و آدرس بک‌اند سرور است (آدرس عمومی فروشگاه و لینک‌های مینی‌اپ در بخش «ربات تلگرام» قرار دارند). برای ویرایش یا افزودن کلید جدید در انتها، در صورت قفل بودن رمز مدیریت را تایید کنید.
                      </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLoadingSecrets}
                    onClick={() => void fetchServerSecretsReport()}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-[11px] hover:bg-stone-100"
                  >
                    {isLoadingSecrets ? 'در حال بررسی...' : '🔄 بروزرسانی وضعیت کلیدها'}
                  </button>
                </div>

                {secretsFeedbackMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 font-bold">
                    ✓ {secretsFeedbackMsg}
                  </div>
                )}
                {secretsErrorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 font-bold">
                    ⚠️ {secretsErrorMsg}
                  </div>
                )}

                <div className="space-y-2.5">
                  {secretsList.map((sec) => {
                    const guideExpanded = Boolean(secretGuideOpen[sec.key]);
                    const isPlainVisible = Boolean(secretVisibleMap[sec.key]);
                    return (
                      <div
                        key={sec.key}
                        className="p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-stone-900 dark:text-stone-100">{sec.label}</span>
                            <code className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 font-mono text-[10px] text-stone-600 dark:text-stone-400">
                              {sec.key}
                            </code>
                            {sec.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                اختصاصی
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                secretsNeedsUnlock
                                  ? 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                                  : sec.configured
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {secretsNeedsUnlock
                                ? 'نیازمند تایید رمز برای مشاهده وضعیت'
                                : sec.configured
                                ? `تنظیم شده (${sec.isSecret ? sec.maskedValue : 'فعال'}) ✓`
                                : 'تنظیم نشده'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSecretGuideOpen((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                              }
                              className="px-2.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-[10px]"
                            >
                              {guideExpanded ? 'بستن راهنما ▴' : '📖 راهنمای دریافت ▾'}
                            </button>
                          </div>
                        </div>

                        <p className="text-[10.5px] text-stone-500 dark:text-stone-400 leading-relaxed">
                          {sec.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type={sec.isSecret && !isPlainVisible ? 'password' : 'text'}
                            dir="ltr"
                            disabled={secretsNeedsUnlock}
                            value={secretInputs[sec.key] ?? ''}
                            onChange={(e) =>
                              setSecretInputs((prev) => ({ ...prev, [sec.key]: e.target.value }))
                            }
                            placeholder={
                              secretsNeedsUnlock
                                ? 'ابتدا رمز عبور مدیریت را در کادر بالای صفحه تایید کنید'
                                : sec.configured && sec.isSecret
                                ? `مقدار فعلی امن است (${sec.maskedValue}) — برای جایگزینی وارد کنید`
                                : sec.placeholder
                            }
                            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left disabled:opacity-60"
                          />
                          {sec.isSecret && (
                            <button
                              type="button"
                              disabled={secretsNeedsUnlock}
                              onClick={() =>
                                setSecretVisibleMap((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                              }
                              className="px-2.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px] font-bold disabled:opacity-50"
                              title="نمایش/مخفی کردن مقدار تایپ‌شده"
                            >
                              {isPlainVisible ? '🙈' : '👁️'}
                            </button>
                          )}
                          {sec.source === 'file' && !secretsNeedsUnlock && (
                            <button
                              type="button"
                              disabled={isSavingSecrets}
                              onClick={() => void handleClearServerSecretKey(sec.key)}
                              className="px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[10.5px] font-bold"
                            >
                              پاک کردن مقدار
                            </button>
                          )}
                          {sec.isCustom && !secretsNeedsUnlock && (
                            <button
                              type="button"
                              disabled={isSavingSecrets}
                              onClick={() => void handleRemoveCustomServerSecret(sec.key)}
                              className="px-2.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold"
                            >
                              🗑️ حذف کلید
                            </button>
                          )}
                        </div>

                        {guideExpanded && (
                          <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-950 dark:text-sky-200 space-y-1">
                            <div className="font-bold">مراحل دریافت و تنظیم {sec.label}:</div>
                            <ol className="list-decimal list-inside space-y-0.5 leading-relaxed">
                              {sec.guideSteps.map((step, idx) => (
                                <li key={idx}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!secretsNeedsUnlock && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={isSavingSecrets}
                        onClick={() => void handleSaveServerSecrets()}
                        className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs shadow-sm"
                      >
                        {isSavingSecrets ? 'در حال ذخیره روی سرور...' : '💾 ذخیره و اعمال فوری تغییرات کلیدها'}
                      </button>
                    </div>
                  )}

                  {/* Add New Custom Server Secret Key Form */}
                  <div className="p-4 rounded-xl bg-white dark:bg-stone-900 border border-dashed border-emerald-400/80 dark:border-emerald-700 space-y-3">
                    <div className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                      <span>➕</span>
                      <span>افزودن کلید جدید به سرور (Custom Secret / Env Key)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        dir="ltr"
                        disabled={secretsNeedsUnlock}
                        value={newCustomSecretKey}
                        onChange={(e) => setNewCustomSecretKey(e.target.value.toUpperCase())}
                        placeholder="نام کلید (مثل: KAVENEGAR_API_KEY)"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left disabled:opacity-60"
                      />
                      <input
                        type="text"
                        disabled={secretsNeedsUnlock}
                        value={newCustomSecretLabel}
                        onChange={(e) => setNewCustomSecretLabel(e.target.value)}
                        placeholder="عنوان فارسی کلید (مثل: کلید سرویس پیامک)"
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 disabled:opacity-60"
                      />
                      <input
                        type={newCustomSecretIsPrivate ? 'password' : 'text'}
                        dir="ltr"
                        disabled={secretsNeedsUnlock}
                        value={newCustomSecretVal}
                        onChange={(e) => setNewCustomSecretVal(e.target.value)}
                        placeholder="مقدار کلید..."
                        className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-left disabled:opacity-60"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                        <input
                          type="text"
                          disabled={secretsNeedsUnlock}
                          value={newCustomSecretDesc}
                          onChange={(e) => setNewCustomSecretDesc(e.target.value)}
                          placeholder="توضیح کاربرد این کلید (اختیاری)"
                          className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 disabled:opacity-60"
                        />
                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold whitespace-nowrap">
                          <input
                            type="checkbox"
                            disabled={secretsNeedsUnlock}
                            checked={newCustomSecretIsPrivate}
                            onChange={(e) => setNewCustomSecretIsPrivate(e.target.checked)}
                            className="w-4 h-4 accent-emerald-700"
                          />
                          <span>محرمانه (ماسک‌شده)</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={secretsNeedsUnlock || isSavingSecrets || !newCustomSecretKey.trim()}
                        onClick={() => void handleAddCustomServerSecret()}
                        className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shrink-0"
                      >
                        + افزودن کلید جدید سرور
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Section 6 & 7: Realtime Telegram Cloud DB + Auto GitHub Pages Sync */}
            {settingsSubTab === 'cloud_github' && (
            <div className="space-y-6">
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11.5px] leading-relaxed text-amber-950 dark:text-amber-200">
                <strong>💡 محدودیت فنی نسخه رایگان و استاتیک:</strong> روی میزبانی استاتیک مانند GitHub Pages (بدون سرور Express)، فقط نمایش کاتالوگ عمومی و ذخیره محلی در مرورگر فعال است؛ همگام‌سازی زنده چندکاربره، سفارش‌گیری و ربات تلگرام نیازمند اجرای سرور Node.js (همراه یا بدون توکن اختیاری تلگرام) و یا دانلود منظم بکاپ JSON است.
              </div>
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-xs font-bold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <span>✈️</span>
                    <span>۱. پایگاه داده زنده و ریل‌تایم تلگرام مدیر (بدون محدودیت و کاملاً مستقل)</span>
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    تمام اطلاعات محصولات، قیمت‌ها، تنظیمات، سفارشات و فایل‌های صوتی به صورت لحظه‌ای (SSE) از پایگاه داده تلگرام منتقل شده و در سایت GitHub Pages نیز همگام‌سازی می‌شوند.
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                  syncState.status === 'synced'
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300'
                    : syncState.status === 'syncing' || syncState.status === 'connecting'
                    ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-300'
                    : 'bg-rose-100 dark:bg-rose-950/60 text-stone-800 dark:text-rose-300 border-rose-300'
                }`}>
                  {syncState.status === 'synced'
                    ? 'پایگاه داده تلگرام ریل‌تایم · متصل ✓'
                    : syncState.status === 'syncing'
                    ? 'در حال ارسال لحظه‌ای...'
                    : syncState.status === 'connecting'
                    ? 'در حال اتصال زنده...'
                    : syncState.status === 'offline'
                    ? 'آفلاین'
                    : 'خطای اتصال'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-sky-50/50 dark:bg-sky-950/20 p-4 rounded-2xl border border-sky-200/60 dark:border-sky-900/40">
                <div>
                  <span className="text-stone-500 text-[11px] block">موتور اصلی پایگاه داده:</span>
                  <span className="font-mono font-bold text-stone-800 dark:text-stone-200">Telegram Cloud DB + SSE</span>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">وضعیت همگام‌سازی آنی:</span>
                  <div className="flex flex-wrap gap-1 mt-0.5 text-[10px] font-bold">
                    <span className="text-emerald-800 dark:text-emerald-300">همه تغییرات در لحظه منتشر می‌شوند ✓</span>
                  </div>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">آخرین همگام‌سازی موفق:</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-300">
                    {syncState.lastSyncedAt || settings.lastSyncedAt || 'لحظه‌ای'}
                  </span>
                </div>

                <div className="md:col-span-3 pt-2 border-t border-sky-200/40 dark:border-sky-900/30 flex items-center justify-between flex-wrap gap-2">
                  <div className="text-[11px] text-stone-600 dark:text-stone-400">
                    <span className="font-bold text-emerald-800 dark:text-emerald-300">✓ انتقال ریل‌تایم و خودکار:</span> هر تغییری در محصولات، قیمت‌ها، تنظیمات، شماره کارت، کارگاه و سفارشات بلافاصله در وب‌اپ، ربات، مینی‌اپ و سایت GitHub Pages اعمال می‌شود.
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: GitHub & GitHub Pages Hosting Integration */}
            <div className="space-y-4 pt-4 border-t border-stone-200 dark:border-stone-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <span>🐙</span>
                    <span>۲. اتصال خودکار گیت‌هاب و به‌روزرسانی زنده GitHub Pages</span>
                    <FieldHelpTooltip text="انتشار خودکار نسخه استاتیک فروشگاه روی GitHub Pages و همگام‌سازی فایل live-db.json با دیتابیس تلگرام." />
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">
                    مخزن گیت‌هاب و فایل زنده <code className="font-mono">live-db.json</code> به‌طور خودکار با دیتابیس تلگرام متصل هستند تا سایت استاتیک GitHub Pages همیشه آنلاین و به‌روز باشد.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {githubServerStatus?.autoConfigured && (
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold border bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                      اتصال خودکار فعال ✓
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                      githubServerStatus?.workflowExists
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200'
                    }`}
                  >
                    {githubServerStatus?.workflowExists
                      ? 'Workflow آماده ✓'
                      : 'Workflow آماده دانلود'}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                      githubServerStatus?.hasServerToken
                        ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {githubServerStatus?.hasServerToken
                      ? 'همگام‌سازی خودکار گیت‌هاب فعال ✓'
                      : 'حالت اتصال مستقیم گیت‌هاب'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-stone-50/90 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-4 text-xs">
                <div className="pb-3 border-b border-stone-200 dark:border-stone-700 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-stone-800 dark:text-stone-200">
                      <input
                        type="checkbox"
                        checked={Boolean(settings.githubPagesEnabled)}
                        onChange={(e) => handleSettingChange('githubPagesEnabled', e.target.checked)}
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span>فعال‌سازی اتصال و نمایش آدرس سایت GitHub Pages در برنامه</span>
                    </label>
                    <FieldHelpTooltip text="با فعال بودن این گزینه، لینک نسخه GitHub Pages محاسبه شده و تغییرات قیمت و محصولات به صورت خودکار به مخزن ارسال می‌شود." />
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-950 dark:text-emerald-200">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.githubOneWaySourcePushEnabled)}
                          onChange={(e) => {
                            handleSettingChange('githubOneWaySourcePushEnabled', e.target.checked);
                            if (!e.target.checked) setConfirmPushGithubSource(false);
                          }}
                          className="w-4 h-4 accent-emerald-700"
                        />
                        <span>فعال‌سازی گزینه ارسال کدهای بروزشده برنامه به ریپو متصل (فقط یک‌طرفه به گیت‌هاب)</span>
                      </label>
                      <FieldHelpTooltip
                        title="بروزرسانی یک‌طرفه کدهای مخزن (فقط از برنامه به گیت‌هاب)"
                        text="با انتخاب این گزینه، دکمه ارسال کدهای منبع برنامه به مخزن گیت‌هاب فعال می‌شود تا مخزن گیت‌هاب آخرین تغییرات کد را از برنامه بگیرد. جهت امنیت کامل، این مسیر کاملاً یک‌طرفه است و هرگز هیچ کدی از گیت‌هاب به برنامه برگردانده نمی‌شود."
                      />
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                      🔒 فقط یک‌طرفه: برنامه ← گیت‌هاب (بدون دریافت از ریپو)
                    </span>
                  </div>
                </div>

                {/* Quick Paste GitHub URL */}
                <div>
                  <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                    <span>جای‌گذاری سریع لینک مخزن گیت‌هاب (مثال: https://github.com/username/repo)</span>
                    <FieldHelpTooltip text="با چسباندن آدرس کامل مخزن گیت‌هاب، فیلدهای Owner و Repo به‌صورت خودکار پر می‌شوند." />
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={githubRepoQuickInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGithubRepoQuickInput(val);
                        const parsed = parseGithubRepoInput(val);
                        if (parsed) {
                          setSettings((prev) => ({
                            ...prev,
                            githubOwner: parsed.owner,
                            githubRepo: parsed.repo,
                            githubPagesEnabled: true,
                          }));
                          setIsSettingsDirty(true);
                          isSettingsDirtyRef.current = true;
                        }
                      }}
                      placeholder="https://github.com/your-username/your-repo"
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseGithubRepoInput(githubRepoQuickInput);
                        if (parsed) {
                          setSettings((prev) => ({
                            ...prev,
                            githubOwner: parsed.owner,
                            githubRepo: parsed.repo,
                            githubPagesEnabled: true,
                          }));
                          setIsSettingsDirty(true);
                          isSettingsDirtyRef.current = true;
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-800 dark:text-stone-100 font-bold shrink-0"
                    >
                      استخراج خودکار مشخصات
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>نام کاربری / سازمان (Owner)</span>
                      <FieldHelpTooltip text="نام اکانت گیت‌هاب مالک مخزن (مثلاً ali136640)" />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.githubOwner ?? githubServerStatus?.envOwner ?? ''}
                      onChange={(e) => handleSettingChange('githubOwner', e.target.value)}
                      placeholder="username"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>نام مخزن گیت‌هاب (Repository)</span>
                      <FieldHelpTooltip text="نام ریپازیتوری پروژه روی گیت‌هاب (مثلاً rostar)" />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.githubRepo ?? githubServerStatus?.envRepo ?? ''}
                      onChange={(e) => handleSettingChange('githubRepo', e.target.value)}
                      placeholder="rostar"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>شاخه ارسال / استقرار (Branch)</span>
                      <FieldHelpTooltip text="می‌توانید شاخه مقصد ارسال کد را بین main (کد اصلی برنامه) یا gh-pages (شاخه انتشار سایت) انتخاب کنید." />
                    </label>
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5" dir="ltr">
                        {(['main', 'gh-pages'] as const).map((br) => {
                          const isSelected = ((settings.githubBranch || 'main').trim() || 'main') === br;
                          return (
                            <button
                              key={br}
                              type="button"
                              onClick={() => {
                                handleSettingChange('githubBranch', br);
                                setPushTargetBranch(br);
                              }}
                              className={`px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold border transition-colors ${
                                isSelected
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                              }`}
                            >
                              {br}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        dir="ltr"
                        value={settings.githubBranch ?? 'main'}
                        onChange={(e) => {
                          const v = e.target.value;
                          handleSettingChange('githubBranch', v);
                          if (v.trim() === 'gh-pages') setPushTargetBranch('gh-pages');
                          else if (v.trim() === 'main') setPushTargetBranch('main');
                        }}
                        placeholder="main یا gh-pages"
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left text-[11px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>دامنه اختصاصی (CNAME - اختیاری)</span>
                      <FieldHelpTooltip text="در صورت اتصال دامنه شخصی به GitHub Pages، نام دامنه را بدون https وارد کنید." />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settings.githubCustomDomain || ''}
                      onChange={(e) => handleSettingChange('githubCustomDomain', e.target.value)}
                      placeholder="shop.example.com"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                    />
                  </div>
                </div>

                {/* Independent Bot Links summary (Each configured separately in Telegram Bot tab) */}
                <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-sky-950 dark:text-sky-200">
                      ✈️ لینک‌های مجزای ربات تلگرام (هر بخش به‌صورت تکی قابل ویرایش است):
                    </div>
                    <div className="font-mono text-[10.5px] text-indigo-800 dark:text-indigo-300 break-all" dir="ltr">
                      Open (تمام‌صفحه): {settings.telegramMenuOpenUrl || settings.telegramWebAppUrl || 'تنظیم نشده (در پنل مدیر)'}
                    </div>
                    <div className="font-mono text-[10.5px] text-sky-800 dark:text-sky-300 break-all" dir="ltr">
                      داخل ربات (صفحه کوچک موبایل): {settings.telegramWebAppUrl || 'تنظیم نشده (در پنل مدیر)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAdminTab('telegram')}
                    className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] shrink-0"
                  >
                    ✈️ ویرایش مجزا در بخش ربات تلگرام
                  </button>
                </div>

                {/* Backend Server API Connection for Static GitHub Pages */}
                <div>
                  <div className="flex items-center justify-between flex-wrap gap-1.5 mb-1">
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300">
                      <span>آدرس سرور بک‌اند متصل برای دیتابیس زنده تلگرام و API (مورد نیاز سایت استاتیک GitHub Pages)</span>
                      <FieldHelpTooltip text="سایت GitHub Pages فقط فایل استاتیک است و برای همگام‌سازی صوت‌ها و ثبت سفارش به آدرس این سرور متصل می‌شود." />
                    </label>
                    {typeof window !== 'undefined' &&
                      window.location.origin.startsWith('https://') &&
                      !window.location.hostname.endsWith('.github.io') && (
                        <button
                          type="button"
                          onClick={() => handleSettingChange('githubApiBaseUrl', window.location.origin)}
                          className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 hover:underline"
                        >
                          ⚡ استفاده از آدرس همین سرور فعلی
                        </button>
                      )}
                  </div>
                  <input
                    type="url"
                    dir="ltr"
                    value={settings.githubApiBaseUrl || ''}
                    onChange={(e) => handleSettingChange('githubApiBaseUrl', e.target.value)}
                    placeholder={githubServerStatus?.defaultApiBaseUrl || 'https://your-backend-server.run.app'}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                  />
                </div>

                {/* Computed URLs & Quick Actions */}
                {computedGithubPagesUrl && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[10.5px] font-bold text-stone-500 block">
                          آدرس عمومی سایت GitHub Pages:
                        </span>
                        <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300 break-all" dir="ltr">
                          {computedGithubPagesUrl}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyGithubText('pagesUrl', computedGithubPagesUrl)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold text-[10.5px] shrink-0"
                      >
                        {copiedGithubKey === 'pagesUrl' ? 'کپی شد ✓' : 'کپی آدرس سایت'}
                      </button>
                    </div>

                    {computedGithubPagesConnectedUrl !== computedGithubPagesUrl && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-stone-200/70 dark:border-stone-800">
                        <div className="min-w-0">
                          <span className="text-[10.5px] font-bold text-sky-700 dark:text-sky-300 block">
                            لینک اتصال خودکار سایت به دیتابیس زنده تلگرام (مناسب مینی‌اپ و اشتراک‌گذاری):
                          </span>
                          <span className="font-mono text-[10.5px] text-stone-600 dark:text-stone-400 break-all" dir="ltr">
                            {computedGithubPagesConnectedUrl}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyGithubText('connectedUrl', computedGithubPagesConnectedUrl)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-[10.5px] shrink-0"
                        >
                          {copiedGithubKey === 'connectedUrl' ? 'کپی شد ✓' : 'کپی لینک متصل'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDirectPublishGithubPages}
                    disabled={isDeployingGithub || !settings.githubPagesEnabled}
                    className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <span>⚡</span>
                    <span>{isDeployingGithub ? 'در حال تنظیم و انتشار خودکار...' : 'تنظیم و انتشار فوری (خودکار با یک کلیک)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCheckGithubPages}
                    disabled={isCheckingGithub}
                    className="px-3.5 py-2 rounded-xl bg-stone-900 dark:bg-stone-100 hover:opacity-90 disabled:opacity-50 text-white dark:text-stone-900 font-bold text-xs flex items-center gap-1.5"
                  >
                    <span>🔍</span>
                    <span>{isCheckingGithub ? 'در حال بررسی گیت‌هاب...' : 'بررسی وضعیت سایت زنده'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSyncGithubLiveDbNow}
                    disabled={isSyncingGithubLiveDb || !settings.githubPagesEnabled}
                    className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <span>🔄</span>
                    <span>{isSyncingGithubLiveDb ? 'در حال همگام‌سازی...' : 'همگام‌سازی فوری اطلاعات و کاتالوگ'}</span>
                  </button>

                  {settings.githubOneWaySourcePushEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        const cur = (settings.githubBranch || 'main').trim();
                        setPushTargetBranch(cur === 'gh-pages' ? 'gh-pages' : 'main');
                        setConfirmPushGithubSource((prev) => !prev);
                      }}
                      disabled={
                        isPushingGithubSource ||
                        !(settings.githubOwner || githubServerStatus?.envOwner) ||
                        !(settings.githubRepo || githubServerStatus?.envRepo)
                      }
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                    >
                      <span>⬆️</span>
                      <span>
                        {isPushingGithubSource
                          ? 'در حال ارسال یک‌طرفه کدها به گیت‌هاب...'
                          : 'ارسال کد به ریپو گیت‌هاب (main یا gh-pages)'}
                      </span>
                    </button>
                  )}

                  {(settings.githubOwner || githubServerStatus?.envOwner) &&
                    (settings.githubRepo || githubServerStatus?.envRepo) && (
                      <a
                        href={`https://github.com/${(settings.githubOwner || githubServerStatus?.envOwner || '').trim()}/${(settings.githubRepo || githubServerStatus?.envRepo || '').trim()}/settings/pages`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-xs flex items-center gap-1"
                      >
                        <span>⚙️</span>
                        <span>تنظیمات گیت‌هاب ↗</span>
                      </a>
                    )}
                </div>

                {settings.githubOneWaySourcePushEnabled && confirmPushGithubSource && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-3 text-[11px]">
                    <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                      <span>🛡️</span>
                      <span>انتخاب شاخه مقصد و تایید ارسال یک‌طرفه کدهای بروزشده (فقط App ← GitHub)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-amber-900 dark:text-amber-200">شاخه مقصد ارسال کد:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPushTargetBranch('main');
                          handleSettingChange('githubBranch', 'main');
                        }}
                        className={`px-3 py-1.5 rounded-lg font-mono font-bold border transition-colors ${
                          pushTargetBranch === 'main'
                            ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                            : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-amber-300 dark:border-amber-700'
                        }`}
                        dir="ltr"
                      >
                        main (شاخه اصلی کد)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPushTargetBranch('gh-pages');
                          handleSettingChange('githubBranch', 'gh-pages');
                        }}
                        className={`px-3 py-1.5 rounded-lg font-mono font-bold border transition-colors ${
                          pushTargetBranch === 'gh-pages'
                            ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                            : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-amber-300 dark:border-amber-700'
                        }`}
                        dir="ltr"
                      >
                        gh-pages (شاخه گیت‌هاب پیجز)
                      </button>
                    </div>
                    <p className="text-amber-900 dark:text-amber-200/90 leading-relaxed">
                      شاخه <code className="font-mono font-bold" dir="ltr">{pushTargetBranch}</code> در مخزن گیت‌هاب متصل، آخرین نسخه کدهای برنامه را دریافت و جایگزین می‌کند. فایل‌های محرمانه (مانند <code className="font-mono" dir="ltr">.env</code>، نشست‌ها و پوشه <code className="font-mono" dir="ltr">data/</code>) ارسال نمی‌شوند و <strong>هیچ کدی هرگز از گیت‌هاب به برنامه برگردانده نمی‌شود</strong>.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={githubCommitMessageInput}
                        onChange={(e) => setGithubCommitMessageInput(e.target.value)}
                        placeholder="پیام کامیت اختیاری (مثال: بروزرسانی جدید فروشگاه رُستار)"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-stone-800 dark:text-stone-100 text-[11px]"
                      />
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handlePushSourceToGithub(pushTargetBranch)}
                          disabled={isPushingGithubSource}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[11px]"
                        >
                          تایید و ارسال به {pushTargetBranch} ⬆️
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPushGithubSource(false)}
                          className="px-3 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-800 dark:text-stone-100 font-bold text-[11px]"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {(githubSourcePushResult || githubServerStatus?.lastSourcePushCommitSha) && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5 text-emerald-950 dark:text-emerald-200">
                      <div className="font-bold">
                        ✓ آخرین ارسال یک‌طرفه کد به گیت‌هاب (فقط App ← GitHub):
                      </div>
                      <div className="text-[10.5px] text-emerald-800 dark:text-emerald-300">
                        شاخه <code className="font-mono font-bold" dir="ltr">{githubSourcePushResult?.branch || githubServerStatus?.lastSourcePushBranch || settings.githubBranch || 'main'}</code>
                        {(githubSourcePushResult?.commitSha || githubServerStatus?.lastSourcePushCommitSha) && (
                          <> · شناسه کامیت: <code className="font-mono font-bold" dir="ltr">{String(githubSourcePushResult?.commitSha || githubServerStatus?.lastSourcePushCommitSha).slice(0, 7)}</code></>
                        )}
                        {typeof githubSourcePushResult?.totalFiles === 'number' && (
                          <> · {githubSourcePushResult.totalFiles.toLocaleString('fa-IR')} فایل ({(githubSourcePushResult.uploadedBlobs ?? 0).toLocaleString('fa-IR')} جدید/بروزشده)</>
                        )}
                        {(githubSourcePushResult?.pushedAt || githubServerStatus?.lastSourcePushAt) && (
                          <> · ساعت <span className="font-mono tabular-nums">{githubSourcePushResult?.pushedAt || githubServerStatus?.lastSourcePushAt}</span></>
                        )}
                      </div>
                    </div>
                    {githubSourcePushResult?.commitUrl && (
                      <a
                        href={githubSourcePushResult.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-bold text-[10.5px] shrink-0"
                      >
                        مشاهده کامیت در گیت‌هاب ↗
                      </a>
                    )}
                  </div>
                )}

                {githubFeedbackMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold">
                    ✓ {githubFeedbackMsg}
                  </div>
                )}

                {githubErrorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold">
                    ⚠️ {githubErrorMsg}
                  </div>
                )}

                {githubCheckResult && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-3 text-[11px]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <span className="text-stone-500 block">مخزن متصل:</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100" dir="ltr">
                          {githubCheckResult.repoFullName || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">وضعیت آخرین بیلد Actions:</span>
                        <span className="font-bold text-stone-900 dark:text-stone-100">
                          {githubCheckResult.latestRun
                            ? `${githubCheckResult.latestRun.status} (${githubCheckResult.latestRun.conclusion || 'در حال اجرا'})`
                            : 'هنوز اجرا نشده'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">وضعیت دسترسی سایت زنده:</span>
                        <span
                          className={`font-bold ${
                            githubCheckResult.diagnosis === 'healthy'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : githubCheckResult.liveSiteReachable
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {githubCheckResult.diagnosis === 'healthy'
                            ? `سالم و آنلاین (HTTP ${githubCheckResult.liveStatusCode}) ✓`
                            : githubCheckResult.liveSiteReachable
                              ? `نیازمند اصلاح تنظیم Pages (HTTP ${githubCheckResult.liveStatusCode})`
                              : 'در انتظار فعال‌سازی یا اولین انتشار'}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">شاخه پیش‌فرض / دسترسی:</span>
                        <span className="font-mono font-bold text-stone-800 dark:text-stone-200" dir="ltr">
                          {githubCheckResult.defaultBranch} ({githubCheckResult.visibility})
                        </span>
                      </div>
                    </div>

                    {githubCheckResult.diagnosisMessage && (
                      <div
                        className={`p-2.5 rounded-xl border font-semibold leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          githubCheckResult.diagnosis === 'healthy'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <span>{githubCheckResult.diagnosisMessage}</span>
                        {githubCheckResult.diagnosis !== 'healthy' && (
                          <button
                            type="button"
                            onClick={handleDirectPublishGithubPages}
                            disabled={isDeployingGithub}
                            className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[10.5px] shrink-0 whitespace-nowrap"
                          >
                            ⚡ اصلاح تنظیمات و انتشار فوری
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-950 dark:text-amber-200 space-y-1 leading-relaxed">
                  <div className="font-bold">تنظیم خودکار و جلوگیری از صفحه سفید در گیت‌هاب:</div>
                  <div>۱. فایل <code className="font-mono px-1 bg-white/80 dark:bg-stone-900 rounded">.github/workflows/deploy-pages.yml</code> با مسیر نسبی خودکار (<code className="font-mono">./</code>) و همگام‌سازی خودکار <code className="font-mono">gh-pages</code> آماده است.</div>
                  <div>۲. در گیت‌هاب، هر تغییر در قیمت‌ها، کالاها و تنظیمات از طریق <code className="font-mono">live-db.json</code> به صورت خودکار و بدون نیاز به دخالت دستی در سایت GitHub Pages منعکس می‌شود (آخرین همگام‌سازی: <span className="font-mono tabular-nums">{githubServerStatus?.liveDbSyncedAt ? new Date(githubServerStatus.liveDbSyncedAt).toLocaleTimeString('fa-IR') : 'آماده'}</span>).</div>
                </div>
              </div>
            </div>
            </div>
            )}

            {settingsSubTab !== 'voice_backups' && settingsSubTab !== 'security_users' && (
            <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                {isSettingsDirty
                  ? '⚡ تغییرات جدید ثبت نشده — با ذخیره، بلافاصله برای تمامی کاربران، ربات و گیت‌هاب منتشر می‌شود.'
                  : '✓ تنظیمات بدون تغییر جدید است (دکمه ذخیره با تغییر در بخش‌های تنظیمات فعال می‌شود).'}
              </span>
              <button
                type="submit"
                disabled={isSavingSettings || !isSettingsDirty}
                className="px-6 py-2.5 bg-emerald-800 hover:bg-emerald-700 disabled:bg-stone-200 dark:disabled:bg-stone-800 disabled:text-stone-400 dark:disabled:text-stone-500 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>💾</span>
                <span>
                  {isSavingSettings ? 'در حال انتشار...' : 'ذخیره و انتشار آنی تنظیمات در تلگرام و گیت‌هاب'}
                </span>
              </button>
            </div>
            )}
          </form>

          {settingsSubTab === 'voice_backups' && (
          <>
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11.5px] leading-relaxed text-amber-950 dark:text-amber-200">
            <strong>🛡️ توصیه مهم نگهداری رایگان داده‌ها:</strong> دیسک موقت کانتینرها در برخی سرویس‌های ابری رایگان ممکن است پس از راه‌اندازی مجدد پاک شود. برای حفظ دائمی داده‌ها، همواره یا گزینه پین کردن بکاپ در تلگرام را فعال نگه دارید و یا پس از تغییرات مهم یک نسخه پشتیبان کامل <code dir="ltr">.json</code> روی سیستم خود دانلود کنید.
          </div>
          {/* Manual Telegram Pinned Backups Discovery & Restore */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-6 border border-sky-200 dark:border-sky-800/70 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-sky-900 dark:text-sky-200 flex items-center gap-2">
                  <span>✈️</span>
                  <span>بازیابی دستی دیتابیس از پیام پین‌شده ربات تلگرام مدیر</span>
                  <FieldHelpTooltip text="نسخه‌های پشتیبان کامل پین‌شده در چت یا کانال مدیر تلگرام را لیست و به‌صورت آنی در کل سامانه بازیابی می‌کند." />
                </h3>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  در هر زمان می‌توانید بکاپ جیسون دیتابیس را در تلگرام ثبت کنید (تصاویر ویرایش‌شده فقط یک‌بار بارگذاری می‌شوند و در نبود تغییر عکس/فایل جدید، صرفاً فایل سبک JSON ارسال می‌گردد) یا آخرین نسخه پین‌شده را بازیابی نمایید.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPushingTelegramBackup}
                  onClick={() => void handlePushTelegramJsonBackup()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-bold text-xs shrink-0 shadow-xs"
                >
                  {isPushingTelegramBackup ? '⏳ در حال ثبت در تلگرام...' : '✈️ ثبت بکاپ جدید در دیتابیس تلگرام (جیسون)'}
                </button>
                <button
                  type="button"
                  disabled={isLoadingPinnedBackups}
                  onClick={() => void fetchPinnedTelegramBackups()}
                  className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white font-bold text-xs shrink-0"
                >
                  {isLoadingPinnedBackups ? 'در حال بررسی...' : '🔄 بررسی پیام‌های پین‌شده تلگرام'}
                </button>
              </div>
            </div>

            {pinnedBackupMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                ✓ {pinnedBackupMsg}
              </div>
            )}
            {pinnedBackupError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 font-bold">
                ⚠️ {pinnedBackupError}
              </div>
            )}

            {pinnedBackups.length > 0 ? (
              <div className="space-y-3">
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {pinnedBackups.map((bk) => (
                    <label
                      key={bk.fileId}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                        selectedPinnedFileId === bk.fileId
                          ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-600'
                          : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="radio"
                          name="pinnedTelegramBackup"
                          checked={selectedPinnedFileId === bk.fileId}
                          onChange={() => setSelectedPinnedFileId(bk.fileId)}
                          className="accent-sky-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-stone-900 dark:text-stone-100 truncate" dir="ltr">
                            {bk.filename}
                          </div>
                          <div className="text-[11px] text-stone-500 mt-0.5">
                            {bk.summary || 'نسخه پین‌شده تلگرام'} ·{' '}
                            {bk.createdAt ? new Date(bk.createdAt).toLocaleString('fa-IR') : ''}
                          </div>
                        </div>
                      </div>
                      {bk.messageId && (
                        <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 font-mono text-[10px] shrink-0">
                          Msg #{bk.messageId}
                        </span>
                      )}
                    </label>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isRestoringFromTelegram || !selectedPinnedFileId}
                    onClick={() => void handleRestoreFromTelegramPinned()}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-stone-950 font-bold text-xs shadow-sm"
                  >
                    {isRestoringFromTelegram ? 'در حال بازیابی از تلگرام...' : '♻️ بازیابی دیتابیس از پیام پین‌شده انتخابی'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-dashed border-stone-300 dark:border-stone-700 text-xs text-stone-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>فایل پین‌شده فعالی در این لحظه لیست نشد (اگر در تلگرام فایل پین‌شده دارید، روی بازیابی آخرین پیام پین‌شده کلیک کنید).</span>
                <button
                  type="button"
                  disabled={isRestoringFromTelegram}
                  onClick={() => void handleRestoreFromTelegramPinned()}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-[11px] shrink-0"
                >
                  {isRestoringFromTelegram ? 'در حال بازیابی...' : '♻️ تلاش برای بازیابی آخرین پیام پین‌شده'}
                </button>
              </div>
            )}
          </div>

          {/* Local Full System Backups Manager (Last 3 Backups + JSON Download/Restore) */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-6 border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>🗄️</span>
                  <span>پشتیبان‌گیری کامل و بازگردانی کل اطلاعات برنامه (نگهداری تا ۳ نسخه قبلی)</span>
                </h3>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  شامل تمام تنظیمات، لوگو، نام و آیکون برنامه، کالاها، قیمت و موجودی، سفارشات، کاربران، اطلاعات تولید کارگاه و <strong>آخرین آرشیو استودیو جامع ویس صوتی</strong> ({Object.keys(readyVoiceClips).length.toLocaleString('fa-IR')} فایل آماده) است.
                  {(() => {
                    const lastDl = getLatestVoiceArchiveDownloadMeta();
                    return lastDl
                      ? ` · آخرین دانلود استودیو ویس: ${lastDl.downloadedAtFa} (${lastDl.clipCount.toLocaleString('fa-IR')} فایل)`
                      : '';
                  })()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCreateLocalBackup}
                  className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs flex items-center gap-1.5"
                >
                  <span>💾</span>
                  <span>ایجاد و ذخیره بک‌آپ جدید</span>
                </button>
                <label className="cursor-pointer px-3.5 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 font-bold rounded-xl text-xs flex items-center gap-1.5">
                  <span>📂</span>
                  <span>بازگردانی از فایل (.json)</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleUploadBackupJson}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {backupStatusMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                ✓ {backupStatusMsg}
              </div>
            )}
            {backupErrorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-bold">
                ⚠️ {backupErrorMsg}
              </div>
            )}

            {localBackups.length === 0 ? (
              <div className="p-5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-dashed border-stone-300 dark:border-stone-700 text-center text-xs text-stone-500">
                هنوز نسخه پشتیبانی ذخیره نشده است. برای ساخت اولین بک‌آپ کامل کل برنامه، دکمه «ایجاد و ذخیره بک‌آپ جدید» را بزنید.
              </div>
            ) : (
              <div className="space-y-2.5">
                {localBackups.map((snap, idx) => (
                  <div
                    key={snap.id}
                    className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={resolveAssetOrApiUrl(snap.data?.settings?.appLogoDataUrl, 'pwa-192x192.png')}
                        alt={snap.summary.workshopName}
                        onError={(e) => applyImageFallback(e, 'pwa-192x192.png')}
                        className="w-10 h-10 rounded-xl object-cover border border-stone-300 dark:border-stone-600 bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-800 text-white font-mono text-[10px] font-bold">
                            نسخه #{(idx + 1).toLocaleString('fa-IR')}
                          </span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {snap.summary.workshopName}
                          </span>
                          <span className="font-mono text-[10.5px] text-stone-500">
                            {snap.createdAtFa}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-stone-500 dark:text-stone-400 mt-1 flex flex-wrap gap-2">
                          <span>تغییرات کالا: <strong className="font-mono">{snap.summary.productOverridesCount}</strong></span> ·
                          <span>سفارشات: <strong className="font-mono">{snap.summary.ordersCount}</strong></span> ·
                          <span>کاربران: <strong className="font-mono">{snap.summary.usersCount}</strong></span> ·
                          <span>فایل صوتی: <strong className="font-mono">{snap.summary.voiceClipsCount ?? (Array.isArray(snap.data?.voiceClips) ? snap.data.voiceClips.length : 0)}</strong></span> ·
                          {snap.summary.voiceArchiveLatestClipAtFa && (
                            <>
                              <span>آخرین ویس: <strong>{snap.summary.voiceArchiveLatestClipAtFa}</strong></span> ·
                            </>
                          )}
                          <span>تنظیمات و لوگو ✓</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        disabled={isRestoringBackup}
                        onClick={() => handleRestoreLocalBackup(snap)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-[11px] shadow-2xs"
                      >
                        ♻️ بازگردانی این نسخه
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void downloadBackupWithLatestVoices(snap, 'zip').then((res) => {
                            showSuccessToast(
                              `بسته کامل زیپ همراه با ${res.voiceClipsCount.toLocaleString('fa-IR')} فایل استودیو ویس دانلود شد ✓`
                            );
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px]"
                      >
                        📦 بسته کامل (.zip + استودیو ویس)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void downloadBackupWithLatestVoices(snap, 'json').then((res) => {
                            showSuccessToast(
                              `فایل پشتیبان JSON همراه با ${res.voiceClipsCount.toLocaleString('fa-IR')} فایل استودیو ویس دانلود شد ✓`
                            );
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 font-bold text-[11px] hover:bg-stone-100"
                      >
                        ⬇️ دانلود فایل (.json)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLocalBackup(snap.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-[11px] hover:bg-rose-100"
                      >
                        🗑️ حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Voice Studio Card (AI Studio TTS + Local Upload + Download across All Sections) */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2 flex-wrap">
                  <span>🎙️</span>
                  <span>۶. استودیو جامع ویس صوتی (سرویس Gemini 4 Live + دانلود و آپلود)</span>
                  <FieldHelpTooltip text="تولید صدای فارسی حرفه‌ای با سرویس جدید Gemini 4 Live (خوانش دقیق و کلمه‌به‌کلمه متن) یا آپلود فایل صوتی با همگام‌سازی در تلگرام." />
                </h3>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  در تمام بخش‌ها (معرفی محصولات، نکات طلایی باغبانی و گزارش صوتی هواشناسی) می‌توانید با سرویس جدید <strong>Gemini 4 Live</strong> صوت استودیویی با خوانش دقیق متن بسازید یا فایل خود را آپلود و دانلود نمایید.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] shrink-0 flex-wrap">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold">
                  محصولات: {products.filter((p) => Boolean(readyVoiceClips[buildProductVoiceClipId(p.id)])).length}/{products.length}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold">
                  نکات طلایی: {goldenTips.filter((t) => Boolean(readyVoiceClips[buildTipVoiceClipId(t.id)])).length}/{goldenTips.length}
                </span>
                {Object.values(readyVoiceClips).some((entry) => entry && entry.telegramSynced === false) && (
                  <button
                    type="button"
                    disabled={isSyncingAllVoices}
                    onClick={() => void handleSyncAllPendingVoicesToTelegram()}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-stone-950 font-bold shadow-xs transition-colors"
                  >
                    {isSyncingAllVoices
                      ? 'در حال ارسال صوت‌ها به تلگرام...'
                      : `🔄 ارسال ${Object.values(readyVoiceClips).filter((e) => e && e.telegramSynced === false).length.toLocaleString('fa-IR')} صوت همگام‌نشده به تلگرام`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBatchDownloadingVoice}
                  onClick={handleBatchDownloadAllVoiceArchive}
                  className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-bold shadow-xs transition-colors"
                >
                  📦 دانلود یکجای کل آرشیو (محصولات + نکات طلایی + هواشناسی)
                </button>
                {Object.keys(readyVoiceClips).length > 0 && (
                  <button
                    type="button"
                    disabled={isDeletingVoice || isBatchGeneratingVoice || isBatchDownloadingVoice}
                    onClick={() =>
                      requestDeleteVoiceClips({
                        deleteAll: true,
                        title: `حذف کامل تمامی فایل‌های صوتی استودیو (${Object.keys(readyVoiceClips).length.toLocaleString('fa-IR')} فایل)`,
                        description:
                          'تمام فایل‌های صوتی تولید یا آپلودشده در بخش محصولات، نکات طلایی و هواشناسی از سرور، مرورگر و لیست تلگرام به‌طور کامل حذف می‌شوند. این عملیات قابل بازگشت نیست.',
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold shadow-xs transition-colors"
                  >
                    🗑️ حذف کامل همه صوت‌ها ({Object.keys(readyVoiceClips).length.toLocaleString('fa-IR')})
                  </button>
                )}
              </div>
            </div>

            {/* Gemini 4 Live Engine & Voice Selector Bar */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-l from-emerald-50/80 via-white to-indigo-50/70 dark:from-emerald-950/25 dark:via-stone-900 dark:to-indigo-950/25 border border-emerald-200 dark:border-emerald-800/70 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
              <div className="md:col-span-5">
                <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  موتور تولید صدا (سرویس جدید Gemini 4 Live):
                </label>
                <select
                  value={selectedGeminiVoiceEngine}
                  onChange={(e) => {
                    const val = e.target.value as GeminiVoiceEngine;
                    setSelectedGeminiVoiceEngine(val);
                    savePreferredGeminiVoiceSettings({ voiceEngine: val });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 font-bold text-xs"
                >
                  <option value="gemini-4-live">🎙️ Gemini 4 Live (سرویس جدید صدای زنده بومی)</option>
                </select>
              </div>
              <div className="md:col-span-5">
                <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  انتخاب گوینده ({availableGeminiVoices.length.toLocaleString('fa-IR')} صدای فعال):
                </label>
                <select
                  value={selectedGeminiVoice}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelectedGeminiVoice(v);
                    savePreferredGeminiVoiceSettings({ voiceName: v });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold text-xs"
                >
                  {availableGeminiVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.labelFa}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2 flex items-center justify-end">
                <span className="w-full text-center px-2.5 py-2 rounded-xl bg-emerald-800/10 dark:bg-emerald-950/60 border border-emerald-300/70 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-mono text-[10.5px] font-bold">
                  Gemini 4 Live · {selectedGeminiVoice}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="text-stone-700 dark:text-stone-300">
                <span>📂 آدرس / پوشه فعلی ذخیره‌سازی فایل‌ها: </span>
                <strong className="text-emerald-800 dark:text-emerald-300">
                  {savedVoiceDirHandle
                    ? `پوشه انتخاب‌شده سیستم (${savedVoiceDirHandle.name})`
                    : customDownloadPathInput.trim() || 'پوشه Downloads مرورگر (هنگام هر دانلود پرسیده می‌شود)'}
                </strong>
              </div>
              {savedVoiceDirHandle && (
                <button
                  type="button"
                  onClick={() => setSavedVoiceDirHandle(null)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 font-bold text-[10.5px]"
                >
                  تغییر در دانلود بعدی
                </button>
              )}
            </div>

            {voiceStudioStatusMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                ✓ {voiceStudioStatusMsg}
              </div>
            )}
            {voiceStudioErrorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-bold flex flex-wrap items-center justify-between gap-2">
                <span>⚠️ {voiceStudioErrorMsg}</span>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {failedVoiceSyncClipId && (
                    <button
                      type="button"
                      disabled={isRetryingVoiceSync || isSyncingAllVoices}
                      onClick={() => void handleRetryFailedVoiceSync(failedVoiceSyncClipId, false)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-stone-950 font-bold text-[11px] shrink-0"
                    >
                      {isRetryingVoiceSync ? 'در حال ارسال مجدد...' : '🔄 تلاش مجدد ارسال به تلگرام'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSyncingAllVoices || isRetryingVoiceSync}
                    onClick={() => void handleSyncAllPendingVoicesToTelegram()}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-400 text-amber-800 dark:text-amber-300 font-bold text-[11px] shrink-0"
                  >
                    {isSyncingAllVoices ? 'در حال همگام‌سازی...' : '☁️ همگام‌سازی همه صوت‌های در انتظار'}
                  </button>
                </div>
              </div>
            )}

            {isBatchGeneratingVoice && batchVoiceProgress && (
              <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                  <span>در حال تولید و ذخیره دائمی: {batchVoiceProgress.label}</span>
                  <span className="font-mono">
                    {batchVoiceProgress.current} / {batchVoiceProgress.total}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-sky-200 dark:bg-sky-900 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${Math.round((batchVoiceProgress.current / batchVoiceProgress.total) * 100)}%` }}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => { batchVoiceCancelRef.current = true; }}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                  >
                    توقف عملیات دسته‌ای
                  </button>
                </div>
              </div>
            )}

            {/* Dedicated Weather Briefing Audio Section (AI Generate / Local Upload / Download / Live Manager Weather) */}
            <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 space-y-3 text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="space-y-0.5">
                  <div className="font-bold text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
                    <span>🌤️</span>
                    <span>بخش هواشناسی کشاورزی و گزارش صوتی (شناسایی خودکار از استقرار مدیریت)</span>
                  </div>
                  <div className="text-[10.5px] text-sky-800 dark:text-sky-300 font-semibold">
                    📍 استان و شهر استقرار مدیریت: {adminWeatherLocation.province} — {adminWeatherLocation.city}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowAdminLiveWeather((v) => !v)}
                    className="px-3 py-1 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200 font-bold text-[10.5px] hover:bg-sky-100"
                  >
                    {showAdminLiveWeather ? 'بستن پیش‌بینی زنده ▴' : '🌤️ مشاهده پیش‌بینی زنده شهر مدیریت ▾'}
                  </button>
                  {readyVoiceClips[buildWeatherVoiceClipId('general')] ? (
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-700 text-white text-[10px] font-bold">
                      ✓ فایل صوتی آماده پخش و دانلود
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold">
                      صدای ثابت آپلود نشده (پخش زنده از سرور)
                    </span>
                  )}
                </div>
              </div>

              {showAdminLiveWeather && (
                <div className="pt-1">
                  <AgriculturalWeatherWidget
                    floating={false}
                    storeName={activeStoreName}
                    defaultProvince={adminWeatherLocation.province}
                    defaultCity={adminWeatherLocation.city}
                    locationSourceNote={`شناسایی خودکار از استان و شهر استقرار مدیریت (${adminWeatherLocation.province} - ${adminWeatherLocation.city})`}
                  />
                </div>
              )}

              <textarea
                rows={2}
                value={weatherVoiceScript}
                onChange={(e) => setWeatherVoiceScript(e.target.value)}
                placeholder="متن گزارش صوتی اختصاصی هواشناسی و سمپاشی..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-xs leading-relaxed"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isGeneratingWeatherVoice}
                  onClick={handleGenerateWeatherVoice}
                  className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-bold text-xs shadow-xs"
                >
                  {isGeneratingWeatherVoice ? 'در حال تولید با AI Studio...' : '🎙️ تولید صوت هواشناسی'}
                </button>

                <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs">
                  <span>📤 آپلود فایل صوتی از سیستم مدیر</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleUploadCustomVoiceClip({
                          file,
                          clipId: buildWeatherVoiceClipId('general'),
                          kind: 'weather',
                          targetId: 'general',
                          scriptText: weatherVoiceScript.trim() || 'گزارش صوتی هواشناسی کشاورزی',
                          label: 'گزارش هواشناسی کشاورزی',
                        });
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                {readyVoiceClips[buildWeatherVoiceClipId('general')] && (
                  <>
                    <button
                      type="button"
                      onClick={() => playAdminVoiceClip(buildWeatherVoiceClipId('general'))}
                      className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                    >
                      {playingVoiceClipId === buildWeatherVoiceClipId('general') ? '⏹️ مکث پخش' : '▶️ پیش‌شنیدن'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadVoiceClip(
                          buildWeatherVoiceClipId('general'),
                          buildPersianVoiceDownloadName('weather', 'گزارش-هواشناسی-کشاورزی'),
                          false,
                          'هواشناسی'
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200 font-bold text-xs hover:bg-sky-100"
                    >
                      ⬇️ دانلود فایل صوتی
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingVoice || isBatchGeneratingVoice}
                      onClick={() =>
                        requestDeleteVoiceClips({
                          clipIds: [buildWeatherVoiceClipId('general')],
                          kind: 'weather',
                          title: 'حذف فایل صوتی گزارش هواشناسی',
                          description:
                            'فایل صوتی ذخیره‌شده گزارش هواشناسی کشاورزی حذف می‌شود (در صورت نیاز می‌توانید دوباره آن را تولید یا آپلود کنید).',
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-xs hover:bg-rose-100 disabled:opacity-50"
                    >
                      🗑️ حذف صوت هواشناسی
                    </button>
                  </>
                )}
              </div>

              {loadedVoiceClipId === buildWeatherVoiceClipId('general') && (
                <UnifiedAudioTimeline
                  clipId={buildWeatherVoiceClipId('general')}
                  src={adminPreparedVoiceUrls[buildWeatherVoiceClipId('general')] || null}
                  title="پیش‌شنیدن گزارش هواشناسی"
                  kind="weather"
                  compact
                  tone="emerald"
                  onRequestPlay={() => playAdminVoiceClip(buildWeatherVoiceClipId('general'))}
                />
              )}
            </div>

            {/* Batch Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Products Batch */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                <div className="font-bold text-stone-900 dark:text-stone-100">
                  تولید یک‌باره معرفی صوتی محصولات کاتالوگ
                </div>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  برای هر محصول متن اختصاصی همان کالا به صوت طبیعی تبدیل شده و در پیش‌بارگذاری مشتریان ذخیره می‌شود.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBatchGeneratingVoice}
                    onClick={() => handleBatchGenerateProductVoices(true)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs shadow-xs"
                  >
                    ⚡ تولید صدای محصولات باقی‌مانده
                  </button>
                  <button
                    type="button"
                    disabled={isBatchGeneratingVoice}
                    onClick={() => handleBatchGenerateProductVoices(false)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold text-xs"
                  >
                    بازتولید همه محصولات
                  </button>
                </div>
              </div>

              {/* Golden Tips Batch */}
              <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-stone-900 dark:text-stone-100">
                    تولید یک‌باره صدای نکات طلایی ({goldenTips.length} نکته)
                  </span>
                  <select
                    value={voiceStudioCategory}
                    onChange={(e) => setVoiceStudioCategory(e.target.value as 'all' | TipCategory)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold"
                  >
                    {TIP_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBatchGeneratingVoice}
                    onClick={() => handleBatchGenerateTipVoices(true)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-stone-950 font-bold text-xs shadow-xs"
                  >
                    🎙️ تولید صدای نکات آماده نشده این دسته
                  </button>
                  <button
                    type="button"
                    disabled={isBatchGeneratingVoice}
                    onClick={() => handleBatchGenerateTipVoices(false)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-stone-700 dark:text-stone-200 font-bold text-xs"
                  >
                    بازتولید این دسته
                  </button>
                </div>
              </div>
            </div>

            {/* Individual Products Voice Manager List (Select Single / All, Download with Persian Filename, Play, Generate, Upload) */}
            <div className="pt-2 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/70">
                <div className="space-y-0.5">
                  <div className="text-[11.5px] font-extrabold text-stone-900 dark:text-stone-100">
                    مدیریت فایل‌های صوتی محصولات (انتخاب تکی یا کلی و دانلود با نام فارسی):
                  </div>
                  <div className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    فایل‌های صوتی با نام فارسی کامل محصول (مانند <span className="font-semibold text-stone-700 dark:text-stone-200">معرفی-صوتی-نام-محصول</span>) در دستگاه شما ذخیره می‌شوند.
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={readyProductVoices.length === 0 || isBatchDownloadingVoice}
                    onClick={handleToggleSelectAllProductVoices}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold text-[11px] hover:bg-stone-100 disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <input
                      type="checkbox"
                      readOnly
                      checked={
                        readyProductVoices.length > 0 &&
                        readySelectedProductVoiceCount === readyProductVoices.length
                      }
                      className="w-3.5 h-3.5 accent-emerald-700 pointer-events-none"
                    />
                    <span>
                      {readyProductVoices.length > 0 &&
                      readySelectedProductVoiceCount === readyProductVoices.length
                        ? 'لغو انتخاب همه'
                        : `انتخاب همه فایل‌های تولیدشده (${readyProductVoices.length})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={readySelectedProductVoiceCount === 0 || isBatchDownloadingVoice}
                    onClick={() => handleBatchDownloadProductVoices('selected')}
                    className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs"
                  >
                    ⬇️ دانلود انتخاب‌شده‌ها ({readySelectedProductVoiceCount})
                  </button>

                  <button
                    type="button"
                    disabled={readyProductVoices.length === 0 || isBatchDownloadingVoice}
                    onClick={() => handleBatchDownloadProductVoices('all')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs"
                  >
                    📦 دانلود کلی همه فایل‌ها ({readyProductVoices.length})
                  </button>

                  <button
                    type="button"
                    disabled={readySelectedProductVoiceCount === 0 || isDeletingVoice || isBatchGeneratingVoice}
                    onClick={() => {
                      const selectedTargets = readyProductVoices.filter((p) =>
                        selectedProductVoiceIds.includes(p.id)
                      );
                      requestDeleteVoiceClips({
                        clipIds: selectedTargets.map((p) => buildProductVoiceClipId(p.id)),
                        kind: 'product',
                        affectedProductIds: selectedTargets.map((p) => p.id),
                        title: `حذف فایل‌های صوتی انتخاب‌شده محصولات (${selectedTargets.length.toLocaleString('fa-IR')} فایل)`,
                        description:
                          'فایل‌های صوتی معرفی برای محصولات تیک‌خورده حذف می‌شوند. متن معرفی محصولات دست‌نخورده باقی می‌ماند تا در صورت نیاز دوباره صدا بسازید.',
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 font-bold text-[11px]"
                  >
                    🗑️ حذف انتخاب‌شده‌ها ({readySelectedProductVoiceCount})
                  </button>

                  <button
                    type="button"
                    disabled={readyProductVoices.length === 0 || isDeletingVoice || isBatchGeneratingVoice}
                    onClick={() =>
                      requestDeleteVoiceClips({
                        deleteAll: true,
                        kind: 'product',
                        affectedProductIds: readyProductVoices.map((p) => p.id),
                        title: `حذف کامل همه فایل‌های صوتی محصولات (${readyProductVoices.length.toLocaleString('fa-IR')} فایل)`,
                        description:
                          'تمامی فایل‌های صوتی معرفی محصولات کاتالوگ به‌صورت کامل حذف می‌شوند. متن‌های معرفی حفظ خواهند شد.',
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs"
                  >
                    🗑️ حذف کامل صوت محصولات ({readyProductVoices.length})
                  </button>
                </div>
              </div>

              {isBatchDownloadingVoice && batchDownloadProgress && (
                <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                    <span>در حال دانلود با نام فارسی: {batchDownloadProgress.label}</span>
                    <span className="font-mono tabular-nums">
                      {batchDownloadProgress.current} / {batchDownloadProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-sky-200 dark:bg-sky-900 overflow-hidden">
                    <div
                      className="h-full bg-sky-600 transition-all duration-200"
                      style={{
                        width: `${Math.round((batchDownloadProgress.current / batchDownloadProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        batchDownloadCancelRef.current = true;
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold"
                    >
                      توقف دانلود گروهی
                    </button>
                  </div>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {products.map((prod) => {
                  const cid = buildProductVoiceClipId(prod.id);
                  const isReady = Boolean(readyVoiceClips[cid]);
                  const isPlaying = playingVoiceClipId === cid;
                  const isSelected = isReady && selectedProductVoiceIds.includes(prod.id);
                  const persianDownloadName = buildPersianVoiceDownloadName('product', prod.name);
                  return (
                    <div
                      key={prod.id}
                      className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border text-[11px] transition-colors ${
                        isSelected
                          ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-300 dark:border-sky-700'
                          : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200/80 dark:border-stone-700'
                      }`}
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          disabled={!isReady || isBatchDownloadingVoice}
                          checked={isSelected}
                          onChange={() => toggleProductVoiceSelection(prod.id)}
                          title={isReady ? `انتخاب صوت «${prod.name}» برای دانلود` : 'ابتدا باید فایل صوتی این محصول تولید یا آپلود شود'}
                          className="w-4 h-4 accent-emerald-700 shrink-0 disabled:opacity-40 cursor-pointer"
                        />
                        <span className="font-bold text-stone-800 dark:text-stone-200 truncate">
                          {prod.name}
                        </span>
                        <span className="text-[10px] text-stone-400 shrink-0">({prod.categoryLabel})</span>
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {isReady ? (
                          <>
                            <button
                              type="button"
                              onClick={() => playAdminVoiceClip(cid)}
                              className={`px-2 py-1 rounded-lg font-bold text-[10px] ${
                                isPlaying
                                  ? 'bg-amber-400 text-stone-950'
                                  : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isPlaying ? '⏹️ توقف' : '▶️ پخش'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadVoiceClip(cid, persianDownloadName, false, 'معرفی-محصولات')
                              }
                              className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-[10px] hover:bg-sky-100"
                              title={`دانلود با نام فارسی: ${persianDownloadName}`}
                            >
                              ⬇️ دانلود
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingVoice || isBatchGeneratingVoice}
                              onClick={() =>
                                requestDeleteVoiceClips({
                                  clipIds: [cid],
                                  kind: 'product',
                                  affectedProductIds: [prod.id],
                                  title: `حذف فایل صوتی محصول «${prod.name}»`,
                                  description:
                                    'این فایل صوتی از سرور، مرورگر و پایگاه داده تلگرام حذف می‌شود. متن معرفی محصول حفظ خواهد شد.',
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-[10px] hover:bg-rose-100 disabled:opacity-50"
                              title={`حذف فایل صوتی «${prod.name}»`}
                            >
                              🗑️ حذف
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] text-stone-400 px-1.5">در انتظار صوت</span>
                        )}

                        <label className="cursor-pointer px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 font-bold text-[10px] hover:bg-amber-200">
                          <span>📤 آپلود</span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                handleUploadCustomVoiceClip({
                                  file,
                                  clipId: cid,
                                  kind: 'product',
                                  targetId: prod.id,
                                  scriptText:
                                    prod.voiceIntroText ||
                                    buildProductSpecificVoiceScriptWithBrand(prod, activeStoreName),
                                  label: prod.name,
                                });
                              }
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          disabled={isBatchGeneratingVoice}
                          onClick={() => handleGenerateSingleProductVoice(prod)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-300 font-bold text-[10px] hover:bg-stone-100"
                        >
                          {isReady ? 'بازتولید' : 'تولید صدا'}
                        </button>
                      </div>
                      {loadedVoiceClipId === cid && (
                        <div className="w-full pt-1">
                          <UnifiedAudioTimeline
                            clipId={cid}
                            src={adminPreparedVoiceUrls[cid] || null}
                            title={prod.name}
                            kind="product"
                            compact
                            tone="emerald"
                            onRequestPlay={() => playAdminVoiceClip(cid)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Individual Golden Tips Voice Manager List (Select Single / All, Download with Install Path & Persian Filename) */}
            <div className="pt-3 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70">
                <div className="space-y-0.5">
                  <div className="text-[11.5px] font-extrabold text-stone-900 dark:text-stone-100">
                    مدیریت فایل‌های صوتی نکات طلایی (انتخاب تکی یا کلی و دانلود با نام فارسی):
                  </div>
                  <div className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    فایل‌های صوتی نکات طلایی با نام فارسی (مانند <span className="font-semibold text-stone-700 dark:text-stone-200">نکته-طلایی-عنوان-نکته</span>) و انتخاب مسیر نصب ذخیره می‌شوند.
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={readyVisibleTipVoices.length === 0 || isBatchDownloadingVoice}
                    onClick={handleToggleSelectAllTipVoices}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-stone-800 dark:text-stone-200 font-bold text-[11px] hover:bg-amber-50 disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <input
                      type="checkbox"
                      readOnly
                      checked={
                        readyVisibleTipVoices.length > 0 &&
                        readySelectedTipVoiceCount === readyVisibleTipVoices.length
                      }
                      className="w-3.5 h-3.5 accent-amber-600 pointer-events-none"
                    />
                    <span>
                      {readyVisibleTipVoices.length > 0 &&
                      readySelectedTipVoiceCount === readyVisibleTipVoices.length
                        ? 'لغو انتخاب همه'
                        : `انتخاب همه نکات تولیدشده (${readyVisibleTipVoices.length})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={readySelectedTipVoiceCount === 0 || isBatchDownloadingVoice}
                    onClick={() => handleBatchDownloadTipVoices('selected')}
                    className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs"
                  >
                    ⬇️ دانلود انتخاب‌شده‌ها ({readySelectedTipVoiceCount})
                  </button>

                  <button
                    type="button"
                    disabled={readyVisibleTipVoices.length === 0 || isBatchDownloadingVoice}
                    onClick={() => handleBatchDownloadTipVoices('all')}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-stone-950 font-bold text-[11px] shadow-xs"
                  >
                    📦 دانلود کلی همه نکات ({readyVisibleTipVoices.length})
                  </button>

                  <button
                    type="button"
                    disabled={readySelectedTipVoiceCount === 0 || isDeletingVoice || isBatchGeneratingVoice}
                    onClick={() => {
                      const selectedTargets = readyVisibleTipVoices.filter((t) =>
                        selectedTipVoiceIds.includes(t.id)
                      );
                      requestDeleteVoiceClips({
                        clipIds: selectedTargets.map((t) => buildTipVoiceClipId(t.id)),
                        kind: 'tip',
                        title: `حذف فایل‌های صوتی انتخاب‌شده نکات طلایی (${selectedTargets.length.toLocaleString('fa-IR')} فایل)`,
                        description:
                          'فایل‌های صوتی نکات طلایی انتخاب‌شده به‌صورت کامل حذف می‌شوند و نکات متنی دست‌نخورده باقی می‌مانند.',
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 font-bold text-[11px]"
                  >
                    🗑️ حذف انتخاب‌شده‌ها ({readySelectedTipVoiceCount})
                  </button>

                  <button
                    type="button"
                    disabled={
                      (voiceStudioCategory === 'all' ? allReadyTipVoices.length : readyVisibleTipVoices.length) === 0 ||
                      isDeletingVoice ||
                      isBatchGeneratingVoice
                    }
                    onClick={() => {
                      if (voiceStudioCategory === 'all') {
                        requestDeleteVoiceClips({
                          deleteAll: true,
                          kind: 'tip',
                          title: `حذف کامل همه فایل‌های صوتی نکات طلایی (${allReadyTipVoices.length.toLocaleString('fa-IR')} فایل)`,
                          description:
                            'تمام فایل‌های صوتی تمامی دسته‌های نکات طلایی از سرور، مرورگر و لیست تلگرام حذف می‌شوند.',
                        });
                      } else {
                        requestDeleteVoiceClips({
                          clipIds: readyVisibleTipVoices.map((t) => buildTipVoiceClipId(t.id)),
                          kind: 'tip',
                          title: `حذف فایل‌های صوتی نکات طلایی این دسته (${readyVisibleTipVoices.length.toLocaleString('fa-IR')} فایل)`,
                          description:
                            'تمامی فایل‌های صوتی نکات طلایی در دسته فعلی به‌طور کامل حذف می‌شوند.',
                        });
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs"
                  >
                    🗑️ {voiceStudioCategory === 'all' ? 'حذف کامل صوت نکات' : 'حذف صوت این دسته'} (
                    {voiceStudioCategory === 'all' ? allReadyTipVoices.length : readyVisibleTipVoices.length})
                  </button>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {visibleTipsInVoiceStudio.map((tip) => {
                  const cid = buildTipVoiceClipId(tip.id);
                  const isReady = Boolean(readyVoiceClips[cid]);
                  const isPlaying = playingVoiceClipId === cid;
                  const isSelected = isReady && selectedTipVoiceIds.includes(tip.id);
                  const persianTipName = buildPersianVoiceDownloadName('tip', tip.title);
                  return (
                    <div
                      key={tip.id}
                      className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border text-[11px] transition-colors ${
                        isSelected
                          ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
                          : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200/80 dark:border-stone-700'
                      }`}
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          disabled={!isReady || isBatchDownloadingVoice}
                          checked={isSelected}
                          onChange={() => toggleTipVoiceSelection(tip.id)}
                          title={
                            isReady
                              ? `انتخاب صوت «${tip.title}» برای دانلود`
                              : 'ابتدا باید فایل صوتی این نکته تولید یا آپلود شود'
                          }
                          className="w-4 h-4 accent-amber-600 shrink-0 disabled:opacity-40 cursor-pointer"
                        />
                        <span>{tip.icon}</span>
                        <span className="font-bold text-stone-800 dark:text-stone-200 truncate">
                          {tip.title}
                        </span>
                        <span className="text-[10px] text-stone-400 shrink-0">({tip.categoryLabel})</span>
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        {isReady ? (
                          <>
                            <button
                              type="button"
                              onClick={() => playAdminVoiceClip(cid)}
                              className={`px-2 py-1 rounded-lg font-bold text-[10px] ${
                                isPlaying
                                  ? 'bg-amber-400 text-stone-950'
                                  : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isPlaying ? '⏹️ توقف' : '▶️ پخش'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadVoiceClip(cid, persianTipName, false, 'نکات-طلایی')
                              }
                              className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-[10px] hover:bg-sky-100"
                              title={`دانلود با نام فارسی: ${persianTipName}`}
                            >
                              ⬇️ دانلود
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingVoice || isBatchGeneratingVoice}
                              onClick={() =>
                                requestDeleteVoiceClips({
                                  clipIds: [cid],
                                  kind: 'tip',
                                  title: `حذف فایل صوتی نکته «${tip.title}»`,
                                  description:
                                    'فایل صوتی این نکته طلایی حذف می‌شود (متن نکته طلایی حفظ خواهد شد).',
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-[10px] hover:bg-rose-100 disabled:opacity-50"
                              title={`حذف فایل صوتی «${tip.title}»`}
                            >
                              🗑️ حذف
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] text-stone-400 px-1.5">در انتظار تولید</span>
                        )}

                        <label className="cursor-pointer px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 font-bold text-[10px] hover:bg-amber-200">
                          <span>📤 آپلود</span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                handleUploadCustomVoiceClip({
                                  file,
                                  clipId: cid,
                                  kind: 'tip',
                                  targetId: tip.id,
                                  scriptText: buildTipVoiceScript(tip, activeStoreName),
                                  label: tip.title,
                                });
                              }
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          disabled={isBatchGeneratingVoice}
                          onClick={() => handleGenerateSingleTipVoice(tip)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-300 font-bold text-[10px] hover:bg-stone-100"
                        >
                          {isReady ? 'بازتولید' : 'تولید صدا'}
                        </button>
                      </div>
                      {loadedVoiceClipId === cid && (
                        <div className="w-full pt-1">
                          <UnifiedAudioTimeline
                            clipId={cid}
                            src={adminPreparedVoiceUrls[cid] || null}
                            title={tip.title}
                            kind="tip"
                            compact
                            tone="amber"
                            onRequestPlay={() => playAdminVoiceClip(cid)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          </>
          )}
        </div>
      )}

      {/* ===================== TAB 5B: LOYALTY CLUB, COUPONS & CUSTOMER PHOTO REVIEWS ===================== */}
      {adminTab === 'loyalty' && (() => {
        const clubCfg = settings.loyaltyClubConfig || {
          enabled: true,
          pointsPerTenThousandToman: 1,
          pointsUnitToman: 10000,
          autoApproveReviews: true,
          welcomeBonusPoints: 25,
          tiers: [],
        };
        const pointsUnit = Math.max(1000, Number(clubCfg.pointsUnitToman) || 10000);
        const pointsEarned = Math.max(0, Number(clubCfg.pointsPerTenThousandToman) ?? 1);
        const sampleSpendToman = 1000000;
        const samplePointsPreview = Math.floor((sampleSpendToman / pointsUnit) * pointsEarned);
        const couponsList = Array.isArray(settings.couponCodes) ? settings.couponCodes : [];
        const reviewsList = Array.isArray(settings.customerReviews) ? settings.customerReviews : [];
        const storedWelcomeCoupon =
          couponsList.find(
            (c) =>
              c.id === 'cpn-welcome10' ||
              c.title.includes('آشنایی') ||
              c.code.trim().toUpperCase() === 'SAFARI5'
          ) || null;
        const activeWelcomeEditor: CouponCodeItem =
          welcomeCouponDraft ||
          storedWelcomeCoupon || {
            id: 'cpn-welcome10',
            code: 'SAFARI5',
            title: 'تخفیف آشنایی مشتریان جدید',
            discountType: 'percent',
            discountValue: 5,
            minOrderToman: 500000,
            maxDiscountToman: 1500000,
            active: true,
            publicVisible: true,
            firstOrderOnly: false,
            description: '۵٪ تخفیف ویژه برای اولین سفارش بالای ۵۰۰ هزار تومان',
          };

        const persistLoyaltyPatch = async (patch: Partial<WorkshopStoreSettings>, successMsg: string) => {
          setIsSavingLoyalty(true);
          setLoyaltySaveNotice(null);
          try {
            const res = await saveStoreSettings(patch, { syncNow: true });
            setSettings(res.settings);
            setIsSettingsDirty(false);
            isSettingsDirtyRef.current = false;
            setLoyaltySaveNotice(res.ok ? successMsg : res.error || 'تغییرات ذخیره شد.');
          } finally {
            setIsSavingLoyalty(false);
          }
        };

        return (
          <div className="space-y-5 animate-fade-in">
            <div className="bg-gradient-to-l from-amber-900 via-emerald-950 to-stone-900 text-white rounded-2xl p-5 border border-amber-700/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <span>🎁</span>
                  <span>باشگاه مشتریان، تخفیف آشنایی، امتیاز پلکانی و گالری نظرات</span>
                </h2>
                <p className="text-xs text-amber-100/85 mt-1">
                  تنظیم کامل تخفیف آشنایی مشتریان جدید، ویرایش کدهای تخفیف، فرمول امتیازدهی به ازای مبلغ خرید، سطوح پلکانی و نظرات مشتریان.
                </p>
              </div>
              {loyaltySaveNotice && (
                <div className="px-3 py-1.5 rounded-xl bg-emerald-600/90 text-white text-xs font-bold shrink-0">
                  {loyaltySaveNotice}
                </div>
              )}
            </div>

            {/* Section 1A: Dedicated Welcome / New-Customer Intro Discount Editor */}
            <div className="bg-amber-50/60 dark:bg-amber-950/20 rounded-2xl p-5 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <span>🌟</span>
                    <span>تخفیف آشنایی مشتریان جدید (سفارش اول / خوش‌آمدگویی)</span>
                  </h3>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                    کد، درصد یا مبلغ ثابت، حداقل سبد، سقف تخفیف و محدودیت فقط برای اولین سفارش را مستقیماً ویرایش و ذخیره کنید.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingLoyalty || !activeWelcomeEditor.code.trim() || activeWelcomeEditor.discountValue <= 0}
                  onClick={async () => {
                    const cleanItem: CouponCodeItem = {
                      ...activeWelcomeEditor,
                      id: storedWelcomeCoupon?.id || activeWelcomeEditor.id || 'cpn-welcome10',
                      code: activeWelcomeEditor.code.trim().toUpperCase(),
                      title: activeWelcomeEditor.title.trim() || 'تخفیف آشنایی مشتریان جدید',
                      minOrderToman: activeWelcomeEditor.minOrderToman || undefined,
                      maxDiscountToman: activeWelcomeEditor.maxDiscountToman || undefined,
                    };
                    const exists = couponsList.some((c) => c.id === cleanItem.id);
                    const updated = exists
                      ? couponsList.map((c) => (c.id === cleanItem.id ? cleanItem : c))
                      : [cleanItem, ...couponsList];
                    setSettings((prev) => ({ ...prev, couponCodes: updated }));
                    setWelcomeCouponDraft(null);
                    await persistLoyaltyPatch(
                      { couponCodes: updated },
                      `تخفیف آشنایی مشتریان جدید (${cleanItem.code}) ذخیره و همگام شد ✓`
                    );
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-extrabold text-xs shrink-0 shadow-xs"
                >
                  💾 ذخیره تخفیف آشنایی مشتریان جدید
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">کد تخفیف (مثال: SAFARI5)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={activeWelcomeEditor.code}
                    onChange={(e) =>
                      setWelcomeCouponDraft({ ...activeWelcomeEditor, code: e.target.value.toUpperCase() })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono text-xs text-left uppercase font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">عنوان نمایشی</label>
                  <input
                    type="text"
                    value={activeWelcomeEditor.title}
                    onChange={(e) => setWelcomeCouponDraft({ ...activeWelcomeEditor, title: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">نوع تخفیف</label>
                  <select
                    value={activeWelcomeEditor.discountType}
                    onChange={(e) =>
                      setWelcomeCouponDraft({
                        ...activeWelcomeEditor,
                        discountType: e.target.value as 'percent' | 'fixed_toman',
                      })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-xs"
                  >
                    <option value="percent">درصدی (%)</option>
                    <option value="fixed_toman">مبلغ ثابت (تومان)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                    مقدار ({activeWelcomeEditor.discountType === 'percent' ? 'درصد' : 'تومان'})
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={activeWelcomeEditor.discountValue}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      setWelcomeCouponDraft({
                        ...activeWelcomeEditor,
                        discountValue: c === '' ? 0 : parseInt(c, 10),
                      });
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono text-xs text-center font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">حداقل مبلغ خرید (تومان)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={activeWelcomeEditor.minOrderToman || 0}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      setWelcomeCouponDraft({
                        ...activeWelcomeEditor,
                        minOrderToman: c === '' ? 0 : parseInt(c, 10),
                      });
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono text-xs text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">سقف تخفیف (تومان، ۰=نامحدود)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={activeWelcomeEditor.maxDiscountToman || 0}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      setWelcomeCouponDraft({
                        ...activeWelcomeEditor,
                        maxDiscountToman: c === '' ? 0 : parseInt(c, 10),
                      });
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono text-xs text-center"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">توضیح کوتاه برای مشتری</label>
                  <input
                    type="text"
                    value={activeWelcomeEditor.description || ''}
                    onChange={(e) =>
                      setWelcomeCouponDraft({ ...activeWelcomeEditor, description: e.target.value })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeWelcomeEditor.active}
                    onChange={(e) => setWelcomeCouponDraft({ ...activeWelcomeEditor, active: e.target.checked })}
                    className="accent-emerald-700"
                  />
                  <span>فعال در فروشگاه</span>
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeWelcomeEditor.publicVisible !== false}
                    onChange={(e) =>
                      setWelcomeCouponDraft({ ...activeWelcomeEditor, publicVisible: e.target.checked })
                    }
                    className="accent-emerald-700"
                  />
                  <span>نمایش عمومی در باشگاه مشتریان و سبد خرید</span>
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeWelcomeEditor.firstOrderOnly)}
                    onChange={(e) =>
                      setWelcomeCouponDraft({ ...activeWelcomeEditor, firstOrderOnly: e.target.checked })
                    }
                    className="accent-amber-600"
                  />
                  <span>محدود به اولین سفارش مشتریان جدید (تخفیف آشنایی سفارش اول)</span>
                </label>
              </div>
            </div>

            {/* Section 1B: Promo Coupons Manager */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <span>🏷️</span>
                  <span>۱. مدیریت و ویرایش همه کدهای تخفیف فروشگاه ({couponsList.length.toLocaleString('fa-IR')} کد)</span>
                </h3>
              </div>

              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-3 text-xs">
                <div className="font-bold text-stone-800 dark:text-stone-200">➕ ایجاد کد تخفیف جدید</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">کد لاتین (مثال: BAHAR10)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={newCouponDraft.code}
                      onChange={(e) => setNewCouponDraft((d) => ({ ...d, code: e.target.value.toUpperCase() }))}
                      placeholder="SAFARI10"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-left uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">عنوان کمپین</label>
                    <input
                      type="text"
                      value={newCouponDraft.title}
                      onChange={(e) => setNewCouponDraft((d) => ({ ...d, title: e.target.value }))}
                      placeholder="تخفیف فصل کاشت"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">نوع تخفیف</label>
                    <select
                      value={newCouponDraft.discountType}
                      onChange={(e) => setNewCouponDraft((d) => ({ ...d, discountType: e.target.value as any }))}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                    >
                      <option value="percent">درصدی (%)</option>
                      <option value="fixed_toman">مبلغ ثابت (تومان)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">
                      مقدار تخفیف ({newCouponDraft.discountType === 'percent' ? 'درصد' : 'تومان'})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={newCouponDraft.discountValue}
                      onChange={(e) => {
                        const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                        setNewCouponDraft((d) => ({ ...d, discountValue: c === '' ? 0 : parseInt(c, 10) }));
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">حداقل خرید (تومان)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={newCouponDraft.minOrderToman}
                      onChange={(e) => {
                        const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                        setNewCouponDraft((d) => ({ ...d, minOrderToman: c === '' ? 0 : parseInt(c, 10) }));
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">سقف تخفیف (تومان، ۰=نامحدود)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={newCouponDraft.maxDiscountToman}
                      onChange={(e) => {
                        const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                        setNewCouponDraft((d) => ({ ...d, maxDiscountToman: c === '' ? 0 : parseInt(c, 10) }));
                      }}
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 mb-1">توضیح کوتاه برای مشتری</label>
                    <input
                      type="text"
                      value={newCouponDraft.description}
                      onChange={(e) => setNewCouponDraft((d) => ({ ...d, description: e.target.value }))}
                      placeholder="تخفیف خرید مستقیم"
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                    />
                  </div>
                  <div className="flex flex-col justify-end gap-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newCouponDraft.publicVisible}
                          onChange={(e) => setNewCouponDraft((d) => ({ ...d, publicVisible: e.target.checked }))}
                          className="accent-emerald-700"
                        />
                        <span>نمایش عمومی</span>
                      </label>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newCouponDraft.firstOrderOnly}
                          onChange={(e) => setNewCouponDraft((d) => ({ ...d, firstOrderOnly: e.target.checked }))}
                          className="accent-amber-600"
                        />
                        <span>فقط سفارش اول</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={isSavingLoyalty || !newCouponDraft.code.trim() || newCouponDraft.discountValue <= 0}
                      onClick={async () => {
                        const item: CouponCodeItem = {
                          id: `cpn-${Date.now()}`,
                          code: newCouponDraft.code.trim().toUpperCase(),
                          title: newCouponDraft.title.trim() || newCouponDraft.code.trim().toUpperCase(),
                          discountType: newCouponDraft.discountType,
                          discountValue: newCouponDraft.discountValue,
                          minOrderToman: newCouponDraft.minOrderToman || undefined,
                          maxDiscountToman: newCouponDraft.maxDiscountToman || undefined,
                          usageLimit: newCouponDraft.usageLimit || undefined,
                          usedCount: 0,
                          active: true,
                          publicVisible: newCouponDraft.publicVisible,
                          firstOrderOnly: newCouponDraft.firstOrderOnly,
                          description: newCouponDraft.description.trim() || undefined,
                        };
                        const updated = [item, ...couponsList.filter((c) => c.code !== item.code)];
                        setSettings((prev) => ({ ...prev, couponCodes: updated }));
                        setNewCouponDraft({
                          code: '',
                          title: '',
                          discountType: 'percent',
                          discountValue: 10,
                          minOrderToman: 0,
                          maxDiscountToman: 0,
                          usageLimit: 0,
                          publicVisible: true,
                          firstOrderOnly: false,
                          description: '',
                        });
                        await persistLoyaltyPatch({ couponCodes: updated }, `کد تخفیف ${item.code} ثبت و همگام شد ✓`);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs w-full"
                    >
                      ➕ افزودن کد تخفیف
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {couponsList.map((cpn) => {
                  const isEditingThis = editingCouponId === cpn.id && couponEditDraft?.id === cpn.id;
                  return (
                    <div
                      key={cpn.id}
                      className={`p-3.5 rounded-2xl border space-y-2 ${
                        cpn.active
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800'
                          : 'bg-stone-100 dark:bg-stone-800/40 border-stone-200 dark:border-stone-700 opacity-75'
                      }`}
                    >
                      {isEditingThis && couponEditDraft ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              dir="ltr"
                              value={couponEditDraft.code}
                              onChange={(e) =>
                                setCouponEditDraft({ ...couponEditDraft, code: e.target.value.toUpperCase() })
                              }
                              className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs uppercase font-bold"
                              placeholder="CODE"
                            />
                            <select
                              value={couponEditDraft.discountType}
                              onChange={(e) =>
                                setCouponEditDraft({
                                  ...couponEditDraft,
                                  discountType: e.target.value as 'percent' | 'fixed_toman',
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                            >
                              <option value="percent">درصدی (%)</option>
                              <option value="fixed_toman">مبلغ ثابت (تومان)</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={couponEditDraft.title}
                            onChange={(e) => setCouponEditDraft({ ...couponEditDraft, title: e.target.value })}
                            placeholder="عنوان کد تخفیف"
                            className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                          />
                          <div className="grid grid-cols-3 gap-1.5">
                            <div>
                              <span className="block text-[9px] text-stone-500">مقدار</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                value={couponEditDraft.discountValue}
                                onChange={(e) => {
                                  const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                  setCouponEditDraft({
                                    ...couponEditDraft,
                                    discountValue: c === '' ? 0 : parseInt(c, 10),
                                  });
                                }}
                                className="w-full px-1.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center font-bold"
                              />
                            </div>
                            <div>
                              <span className="block text-[9px] text-stone-500">حداقل سبد</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                value={couponEditDraft.minOrderToman || 0}
                                onChange={(e) => {
                                  const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                  setCouponEditDraft({
                                    ...couponEditDraft,
                                    minOrderToman: c === '' ? 0 : parseInt(c, 10),
                                  });
                                }}
                                className="w-full px-1.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center"
                              />
                            </div>
                            <div>
                              <span className="block text-[9px] text-stone-500">سقف تخفیف</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                value={couponEditDraft.maxDiscountToman || 0}
                                onChange={(e) => {
                                  const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                  setCouponEditDraft({
                                    ...couponEditDraft,
                                    maxDiscountToman: c === '' ? 0 : parseInt(c, 10),
                                  });
                                }}
                                className="w-full px-1.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center"
                              />
                            </div>
                          </div>
                          <input
                            type="text"
                            value={couponEditDraft.description || ''}
                            onChange={(e) =>
                              setCouponEditDraft({ ...couponEditDraft, description: e.target.value })
                            }
                            placeholder="توضیحات برای مشتری"
                            className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                          />
                          <div className="flex items-center gap-3 text-[10.5px] font-bold">
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={couponEditDraft.publicVisible !== false}
                                onChange={(e) =>
                                  setCouponEditDraft({ ...couponEditDraft, publicVisible: e.target.checked })
                                }
                                className="accent-emerald-700"
                              />
                              <span>عمومی</span>
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(couponEditDraft.firstOrderOnly)}
                                onChange={(e) =>
                                  setCouponEditDraft({ ...couponEditDraft, firstOrderOnly: e.target.checked })
                                }
                                className="accent-amber-600"
                              />
                              <span>فقط سفارش اول</span>
                            </label>
                          </div>
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isSavingLoyalty || !couponEditDraft.code.trim()}
                              onClick={async () => {
                                const cleaned: CouponCodeItem = {
                                  ...couponEditDraft,
                                  code: couponEditDraft.code.trim().toUpperCase(),
                                  title: couponEditDraft.title.trim() || couponEditDraft.code.trim().toUpperCase(),
                                  minOrderToman: couponEditDraft.minOrderToman || undefined,
                                  maxDiscountToman: couponEditDraft.maxDiscountToman || undefined,
                                };
                                const updated = couponsList.map((c) => (c.id === cleaned.id ? cleaned : c));
                                setSettings((prev) => ({ ...prev, couponCodes: updated }));
                                setEditingCouponId(null);
                                setCouponEditDraft(null);
                                await persistLoyaltyPatch(
                                  { couponCodes: updated },
                                  `کد تخفیف ${cleaned.code} ویرایش و ذخیره شد ✓`
                                );
                              }}
                              className="flex-1 py-1.5 rounded-lg bg-emerald-800 text-white font-bold text-[11px]"
                            >
                              ✓ ذخیره ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCouponId(null);
                                setCouponEditDraft(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold text-[11px]"
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span dir="ltr" className="px-2.5 py-1 rounded-lg bg-stone-900 text-amber-300 font-mono font-extrabold text-xs">
                              {cpn.code}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCouponId(cpn.id);
                                  setCouponEditDraft({ ...cpn });
                                }}
                                className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold"
                              >
                                ✏️ ویرایش
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const updated = couponsList.map((c) =>
                                    c.id === cpn.id ? { ...c, active: !c.active } : c
                                  );
                                  setSettings((prev) => ({ ...prev, couponCodes: updated }));
                                  await persistLoyaltyPatch({ couponCodes: updated }, 'وضعیت کد تخفیف به‌روزرسانی شد ✓');
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                  cpn.active
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : 'bg-stone-200 text-stone-700 border-stone-300'
                                }`}
                              >
                                {cpn.active ? '✓ فعال' : 'غیرفعال'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const updated = couponsList.filter((c) => c.id !== cpn.id);
                                  setSettings((prev) => ({ ...prev, couponCodes: updated }));
                                  await persistLoyaltyPatch({ couponCodes: updated }, `کد ${cpn.code} حذف شد ✓`);
                                }}
                                className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>
                          <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 flex-wrap">
                            <span>{cpn.title}</span>
                            {cpn.firstOrderOnly && (
                              <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                فقط سفارش اول
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 font-bold">
                            {cpn.discountType === 'percent'
                              ? `${cpn.discountValue.toLocaleString('fa-IR')}٪ تخفیف`
                              : `${cpn.discountValue.toLocaleString('fa-IR')} تومان تخفیف`}
                            {cpn.minOrderToman ? ` · حداقل ${cpn.minOrderToman.toLocaleString('fa-IR')} ت` : ''}
                          </div>
                          {cpn.description && (
                            <p className="text-[10.5px] text-stone-500 dark:text-stone-400">{cpn.description}</p>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Tiered Loyalty Club Config */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <span>💎</span>
                    <span>۲. تنظیمات فرمول امتیازدهی و تخفیف پلکانی باشگاه مشتریان</span>
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    تعیین کنید مشتری به ازای چه مبلغی چند امتیاز بگیرد، امتیاز خوش‌آمدگویی چقدر باشد و سطوح پلکانی چه شرایط و درصدی داشته باشند.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingLoyalty}
                  onClick={() => persistLoyaltyPatch({ loyaltyClubConfig: clubCfg }, 'تنظیمات امتیاز و تخفیف پلکانی باشگاه مشتریان ذخیره و همگام شد ✓')}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  💾 ذخیره تنظیمات باشگاه
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="flex items-center gap-2 p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={clubCfg.enabled}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        loyaltyClubConfig: { ...clubCfg, enabled: e.target.checked },
                      }))
                    }
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>فعال‌سازی باشگاه امتیاز و تخفیف پلکانی</span>
                </label>

                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <label className="block text-[10px] font-bold text-stone-500 mb-1">
                    تعداد امتیاز دریافتی (در هر پله خرید)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={clubCfg.pointsPerTenThousandToman}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                      const v = c === '' ? 0 : parseFloat(c);
                      setSettings((prev) => ({
                        ...prev,
                        loyaltyClubConfig: { ...clubCfg, pointsPerTenThousandToman: Number.isFinite(v) ? v : 1 },
                      }));
                    }}
                    className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 font-mono text-xs text-center font-bold"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <label className="block text-[10px] font-bold text-stone-500 mb-1">
                    به ازای هر چند تومان خرید؟ (پیش‌فرض ۱۰,۰۰۰ تومان)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={clubCfg.pointsUnitToman || 10000}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      const v = c === '' ? 10000 : Math.max(1000, parseInt(c, 10));
                      setSettings((prev) => ({
                        ...prev,
                        loyaltyClubConfig: { ...clubCfg, pointsUnitToman: v },
                      }));
                    }}
                    className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 font-mono text-xs text-center font-bold"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <label className="block text-[10px] font-bold text-stone-500 mb-1">
                    امتیاز هدیه عضویت اولیه مشتری جدید
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={clubCfg.welcomeBonusPoints ?? 25}
                    onChange={(e) => {
                      const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                      const v = c === '' ? 0 : parseInt(c, 10);
                      setSettings((prev) => ({
                        ...prev,
                        loyaltyClubConfig: { ...clubCfg, welcomeBonusPoints: v },
                      }));
                    }}
                    className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 font-mono text-xs text-center font-bold"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px]">
                <div className="text-emerald-900 dark:text-emerald-200 font-bold">
                  📐 فرمول فعلی امتیاز: به ازای هر{' '}
                  <span className="font-mono">{pointsUnit.toLocaleString('fa-IR')}</span> تومان خرید ={' '}
                  <span className="font-mono">{pointsEarned.toLocaleString('fa-IR')}</span> امتیاز
                  <span className="font-normal text-stone-600 dark:text-stone-300 mr-2">
                    (مثال: خرید ۱,۰۰۰,۰۰۰ تومان ← {samplePointsPreview.toLocaleString('fa-IR')} امتیاز)
                  </span>
                </div>
                <label className="flex items-center gap-1.5 font-bold text-stone-700 dark:text-stone-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={clubCfg.autoApproveReviews}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        loyaltyClubConfig: { ...clubCfg, autoApproveReviews: e.target.checked },
                      }))
                    }
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>انتشار خودکار نظرات و عکس‌های مشتریان</span>
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  سطوح تخفیف پلکانی باشگاه ({clubCfg.tiers.length.toLocaleString('fa-IR')} سطح):
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const lastMin = clubCfg.tiers[clubCfg.tiers.length - 1]?.minPoints || 0;
                    const newTier: LoyaltyClubTier = {
                      id: `tier-${Date.now()}`,
                      name: 'سطح ویژه جدید',
                      minPoints: lastMin + 300,
                      discountPercent: 12,
                      badgeIcon: '👑',
                      perks: 'تخفیف اختصاصی پلکانی + اولویت ارسال کارگاه',
                    };
                    setSettings((prev) => ({
                      ...prev,
                      loyaltyClubConfig: { ...clubCfg, tiers: [...clubCfg.tiers, newTier] },
                    }));
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-bold"
                >
                  ➕ افزودن سطح پلکانی جدید
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {clubCfg.tiers.map((tier: LoyaltyClubTier, tIdx: number) => (
                  <div
                    key={tier.id}
                    className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2"
                  >
                    <div className="flex items-center gap-1.5 font-extrabold text-stone-900 dark:text-stone-100">
                      <input
                        type="text"
                        value={tier.badgeIcon}
                        onChange={(e) => {
                          const nextTiers = clubCfg.tiers.map((t, i) =>
                            i === tIdx ? { ...t, badgeIcon: e.target.value } : t
                          );
                          setSettings((prev) => ({
                            ...prev,
                            loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                          }));
                        }}
                        className="w-10 px-1 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-center text-sm shrink-0"
                        title="اموجی / آیکون سطح"
                      />
                      <input
                        type="text"
                        value={tier.name}
                        onChange={(e) => {
                          const nextTiers = clubCfg.tiers.map((t, i) =>
                            i === tIdx ? { ...t, name: e.target.value } : t
                          );
                          setSettings((prev) => ({
                            ...prev,
                            loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                          }));
                        }}
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                      />
                      {clubCfg.tiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextTiers = clubCfg.tiers.filter((_, i) => i !== tIdx);
                            setSettings((prev) => ({
                              ...prev,
                              loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                            }));
                          }}
                          className="px-1.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] shrink-0"
                          title="حذف این سطح"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="block text-[9.5px] text-stone-500">حداقل امتیاز</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={tier.minPoints}
                          onChange={(e) => {
                            const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                            const v = c === '' ? 0 : parseInt(c, 10);
                            const nextTiers = clubCfg.tiers.map((t, i) =>
                              i === tIdx ? { ...t, minPoints: v } : t
                            );
                            setSettings((prev) => ({
                              ...prev,
                              loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                            }));
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-xs text-center font-bold"
                        />
                      </div>
                      <div>
                        <span className="block text-[9.5px] text-stone-500">تخفیف پلکانی (%)</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={tier.discountPercent}
                          onChange={(e) => {
                            const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                            const v = Math.min(50, c === '' ? 0 : parseInt(c, 10));
                            const nextTiers = clubCfg.tiers.map((t, i) =>
                              i === tIdx ? { ...t, discountPercent: v } : t
                            );
                            setSettings((prev) => ({
                              ...prev,
                              loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                            }));
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 font-mono text-xs text-center font-bold"
                        />
                      </div>
                    </div>
                    <div>
                      <span className="block text-[9.5px] text-stone-500 mb-0.5">مزایا و توضیح سطح (نمایش به مشتری)</span>
                      <input
                        type="text"
                        value={tier.perks || ''}
                        onChange={(e) => {
                          const nextTiers = clubCfg.tiers.map((t, i) =>
                            i === tIdx ? { ...t, perks: e.target.value } : t
                          );
                          setSettings((prev) => ({
                            ...prev,
                            loyaltyClubConfig: { ...clubCfg, tiers: nextTiers },
                          }));
                        }}
                        placeholder="مزایای سطح..."
                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Customer Reviews & Crop Photo Gallery Moderation */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 space-y-4">
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <span>📸</span>
                <span>۳. مدیریت نظرات و گالری عکس مزارع و باغ‌های مشتریان ({reviewsList.length.toLocaleString('fa-IR')} مورد)</span>
              </h3>

              {reviewsList.length === 0 ? (
                <div className="p-6 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 text-center text-xs text-stone-500">
                  هنوز نظر یا عکسی توسط مشتریان ثبت نشده است. نظرات ارسالی از تب «باشگاه و گالری» مشتریان در این قسمت نمایش داده می‌شوند.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {reviewsList.map((rev: CustomerReviewItem) => {
                    const draftReply =
                      reviewReplyDrafts[rev.id] !== undefined
                        ? reviewReplyDrafts[rev.id]
                        : rev.adminReply || '';
                    return (
                      <div
                        key={rev.id}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          rev.approved
                            ? 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                            : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5 flex-wrap">
                              <span>{rev.customerName}</span>
                              <span className="text-amber-500 font-mono">
                                {'★'.repeat(rev.rating)}{'☆'.repeat(Math.max(0, 5 - rev.rating))}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-stone-500 mt-0.5">
                              {rev.provinceCity || 'مشتری کارگاه'}
                              {rev.productName ? ` · محصول: ${rev.productName}` : ''}
                              {rev.cropOrPlantName ? ` · گیاه: ${rev.cropOrPlantName}` : ''}
                              {` · ${rev.createdAt}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = reviewsList.map((r) =>
                                  r.id === rev.id ? { ...r, approved: !r.approved } : r
                                );
                                setSettings((prev) => ({ ...prev, customerReviews: updated }));
                                await persistLoyaltyPatch({ customerReviews: updated }, 'وضعیت نمایش نظر ذخیره شد ✓');
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                                rev.approved
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                  : 'bg-amber-400 text-stone-950 border-amber-500'
                              }`}
                            >
                              {rev.approved ? '✓ منتشرشده' : 'در انتظار تایید'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = reviewsList.map((r) =>
                                  r.id === rev.id ? { ...r, featured: !r.featured } : r
                                );
                                setSettings((prev) => ({ ...prev, customerReviews: updated }));
                                await persistLoyaltyPatch({ customerReviews: updated }, 'وضعیت ویژه گالری به‌روزرسانی شد ✓');
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                                rev.featured
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : 'bg-stone-100 text-stone-600 border-stone-300'
                              }`}
                              title="نمایش ویژه در گالری"
                            >
                              {rev.featured ? '⭐ ویژه' : 'عادی'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = reviewsList.filter((r) => r.id !== rev.id);
                                setSettings((prev) => ({ ...prev, customerReviews: updated }));
                                await persistLoyaltyPatch({ customerReviews: updated }, 'نظر حذف شد ✓');
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>

                        {rev.photoDataUrl && (
                          <img
                            src={resolveAssetOrApiUrl(rev.photoDataUrl, '')}
                            alt={rev.customerName}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-44 object-cover rounded-xl border border-stone-200 dark:border-stone-700"
                          />
                        )}

                        <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed bg-stone-50 dark:bg-stone-800/50 p-2.5 rounded-xl">
                          {rev.comment}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={draftReply}
                            onChange={(e) =>
                              setReviewReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                            }
                            placeholder="پاسخ کارشناسی یا تشکر کارگاه..."
                            className="flex-1 min-w-[160px] min-h-[36px] px-3 py-1 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                          />
                          <button
                            type="button"
                            disabled={smartReviewReplyingId === rev.id}
                            onClick={async () => {
                              setSmartReviewReplyingId(rev.id);
                              try {
                                const resp = await fetch(resolveApiUrl('/api/bot/review-reply'), {
                                  method: 'POST',
                                  headers: getAdminAuthHeaders(),
                                  body: JSON.stringify({
                                    reviewId: rev.id,
                                    customerName: rev.customerName,
                                    comment: rev.comment,
                                    productName: rev.productName,
                                    rating: rev.rating,
                                    autoSave: false,
                                  }),
                                });
                                const data = await resp.json().catch(() => null);
                                if (resp.ok && data?.ok && data?.generatedReply) {
                                  setReviewReplyDrafts((prev) => ({
                                    ...prev,
                                    [rev.id]: String(data.generatedReply),
                                  }));
                                  showSuccessToast('پیشنهاد پاسخ هوشمند در کادر درج شد ✓');
                                } else {
                                  showErrorToast(data?.error || 'تولید پاسخ هوشمند ناموفق بود');
                                }
                              } finally {
                                setSmartReviewReplyingId(null);
                              }
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-stone-950 text-[11px] font-extrabold shrink-0 cursor-pointer"
                          >
                            {smartReviewReplyingId === rev.id ? '...' : '🤖 پاسخ هوشمند'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = reviewsList.map((r) =>
                                r.id === rev.id ? { ...r, adminReply: draftReply.trim() || undefined } : r
                              );
                              setSettings((prev) => ({ ...prev, customerReviews: updated }));
                              await persistLoyaltyPatch({ customerReviews: updated }, 'پاسخ مدیریت به نظر ثبت شد ✓');
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-xl bg-emerald-800 text-white text-[11px] font-bold shrink-0"
                          >
                            ثبت پاسخ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ===================== TAB 6: TELEGRAM STORE BOT & INSTAGRAM STUDIO ===================== */}
      {adminTab === 'telegram' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl p-2 border border-stone-200 dark:border-stone-800 flex items-center gap-1.5 overflow-x-auto text-xs font-bold">
            <button
              type="button"
              onClick={() => setTelegramSubTab('bot')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                telegramSubTab === 'bot'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <span>✈️</span>
              <span>مدیریت و تنظیمات ربات تلگرام و لینک‌ها</span>
            </button>
            <button
              type="button"
              onClick={() => setTelegramSubTab('social_studio')}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                telegramSubTab === 'social_studio'
                  ? 'bg-rose-600 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <span>📸</span>
              <span>استودیو تولید محتوای اینستاگرام، کانال تلگرام و NotebookLM</span>
            </button>
          </div>

          {telegramSubTab === 'bot' ? (
            <TelegramBotManagerPanel
              settings={settings}
              productOverrides={productOverrides}
              orders={orders}
              activeProductsCount={products.filter((p) => !p.isDisabled).length}
              products={products}
              onBotSettingsUpdated={(patch) =>
                setSettings((prev) => ({
                  ...prev,
                  ...patch,
                }))
              }
            />
          ) : (
            <InstagramContentStudio
              settings={settings}
              products={products}
              onSettingsUpdated={(patch) =>
                setSettings((prev) => ({
                  ...prev,
                  ...patch,
                }))
              }
            />
          )}
        </div>
      )}
      {/* ===================== TAB 7: SCIENTIFIC ENCYCLOPEDIA ===================== */}
      {adminTab === 'encyclopedia' && (
        <AdminEncyclopediaManager
          storeSettings={settings}
          products={products}
          onSaveSettings={async (patch) => {
            const res = await saveStoreSettings(patch, { syncNow: true });
            setSettings(res.settings);
            showSuccessToast('تغییرات دانشنامه در سیستم ثبت و منتشر شد ✓');
          }}
        />
      )}

      {/* ===================== TAB 8: SMART AUTO-RESPONDER BOT ===================== */}
      {adminTab === 'smart_bot' && (
        <AdminSmartBotPanel
          storeSettings={settings}
          onSaveSettings={async (patch) => {
            const res = await saveStoreSettings(patch, { syncNow: true });
            setSettings(res.settings);
            showSuccessToast('تنظیمات پاسخگوی هوشمند ذخیره شد ✓');
          }}
        />
      )}
        </div>
      </div>

      {/* Modal: Order Detail, Full Invoice Editor, Admin Discount & Status Management */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs text-right animate-fade-in" dir="rtl">
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 border border-stone-200 dark:border-stone-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-3 flex-wrap">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>📦</span>
                  <span>سفارش تاریخ {selectedOrder.orderDate}</span>
                </h3>
                <p className="text-xs text-stone-400 font-mono mt-0.5">کد سفارش: {selectedOrder.orderNumber}</p>
              </div>
              <div className="flex items-center gap-2">
                {!isEditingOrderInvoice ? (
                  <button
                    type="button"
                    onClick={() => handleOpenInvoiceEditor(selectedOrder)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-xs shadow-2xs flex items-center gap-1"
                  >
                    <span>✏️</span>
                    <span>ویرایش فاکتور و تخفیف مدیریت</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingOrderInvoice(false);
                      setInvoiceDraft(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 font-bold text-xs"
                  >
                    ↺ بازگشت به نمایش عادی
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedOrder(null);
                    setIsEditingOrderInvoice(false);
                    setInvoiceDraft(null);
                  }}
                  className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-500 flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            </div>

            {isEditingOrderInvoice && invoiceDraft ? (
              /* Interactive Full Invoice Editor & Admin Discount Panel */
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <span>🧾 ویرایش مشخصات خریدار و مقصد</span>
                      <FieldHelpTooltip text="تغییر نام خریدار، تماس، شهر مقصد یا نحوه ارسال در پیش‌فاکتور مشتری." />
                    </h4>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">نام خریدار</label>
                      <input
                        type="text"
                        value={invoiceDraft.customerName}
                        onChange={(e) => setInvoiceDraft((d) => d ? { ...d, customerName: e.target.value } : d)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">شماره تماس</label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={invoiceDraft.phoneNumber}
                        onChange={(e) => setInvoiceDraft((d) => d ? { ...d, phoneNumber: e.target.value } : d)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                  </div>
                  <IranLocationSelector
                    province={invoiceDraft.province}
                    city={invoiceDraft.city}
                    onProvinceChange={(prov) => setInvoiceDraft((d) => d ? { ...d, province: prov } : d)}
                    onCityChange={(ct) => setInvoiceDraft((d) => d ? { ...d, city: ct } : d)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">روش حمل و باربری</label>
                      <select
                        value={invoiceDraft.deliveryMethod}
                        onChange={(e) =>
                          setInvoiceDraft((d) =>
                            d ? { ...d, deliveryMethod: e.target.value as CustomerOrder['deliveryMethod'] } : d
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-bold"
                      >
                        <option value="pickup">وانت سبک (نیسان / مزدا)</option>
                        <option value="heavy_pickup">وانت سنگین (ایسوزو / خاور ۶ تن)</option>
                        <option value="truck">کامیون جفت و تک (۱۰ تا ۱۵ تن)</option>
                        <option value="trailer">تریلی کفی / بغل‌دار (۲۲ تا ۲۵ تن)</option>
                        <option value="factory_door">تحویل حضوری درب کارگاه</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">آدرس تخلیه</label>
                      <input
                        type="text"
                        value={invoiceDraft.deliveryAddress}
                        onChange={(e) => setInvoiceDraft((d) => d ? { ...d, deliveryAddress: e.target.value } : d)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Editable Line Items */}
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                      <span>🛒 اقلام فاکتور ({invoiceDraft.items.length} ردیف · {invoiceDraft.totalWeightKg.toLocaleString('fa-IR')} کیلوگرم)</span>
                      <FieldHelpTooltip text="تعداد یا قیمت واحد هر ردیف را مستقیماً تغییر دهید یا محصول جدیدی به فاکتور اضافه کنید." />
                    </h4>
                  </div>

                  <div className="space-y-2">
                    {invoiceDraft.items.map((it, idx) => (
                      <div
                        key={it.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 grid grid-cols-12 gap-2 items-center"
                      >
                        <div className="col-span-12 sm:col-span-5 min-w-0">
                          <div className="font-bold text-stone-900 dark:text-stone-100 truncate">{it.product.name}</div>
                          <div className="text-[10px] text-stone-500">{it.selectedPackage.weightOrVolume}</div>
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <span className="block text-[9px] text-stone-400">تعداد / مقدار</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            value={it.quantity}
                            onChange={(e) => {
                              const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                              const q = cleaned === '' ? 1 : parseFloat(cleaned);
                              setInvoiceDraft((d) =>
                                d
                                  ? computeRecalculatedInvoice({
                                      ...d,
                                      items: d.items.map((x, i) =>
                                        i === idx ? { ...x, quantity: Number.isFinite(q) && q > 0 ? q : 1 } : x
                                      ),
                                    })
                                  : d
                              );
                            }}
                            className="w-full px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono font-bold text-center"
                          />
                        </div>
                        <div className="col-span-5 sm:col-span-3">
                          <span className="block text-[9px] text-stone-400">قیمت واحد (تومان)</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            value={it.unitPrice}
                            onChange={(e) => {
                              const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                              const up = cleaned === '' ? 0 : parseInt(cleaned, 10);
                              setInvoiceDraft((d) =>
                                d
                                  ? computeRecalculatedInvoice({
                                      ...d,
                                      items: d.items.map((x, i) => (i === idx ? { ...x, unitPrice: up } : x)),
                                    })
                                  : d
                              );
                            }}
                            className="w-full px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700 font-mono font-bold text-center"
                          />
                        </div>
                        <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1.5 pt-3 sm:pt-0">
                          <span className="font-mono font-bold text-[10.5px] text-emerald-800 dark:text-emerald-300 hidden sm:inline">
                            {it.totalPrice.toLocaleString('fa-IR')}
                          </span>
                          <button
                            type="button"
                            disabled={invoiceDraft.items.length <= 1}
                            onClick={() =>
                              setInvoiceDraft((d) =>
                                d
                                  ? computeRecalculatedInvoice({
                                      ...d,
                                      items: d.items.filter((_, i) => i !== idx),
                                    })
                                  : d
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold text-[10.5px] disabled:opacity-35"
                            title="حذف ردیف"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add New Product Row to Invoice */}
                  {(() => {
                    const addProd = products.find((p) => p.id === invoiceAddProductId) || products[0];
                    const addPkg = addProd?.packagingOptions.find((pk) => pk.id === invoiceAddPackageId) || addProd?.packagingOptions[0];
                    return (
                      <div className="pt-2 border-t border-stone-200 dark:border-stone-700 flex flex-wrap items-center gap-2">
                        <select
                          value={addProd?.id || ''}
                          onChange={(e) => {
                            const np = products.find((p) => p.id === e.target.value);
                            setInvoiceAddProductId(e.target.value);
                            setInvoiceAddPackageId(np?.packagingOptions[0]?.id || '');
                          }}
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={addPkg?.id || ''}
                          onChange={(e) => setInvoiceAddPackageId(e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                        >
                          {(addProd?.packagingOptions || []).map((pk) => (
                            <option key={pk.id} value={pk.id}>
                              {pk.weightOrVolume} ({pk.priceToman.toLocaleString('fa-IR')} ت)
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={invoiceAddQty}
                          onChange={(e) => setInvoiceAddQty(Math.max(1, parseInt(e.target.value || '1', 10) || 1))}
                          className="w-16 px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-center font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!addProd || !addPkg) return;
                            const newItem: CartItem = {
                              id: `item-admin-${Date.now()}`,
                              product: addProd,
                              selectedPackage: addPkg,
                              quantity: invoiceAddQty,
                              unitPrice: addPkg.priceToman,
                              totalPrice: addPkg.priceToman * invoiceAddQty,
                            };
                            setInvoiceDraft((d) =>
                              d ? computeRecalculatedInvoice({ ...d, items: [...d.items, newItem] }) : d
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[11px]"
                        >
                          + افزودن به فاکتور
                        </button>
                      </div>
                    );
                  })()}
                </div>

                {/* Admin Discount & Freight Recalculation */}
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>تخفیف ویژه مدیریت (تومان)</span>
                        <FieldHelpTooltip text="مبلغ تخفیف دلخواه به تومان که از جمع اقلام فاکتور کسر می‌شود." />
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={invoiceDraft.adminDiscountToman || 0}
                        onChange={(e) => {
                          const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                          const disc = c === '' ? 0 : parseInt(c, 10);
                          setInvoiceDraft((d) =>
                            d ? computeRecalculatedInvoice({ ...d, adminDiscountToman: disc }) : d
                          );
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono font-bold text-center text-amber-800 dark:text-amber-300"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>یا درصد تخفیف مدیریت (٪)</span>
                        <FieldHelpTooltip text="با وارد کردن درصد، مبلغ تخفیف به صورت خودکار بر اساس جمع اقلام محاسبه می‌شود." />
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={invoiceDraft.adminDiscountPercent || 0}
                        onChange={(e) => {
                          const c = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                          const pct = Math.min(100, Math.max(0, c === '' ? 0 : parseFloat(c) || 0));
                          setInvoiceDraft((d) => {
                            if (!d) return d;
                            const computedToman = Math.round((d.subtotalToman * pct) / 100);
                            return computeRecalculatedInvoice({ ...d, adminDiscountToman: computedToman });
                          });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 font-mono font-bold text-center text-amber-800 dark:text-amber-300"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>توضیح تخفیف در فاکتور</span>
                        <FieldHelpTooltip text="متن توضیحی کنار ردیف تخفیف روی فاکتور مشتری." />
                      </label>
                      <input
                        type="text"
                        value={invoiceDraft.adminDiscountNote || ''}
                        onChange={(e) => setInvoiceDraft((d) => d ? { ...d, adminDiscountNote: e.target.value } : d)}
                        placeholder="مثلاً: تخفیف همکاری / خرید عمده"
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 flex flex-wrap items-end justify-between gap-2.5">
                    <div className="flex-1 min-w-[180px]">
                      <label className="flex items-center gap-1 text-[10.5px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>کرایه حمل و باربری (تومان)</span>
                        <FieldHelpTooltip text="کرایه محاسبه‌شده یا مبلغ توافقی باربری برای این فاکتور." />
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={invoiceDraft.shippingEstimateToman}
                        onChange={(e) => {
                          const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                          const ship = c === '' ? 0 : parseInt(c, 10);
                          setInvoiceDraft((d) =>
                            d ? computeRecalculatedInvoice({ ...d, shippingEstimateToman: ship }) : d
                          );
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 font-mono font-bold text-center"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleRecalcDraftShippingByWeightDistance}
                      className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px] shrink-0"
                    >
                      🚚 محاسبه خودکار کرایه بر اساس وزن و مسافت
                    </button>
                  </div>

                  {/* Draft Totals Preview */}
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 space-y-1 tabular-nums text-xs">
                    <div className="flex justify-between">
                      <span>جمع اقلام:</span>
                      <span className="font-bold">{invoiceDraft.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                    {(invoiceDraft.adminDiscountToman || 0) > 0 && (
                      <div className="flex justify-between text-amber-700 dark:text-amber-300 font-bold">
                        <span>تخفیف مدیریت ({invoiceDraft.adminDiscountPercent || 0}٪):</span>
                        <span>- {(invoiceDraft.adminDiscountToman || 0).toLocaleString('fa-IR')} تومان</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>کرایه حمل ({invoiceDraft.distanceKm ? `حدود ${invoiceDraft.distanceKm.toLocaleString('fa-IR')} کیلومتر` : 'مسیر'}):</span>
                      <span className="font-bold">{invoiceDraft.shippingEstimateToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-stone-200 dark:border-stone-700 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                      <span>مبلغ نهایی جدید فاکتور:</span>
                      <span>{invoiceDraft.finalPayableToman.toLocaleString('fa-IR')} تومان</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSavingInvoiceEdit}
                      onClick={() => void handleSaveInvoiceEdit()}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs shadow"
                    >
                      {isSavingInvoiceEdit ? 'در حال ثبت فاکتور...' : '💾 ثبت نهایی تغییرات فاکتور و تخفیف مدیریت'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
            {/* Buyer Details */}
            <div className="bg-stone-50 dark:bg-stone-800/60 p-4 rounded-2xl space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-stone-400">نام خریدار:</span>{' '}
                  <span className="font-bold text-stone-800 dark:text-stone-200">{selectedOrder.customerName}</span>
                </div>
                <div>
                  <span className="text-stone-400">شماره تماس:</span>{' '}
                  <span className="font-bold font-mono text-stone-800 dark:text-stone-200" dir="ltr">{selectedOrder.phoneNumber}</span>
                </div>
                <div>
                  <span className="text-stone-400">مقصد تحویل:</span>{' '}
                  <span className="font-bold">{selectedOrder.city} ({selectedOrder.province})</span>
                </div>
                <div>
                  <span className="text-stone-400">روش حمل:</span>{' '}
                  <span className="font-bold">{formatDeliveryMethodFa(selectedOrder.deliveryMethod)}</span>
                </div>
                {selectedOrder.distanceKm ? (
                  <div className="col-span-2 text-[11px] text-sky-800 dark:text-sky-300 font-semibold">
                    <span>🛣️ مسافت برآوردی مسیر:</span>{' '}
                    <span>
                      حدود {selectedOrder.distanceKm.toLocaleString('fa-IR')} کیلومتر
                      {selectedOrder.originCityLabel ? ` (مبدا: ${selectedOrder.originCityLabel})` : ''}
                    </span>
                  </div>
                ) : null}
              </div>
              <div className="pt-2 border-t border-stone-200 dark:border-stone-700">
                <span className="text-stone-400">آدرس دقیق:</span>{' '}
                <span className="text-stone-700 dark:text-stone-300">{selectedOrder.deliveryAddress}</span>
              </div>
            </div>

            {/* Order Items Table */}
            <div>
              <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 mb-2">اقلام سفارش:</h4>
              <div className="border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden text-xs">
                {selectedOrder.items.map(item => (
                  <div key={item.id} className="p-3 border-b last:border-b-0 border-stone-100 dark:border-stone-800 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-bold">{item.product.name}</div>
                      <div className="text-[11px] text-stone-400">{item.selectedPackage.weightOrVolume}</div>
                      {item.selectedPackage.commodityTotalToman !== undefined && (
                        <div className="text-[10px] text-stone-500 mt-0.5 tabular-nums">
                          کالا: {item.selectedPackage.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {(item.selectedPackage.packagingTotalToman || 0).toLocaleString('fa-IR')} ت
                        </div>
                      )}
                    </div>
                    <div className="text-left font-mono tabular-nums">
                      <div>× {item.quantity} عدد</div>
                      <div className="font-bold text-emerald-800 dark:text-emerald-400">{item.totalPrice.toLocaleString('fa-IR')} ت</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-stone-600 dark:text-stone-300">
                  <span>جمع اقلام:</span>
                  <span>{selectedOrder.subtotalToman.toLocaleString('fa-IR')} تومان</span>
                </div>
                {selectedOrder.discountToman > 0 && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-300">
                    <span>تخفیف حجمی / همکاری:</span>
                    <span>- {selectedOrder.discountToman.toLocaleString('fa-IR')} تومان</span>
                  </div>
                )}
                {(selectedOrder.adminDiscountToman || 0) > 0 && (
                  <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold">
                    <span>
                      تخفیف ویژه مدیریت{selectedOrder.adminDiscountPercent ? ` (${selectedOrder.adminDiscountPercent}٪)` : ''}
                      {selectedOrder.adminDiscountNote ? ` — ${selectedOrder.adminDiscountNote}` : ''}:
                    </span>
                    <span>- {(selectedOrder.adminDiscountToman || 0).toLocaleString('fa-IR')} تومان</span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600 dark:text-stone-300">
                  <span>هزینه حمل و باربری:</span>
                  <span>{selectedOrder.shippingEstimateToman.toLocaleString('fa-IR')} تومان</span>
                </div>
                <div className="flex justify-between font-bold text-stone-900 dark:text-stone-100 pt-1.5 border-t border-stone-200 dark:border-stone-700">
                  <span>مبلغ نهایی قابل دریافت:</span>
                  <span className="font-mono text-emerald-800 dark:text-emerald-400">{selectedOrder.finalPayableToman.toLocaleString('fa-IR')} تومان</span>
                </div>
              </div>
            </div>

            {/* Status Change Form */}
            <div className="bg-emerald-50 dark:bg-emerald-950/30 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 space-y-3">
              <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-200">بروزرسانی وضعیت سفارش و رهگیری</h4>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>تغییر وضعیت:</span>
                  <FieldHelpTooltip text="وضعیت جدید بلافاصله برای مشتری در ربات تلگرام و بخش پیگیری سفارش نمایش داده می‌شود." />
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-semibold"
                >
                  <option value="registered">در انتظار بررسی کارگاه</option>
                  <option value="confirmed">تایید شد و صدور پیش‌فاکتور فروش</option>
                  <option value="processing">در حال آماده‌سازی و بارگیری کیسه‌ها در کارگاه</option>
                  <option value="shipped">تحویل راننده / باربری شد (در مسیر ارسال)</option>
                  <option value="delivered">تحویل نهایی مشتری گردید ✓</option>
                  <option value="cancelled">لغو سفارش</option>
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>کد رهگیری بارنامه یا مشخصات راننده:</span>
                  <FieldHelpTooltip text="شماره تماس راننده یا کد رهگیری بارنامه برای اطلاع مشتری در پیش‌فاکتور و پیام تلگرام." />
                </label>
                <input
                  type="text"
                  value={editTracking}
                  onChange={(e) => setEditTracking(e.target.value)}
                  placeholder="مثال: بارنامه ۲۳۸۱۹ - راننده آقای حسنی"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-bold text-stone-700 dark:text-stone-300 mb-1">
                  <span>یادداشت داخلی مدیریت:</span>
                  <FieldHelpTooltip text="توضیحات حسابداری و پیگیری مدیر برای این سفارش." />
                </label>
                <textarea
                  value={editAdminNotes}
                  onChange={(e) => setEditAdminNotes(e.target.value)}
                  rows={2}
                  placeholder="یادداشت‌های حسابداری، شماره کارت واریزی و غیره..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-2 flex-wrap">
                <button
                  onClick={() => handleUpdateOrderStatus(selectedOrder.orderNumber)}
                  className="flex-1 py-2.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow transition-all"
                >
                  ذخیره تغییرات سفارش در دیتابیس
                </button>
                <button
                  onClick={() => setInvoiceToPrint(selectedOrder)}
                  className="px-4 py-2.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-bold rounded-xl text-xs hover:bg-stone-100"
                >
                  🖨️ چاپ پیش‌فاکتور
                </button>

                {confirmDeleteOrderNumber === selectedOrder.orderNumber ? (
                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-[11px] font-bold text-red-700 dark:text-red-300">حذف شود؟</span>
                    <button
                      onClick={() => handleDeleteOrder(selectedOrder.orderNumber)}
                      disabled={isDeletingOrder}
                      className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-[11px] disabled:opacity-60"
                    >
                      {isDeletingOrder ? 'در حال حذف...' : 'بله، حذف کن'}
                    </button>
                    <button
                      onClick={() => setConfirmDeleteOrderNumber(null)}
                      disabled={isDeletingOrder}
                      className="px-2 py-1 text-stone-600 dark:text-stone-300 text-[11px] font-bold"
                    >
                      انصراف
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteOrderNumber(selectedOrder.orderNumber)}
                    className="px-3.5 py-2.5 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 font-bold rounded-xl text-xs hover:bg-red-100"
                  >
                    🗑️ حذف سفارش
                  </button>
                )}
              </div>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal: Edit / Create Product Full Details (Info, Categories, Packaging & Unit Discount, Technical Specs) */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs text-right animate-fade-in" dir="rtl">
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 border border-stone-200 dark:border-stone-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {isCreatingProduct ? '➕ افزودن محصول جدید به کاتالوگ' : `✏️ ویرایش کامل محصول: ${editingProduct.name}`}
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  ویرایش اطلاعات، دسته‌بندی، بسته‌بندی‌ها، نرخ واحد و درصد تخفیف، و آنالیز فنی
                </p>
              </div>
              <button
                onClick={() => {
                  setEditingProductId(null);
                  setIsCreatingProduct(false);
                }}
                className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-500 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* Modal Section Tabs */}
            <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-2xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setEditModalTab('info')}
                className={`flex-1 py-2 rounded-xl transition-all ${
                  editModalTab === 'info'
                    ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-400 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                ۱. اطلاعات و دسته‌بندی
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab('packaging')}
                className={`flex-1 py-2 rounded-xl transition-all ${
                  editModalTab === 'packaging'
                    ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-400 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                ۲. بسته‌بندی و نرخ واحد ({modalPackaging.length})
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab('specs')}
                className={`flex-1 py-2 rounded-xl transition-all ${
                  editModalTab === 'specs'
                    ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-400 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                ۳. آنالیز فنی و ویژگی‌ها ({modalSpecs.length})
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* TAB 1: IMAGE STUDIO, BASIC INFO, CATEGORY, VISIBILITY & STOCK */}
              {editModalTab === 'info' && (
                <div className="space-y-3.5">
                  {/* Product Photo Preview + Upload + AI Studio Editor */}
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                          <span>🖼️</span>
                          <span>تصویر کاتالوگ محصول (آپلود یا ویرایش با هوش مصنوعی)</span>
                        </h4>
                        <p className="text-[10px] text-emerald-800 dark:text-emerald-400 mt-0.5">
                          می‌توانید عکس دلخواه را آپلود کنید یا با هوش مصنوعی تصویر فعلی را ارتقا داده و یا تصویر جدید بسازید.
                        </p>
                      </div>
                      {modalProdImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalProdImageUrl('');
                            setAiImageError(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[10px] font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 shrink-0"
                        >
                          ↺ بازنشانی به عکس پیش‌فرض
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      {/* 4:3 Image Preview */}
                      <div className="sm:col-span-5">
                        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-stone-900 shadow-xs">
                          <img
                            src={
                              modalProdImageUrl.trim()
                                ? resolveAssetOrApiUrl(modalProdImageUrl.trim(), 'img/products/vermicompost-grade-a.webp')
                                : getProductImageSrc({
                                    id: editingProductId || 'prod-vermicompost-grade-a',
                                    slug: editingProduct?.slug,
                                    category: modalProdCategory,
                                    imageUrl: '',
                                  })
                            }
                            alt={modalProdName || 'تصویر محصول'}
                            referrerPolicy="no-referrer"
                            onError={(e) =>
                              applyImageFallback(
                                e,
                                resolveFallbackProductImagePath({
                                  id: editingProductId || 'prod-vermicompost-grade-a',
                                  slug: editingProduct?.slug,
                                  category: modalProdCategory,
                                })
                              )
                            }
                            className="w-full h-full object-cover"
                          />
                          {isProcessingAiImage && (
                            <div className="absolute inset-0 bg-stone-950/65 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-1.5">
                              <span className="text-xl animate-spin">✨</span>
                              <span className="text-[10px] font-bold">در حال پردازش هوشمند...</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Upload & AI Controls */}
                      <div className="sm:col-span-7 space-y-2.5">
                        <label className="w-full cursor-pointer px-3 py-2 rounded-xl bg-white dark:bg-stone-900 hover:bg-stone-50 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 font-bold text-[11px] flex items-center justify-center gap-2 transition-colors shadow-2xs">
                          <span>📤</span>
                          <span>آپلود تصویر از گالری یا کامپیوتر</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleProductImageUpload}
                            className="hidden"
                          />
                        </label>

                        <div className="space-y-1.5 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/60">
                          <label className="block text-[10px] font-bold text-emerald-900 dark:text-emerald-300">
                            دستور ویرایش یا طراحی تصویر به هوش مصنوعی:
                          </label>
                          <input
                            type="text"
                            value={aiImagePrompt}
                            onChange={(e) => setAiImagePrompt(e.target.value)}
                            placeholder="مثال: نور استودیویی گرم + برچسب درجه ۱ صادراتی رُستار"
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={handleAiEnhanceProductImage}
                              disabled={isProcessingAiImage}
                              className="px-2.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[10.5px] flex items-center justify-center gap-1 shadow-2xs"
                            >
                              <span>✨</span>
                              <span>ویرایش و بهبود با هوش مصنوعی</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleAiGenerateProductImage}
                              disabled={isProcessingAiImage}
                              className="px-2.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-stone-950 font-bold text-[10.5px] flex items-center justify-center gap-1 shadow-2xs"
                            >
                              <span>🎨</span>
                              <span>طراحی تصویر جدید با AI</span>
                            </button>
                          </div>
                          {aiImageError && (
                            <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[10px] text-red-700 dark:text-red-300 font-bold">
                              ⚠️ {aiImageError}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Product Gallery Images & Laboratory COA Controls */}
                  {(() => {
                    const fallbackPrimary = getProductImageSrc({
                      id: editingProductId || 'prod-vermicompost-grade-a',
                      slug: editingProduct?.slug,
                      category: modalProdCategory,
                      imageUrl: '',
                    });
                    const combinedPreviewPhotos = resolveStorefrontGalleryItems(
                      {
                        id: editingProductId || '',
                        slug: editingProduct?.slug,
                        name: modalProdName,
                        imageUrl: modalProdImageUrl,
                        galleryImages: modalGalleryImages,
                        galleryCustomInitialized: true,
                      },
                      fallbackPrimary,
                      modalProdName || 'نمای محصول',
                      activeStoreName
                    );
                    return (
                  <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 flex-wrap">
                        <span>
                          📸 همه عکس‌های قابل نمایش در فروشگاه ({combinedPreviewPhotos.length.toLocaleString('fa-IR')} عکس: ۱ اصلی + {modalGalleryImages.filter((g) => g.src.trim()).length.toLocaleString('fa-IR')} گالری)
                        </span>
                        <FieldHelpTooltip
                          title="همگام‌سازی کامل عکس‌های محصول و گالری"
                          text="تمام عکس‌های قابل مشاهده در فروشگاه اینجا نمایش داده می‌شوند و می‌توانید ترتیب آن‌ها را تغییر دهید، هر عکسی را اصلی کنید یا عکس‌های جدید را دقیقاً با همان فرمول آپلود عکس اصلی به آرشیو یکتای تلگرام اضافه کنید."
                        />
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <label className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[10.5px] font-bold cursor-pointer inline-flex items-center gap-1">
                          <span>📤 آپلود چند عکس</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleProductGalleryUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setModalGalleryImages((prev) => [
                              ...prev,
                              { src: '', alt: modalProdName || 'نمای محصول', caption: '' },
                            ])
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          + افزودن با لینک
                        </button>
                      </div>
                    </div>
                    {combinedPreviewPhotos.length > 0 && (
                      <div className="p-2 rounded-xl bg-white/80 dark:bg-stone-900/70 border border-emerald-200/70 dark:border-emerald-800/50">
                        <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 mb-1.5">
                          پیش‌نمایش یکپارچه عکس‌های فروشگاه ({combinedPreviewPhotos.length.toLocaleString('fa-IR')} عکس):
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                          {combinedPreviewPhotos.map((cp, cpIdx) => (
                            <div
                              key={`${cp.src}-${cpIdx}`}
                              className={`relative w-14 h-11 rounded-lg overflow-hidden border shrink-0 ${
                                cpIdx === 0
                                  ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                                  : 'border-stone-200 dark:border-stone-700'
                              }`}
                            >
                              <img
                                src={cp.src}
                                alt={cp.alt}
                                onError={(e) =>
                                  applyImageFallback(
                                    e,
                                    resolveFallbackProductImagePath({
                                      id: editingProductId || 'prod-vermicompost-grade-a',
                                      slug: editingProduct?.slug,
                                      category: modalProdCategory,
                                    })
                                  )
                                }
                                className="w-full h-full object-cover"
                              />
                              <span
                                className={`absolute bottom-0 right-0 px-1 text-[8px] font-bold text-white ${
                                  cpIdx === 0 ? 'bg-emerald-700/90' : 'bg-stone-900/75'
                                }`}
                              >
                                {cpIdx === 0 ? 'اصلی' : (cpIdx + 1).toLocaleString('fa-IR')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {modalGalleryImages.map((gImg, gIdx) => (
                      <div key={gIdx} className="p-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex flex-wrap sm:flex-nowrap items-center gap-2">
                        {gImg.src && (
                          <img
                            src={resolveAssetOrApiUrl(gImg.src, 'img/products/vermicompost-grade-a.webp')}
                            alt={gImg.alt || modalProdName || 'تصویر گالری'}
                            onError={(e) =>
                              applyImageFallback(
                                e,
                                resolveFallbackProductImagePath({
                                  id: editingProductId || 'prod-vermicompost-grade-a',
                                  slug: editingProduct?.slug,
                                  category: modalProdCategory,
                                })
                              )
                            }
                            className="w-12 h-10 rounded-lg object-cover border border-stone-200 shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-[140px] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={gImg.src}
                            onChange={(e) =>
                              setModalGalleryImages((prev) =>
                                prev.map((it, i) => (i === gIdx ? { ...it, src: e.target.value } : it))
                              )
                            }
                            placeholder="img/products/... یا لینک"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-left"
                          />
                          <input
                            type="text"
                            value={gImg.caption || ''}
                            onChange={(e) =>
                              setModalGalleryImages((prev) =>
                                prev.map((it, i) => (i === gIdx ? { ...it, caption: e.target.value } : it))
                              )
                            }
                            placeholder="توضیح زیر تصویر"
                            className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={gIdx === 0}
                            onClick={() =>
                              setModalGalleryImages((prev) => {
                                if (gIdx === 0) return prev;
                                const arr = [...prev];
                                [arr[gIdx - 1], arr[gIdx]] = [arr[gIdx], arr[gIdx - 1]];
                                return arr;
                              })
                            }
                            className="px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 disabled:opacity-40 text-[10.5px] font-bold"
                            title="انتقال به جلو"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={gIdx >= modalGalleryImages.length - 1}
                            onClick={() =>
                              setModalGalleryImages((prev) => {
                                if (gIdx >= prev.length - 1) return prev;
                                const arr = [...prev];
                                [arr[gIdx], arr[gIdx + 1]] = [arr[gIdx + 1], arr[gIdx]];
                                return arr;
                              })
                            }
                            className="px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 disabled:opacity-40 text-[10.5px] font-bold"
                            title="انتقال به عقب"
                          >
                            ▼
                          </button>
                          {gImg.src && (
                            <button
                              type="button"
                              onClick={() => {
                                const oldActivePrimary =
                                  modalProdImageUrl.trim() ||
                                  getProductImageSrc({
                                    id: editingProductId || 'prod-vermicompost-grade-a',
                                    slug: editingProduct?.slug,
                                    category: modalProdCategory,
                                    imageUrl: '',
                                  });
                                const chosen = gImg.src;
                                setModalProdImageUrl(chosen);
                                setModalGalleryImages((prev) => {
                                  const arr = [...prev];
                                  if (oldActivePrimary && oldActivePrimary !== chosen) {
                                    arr[gIdx] = { ...arr[gIdx], src: oldActivePrimary };
                                  } else {
                                    arr.splice(gIdx, 1);
                                  }
                                  return arr;
                                });
                              }}
                              className="px-2 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10.5px] font-bold"
                              title="انتخاب به‌عنوان تصویر اصلی محصول"
                            >
                              ★ اصلی
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setModalGalleryImages((prev) => prev.filter((_, i) => i !== gIdx))
                            }
                            className="px-2 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold text-[11px]"
                            title="حذف تصویر"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="pt-2 border-t border-stone-200 dark:border-stone-700 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                      <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={modalShowLabCertificate}
                          onChange={(e) => setModalShowLabCertificate(e.target.checked)}
                          className="accent-emerald-600"
                        />
                        <span>نمایش کارت آنالیز آزمایشگاهی (COA)</span>
                      </label>
                      <input
                        type="text"
                        value={modalCoaStandard}
                        onChange={(e) => setModalCoaStandard(e.target.value)}
                        placeholder="استاندارد (مثلاً ISIRI 13724)"
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px]"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={modalCoaBatchCode}
                        onChange={(e) => setModalCoaBatchCode(e.target.value)}
                        placeholder="COA-BATCH-01"
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-left"
                      />
                    </div>
                  </div>
                    );
                  })()}

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300">
                        <span>نام کامل محصول</span>
                        <FieldHelpTooltip text="عنوان اصلی کالا که در کاتالوگ فروشگاه، فاکتور و ربات تلگرام نمایش داده می‌شود." />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleAutoFillProductFromName()}
                        className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 text-[10.5px] font-bold cursor-pointer"
                      >
                        ✨ تکمیل هوشمند مشخصات از نام
                      </button>
                    </div>
                    <input
                      type="text"
                      value={modalProdName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setModalProdName(val);
                        if (isCreatingProduct && !modalProdDescription.trim() && val.trim().length >= 3) {
                          const inferred = inferProductDefaultsFromName(val, editingProductId || 'prod-custom');
                          setModalProdCategory(inferred.category);
                          setModalProdCategoryLabel(inferred.categoryLabel);
                          setModalProdTagline(inferred.tagline);
                          setModalBaseUnitLabel(inferred.baseUnitLabel);
                          setModalProdStockUnit(inferred.stockUnit);
                          setModalCoaStandard(inferred.coaStandard);
                        }
                      }}
                      placeholder="مثال: ورمیکمپوست درجه ۱ صادراتی..."
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>گروه / کلید دسته‌بندی کاتالوگ</span>
                        <FieldHelpTooltip text="دسته‌بندی فنی برای فیلتر شدن محصول در تب‌های کاتالوگ." />
                      </label>
                      <select
                        value={STANDARD_CATEGORIES.some(c => c.id === modalProdCategory) ? modalProdCategory : 'custom'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'custom') {
                            setModalProdCategory(`cat-${Date.now()}`);
                          } else {
                            setModalProdCategory(val);
                            const found = STANDARD_CATEGORIES.find(c => c.id === val);
                            if (found) {
                              setModalProdCategoryLabel(found.label.split('(')[0].trim());
                            }
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                      >
                        {STANDARD_CATEGORIES.map(c => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                        <option value="custom">دسته‌بندی سفارشی جدید...</option>
                      </select>
                    </div>

                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>عنوان نمایشی دسته‌بندی در کاتالوگ</span>
                        <FieldHelpTooltip text="برچسب فارسی که بالای کارت محصول نمایش داده می‌شود." />
                      </label>
                      <input
                        type="text"
                        value={modalProdCategoryLabel}
                        onChange={(e) => setModalProdCategoryLabel(e.target.value)}
                        placeholder="مثال: بیوکود تخصصی / کود تقویتی"
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>نشان ویژه (Badge) بالای کارت</span>
                        <FieldHelpTooltip text="متن کوتاه روی کارت کالا مثلاً «پرفروش» یا «تخفیف عمده»." />
                      </label>
                      <input
                        type="text"
                        value={modalProdBadge}
                        onChange={(e) => setModalProdBadge(e.target.value)}
                        placeholder="مثال: محصول ویژه کارگاه / پرفروش"
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                      />
                    </div>

                    <div>
                      <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                        <span>زمان تحویل و ارسال</span>
                        <FieldHelpTooltip text="زمان تقریبی ارسال پس از تایید سفارش" />
                      </label>
                      <input
                        type="text"
                        value={modalProdDeliveryDays}
                        onChange={(e) => setModalProdDeliveryDays(e.target.value)}
                        placeholder="۱ الی ۳ روز کاری"
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>شعار و معرفی کوتاه</span>
                      <FieldHelpTooltip text="یک جمله کوتاه درباره کاربرد اصلی محصول زیر نام کالا." />
                    </label>
                    <input
                      type="text"
                      value={modalProdTagline}
                      onChange={(e) => setModalProdTagline(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-bold text-stone-700 dark:text-stone-300 mb-1">
                      <span>توضیحات کامل محصول (نمایش در پنجره مشخصات و آنالیز)</span>
                      <FieldHelpTooltip text="شرح کامل ترکیبات، مزایا و روش مصرف برای مشتری در صفحه جزئیات و ربات." />
                    </label>
                    <textarea
                      rows={3}
                      value={modalProdDescription}
                      onChange={(e) => setModalProdDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 leading-relaxed"
                    />
                  </div>

                  {/* Product-Specific Voice Intro Text + Pre-Generate / Upload Audio */}
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5 flex-wrap">
                        <span>🎙️</span>
                        <span>متن و صدای اختصاصی «معرفی محصول» (Gemini 4 Live)</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300">
                          گوینده: {selectedGeminiVoice}
                        </span>
                        <FieldHelpTooltip text="متنی که با موتور Gemini 4 Live به صدای معرفی این محصول تبدیل یا همراه فایل آپلودی ذخیره و در ربات تلگرام پخش می‌شود." />
                      </div>
                      {editingProductId && readyVoiceClips[buildProductVoiceClipId(editingProductId)] ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-700 text-white font-bold">
                          ✓ فایل صوتی آماده پخش آنی
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                          فایل صوتی هنوز تولید نشده
                        </span>
                      )}
                    </div>

                    <textarea
                      rows={3}
                      value={modalProdVoiceText}
                      onChange={(e) => setModalProdVoiceText(e.target.value)}
                      placeholder="متن معرفی اختصاصی همین محصول را اینجا بنویسید یا دکمه پیشنهاد هوشمند را بزنید..."
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 leading-relaxed text-xs"
                    />

                    {productVoiceMessage && (
                      <div className="p-2 rounded-xl bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 text-[11px] font-bold">
                        {productVoiceMessage}
                      </div>
                    )}
                    {productVoiceError && (
                      <div className="p-2 rounded-xl bg-rose-100/80 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2">
                        <span>⚠️ {productVoiceError}</span>
                        {failedProductVoiceSyncClipId && (
                          <button
                            type="button"
                            disabled={isRetryingVoiceSync}
                            onClick={() => void handleRetryFailedVoiceSync(failedProductVoiceSyncClipId, true)}
                            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-stone-950 font-bold text-[10.5px] shrink-0"
                          >
                            {isRetryingVoiceSync ? 'در حال ارسال...' : '🔄 تلاش مجدد ارسال به تلگرام'}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isGeneratingProductScript}
                        onClick={handleSuggestProductVoiceScript}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-bold text-[11px] hover:bg-stone-100"
                      >
                        {isGeneratingProductScript ? 'در حال نگارش...' : '✨ پیشنهاد متن اختصاصی با هوش مصنوعی'}
                      </button>

                      <button
                        type="button"
                        disabled={isGeneratingProductVoice}
                        onClick={handleGenerateAndSaveProductVoice}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-[11px] shadow-xs"
                      >
                        {isGeneratingProductVoice ? 'در حال تولید و ذخیره صدا...' : '🎙️ تولید و ذخیره صدا برای پخش آنی'}
                      </button>

                      <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-[11px]">
                        <span>📤 آپلود فایل صوتی (MP3)</span>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={handleUploadProductVoiceAudio}
                          className="hidden"
                        />
                      </label>

                      {editingProductId && readyVoiceClips[buildProductVoiceClipId(editingProductId)] && (
                        <>
                          <button
                            type="button"
                            onClick={() => playAdminVoiceClip(buildProductVoiceClipId(editingProductId))}
                            className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-[11px]"
                          >
                            {playingVoiceClipId === buildProductVoiceClipId(editingProductId) ? '⏹️ مکث پخش' : '▶️ پیش‌شنیدن صدا'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadVoiceClip(
                                buildProductVoiceClipId(editingProductId),
                                buildPersianVoiceDownloadName('product', modalProdName || editingProduct?.name),
                                true,
                                'معرفی-محصولات'
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-300 font-bold text-[11px] hover:bg-sky-50"
                          >
                            ⬇️ دانلود فایل صوتی با نام فارسی
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingVoice || isGeneratingProductVoice}
                            onClick={() =>
                              requestDeleteVoiceClips({
                                clipIds: [buildProductVoiceClipId(editingProductId)],
                                kind: 'product',
                                inProductModal: true,
                                affectedProductIds: [editingProductId],
                                title: `حذف فایل صوتی محصول «${modalProdName || editingProduct?.name || 'محصول'}»`,
                                description:
                                  'فایل صوتی معرفی این محصول از سرور، مرورگر و پایگاه داده تلگرام حذف می‌شود. متن معرفی در کادر بالا حفظ خواهد شد.',
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold text-[11px] hover:bg-rose-100 disabled:opacity-50"
                          >
                            🗑️ حذف فایل صوتی
                          </button>
                        </>
                      )}
                    </div>
                    {editingProductId &&
                      loadedVoiceClipId === buildProductVoiceClipId(editingProductId) && (
                        <UnifiedAudioTimeline
                          clipId={buildProductVoiceClipId(editingProductId)}
                          src={adminPreparedVoiceUrls[buildProductVoiceClipId(editingProductId)] || null}
                          title={modalProdName || editingProduct?.name || 'معرفی محصول'}
                          kind="product"
                          tone="emerald"
                          onRequestPlay={() => playAdminVoiceClip(buildProductVoiceClipId(editingProductId))}
                        />
                      )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        نمایش در فروشگاه
                      </label>
                      <select
                        value={modalProdIsDisabled ? 'disabled' : 'active'}
                        onChange={(e) => setModalProdIsDisabled(e.target.value === 'disabled')}
                        className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-bold"
                      >
                        <option value="active">فعال (نمایش به مشتری)</option>
                        <option value="disabled">غیرفعال (مخفی برای مشتری)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        وضعیت موجودی
                      </label>
                      <select
                        value={modalProdInStock ? 'true' : 'false'}
                        onChange={(e) => setModalProdInStock(e.target.value === 'true')}
                        className="w-full px-2.5 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                      >
                        <option value="true">موجود در انبار ✓</option>
                        <option value="false">اتمام موجودی ✕</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        تعداد موجود
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={modalProdStockQty}
                        onChange={(e) => {
                          const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                          setModalProdStockQty(cleaned === '' ? 0 : parseInt(cleaned, 10));
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono text-center"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                        واحد انبارداری
                      </label>
                      <input
                        type="text"
                        value={modalProdStockUnit}
                        onChange={(e) => setModalProdStockUnit(e.target.value)}
                        placeholder="کیسه / تن / گالن"
                        className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: PACKAGING TITLES, UNIT-PRICE BASE, TIERED VOLUME FORMULA, REORDER & AUTO DISCOUNT % */}
              {editModalTab === 'packaging' && (
                <div className="space-y-4">
                  {/* Professional Unit & Tiered Pricing Formula Builder */}
                  {(() => {
                    const simProdDraft: StoreProduct = {
                      ...(editingProduct as StoreProduct),
                      name: modalProdName || 'محصول',
                      baseUnitPriceToman: modalUnitPricingConfig.baseUnitRateToman,
                      baseUnitLabel: modalUnitPricingConfig.unitLabel || 'کیلوگرم',
                      unitPricingConfig: modalUnitPricingConfig,
                    };
                    const simEval = evaluateUnitPricing(simProdDraft, pricingSimQty);

                    return (
                      <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-extrabold text-sky-950 dark:text-sky-100 text-xs flex items-center gap-1.5">
                              <span>📐 فرمول نرخ‌گذاری حرفه‌ای (واحدی / وزنی / عددی + پلکان حجمی و هزینه بسته‌بندی)</span>
                              <FieldHelpTooltip text="نرخ هر واحد را بر اساس بازه مقداری تعیین کنید تا مشتری با افزایش حجم سفارش، تخفیف پلکانی بگیرد و هزینه بسته‌بندی تفکیک شود." />
                            </div>
                            <p className="text-[10.5px] text-sky-800 dark:text-sky-300 mt-0.5 leading-relaxed">
                              امکان خرید با مقدار دلخواه مشتری (مثلاً هر ۵۰ کیلوگرم)، تخفیف خودکار پلکانی بر اساس حجم و افزودن جداگانه هزینه بسته‌بندی.
                            </p>
                          </div>
                          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 cursor-pointer text-[11px] font-bold text-sky-950 dark:text-sky-200">
                            <input
                              type="checkbox"
                              checked={modalUnitPricingConfig.enabled}
                              onChange={(e) =>
                                setModalUnitPricingConfig((prev) => ({
                                  ...prev,
                                  enabled: e.target.checked,
                                  pricingMode:
                                    e.target.checked && prev.pricingMode === 'fixed_packages'
                                      ? 'hybrid'
                                      : prev.pricingMode,
                                }))
                              }
                              className="accent-emerald-700 w-4 h-4"
                            />
                            <span>فعال‌سازی فرمول واحد و پلکانی</span>
                          </label>
                        </div>

                        {modalUnitPricingConfig.enabled && (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              <div className="col-span-2 sm:col-span-1">
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>حالت فروش در فروشگاه و ربات</span>
                                  <FieldHelpTooltip text="ترکیبی: هم کیسه‌های آماده و هم سفارش با وزن دلخواه پلکانی فعال است." />
                                </label>
                                <select
                                  value={modalUnitPricingConfig.pricingMode}
                                  onChange={(e) =>
                                    setModalUnitPricingConfig((prev) => ({
                                      ...prev,
                                      pricingMode: e.target.value as UnitPricingConfig['pricingMode'],
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-[11px] font-bold"
                                >
                                  <option value="hybrid">ترکیبی (بسته‌های آماده + مقدار دلخواه)</option>
                                  <option value="unit_tiered">فقط مقدار دلخواه پلکانی (بدون بسته‌های ثابت)</option>
                                  <option value="fixed_packages">فقط بسته‌های ثابت</option>
                                </select>
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>واحد سنجش بخش فرمولی (کیلوگرم / لیتر / عدد)</span>
                                  <FieldHelpTooltip text="واحد شمارش مخصوص سفارش پلکانی/فرمولی (مستقل از واحد بخش بسته‌های ثابت)." />
                                </label>
                                <input
                                  type="text"
                                  value={modalUnitPricingConfig.unitLabel}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setModalUnitPricingConfig((prev) => ({ ...prev, unitLabel: val }));
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-bold text-center"
                                />
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>نرخ پایه هر واحد (بخش فرمولی - تومان)</span>
                                  <FieldHelpTooltip text="نرخ مرجع هر واحد مخصوص فرمول پلکانی (جدا از نرخ پایه بخش بسته‌بندی‌های ثابت)؛ درصد تخفیف پله‌ها نسبت به این نرخ محاسبه می‌شود." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.baseUnitRateToman}
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                    const num = cleaned === '' ? 0 : parseInt(cleaned, 10);
                                    setModalUnitPricingConfig((prev) => ({ ...prev, baseUnitRateToman: num }));
                                  }}
                                  onFocus={(e) => e.target.select()}
                                  className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-sky-400 dark:border-sky-600 text-[11px] font-mono font-bold text-center text-sky-900 dark:text-sky-100"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>هزینه بسته‌بندی هر واحد (ت)</span>
                                  <FieldHelpTooltip text="مبلغ گونی/بسته‌بندی به ازای هر واحد (تومان)؛ جدا از نرخ خالص کالا محاسبه و نمایش داده می‌شود." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.packagingFeePerUnitToman}
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                    const num = cleaned === '' ? 0 : parseInt(cleaned, 10);
                                    setModalUnitPricingConfig((prev) => ({ ...prev, packagingFeePerUnitToman: num }));
                                  }}
                                  onFocus={(e) => e.target.select()}
                                  className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-center"
                                />
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>هزینه ثابت بسته‌بندی سفارش (ت)</span>
                                  <FieldHelpTooltip text="هزینه ثابت کیسه‌گیری یا پالت‌بندی برای هر ردیف سفارش." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.packagingFeePerOrderToman}
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                    const num = cleaned === '' ? 0 : parseInt(cleaned, 10);
                                    setModalUnitPricingConfig((prev) => ({ ...prev, packagingFeePerOrderToman: num }));
                                  }}
                                  onFocus={(e) => e.target.select()}
                                  className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-center"
                                />
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>ضریب گام افزایش (Step)</span>
                                  <FieldHelpTooltip text="مقدار گام دکمه‌های + و - هنگام انتخاب مقدار دلخواه (مثلاً ۱ یا ۲۵)." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.stepQuantity}
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                    const num = cleaned === '' ? 1 : parseFloat(cleaned);
                                    setModalUnitPricingConfig((prev) => ({
                                      ...prev,
                                      stepQuantity: Number.isFinite(num) && num > 0 ? num : 1,
                                    }));
                                  }}
                                  onFocus={(e) => e.target.select()}
                                  className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-center"
                                />
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>حداقل سفارش</span>
                                  <FieldHelpTooltip text="حداقل مقدار قابل خرید توسط مشتری در فرم مقدار دلخواه." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.minQuantity}
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                    const num = cleaned === '' ? 1 : parseFloat(cleaned);
                                    setModalUnitPricingConfig((prev) => ({
                                      ...prev,
                                      minQuantity: Number.isFinite(num) && num > 0 ? num : 1,
                                    }));
                                  }}
                                  onFocus={(e) => e.target.select()}
                                  className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-center"
                                />
                              </div>
                              <div>
                                <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                                  <span>حداکثر (خالی = نامحدود)</span>
                                  <FieldHelpTooltip text="در صورت خالی ماندن، مشتری تا هر تناژ دلخواه می‌تواند سفارش دهد." />
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  dir="ltr"
                                  value={modalUnitPricingConfig.maxQuantity ?? ''}
                                  placeholder="نامحدود"
                                  onChange={(e) => {
                                    const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                    const num = cleaned === '' ? null : parseFloat(cleaned);
                                    setModalUnitPricingConfig((prev) => ({
                                      ...prev,
                                      maxQuantity: num && Number.isFinite(num) && num > 0 ? num : null,
                                    }));
                                  }}
                                  className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-[11px] font-mono text-center"
                                />
                              </div>
                            </div>

                            {/* Volume Tier Schedule Rows */}
                            <div className="space-y-2 pt-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                                  <span>پله‌های نرخ حجمی ({modalUnitPricingConfig.tiers.length} پله):</span>
                                  <FieldHelpTooltip text="برای هر بازه مقدار، نرخ واحد خالص کالا را وارد کنید. درصد تخفیف پله و فی واحد با احتساب بسته‌بندی به‌طور خودکار نمایش داده می‌شوند." />
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const base =
                                        modalUnitPricingConfig.baseUnitRateToman > 0
                                          ? modalUnitPricingConfig.baseUnitRateToman
                                          : modalBaseUnitPrice > 0
                                          ? modalBaseUnitPrice
                                          : 1000;
                                      const sampleTiers: UnitPriceTier[] = [
                                        { id: `tier-${Date.now()}-1`, minQty: 0, maxQty: 100, unitPriceToman: base, label: 'تا ۱۰۰' },
                                        { id: `tier-${Date.now()}-2`, minQty: 100, maxQty: 500, unitPriceToman: Math.round(base * 0.9), label: '۱۰۰ تا ۵۰۰' },
                                        { id: `tier-${Date.now()}-3`, minQty: 500, maxQty: 1000, unitPriceToman: Math.round(base * 0.8), label: '۵۰۰ تا ۱۰۰۰' },
                                        { id: `tier-${Date.now()}-4`, minQty: 1000, maxQty: null, unitPriceToman: Math.round(base * 0.75), label: 'بالای ۱۰۰۰' },
                                      ];
                                      setModalUnitPricingConfig((prev) => ({ ...prev, tiers: sampleTiers }));
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 font-bold text-[10.5px] hover:bg-sky-100"
                                  >
                                    ✨ الگوی پلکانی نمونه (تا ۱۰۰ / ۵۰۰ / ۱۰۰۰ / +۱۰۰۰)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lastTier = modalUnitPricingConfig.tiers[modalUnitPricingConfig.tiers.length - 1];
                                      const nextMin = lastTier?.maxQty ?? (lastTier ? lastTier.minQty + 500 : 0);
                                      const baseRate = lastTier?.unitPriceToman || modalUnitPricingConfig.baseUnitRateToman || 1000;
                                      setModalUnitPricingConfig((prev) => ({
                                        ...prev,
                                        tiers: [
                                          ...prev.tiers,
                                          {
                                            id: `tier-${Date.now()}`,
                                            minQty: nextMin,
                                            maxQty: null,
                                            unitPriceToman: Math.max(100, Math.round(baseRate * 0.9)),
                                          },
                                        ],
                                      }));
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-[10.5px]"
                                  >
                                    + افزودن پله
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                {modalUnitPricingConfig.tiers.map((tier, tIdx) => {
                                  const refRate = modalUnitPricingConfig.baseUnitRateToman || 0;
                                  const tierDiscPct = getTierDiscountPercent(tier, refRate);
                                  const pkgPerUnit = modalUnitPricingConfig.packagingFeePerUnitToman || 0;
                                  const rateWithPkg = tier.unitPriceToman + pkgPerUnit;
                                  return (
                                  <div
                                    key={tier.id}
                                    className="p-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10.5px] space-y-1.5"
                                  >
                                    <div className="grid grid-cols-12 gap-1.5 items-center">
                                    <div className="col-span-3 sm:col-span-2">
                                      <span className="block text-[9px] text-stone-400">از مقدار</span>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        dir="ltr"
                                        value={tier.minQty}
                                        onChange={(e) => {
                                          const c = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                          const val = c === '' ? 0 : parseFloat(c);
                                          setModalUnitPricingConfig((prev) => ({
                                            ...prev,
                                            tiers: prev.tiers.map((t, i) => (i === tIdx ? { ...t, minQty: Number.isFinite(val) ? val : 0 } : t)),
                                          }));
                                        }}
                                        className="w-full px-1.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-center"
                                      />
                                    </div>
                                    <div className="col-span-3 sm:col-span-2">
                                      <span className="block text-[9px] text-stone-400">تا مقدار (خالی=∞)</span>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        dir="ltr"
                                        placeholder="∞"
                                        value={tier.maxQty ?? ''}
                                        onChange={(e) => {
                                          const c = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                          const val = c === '' ? null : parseFloat(c);
                                          setModalUnitPricingConfig((prev) => ({
                                            ...prev,
                                            tiers: prev.tiers.map((t, i) =>
                                              i === tIdx ? { ...t, maxQty: val && Number.isFinite(val) ? val : null } : t
                                            ),
                                          }));
                                        }}
                                        className="w-full px-1.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-center"
                                      />
                                    </div>
                                    <div className="col-span-3 sm:col-span-3">
                                      <span className="block text-[9px] text-stone-400">نرخ خالص واحد (ت)</span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        dir="ltr"
                                        value={tier.unitPriceToman}
                                        onChange={(e) => {
                                          const c = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                          const val = c === '' ? 0 : parseInt(c, 10);
                                          setModalUnitPricingConfig((prev) => ({
                                            ...prev,
                                            tiers: prev.tiers.map((t, i) => (i === tIdx ? { ...t, unitPriceToman: val } : t)),
                                          }));
                                        }}
                                        className="w-full px-1.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 font-mono font-bold text-center text-emerald-900 dark:text-emerald-200"
                                      />
                                    </div>
                                    <div className="col-span-3 sm:col-span-3">
                                      <span className="block text-[9px] text-stone-400">عنوان پله (اختیاری)</span>
                                      <input
                                        type="text"
                                        value={tier.label || ''}
                                        placeholder={formatTierRangeLabel(tier, modalUnitPricingConfig.unitLabel)}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setModalUnitPricingConfig((prev) => ({
                                            ...prev,
                                            tiers: prev.tiers.map((t, i) => (i === tIdx ? { ...t, label: val } : t)),
                                          }));
                                        }}
                                        className="w-full px-1.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[10.5px]"
                                      />
                                    </div>
                                    <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1 pt-1 sm:pt-3">
                                      <button
                                        type="button"
                                        disabled={tIdx === 0}
                                        onClick={() =>
                                          setModalUnitPricingConfig((prev) => {
                                            if (tIdx <= 0) return prev;
                                            const arr = [...prev.tiers];
                                            [arr[tIdx - 1], arr[tIdx]] = [arr[tIdx], arr[tIdx - 1]];
                                            return { ...prev, tiers: arr };
                                          })
                                        }
                                        className="px-1.5 py-1 rounded bg-stone-100 dark:bg-stone-800 disabled:opacity-40 text-[10px]"
                                        title="انتقال به بالا"
                                      >
                                        ▲
                                      </button>
                                      <button
                                        type="button"
                                        disabled={tIdx === modalUnitPricingConfig.tiers.length - 1}
                                        onClick={() =>
                                          setModalUnitPricingConfig((prev) => {
                                            if (tIdx >= prev.tiers.length - 1) return prev;
                                            const arr = [...prev.tiers];
                                            [arr[tIdx + 1], arr[tIdx]] = [arr[tIdx], arr[tIdx + 1]];
                                            return { ...prev, tiers: arr };
                                          })
                                        }
                                        className="px-1.5 py-1 rounded bg-stone-100 dark:bg-stone-800 disabled:opacity-40 text-[10px]"
                                        title="انتقال به پایین"
                                      >
                                        ▼
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModalUnitPricingConfig((prev) => ({
                                            ...prev,
                                            tiers: prev.tiers.filter((_, i) => i !== tIdx),
                                          }))
                                        }
                                        className="px-1.5 py-1 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold text-[10px]"
                                        title="حذف پله"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-stone-800 text-[10px] tabular-nums">
                                      <div className="flex flex-wrap items-center gap-2">
                                        {tierDiscPct > 0 ? (
                                          <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold">
                                            {tierDiscPct}٪ تخفیف پله
                                          </span>
                                        ) : (
                                          <span className="text-stone-400">نرخ پایه (۰٪ تخفیف)</span>
                                        )}
                                        <span className="text-stone-600 dark:text-stone-300">
                                          نرخ خالص کالا: <strong>{tier.unitPriceToman.toLocaleString('fa-IR')} ت</strong>
                                        </span>
                                      </div>
                                      <span className="text-sky-800 dark:text-sky-300 font-bold">
                                        نرخ هر واحد با بسته‌بندی: {rateWithPkg.toLocaleString('fa-IR')} ت
                                        {pkgPerUnit > 0 ? ` (+${pkgPerUnit.toLocaleString('fa-IR')} ت بسته‌بندی)` : ''}
                                      </span>
                                    </div>
                                  </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Live Formula Test Simulator */}
                            <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800 space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-stone-700 dark:text-stone-300">🧪 شبیه‌ساز تست مقدار:</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    dir="ltr"
                                    value={pricingSimQty}
                                    onChange={(e) => {
                                      const c = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                      const v = c === '' ? 1 : parseFloat(c);
                                      setPricingSimQty(Number.isFinite(v) ? v : 1);
                                    }}
                                    className="w-20 px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-mono font-bold text-center"
                                  />
                                  <span className="text-stone-500">{modalUnitPricingConfig.unitLabel}</span>
                                </div>
                                {simEval.commodityDiscountPercent > 0 && (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold tabular-nums">
                                    {simEval.commodityDiscountPercent}٪ تخفیف پله فعال
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-stone-100 dark:border-stone-800 text-[10.5px] tabular-nums">
                                <div className="p-1.5 rounded-lg bg-stone-50 dark:bg-stone-800/70">
                                  <div className="text-[9.5px] text-stone-500">نرخ هر واحد خالص کالا</div>
                                  <div className="font-bold text-emerald-800 dark:text-emerald-300">
                                    {simEval.appliedUnitRateToman.toLocaleString('fa-IR')} ت
                                  </div>
                                </div>
                                <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40">
                                  <div className="text-[9.5px] text-sky-700 dark:text-sky-300">نرخ هر واحد با بسته‌بندی</div>
                                  <div className="font-bold text-sky-900 dark:text-sky-200">
                                    {simEval.effectiveUnitWithPackagingToman.toLocaleString('fa-IR')} ت
                                  </div>
                                </div>
                                <div className="p-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30">
                                  <div className="text-[9.5px] text-emerald-700 dark:text-emerald-300">قیمت خالص کالا (تفکیکی)</div>
                                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                                    {simEval.commodityTotalToman.toLocaleString('fa-IR')} ت
                                  </div>
                                </div>
                                <div className="p-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30">
                                  <div className="text-[9.5px] text-amber-700 dark:text-amber-300">هزینه بسته‌بندی (تفکیکی)</div>
                                  <div className="font-bold text-amber-800 dark:text-amber-300">
                                    +{simEval.packagingTotalToman.toLocaleString('fa-IR')} ت
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center justify-between pt-1 text-[11px] font-bold tabular-nums">
                                <span className="text-stone-600 dark:text-stone-300">
                                  مقدار نهایی: {simEval.effectiveQty.toLocaleString('fa-IR')} {simEval.unitLabel}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-800 text-white">
                                  جمع کل کالا + بسته‌بندی: {simEval.subtotalToman.toLocaleString('fa-IR')} تومان
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Base Unit Price Panel (Dedicated to Fixed Packages Only) */}
                  <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
                          <span>📦 نرخ پایه هر واحد — بخش نرخ ثابت و بسته‌بندی‌های آماده (مجزا از فرمولی)</span>
                          <FieldHelpTooltip text="این نرخ پایه فقط مبنای محاسبه قیمت و درصد تخفیف بسته‌بندی‌های آماده (ثابت) است و تداخلی با نرخ پایه بخش فرمولی/پلکانی ندارد." />
                        </div>
                        <p className="text-[10px] text-emerald-800 dark:text-emerald-400 mt-0.5">
                          با تغییر این نرخ پایه، تنها محاسبات قیمت و تخفیف بسته‌های آماده پایین به‌روزرسانی می‌شوند (بخش فرمولی کاملاً مستقل باقی می‌ماند).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRecalcAllPackagesFromUnitPrice}
                        className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold shadow-xs"
                      >
                        🔄 بروزرسانی نرخ بسته‌های ثابت
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="flex items-center gap-1 text-[10px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                          <span>نرخ پایه هر واحد بخش ثابت (تومان)</span>
                          <FieldHelpTooltip text="قیمت مرجع هر واحد برای بسته‌بندی‌های ثابت (مستقل از نرخ پایه فرمولی)." />
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={modalBaseUnitPrice}
                          onChange={(e) => {
                            const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                            const val = cleaned === '' ? 0 : parseInt(cleaned, 10);
                            setModalBaseUnitPrice(val);
                            setModalPackaging((prev) =>
                              prev.map((p) => syncPackageMetricsFromPrice(p, p.priceToman, val))
                            );
                          }}
                          onFocus={(e) => e.target.select()}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 font-mono font-bold text-center"
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 text-[10px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                          <span>نام واحد بخش ثابت (کیلوگرم / لیتر / عدد)</span>
                          <FieldHelpTooltip text="واحد شمارش بسته‌بندی‌های آماده (مستقل از واحد بخش فرمولی)." />
                        </label>
                        <input
                          type="text"
                          value={modalBaseUnitLabel}
                          onChange={(e) => {
                            const v = e.target.value;
                            setModalBaseUnitLabel(v);
                          }}
                          placeholder="کیلوگرم"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 font-bold text-center"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                    <h4 className="font-bold text-stone-700 dark:text-stone-300">
                      لیست بسته‌بندی‌ها و نرخ‌ها ({modalPackaging.length} مورد):
                    </h4>
                    <div className="flex items-center gap-2 flex-wrap">
                      {modalPackaging.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setModalPackaging([])}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-[11px] flex items-center gap-1"
                        >
                          <span>🗑️</span>
                          <span>حذف همه بسته‌بندی‌ها</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const defaultWeight = 10;
                          const refPrice = modalBaseUnitPrice > 0 ? modalBaseUnitPrice * defaultWeight : 240000;
                          setModalPackaging((prev) => [
                            ...prev,
                            {
                              id: `pkg-${Date.now()}`,
                              title: `بسته ${defaultWeight} ${modalBaseUnitLabel || 'کیلوگرم'} جدید`,
                              weightOrVolume: `${defaultWeight} ${modalBaseUnitLabel || 'کیلوگرم'}`,
                              nominalWeightKg: defaultWeight,
                              priceToman: refPrice,
                              originalPriceToman: refPrice,
                              discountToman: 0,
                              discountPercent: 0,
                            },
                          ]);
                        }}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl text-[11px] shadow-xs flex items-center gap-1"
                      >
                        <span>➕</span>
                        <span>افزودن بسته‌بندی و نرخ جدید</span>
                      </button>
                    </div>
                  </div>

                  {modalPackaging.length === 0 && (
                    <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed">
                      ⓘ تمامی نرخ‌های بسته‌بندی آماده حذف شده‌اند. مشتریان تنها از طریق بخش <strong>«خرید مقدار دلخواه و پلکانی»</strong> بالا (در صورت فعال بودن) می‌توانند این محصول را سفارش دهند.
                    </div>
                  )}

                  <div className="space-y-3">
                    {modalPackaging.map((pkg, idx) => {
                      const expectedRef =
                        modalBaseUnitPrice > 0 && pkg.nominalWeightKg > 0
                          ? Math.round(modalBaseUnitPrice * pkg.nominalWeightKg)
                          : pkg.originalPriceToman || pkg.priceToman;
                      const effectiveUnitRate =
                        pkg.nominalWeightKg > 0 ? Math.round(pkg.priceToman / pkg.nominalWeightKg) : 0;
                      const calcDiscToman = expectedRef > pkg.priceToman ? expectedRef - pkg.priceToman : (pkg.discountToman || 0);
                      const calcDiscPct =
                        expectedRef > pkg.priceToman
                          ? Math.round(((expectedRef - pkg.priceToman) / expectedRef) * 1000) / 10
                          : pkg.discountPercent || 0;
                      const pkgOut = Boolean(pkg.isOutOfStock);

                      return (
                        <div
                          key={pkg.id}
                          className={`p-3.5 rounded-2xl border space-y-2.5 transition-colors ${
                            pkgOut
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                              : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400">
                                بسته / نرخ #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...modalPackaging];
                                  updated[idx] = { ...updated[idx], isOutOfStock: !pkgOut };
                                  setModalPackaging(updated);
                                }}
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                  pkgOut
                                    ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700'
                                    : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-200'
                                }`}
                              >
                                {pkgOut ? '✕ عدم موجودی (ناموجود)' : '✓ موجود در این نرخ'}
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveModalPackage(idx, -1)}
                                title="جابجایی به بالا"
                                className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-[10px] font-bold disabled:opacity-40 hover:bg-stone-100"
                              >
                                ▲ بالا
                              </button>
                              <button
                                type="button"
                                disabled={idx === modalPackaging.length - 1}
                                onClick={() => moveModalPackage(idx, 1)}
                                title="جابجایی به پایین"
                                className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 text-[10px] font-bold disabled:opacity-40 hover:bg-stone-100"
                              >
                                ▼ پایین
                              </button>
                              <label className="flex items-center gap-1 text-[10px] font-bold text-stone-600 dark:text-stone-300 cursor-pointer mr-1">
                                <input
                                  type="radio"
                                  name="popularPkg"
                                  checked={Boolean(pkg.isPopular)}
                                  onChange={() => {
                                    setModalPackaging((prev) =>
                                      prev.map((item, i) => ({ ...item, isPopular: i === idx }))
                                    );
                                  }}
                                  className="accent-emerald-700"
                                />
                                <span>پیش‌فرض / محبوب</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => setModalPackaging((prev) => prev.filter((_, i) => i !== idx))}
                                className="px-2 py-0.5 bg-red-50 text-red-700 rounded-lg text-[10px] font-bold border border-red-200 hover:bg-red-100"
                              >
                                حذف بسته
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                                عنوان کامل بسته‌بندی
                              </label>
                              <input
                                type="text"
                                value={pkg.title}
                                onChange={(e) => {
                                  const updated = [...modalPackaging];
                                  updated[idx] = { ...updated[idx], title: e.target.value };
                                  setModalPackaging(updated);
                                }}
                                placeholder="مثال: کیسه ۲۵ کیلوگرمی لمینت"
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-stone-500 mb-0.5">
                                برچسب وزن / حجم نمایشی
                              </label>
                              <input
                                type="text"
                                value={pkg.weightOrVolume}
                                onChange={(e) => {
                                  const updated = [...modalPackaging];
                                  updated[idx] = { ...updated[idx], weightOrVolume: e.target.value };
                                  setModalPackaging(updated);
                                }}
                                placeholder="۲۵ کیلوگرم"
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                            <div>
                              <label className="block text-[10px] text-stone-500 mb-0.5">
                                مقدار عددی ({modalBaseUnitLabel})
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={pkg.nominalWeightKg}
                                onChange={(e) => {
                                  const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                  const num = cleaned === '' ? 0 : parseFloat(cleaned);
                                  const validNum = Number.isFinite(num) ? num : 0;
                                  const updated = [...modalPackaging];
                                  const nextPkg = { ...updated[idx], nominalWeightKg: validNum };
                                  updated[idx] = syncPackageMetricsFromPrice(nextPkg, nextPkg.priceToman, modalBaseUnitPrice);
                                  setModalPackaging(updated);
                                }}
                                onFocus={(e) => e.target.select()}
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-mono text-center"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-stone-500 mb-0.5">
                                قیمت فروش بسته (تومان)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                value={pkg.priceToman}
                                onChange={(e) => {
                                  const cleaned = normalizeDigits(e.target.value).replace(/[^\d]/g, '');
                                  const newPrice = cleaned === '' ? 0 : parseInt(cleaned, 10);
                                  const updated = [...modalPackaging];
                                  updated[idx] = syncPackageMetricsFromPrice(updated[idx], newPrice, modalBaseUnitPrice);
                                  setModalPackaging(updated);
                                }}
                                onFocus={(e) => e.target.select()}
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-emerald-400 dark:border-emerald-700 text-xs font-mono font-bold text-center"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-stone-500 mb-0.5">
                                درصد تخفیف (%)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={calcDiscPct}
                                onChange={(e) => {
                                  const cleaned = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                                  const pct = cleaned === '' ? 0 : parseFloat(cleaned);
                                  const updated = [...modalPackaging];
                                  updated[idx] = syncPackageMetricsFromDiscountPct(
                                    updated[idx],
                                    Number.isFinite(pct) ? pct : 0,
                                    modalBaseUnitPrice
                                  );
                                  setModalPackaging(updated);
                                }}
                                onFocus={(e) => e.target.select()}
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-700 text-xs font-mono font-bold text-center text-amber-700 dark:text-amber-400"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-stone-500 mb-0.5">
                                نشان بسته (Badge)
                              </label>
                              <input
                                type="text"
                                value={pkg.badge || ''}
                                onChange={(e) => {
                                  const updated = [...modalPackaging];
                                  updated[idx] = { ...updated[idx], badge: e.target.value };
                                  setModalPackaging(updated);
                                }}
                                placeholder="پرفروش / تخفیف ویژه"
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs"
                              />
                            </div>
                          </div>

                          {/* Live unit price & discount summary */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-stone-700 text-[10px]">
                            <div className="flex items-center gap-3 text-stone-600 dark:text-stone-300">
                              <span>
                                قیمت مرجع واحد: <strong className="font-mono">{expectedRef.toLocaleString('fa-IR')} ت</strong>
                              </span>
                              {effectiveUnitRate > 0 && (
                                <span className="text-emerald-800 dark:text-emerald-400">
                                  فی هر {modalBaseUnitLabel}: <strong className="font-mono">{effectiveUnitRate.toLocaleString('fa-IR')} ت</strong>
                                </span>
                              )}
                            </div>
                            {calcDiscToman > 0 ? (
                              <span className="font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded font-mono">
                                تخفیف: {calcDiscToman.toLocaleString('fa-IR')} ت ({calcDiscPct}٪)
                              </span>
                            ) : (
                              <span className="text-stone-400">بدون تخفیف (نرخ استاندارد واحد)</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: TECHNICAL SPECS & HIGHLIGHTS EDITOR */}
              {editModalTab === 'specs' && (
                <div className="space-y-4">
                  {/* Technical Analysis Specs */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                          <span>جدول آنالیز آزمایشگاهی و مشخصات فنی محصول</span>
                          <FieldHelpTooltip text="شاخص‌های آزمایشگاهی (pH، اسید هیومیک، کربن آلی و...) که در صفحه محصول نمایش داده می‌شود." />
                        </h4>
                        <p className="text-[10px] text-stone-500">
                          این مقادیر مستقیماً در بخش «آنالیز فنی» برنامه مشتریان نمایش داده می‌شوند.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalSpecs((prev) => [...prev, { label: '', value: '' }])}
                        className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold"
                      >
                        ➕ افزودن ردیف آنالیز
                      </button>
                    </div>

                    {modalSpecs.length === 0 ? (
                      <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800 text-center text-stone-400 text-xs">
                        هنوز ردیف آنالیز فنی ثبت نشده است.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {modalSpecs.map((spec, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-stone-50 dark:bg-stone-800/60 p-2 rounded-xl border border-stone-200 dark:border-stone-700">
                            <input
                              type="text"
                              value={spec.label}
                              onChange={(e) => {
                                const next = [...modalSpecs];
                                next[idx] = { ...next[idx], label: e.target.value };
                                setModalSpecs(next);
                              }}
                              placeholder="عنوان شاخص (مثلاً pH یا اسید هیومیک)"
                              className="col-span-5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-bold"
                            />
                            <input
                              type="text"
                              value={spec.value}
                              onChange={(e) => {
                                const next = [...modalSpecs];
                                next[idx] = { ...next[idx], value: e.target.value };
                                setModalSpecs(next);
                              }}
                              placeholder="مقدار / نتیجه آزمایش"
                              className="col-span-6 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => setModalSpecs((prev) => prev.filter((_, i) => i !== idx))}
                              className="col-span-1 py-1.5 text-red-600 hover:bg-red-50 rounded-lg font-bold text-center"
                              title="حذف ردیف"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Product Highlights */}
                  <div className="space-y-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-stone-800 dark:text-stone-200">
                        ویژگی‌های کلیدی و مزایای محصول
                      </h4>
                      <button
                        type="button"
                        onClick={() => setModalHighlights((prev) => [...prev, ''])}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-stone-950 rounded-xl text-[11px] font-bold"
                      >
                        ➕ افزودن ویژگی
                      </button>
                    </div>

                    <div className="space-y-2">
                      {modalHighlights.map((hl, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-emerald-700 font-bold">✓</span>
                          <input
                            type="text"
                            value={hl}
                            onChange={(e) => {
                              const next = [...modalHighlights];
                              next[idx] = e.target.value;
                              setModalHighlights(next);
                            }}
                            placeholder="مزیت یا ویژگی کلیدی محصول..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setModalHighlights((prev) => prev.filter((_, i) => i !== idx))}
                            className="px-2 py-1 text-red-600 hover:bg-red-50 rounded-lg font-bold"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  onClick={handleSaveProductEdit}
                  className="flex-1 py-2.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow transition-all"
                >
                  {isCreatingProduct ? 'ثبت محصول جدید در پیش‌نویس سیستم' : 'ذخیره تغییرات در پیش‌نویس سیستم'}
                </button>
                <button
                  onClick={() => {
                    setEditingProductId(null);
                    setIsCreatingProduct(false);
                  }}
                  className="px-4 py-2.5 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-bold rounded-xl text-xs hover:bg-stone-200"
                >
                  انصراف
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Proforma Invoice Print Modal */}
      {invoiceToPrint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/70 backdrop-blur-xs text-right animate-fade-in printable-modal-backdrop" dir="rtl">
          <div className="bg-white text-stone-900 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-8 shadow-2xl border border-stone-200 relative printable-invoice-sheet">
            <button
              onClick={() => setInvoiceToPrint(null)}
              className="absolute left-6 top-6 w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 no-print"
            >
              ✕
            </button>

            {/* Invoice Header */}
            <div className="border-b-2 border-stone-900 pb-4 mb-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <img
                  src={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                  alt={activeStoreName}
                  onError={(e) => {
                    const fallback = resolvePublicAssetUrl('pwa-192x192.png');
                    if (!e.currentTarget.dataset.fallbackApplied) {
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = fallback;
                    }
                  }}
                  className="w-12 h-12 rounded-xl object-cover border border-stone-300 shrink-0"
                />
                <div>
                  <span className="text-xs font-bold text-emerald-800">پیش‌فاکتور فروش و بارگیری</span>
                  <h2 className="text-base font-bold mt-1">{activeStoreName}</h2>
                  <p className="text-[11px] text-stone-500">
                    {(() => {
                      const rawNote = settings.invoiceFooterNote?.trim();
                      const fallback = isIsiriStandardVisible(settings)
                        ? 'شماره استاندارد ملی ISIRI 13724 · پروانه بهره‌برداری جهاد کشاورزی'
                        : `عرضه مستقیم و تضمین اصالت از کارگاه تولیدی و زیست‌فناوری ${activeStoreName}`;
                      const text = rawNote || fallback;
                      return isIsiriStandardVisible(settings)
                        ? text
                        : text
                            .replace(/شماره استاندارد ملی\s*ISIRI\s*13724\s*[·•\-|]?\s*/gi, '')
                            .replace(/ISIRI\s*13724/gi, '')
                            .trim() || fallback;
                    })()}
                  </p>
                </div>
              </div>
              <div className="text-left font-mono text-xs shrink-0">
                <div className="font-sans font-bold text-stone-900">عنوان: سفارش تاریخ {invoiceToPrint.orderDate}</div>
                <div className="mt-0.5">شماره پیگیری: <strong>{invoiceToPrint.orderNumber}</strong></div>
              </div>
            </div>

            {/* Buyer & Delivery Info */}
            <div className="grid grid-cols-2 gap-4 bg-stone-50 p-4 rounded-xl text-xs mb-4">
              <div>
                <div><strong>نام خریدار:</strong> {invoiceToPrint.customerName}</div>
                <div className="mt-1"><strong>شماره تماس:</strong> <span className="font-mono">{invoiceToPrint.phoneNumber}</span></div>
                <div className="mt-1"><strong>مقصد:</strong> {invoiceToPrint.province} - {invoiceToPrint.city}</div>
                {invoiceToPrint.distanceKm ? (
                  <div className="mt-1 text-sky-900">
                    <strong>مسافت مسیر:</strong> حدود {invoiceToPrint.distanceKm.toLocaleString('fa-IR')} کیلومتر
                  </div>
                ) : null}
              </div>
              <div>
                <div><strong>روش حمل:</strong> {formatDeliveryMethodFa(invoiceToPrint.deliveryMethod)}</div>
                <div className="mt-1"><strong>کد رهگیری:</strong> {invoiceToPrint.trackingNumber || 'در حال بارگیری'}</div>
                <div className="mt-1"><strong>آدرس تخلیه:</strong> {invoiceToPrint.deliveryAddress}</div>
              </div>
            </div>

            {/* Invoice Table */}
            <table className="w-full text-xs text-right border-collapse mb-4">
              <thead>
                <tr className="border-b border-stone-300 bg-stone-100 font-bold">
                  <th className="p-2">ردیف</th>
                  <th className="p-2">شرح کالا</th>
                  <th className="p-2">بسته‌بندی</th>
                  <th className="p-2 text-center">تعداد</th>
                  <th className="p-2 text-left">قیمت واحد (تومان)</th>
                  <th className="p-2 text-left">مبلغ کل (تومان)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {invoiceToPrint.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="p-2">{idx + 1}</td>
                    <td className="p-2">
                      <div className="font-bold">{it.product.name}</div>
                      {it.selectedPackage.commodityTotalToman !== undefined && (
                        <div className="text-[10px] text-stone-500 mt-0.5 tabular-nums">
                          خالص کالا: {it.selectedPackage.commodityTotalToman.toLocaleString('fa-IR')} ت · بسته‌بندی: {(it.selectedPackage.packagingTotalToman || 0).toLocaleString('fa-IR')} ت
                        </div>
                      )}
                    </td>
                    <td className="p-2">{it.selectedPackage.weightOrVolume}</td>
                    <td className="p-2 text-center font-mono">{it.quantity}</td>
                    <td className="p-2 text-left font-mono">{it.unitPrice.toLocaleString('fa-IR')}</td>
                    <td className="p-2 text-left font-mono font-bold">{it.totalPrice.toLocaleString('fa-IR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="flex justify-end mb-6">
              <div className="w-72 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span>جمع اقلام:</span>
                  <span className="font-mono">{invoiceToPrint.subtotalToman.toLocaleString('fa-IR')} ت</span>
                </div>
                {invoiceToPrint.discountToman > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>تخفیف همکاری:</span>
                    <span className="font-mono">- {invoiceToPrint.discountToman.toLocaleString('fa-IR')} ت</span>
                  </div>
                )}
                {(invoiceToPrint.adminDiscountToman || 0) > 0 && (
                  <div className="flex justify-between text-amber-800 font-bold">
                    <span>
                      تخفیف ویژه مدیریت{invoiceToPrint.adminDiscountPercent ? ` (${invoiceToPrint.adminDiscountPercent}٪)` : ''}
                      {invoiceToPrint.adminDiscountNote ? ` (${invoiceToPrint.adminDiscountNote})` : ''}:
                    </span>
                    <span className="font-mono">- {(invoiceToPrint.adminDiscountToman || 0).toLocaleString('fa-IR')} ت</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>هزینه حمل و باربری (قیمت تخمینی):</span>
                  <span className="font-mono">{invoiceToPrint.shippingEstimateToman.toLocaleString('fa-IR')} ت</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-2 border-t border-stone-800 text-emerald-900">
                  <span>مبلغ قابل پرداخت:</span>
                  <span className="font-mono">{invoiceToPrint.finalPayableToman.toLocaleString('fa-IR')} تومان</span>
                </div>
              </div>
            </div>

            {/* Signatures & Store Logo Seal */}
            <div className="grid grid-cols-2 gap-8 pt-6 border-t border-stone-200 text-xs text-center items-center">
              <div className="flex flex-col items-center">
                <p className="font-bold mb-2">مهر معتبر فروشگاه و امور مالی</p>
                {(settings.enableInvoiceSeal ?? true) ? (
                  <StoreSealBadge
                    settings={settings}
                    appLogoSrc={resolveAssetOrApiUrl(settings.appLogoDataUrl, 'pwa-192x192.png')}
                    size="lg"
                  />
                ) : (
                  <div className="h-20 flex items-center justify-center text-stone-400 font-serif">
                    {activeStoreName}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <p className="font-bold">
                  تاییدیه مدیریت: {settings.managerFullName || 'مهندس علی وفایی'}
                </p>
                {settings.managerTitle && (
                  <p className="text-[11px] text-stone-500">{settings.managerTitle}</p>
                )}
                {settings.managerPhone && (
                  <p className="text-[10px] font-mono text-stone-500" dir="ltr">
                    {settings.managerPhone}
                  </p>
                )}
                {settings.managerAddress && (
                  <p className="text-[10px] text-stone-500 leading-relaxed">
                    📍 دفتر مدیریت: {settings.managerAddress}
                  </p>
                )}
                <div className="pt-2 text-emerald-800 font-bold">
                  تایید و آماده بارگیری ✓
                </div>
                {settings.managerBioNote && (
                  <p className="text-[10px] text-stone-500 leading-relaxed">
                    {settings.managerBioNote}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 no-print">
              <button
                onClick={() => window.print()}
                className="px-5 py-2.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow flex items-center gap-1.5"
              >
                <span>🖨️</span>
                <span>پرینت پیش‌فاکتور فروش</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice Clip Deletion Confirmation Modal (Single / Selected / All) */}
      {pendingDeleteVoiceRequest && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-xs text-right animate-fade-in no-print"
          dir="rtl"
        >
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-6 border border-rose-200 dark:border-rose-800 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300 flex items-center justify-center text-base shrink-0">
                  🗑️
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                    {pendingDeleteVoiceRequest.title}
                  </h3>
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                    تایید حذف فایل صوتی از استودیو و پایگاه داده
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingVoice}
                onClick={() => setPendingDeleteVoiceRequest(null)}
                className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-500 flex items-center justify-center text-xs shrink-0 disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              {pendingDeleteVoiceRequest.description}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                disabled={isDeletingVoice}
                onClick={() => setPendingDeleteVoiceRequest(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold text-xs disabled:opacity-50"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={isDeletingVoice}
                onClick={() => void executePendingVoiceDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-xs"
              >
                {isDeletingVoice ? 'در حال حذف...' : '🗑️ تایید و حذف دائمی'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Install / Destination Save Path Modal for Single & Bulk Voice Downloads */}
      {pendingDownloadRequest && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-xs text-right animate-fade-in no-print"
          dir="rtl"
        >
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-lg w-full p-6 border border-stone-200 dark:border-stone-700 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>📂</span>
                  <span>تعیین آدرس نصب و مسیر ذخیره‌سازی فایل‌های صوتی</span>
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  {pendingDownloadRequest.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingDownloadRequest(null);
                  setDownloadPathModalNotice(null);
                }}
                className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-500 flex items-center justify-center text-xs shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 p-3 space-y-1.5 text-[11px]">
              <div className="font-bold text-stone-700 dark:text-stone-300">
                پیش‌نمایش نام فارسی فایل‌ها ({pendingDownloadRequest.items.length} فایل):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pendingDownloadRequest.items.slice(0, 4).map((it) => (
                  <span
                    key={it.clipId}
                    className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 truncate max-w-[200px]"
                  >
                    {it.fileBaseName}.mp3
                  </span>
                ))}
                {pendingDownloadRequest.items.length > 4 && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                    + {pendingDownloadRequest.items.length - 4} فایل دیگر
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  عنوان پوشه / برچسب مسیر دلخواه برای دسته‌بندی دانلود:
                </label>
                <input
                  type="text"
                  value={customDownloadPathInput}
                  onChange={(e) => setCustomDownloadPathInput(e.target.value)}
                  placeholder="مثلاً: صوت-کارگاه-رُستار"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-semibold"
                />
                <p className="text-[10px] text-stone-400 mt-1">
                  در صورت دانلود استاندارد از مرورگر، این عنوان به‌همراه دسته‌بندی فایل در نام نهایی درج می‌شود تا پوشه دانلودهای شما مرتب بماند.
                </p>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={organizeByCategoryFolders}
                  onChange={(e) => setOrganizeByCategoryFolders(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>تفکیک منظم بر اساس بخش (معرفی-محصولات / نکات-طلایی / هواشناسی)</span>
              </label>
            </div>

            {downloadPathModalNotice && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed font-semibold">
                ⓘ {downloadPathModalNotice}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              {savedVoiceDirHandle && (
                <button
                  type="button"
                  onClick={() => executePendingVoiceDownloads('directory_handle')}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold text-xs shadow flex items-center justify-center gap-2"
                >
                  <span>💾</span>
                  <span>ذخیره مستقیم در پوشه انتخاب‌شده: «{savedVoiceDirHandle.name}»</span>
                </button>
              )}

              {supportsDirectoryPicker() && !isRunningInIframe() ? (
                <button
                  type="button"
                  onClick={() => executePendingVoiceDownloads('pick_directory')}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-2"
                >
                  <span>📂</span>
                  <span>
                    {savedVoiceDirHandle
                      ? 'تغییر آدرس نصب و انتخاب پوشه جدید روی سیستم'
                      : 'انتخاب پوشه مقصد روی سیستم (تعیین آدرس نصب)'}
                  </span>
                </button>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                  در این حالت مرورگر یا پیش‌نمایش داخل قاب، انتخاب مستقیم پوشه سیستم مسدود است؛ گزینه «دانلود مستقیم در پوشه پیش‌فرض مرورگر» را انتخاب کنید.
                </div>
              )}

              <button
                type="button"
                onClick={() => executePendingVoiceDownloads('browser_downloads')}
                className="w-full py-2.5 px-4 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 font-bold text-xs border border-stone-300 dark:border-stone-600 flex items-center justify-center gap-2"
              >
                <span>⬇️</span>
                <span>دانلود مستقیم در پوشه پیش‌فرض مرورگر (Downloads)</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
