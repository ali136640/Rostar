export interface PackageOption {
  id: string;
  title: string;
  weightOrVolume: string; // e.g. "۲۵ کیلوگرم" or "۲۰ لیتر"
  nominalWeightKg: number;
  priceToman: number;
  originalPriceToman?: number; // reference price from baseUnitPriceToman * nominalWeightKg
  discountToman?: number;
  discountPercent?: number; // percentage discount calculated against unit price
  badge?: string;
  isPopular?: boolean;
  isOutOfStock?: boolean;
  volumeLiters?: number;
  unitCommodityRateToman?: number;
  unitWithPackagingRateToman?: number;
  commodityTotalToman?: number;
  packagingTotalToman?: number;
  commodityDiscountPercent?: number;
}

export interface UnitPriceTier {
  id: string;
  minQty: number;
  maxQty?: number | null; // inclusive upper bound; if null/undefined => unlimited (بیش از ...)
  unitPriceToman: number;
  label?: string;
}

export interface UnitPricingConfig {
  enabled: boolean;
  pricingMode?: 'hybrid' | 'unit_tiered' | 'fixed_packages';
  unitLabel: string; // e.g. 'کیلوگرم', 'عدد', 'لیتر'
  baseUnitRateToman: number; // default base rate per unit before tier discounts
  packagingFeePerUnitToman?: number; // extra packaging cost added per unit (e.g. 50 ت/kg)
  packagingFeePerOrderToman?: number; // optional flat packaging/handling fee per order line
  stepQuantity: number; // e.g. 1, 5, 10, 25, 50
  minQuantity: number; // minimum custom order quantity in unitLabel
  maxQuantity?: number | null; // optional upper cap
  tiers: UnitPriceTier[];
}

export interface StoreProduct {
  id: string;
  slug?: string;
  name: string;
  category: string;
  categoryLabel: string;
  tagline: string;
  description: string;
  highlights: string[];
  specs: {
    label: string;
    value: string;
  }[];
  packagingOptions: PackageOption[];
  badge?: string;
  rating: number;
  reviewCount: number;
  deliveryTimeDays: string;
  colorScheme: 'emerald' | 'amber' | 'blue' | 'purple' | 'stone';
  // Unit-price based discount & tiered formula configuration
  baseUnitPriceToman?: number;
  baseUnitLabel?: string; // e.g. "کیلوگرم" or "لیتر" or "عدد"
  unitPricingConfig?: UnitPricingConfig;
  // Media, Voice & Visibility Fields
  imageUrl?: string;
  galleryImages?: { src: string; alt: string; caption?: string }[];
  galleryCustomInitialized?: boolean;
  showLabCertificate?: boolean;
  coaStandard?: string;
  coaBatchCode?: string;
  videoUrl?: string;
  videoTitle?: string;
  voiceIntroText?: string;
  voiceUpdatedAt?: string;
  isDisabled?: boolean;
  // Admin & Inventory Fields
  inStock: boolean;
  stockQuantity: number; // e.g. in bags or kg
  stockUnit: string; // e.g. "کیسه" or "تن" or "گالن"
  minOrderQuantity?: number;
  isCustomProduct?: boolean;
  isDeleted?: boolean;
}

export interface VoiceClip {
  id: string;
  kind: 'product' | 'tip' | 'weather';
  targetId: string;
  scriptText: string;
  audioBase64: string;
  mimeType: string;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface PendingCloudSyncFlags {
  settings: boolean;
  products: boolean;
  workshop: boolean;
  lastModifiedFa?: string;
}

export interface CartItem {
  id: string; // unique item id in cart (product.id + package.id)
  product: StoreProduct;
  selectedPackage: PackageOption;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export type OrderStatus = 
  | 'registered'       // در انتظار بررسی
  | 'confirmed'        // تایید و صدور پیش‌فاکتور
  | 'processing'       // در حال آماده‌سازی و بارگیری
  | 'shipped'          // تحویل باربری / راننده
  | 'delivered'        // تحویل نهایی مشتری
  | 'cancelled';       // لغو شده

export type DeliveryMethodId =
  | 'courier'
  | 'light_pickup'
  | 'heavy_pickup'
  | 'freight_terminal'
  | 'khavar_dedicated'
  | 'truck_dedicated'
  | 'trailer_dedicated'
  | 'pickup_factory';

export interface CouponCodeItem {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'fixed_toman';
  discountValue: number;
  minOrderToman?: number;
  maxDiscountToman?: number;
  expiresAt?: string;
  usageLimit?: number;
  usedCount?: number;
  active: boolean;
  publicVisible?: boolean;
  firstOrderOnly?: boolean;
  description?: string;
}

export interface LoyaltyClubTier {
  id: string;
  name: string;
  minPoints: number;
  discountPercent: number;
  badgeIcon: string;
  perks?: string;
}

export interface LoyaltyClubConfig {
  enabled: boolean;
  pointsPerTenThousandToman: number;
  pointsUnitToman?: number;
  autoApproveReviews: boolean;
  welcomeBonusPoints?: number;
  tiers: LoyaltyClubTier[];
}

export interface CustomerReviewItem {
  id: string;
  customerName: string;
  customerPhoneMasked?: string;
  provinceCity?: string;
  productId?: string;
  productName?: string;
  rating: number;
  comment: string;
  cropOrPlantName?: string;
  photoDataUrl?: string;
  createdAt: string;
  createdAtMs: number;
  approved: boolean;
  featured?: boolean;
  adminReply?: string;
  adminReplyAt?: string;
}

export interface CustomerQuestionItem {
  id: string;
  customerName: string;
  category?: 'orchard' | 'houseplants' | 'greenhouse' | 'soil' | 'shipping' | 'general';
  categoryLabel?: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  status: 'pending' | 'answered';
  showInFaq?: boolean;
  createdAt: string;
  createdAtMs: number;
  answeredAt?: string;
}

export interface CustomerOrder {
  orderNumber: string;
  orderDate: string;
  customerId?: string;
  customerName: string;
  phoneNumber: string;
  province: string;
  city: string;
  deliveryAddress: string;
  farmingType: 'orchard' | 'greenhouse' | 'farming' | 'houseplants' | 'industrial';
  deliveryMethod: DeliveryMethodId;
  items: CartItem[];
  totalWeightKg: number;
  subtotalToman: number;
  discountToman: number;
  couponCode?: string;
  couponDiscountToman?: number;
  loyaltyDiscountToman?: number;
  loyaltyDiscountPercent?: number;
  earnedPoints?: number;
  adminDiscountToman?: number;
  adminDiscountPercent?: number;
  adminDiscountNote?: string;
  shippingEstimateToman: number;
  distanceKm?: number;
  originCityLabel?: string;
  finalPayableToman: number;
  orderNotes?: string;
  status: OrderStatus;
  statusHistory?: {
    status: OrderStatus;
    timestamp: string;
    note?: string;
  }[];
  adminNotes?: string;
  trackingNumber?: string;
  paymentMethod?: 'proforma_invoice' | 'zarinpal' | 'idpay';
  paymentStatus?: 'unpaid' | 'pending' | 'pending_gateway' | 'paid' | 'failed';
  paymentGatewayRef?: string;
  paymentReceiptNote?: string;
  updatedAt?: string;
  updatedAtMs?: number;
}

export type AdminPermissionKey =
  | 'orders'
  | 'analytics'
  | 'products'
  | 'inventory'
  | 'production'
  | 'loyalty'
  | 'settings'
  | 'telegram'
  | 'backups'
  | 'audit'
  | 'users';

export interface UserAccount {
  id: string;
  username?: string;
  phoneNumber: string;
  password: string;
  fullName: string;
  role: 'customer' | 'operator' | 'admin';
  permissions?: AdminPermissionKey[];
  isSuspended?: boolean;
  province?: string;
  city?: string;
  address?: string;
  farmingType?: string;
  telegramLinked?: boolean;
  telegramUserId?: string;
  telegramUsername?: string;
  telegramFullName?: string;
  createdAt: string;
  updatedAtMs?: number;
}

export interface AuditLogEntry {
  id: string;
  timestampIso: string;
  timestampFa: string;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'operator' | 'system';
  action: string;
  entityType: 'auth' | 'user' | 'order' | 'product' | 'settings' | 'backup' | 'security' | 'payment' | 'telegram';
  entityId?: string;
  summary: string;
}

export interface ContactLeadItem {
  id: string;
  fullName: string;
  phoneNumber: string;
  provinceCity?: string;
  subject?: string;
  message: string;
  createdAt: string;
  createdAtMs: number;
  status?: 'new' | 'reviewed';
}

export interface StockNotificationItem {
  id: string;
  productId: string;
  productName: string;
  packageTitle?: string;
  phoneNumber: string;
  customerName?: string;
  createdAt: string;
  createdAtMs: number;
  notified?: boolean;
}

export interface NewsletterSubscriberItem {
  id: string;
  contact: string;
  channel: 'phone' | 'email';
  createdAt: string;
  createdAtMs: number;
}

export interface WorkshopConsultantItem {
  id: string;
  name: string;
  roleTitle: string;
  specialty?: string;
  phone: string;
  workingHours?: string;
  isActive?: boolean;
}

export interface WorkshopStoreSettings {
  storeName?: string;
  workshopName: string;
  appTagline?: string;
  appLogoDataUrl?: string;
  pwaAppName?: string;
  pwaAppIconDataUrl?: string;
  useLogoAsInvoiceSeal?: boolean;
  enableInvoiceSeal?: boolean;
  invoiceSealMode?: 'text_stamp' | 'custom_image' | 'logo';
  invoiceSealImageDataUrl?: string;
  invoiceSealTitle?: string;
  invoiceSealSubtitle?: string;
  invoiceSealCode?: string;
  invoiceSealColor?: string;
  trustBadgeMode?: 'app_logo' | 'custom_image' | 'invoice_seal';
  trustBadgeImageDataUrl?: string;
  trustBadgeTitle?: string;
  managerFullName?: string;
  managerTitle?: string;
  managerPhone?: string;
  managerEmail?: string;
  managerLicenseCode?: string;
  managerProvince?: string;
  managerCity?: string;
  managerProvinceCity?: string;
  managerAddress?: string;
  managerBioNote?: string;
  supportPhone: string;
  salesAdvisorName?: string;
  agronomistName: string;
  agronomistPhone: string;
  agronomistTitle: string;
  workshopConsultants?: WorkshopConsultantItem[];
  workshopAddress?: string;
  workingHours?: string;
  enamadId?: string;
  enamadLinkUrl?: string;
  enamadShowCode?: boolean;
  enamadDisplayCode?: string;
  enamadEmbedHtml?: string;
  adminUsername: string;
  adminPassword: string;
  minOrderNotice: string;
  storeHeroBadgeText?: string;
  paymentCardNumber?: string;
  paymentIban?: string;
  paymentCardHolder?: string;
  paymentBankName?: string;
  paymentTermsNotice?: string;
  invoiceFooterNote?: string;
  shippingSmallFee?: number;
  shippingLightPickupFee?: number;
  shippingHeavyPickupFee?: number;
  shippingMediumBaseFee?: number;
  shippingTonFee?: number;
  shippingKhavarBaseFee?: number;
  shippingTruckBaseFee?: number;
  shippingTrailerBaseFee?: number;
  shippingPerKgMediumRate?: number;
  shippingBulkTonDiscountPercent?: number;
  shippingBaseDistanceKm?: number;
  shippingPerKmPickupRate?: number;
  shippingPerKmHeavyPickupRate?: number;
  shippingPerKmPerTonRate?: number;
  freeShippingThresholdToman?: number;
  autoRecommendShipping?: boolean;
  enableCalculator?: boolean;
  showStockCountToCustomers?: boolean;
  coreAppVersion?: string;
  coreUpdateSummary?: string;
  githubPagesEnabled?: boolean;
  githubOwner?: string;
  githubRepo?: string;
  githubBranch?: string;
  githubCustomDomain?: string;
  githubApiBaseUrl?: string;
  githubOneWaySourcePushEnabled?: boolean;
  telegramMenuOpenUrl?: string;
  telegramWebAppUrl?: string;
  telegramShareBaseUrl?: string;
  telegramBotUsername?: string;
  telegramChannelId?: string;
  telegramChannelUrl?: string;
  instagramUsername?: string;
  instagramUrl?: string;
  androidAppDownloadUrl?: string;
  androidAppButtonLabel?: string;
  contentStudioLocalPath?: string;
  contentStudioFolderMode?: 'server_path' | 'browser_picker';
  seoTitleTemplate?: string;
  seoDefaultDescription?: string;
  seoKeywords?: string;
  seoOgImageUrl?: string;
  analyticsGa4Id?: string;
  analyticsMatomoUrl?: string;
  analyticsMatomoSiteId?: string;
  analyticsMetaPixelId?: string;
  admin2faEnabled?: boolean;
  admin2faMethod?: 'totp' | 'telegram' | 'both';
  couponCodes?: CouponCodeItem[];
  loyaltyClubConfig?: LoyaltyClubConfig;
  customerReviews?: CustomerReviewItem[];
  customerQuestions?: CustomerQuestionItem[];
  botCapabilities?: BotCapabilityItem[];
  botDeepLinks?: BotDeepLinkItem[];
  workshopLat?: number;
  workshopLng?: number;
  qualityGuaranteeTitle?: string;
  qualityGuaranteeSubtitle?: string;
  isiriStandardCode?: string;
  isiriBadgeEnabled?: boolean;
  showWorkshopQualityAssurance?: boolean;
  encyclopediaArticles?: EncyclopediaArticleItem[];
  smartAutoResponder?: SmartAutoResponderConfig;
  footerCopyrightText?: string;
  footerBottomCopyrightText?: string;
  footerAboutText?: string;
  footerContactHeading?: string;
  footerServicesHeading?: string;
  footerToolsHeading?: string;
  footerLegalHeading?: string;
  footerSocialHeading?: string;
  footerBadgeHeading?: string;
  footerNewsletterTitle?: string;
  footerSocialCardSubtitle?: string;
  footerTrustStripItems?: { id: string; title: string; subtitle: string }[];
  calculatorSectionTitle?: string;
  calculatorSectionSubtitle?: string;
  tipsSectionTitle?: string;
  tipsSectionSubtitle?: string;
  weatherSectionTitle?: string;
  weatherSectionSubtitle?: string;
  ordersSectionTitle?: string;
  ordersSectionSubtitle?: string;
  clubSectionTitle?: string;
  clubSectionSubtitle?: string;
  blogSectionTitle?: string;
  blogSectionSubtitle?: string;
  legalPagesContent?: Partial<
    Record<
      'about' | 'contact' | 'shipping' | 'returns' | 'terms' | 'privacy',
      { title?: string; heading?: string; body?: string; bullets?: string[] }
    >
  >;
  customFeatureSettings?: Record<string, string | number | boolean>;
  lastSyncedAt: string;
  autoRealtimeSync: boolean;
  updatedAt?: string;
  updatedAtMs?: number;
}

export interface EncyclopediaArticleItem {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  categoryLabel: string;
  coverImage: string;
  coverAlt: string;
  publishedAt: string;
  publishedDateIso: string;
  modifiedDateIso: string;
  readTimeMinutes: number;
  authorName: string;
  sources: string[];
  plainSummary: string[];
  scientificAnalysis: string[];
  sections?: {
    heading: string;
    paragraphs: string[];
    bullets?: string[];
    image?: string;
    imageAlt?: string;
    imageCaption?: string;
  }[];
  relatedProductIds: string[];
  isCustom?: boolean;
}

export interface SmartBotKeywordRule {
  id: string;
  keywords: string[];
  replyTemplate: string;
  sendDm: boolean;
  dmTemplate?: string;
  enabled: boolean;
}

export interface SmartAutoResponderConfig {
  enabled: boolean;
  reviewAutoSuggest: boolean;
  reviewAutoPublish: boolean;
  instagramCommentAutoReply: boolean;
  instagramDmAutoReply: boolean;
  instagramAutoPublishMode: 'queue' | 'auto_publish';
  agronomistPersona: string;
  useLiveProductCatalog: boolean;
  welcomeDmTemplate: string;
  cooldownMinutes: number;
  maxRepliesPerHour: number;
  instagramWebhookVerifyToken?: string;
  keywordRules: SmartBotKeywordRule[];
}

export interface BotReplyLogItem {
  id: string;
  platform: 'store_review' | 'instagram_comment' | 'instagram_dm';
  senderHandle: string;
  incomingText: string;
  generatedReply: string;
  dmText?: string;
  matchedRule?: string;
  commentId?: string;
  recipientId?: string;
  mediaId?: string;
  errorMessage?: string;
  status: 'queued' | 'published' | 'simulated' | 'logged_only' | 'failed';
  sourceEngine: 'ai' | 'rule_based';
  createdAt: string;
  createdAtMs: number;
}

export interface BotCapabilityItem {
  id: string;
  sectionKey?: string;
  icon?: string;
  title: string;
  description: string;
  enabled: boolean;
  actionType?: 'builtin' | 'webapp_tab' | 'custom_url' | 'text_reply';
  targetTab?: 'catalog' | 'calculator' | 'tips' | 'weather' | 'cart' | 'orders' | 'profile' | 'workshop_info';
  actionValue?: string;
  customUrl?: string;
  tgChannelUrl?: string;
  rowOrder?: number;
}

export interface BotDeepLinkItem {
  id: string;
  label: string;
  tab: 'catalog' | 'calculator' | 'tips' | 'weather' | 'cart' | 'orders' | 'profile' | 'workshop_info';
  query?: string;
  customUrl?: string;
  tgChannelUrl?: string;
  enabled?: boolean;
}

export type PlantCategory = 'orchard' | 'houseplants' | 'greenhouse' | 'farming';

export interface PlantProfile {
  id: string;
  name: string;
  aliases: string[];
  category: PlantCategory;
  categoryLabel: string;
  popular?: boolean;
  scientificDose: {
    // For orchards / trees
    vermiKgPerUnit?: number;
    compostKgPerUnit?: number;
    zeoliteKgPerUnit?: number;
    liquidTeaLiterPerUnit?: number;
    substrateKgPerUnit?: number;
    unitLabel: string; // e.g. "اصله درخت" or "گلدان متوسط" or "متر مربع"
    instructions: string;
    bestMonthsFa: string;
    comboStrategy: 'combo_all' | 'vermi_only' | 'houseplant_trio' | 'greenhouse_spray';
  };
}
