import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { Express, Request, RequestHandler, Response } from 'express';
import { getStoreProducts } from '../src/data/storefrontProducts';
import { COMPREHENSIVE_PLANT_PROFILES } from '../src/data/plantProfiles';
import { AGRICULTURAL_GOLDEN_TIPS, TIP_CATEGORIES } from '../src/data/agriculturalGoldenTips';
import { CONSULTANT_FAQ_ITEMS } from '../src/data/consultantFaq';
import { getCurrentPersianDate } from '../src/data/vermicompostData';
import { evaluateSmartShipping, formatDeliveryMethodFa, type ShippingOptionEvaluation } from '../src/utils/shippingEngine';
import {
  buildCustomWeightPackageOption,
  evaluateUnitPricing,
  formatTierRangeLabel,
  getTierDiscountPercent,
  normalizeUnitPricingConfig,
} from '../src/utils/pricingEngine';
import { DEFAULT_BOT_CAPABILITIES } from '../src/utils/botConfigDefaults';
import type {
  BotCapabilityItem,
  BotDeepLinkItem,
  CartItem,
  CustomerOrder,
  DeliveryMethodId,
  PackageOption,
  StoreProduct,
  WorkshopStoreSettings,
} from '../src/types/storefront';

const execFileAsync = promisify(execFile);

async function transcodeAudioBufferToTelegramOggOpus(inputBuffer: Buffer): Promise<Buffer | null> {
  if (!inputBuffer || inputBuffer.length === 0) return null;
  const tmpId = `tg_voice_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tmpIn = path.join(os.tmpdir(), `${tmpId}.input`);
  const tmpOut = path.join(os.tmpdir(), `${tmpId}.ogg`);
  try {
    fs.writeFileSync(tmpIn, inputBuffer);
    const ffmpegBin = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
    await execFileAsync(
      ffmpegBin,
      ['-y', '-i', tmpIn, '-vn', '-c:a', 'libopus', '-b:a', '36k', '-ar', '24000', '-ac', '1', '-application', 'voip', tmpOut],
      { timeout: 15000 }
    );
    if (fs.existsSync(tmpOut)) {
      const outBuf = fs.readFileSync(tmpOut);
      if (outBuf.length > 0) return outBuf;
    }
    return null;
  } catch {
    return null;
  } finally {
    try {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    } catch {
      // ignore cleanup error
    }
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch {
      // ignore cleanup error
    }
  }
}

export type TelegramTransportMode = 'polling' | 'webhook';

export interface TelegramBotPersistedConfig {
  botToken: string;
  botId?: number;
  botUsername?: string;
  botFirstName?: string;
  webAppUrl: string;
  menuOpenUrl?: string;
  mode: TelegramTransportMode;
  adminChatId: string;
  storageChatId?: string;
  enabled: boolean;
  webhookSecret: string;
  updatedAt?: string;
}

export interface TelegramSyncedSnapshot {
  settings: Partial<WorkshopStoreSettings>;
  productOverrides: Record<string, Partial<StoreProduct>>;
  orders: CustomerOrder[];
  vermiPricePerKg?: number;
  updatedAt: string;
}

export interface TelegramBotPublicStatus {
  hasToken: boolean;
  tokenMasked: string;
  enabled: boolean;
  isRunning: boolean;
  botVerified: boolean;
  conflictActive: boolean;
  conflictMessage: string | null;
  effectiveMode: 'polling' | 'webhook' | 'standby';
  mode: TelegramTransportMode;
  botId?: number;
  botUsername?: string;
  botFirstName?: string;
  botLink?: string;
  miniAppUrl?: string;
  menuOpenUrl?: string;
  webAppUrl: string;
  isWebAppUrlHttps: boolean;
  adminChatId: string;
  storageChatId: string;
  syncedProductsCount: number;
  syncedOrdersCount: number;
  knownUsersCount: number;
  lastError: string | null;
  lastUpdateAt: string | null;
}

export interface TelegramBotServerDeps {
  getAgriculturalWeather: (province: string, city: string) => Promise<any>;
  getConsultantReply: (question: string, context?: { city?: string; province?: string }) => Promise<string>;
  getProductVoiceClip?: (product: StoreProduct) => Promise<{
    buffer?: Buffer;
    mimeType?: string;
    scriptText: string;
  } | null>;
  getMediaBufferByFileId?: (fileId: string) => Promise<{
    buffer: Buffer;
    mimeType: string;
    filename: string;
  } | null>;
  onBotOrderCreated?: (order: CustomerOrder, telegramUserId?: number) => Promise<void> | void;
  onWebAppUrlConfigured?: (webAppUrl: string) => void;
  onPaymentReceiptReceived?: (receipt: {
    chatId: number;
    phoneNumber?: string;
    fullName?: string;
    username?: string;
    kind: 'photo' | 'document' | 'text';
    contentSummary: string;
  }) => CustomerOrder | null | void;
  onClientSyncState?: (input: {
    settings?: Partial<WorkshopStoreSettings>;
    productOverrides?: Record<string, Partial<StoreProduct>>;
    orders?: CustomerOrder[];
  }) => Promise<void> | void;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'telegram-bot-config.json');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'telegram-bot-state.json');
const PHONES_FILE = path.join(DATA_DIR, 'telegram-bot-phones.json');
const CARTS_FILE = path.join(DATA_DIR, 'telegram-bot-carts.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'telegram-bot-sessions.json');
const OFFSET_FILE = path.join(DATA_DIR, 'telegram-bot-offset.json');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const PRODUCT_IMAGES_DIR = path.join(PUBLIC_DIR, 'img', 'products');

const PRESET_CHECKOUT_CITIES: Array<{ province: string; city: string }> = [
  { province: 'تهران', city: 'تهران' },
  { province: 'البرز', city: 'کرج' },
  { province: 'فارس', city: 'شیراز' },
  { province: 'اصفهان', city: 'اصفهان' },
  { province: 'خراسان رضوی', city: 'مشهد' },
  { province: 'کرمان', city: 'رفسنجان' },
  { province: 'گیلان', city: 'رشت' },
  { province: 'مازندران', city: 'ساری' },
  { province: 'آذربایجان شرقی', city: 'تبریز' },
];

function createShortCartUid(): string {
  return crypto.randomBytes(4).toString('hex');
}

function makeShortProductRef(productId: string): string {
  return `h${crypto.createHash('sha1').update(String(productId || '')).digest('hex').slice(0, 10)}`;
}

const DEFAULT_PRODUCT_IMAGE_BY_ID: Record<string, string> = {
  'prod-vermicompost-grade-a': 'img/products/vermicompost-grade-a.webp',
  'prod-traditional-compost': 'img/products/thermo-compost.webp',
  'prod-worm-tea-liquid': 'img/products/vermi-tea-liquid.webp',
  'prod-zeolite-sugar-mesh': 'img/products/agricultural-zeolite.webp',
  'prod-coffee-substrate': 'img/products/coffee-zeolite-substrate.webp',
  'prod-live-earthworms': 'img/products/live-worm-starter.webp',
};

const DEFAULT_PRODUCT_IMAGE_BY_CATEGORY: Record<string, string> = {
  vermicompost: 'img/products/vermicompost-grade-a.webp',
  compost: 'img/products/thermo-compost.webp',
  liquid: 'img/products/vermi-tea-liquid.webp',
  mineral: 'img/products/agricultural-zeolite.webp',
  substrate: 'img/products/coffee-zeolite-substrate.webp',
  starter: 'img/products/live-worm-starter.webp',
};

interface BotCartEntry {
  uid: string;
  productId: string;
  packageId: string;
  quantity: number;
  customQty?: number;
}

interface BotCheckoutDraft {
  fullName?: string;
  phoneNumber?: string;
  province?: string;
  city?: string;
  deliveryAddress?: string;
  deliveryMethod?: CustomerOrder['deliveryMethod'];
  orderNotes?: string;
}

export interface TelegramVerifiedPhoneRecord {
  phoneNumber: string;
  fullName?: string;
  username?: string;
  updatedAt: string;
}

function normalizeIranPhoneNumber(raw: unknown): string {
  const converted = String(raw ?? '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[\s\-().]/g, '')
    .trim();
  if (!converted) return '';
  if (/^\+989\d{9}$/.test(converted)) return `0${converted.slice(3)}`;
  if (/^00989\d{9}$/.test(converted)) return `0${converted.slice(4)}`;
  if (/^989\d{9}$/.test(converted)) return `0${converted.slice(2)}`;
  if (/^9\d{9}$/.test(converted)) return `0${converted}`;
  return converted;
}

interface ChatSessionState {
  awaiting?:
    | 'consultant'
    | 'order_search'
    | 'weather_city'
    | 'payment_receipt'
    | 'product_search'
    | 'custom_prod_qty'
    | 'checkout_name'
    | 'checkout_phone'
    | 'checkout_city'
    | 'checkout_address'
    | 'checkout_notes'
    | null;
  checkoutStep?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | null;
  customQtyProductId?: string;
  quickWeatherCities?: string[];
  lastProvince?: string;
  lastCity?: string;
  checkoutDraft?: BotCheckoutDraft;
}

const TELEGRAM_MENU_BUTTON_LABEL = '\u200Eفروشگاه\u200E';

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatToman(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString('fa-IR')} تومان`;
}

function getTelegramHtmlVisibleLength(html: string): number {
  return String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:lt|gt|amp|quot);/g, ' ')
    .length;
}

function truncateTelegramHtmlSafely(html: string, maxVisibleChars = 940): string {
  const clean = String(html || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
  if (getTelegramHtmlVisibleLength(clean) <= maxVisibleChars) {
    return clean;
  }

  const tokens = clean.match(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^>]*)?>|&[a-zA-Z0-9#]+;|[\s\S]/g) || [];
  const openTags: string[] = [];
  let visibleCount = 0;
  let out = '';
  let truncated = false;
  const targetLimit = Math.max(40, maxVisibleChars - 1);

  for (const tok of tokens) {
    if (tok.startsWith('<') && tok.endsWith('>')) {
      const closeMatch = /^<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>$/.exec(tok);
      const openMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)(?:\s+[^>]*)?>$/.exec(tok);
      if (closeMatch) {
        const tag = closeMatch[1].toLowerCase();
        const idx = openTags.lastIndexOf(tag);
        if (idx >= 0) {
          openTags.splice(idx, 1);
          out += tok;
        }
      } else if (openMatch && !tok.endsWith('/>')) {
        openTags.push(openMatch[1].toLowerCase());
        out += tok;
      }
      continue;
    }

    const tokVisibleLen = 1;
    if (visibleCount + tokVisibleLen > targetLimit) {
      truncated = true;
      break;
    }
    out += tok;
    visibleCount += tokVisibleLen;
  }

  if (truncated) {
    out = out.replace(/[\s،:]+$/, '') + '…';
  }
  for (let i = openTags.length - 1; i >= 0; i--) {
    out += `</${openTags[i]}>`;
  }
  return out;
}

const convertedTelegramPhotoCache = new Map<string, { buffer: Buffer; mimeType: string; filename: string }>();

async function ensureTelegramCompatiblePhotoBuffer(
  buffer: Buffer,
  mimeType: string,
  filename: string
): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
  const mimeLower = String(mimeType || '').toLowerCase();
  const extLower = path.extname(filename || '').toLowerCase();
  if ((mimeLower === 'image/jpeg' || mimeLower === 'image/jpg' || mimeLower === 'image/png') && ['.jpg', '.jpeg', '.png'].includes(extLower)) {
    return { buffer, mimeType: mimeLower === 'image/jpg' ? 'image/jpeg' : mimeLower, filename };
  }

  const sha = crypto.createHash('sha256').update(buffer).digest('hex');
  const cached = convertedTelegramPhotoCache.get(sha);
  if (cached) {
    return cached;
  }

  const tmpId = `tg_img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inExt = extLower || (mimeLower.includes('webp') ? '.webp' : mimeLower.includes('png') ? '.png' : '.img');
  const tmpIn = path.join(os.tmpdir(), `${tmpId}${inExt}`);
  const tmpOut = path.join(os.tmpdir(), `${tmpId}.jpg`);

  try {
    fs.writeFileSync(tmpIn, buffer);
    const convertBin = fs.existsSync('/usr/bin/convert') ? '/usr/bin/convert' : 'convert';
    try {
      await execFileAsync(
        convertBin,
        [tmpIn, '-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-quality', '90', tmpOut],
        { timeout: 12000 }
      );
    } catch {
      const ffmpegBin = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
      await execFileAsync(ffmpegBin, ['-y', '-i', tmpIn, '-q:v', '3', tmpOut], { timeout: 12000 });
    }
    if (fs.existsSync(tmpOut)) {
      const outBuf = fs.readFileSync(tmpOut);
      if (outBuf.length > 0) {
        const baseName = path.basename(filename || 'product', extLower || undefined) || 'product';
        const result = {
          buffer: outBuf,
          mimeType: 'image/jpeg',
          filename: `${baseName}.jpg`,
        };
        if (convertedTelegramPhotoCache.size >= 40) {
          const oldestKey = convertedTelegramPhotoCache.keys().next().value;
          if (oldestKey) convertedTelegramPhotoCache.delete(oldestKey);
        }
        convertedTelegramPhotoCache.set(sha, result);
        return result;
      }
    }
  } catch {
    // keep original buffer if conversion tool is unavailable
  } finally {
    try {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch {
      // ignore
    }
  }

  return { buffer, mimeType: mimeType || 'image/jpeg', filename: filename || 'product.jpg' };
}

function fitButtonText(text: unknown, maxChars = 54): string {
  const normalized = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  const sliced = normalized.slice(0, Math.max(8, maxChars - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const cleanCut = lastSpace >= Math.floor(maxChars * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return `${cleanCut.trim()}…`;
}

function packAdaptiveButtons(buttons: any[], twoColMaxChars = 19): any[][] {
  const rows: any[][] = [];
  let pendingShort: any | null = null;
  for (const btn of buttons) {
    const labelLen = String(btn?.text || '').length;
    if (labelLen <= twoColMaxChars) {
      if (pendingShort) {
        rows.push([pendingShort, btn]);
        pendingShort = null;
      } else {
        pendingShort = btn;
      }
    } else {
      if (pendingShort) {
        rows.push([pendingShort]);
        pendingShort = null;
      }
      rows.push([btn]);
    }
  }
  if (pendingShort) {
    rows.push([pendingShort]);
  }
  return rows;
}

function maskToken(token: string): string {
  const trimmed = (token || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 12) return '********';
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-5)}`;
}

function isDeadLegacyAiStudioUrl(_urlStr: unknown): boolean {
  return false;
}

function sanitizeHttpsUrl(urlStr: unknown): string {
  const trimmed = String(urlStr || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\/ali136640\.github\.io\/fertilierstore$/i.test(trimmed)) {
    return 'https://ali136640.github.io/Rostar';
  }
  return isHttpsUrl(trimmed) ? trimmed : '';
}

function sanitizeMenuOpenUrl(urlStr: unknown): string {
  const trimmed = String(urlStr || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\/ali136640\.github\.io\/(?:fertilierstore|rostar)\/?$/i.test(trimmed)) {
    return 'https://ali136640.github.io/Rostar/';
  }
  if (!isHttpsUrl(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.endsWith('.github.io')) {
      const pathClean = parsed.pathname.replace(/\/+$/, '');
      if (pathClean && !pathClean.includes('.')) {
        parsed.pathname = `${pathClean}/`;
        return parsed.toString();
      }
    }
    return trimmed;
  } catch {
    return '';
  }
}

function isHttpsUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function appendQueryParams(baseUrl: string, params: Record<string, string>): string {
  try {
    const u = new URL(baseUrl);
    for (const [k, v] of Object.entries(params)) {
      if (v) u.searchParams.set(k, v);
    }
    return u.toString();
  } catch {
    return baseUrl;
  }
}

function buildUrlOrWebAppButton(text: string, rawUrl: string): { text: string; url?: string; web_app?: { url: string } } {
  const clean = rawUrl.trim();
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    if (host === 't.me' || host.endsWith('.t.me') || host === 'telegram.me') {
      return { text, url: clean };
    }
    parsed.searchParams.set('view', 'mini');
    return { text, web_app: { url: parsed.toString() } };
  } catch {
    // ignore parse failure
  }
  return { text, web_app: { url: clean } };
}

function ensureDataDir(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore fs errors
  }
}

function formatOrderStatusFa(status: string): string {
  switch (status) {
    case 'registered':
      return '🟡 ثبت اولیه (در انتظار بررسی کارگاه)';
    case 'confirmed':
      return '🔵 تایید و صدور پیش‌فاکتور فروش';
    case 'processing':
      return '🟣 در حال آماده‌سازی و بارگیری';
    case 'shipped':
      return '🚚 تحویل باربری / در مسیر ارسال';
    case 'delivered':
      return '🟢 تحویل نهایی به خریدار';
    case 'cancelled':
      return '🔴 لغو شده';
    default:
      return status || 'در حال پیگیری';
  }
}

function stripUndefinedFields<T extends Record<string, any>>(obj: T): Partial<T> {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as Partial<T>;
}

function mergeCatalogProducts(snapshot: TelegramSyncedSnapshot): StoreProduct[] {
  const vermiPrice =
    typeof snapshot.vermiPricePerKg === 'number' && snapshot.vermiPricePerKg > 0
      ? snapshot.vermiPricePerKg
      : 24000;
  const base = getStoreProducts(vermiPrice);
  const overrides = snapshot.productOverrides || {};
  const result: StoreProduct[] = [];
  const baseIds = new Set<string>();

  for (const p of base) {
    baseIds.add(p.id);
    const ov = overrides[p.id];
    if (ov?.isDeleted) continue;
    const cleanOv = ov ? stripUndefinedFields(ov) : undefined;
    const merged: StoreProduct = cleanOv ? ({ ...p, ...cleanOv } as StoreProduct) : p;
    if (!merged.isDisabled) {
      result.push(merged);
    }
  }

  for (const [id, ov] of Object.entries(overrides)) {
    if (!baseIds.has(id) && ov && !ov.isDeleted && !ov.isDisabled) {
      result.push({
        id,
        name: ov.name || 'محصول کارگاه',
        category: ov.category || 'vermicompost',
        categoryLabel: ov.categoryLabel || 'محصولات کارگاه',
        tagline: ov.tagline || '',
        description: ov.description || '',
        highlights: Array.isArray(ov.highlights) ? ov.highlights : [],
        specs: Array.isArray(ov.specs) ? ov.specs : [],
        packagingOptions: Array.isArray(ov.packagingOptions) ? ov.packagingOptions : [],
        rating: ov.rating ?? 4.9,
        reviewCount: ov.reviewCount ?? 1,
        deliveryTimeDays: ov.deliveryTimeDays || '۱ الی ۳ روز کاری',
        colorScheme: ov.colorScheme || 'emerald',
        inStock: ov.inStock ?? true,
        stockQuantity: ov.stockQuantity ?? 50,
        stockUnit: ov.stockUnit || 'کیسه',
        ...ov,
      });
    }
  }

  return result;
}

class TelegramStoreBotService {
  private config: TelegramBotPersistedConfig;
  private snapshot: TelegramSyncedSnapshot;
  private deps: TelegramBotServerDeps;
  private isPollingRunning = false;
  private pollingAbortController: AbortController | null = null;
  private pollingTimer: ReturnType<typeof setTimeout> | null = null;
  private pollingGen = 0;
  private pollInFlight = false;
  private consecutive409 = 0;
  private updateOffset = 0;
  private botVerified = false;
  private conflictActive = false;
  private conflictMessage: string | null = null;
  private lastError: string | null = null;
  private lastUpdateAt: string | null = null;
  private knownChatIds = new Set<number>();
  private syncedMenuChats = new Set<number>();
  private chatSessions = new Map<number, ChatSessionState>();
  private chatLocks = new Map<number, Promise<void>>();
  private checkoutSubmittingChats = new Set<number>();
  private userPhones: Record<string, TelegramVerifiedPhoneRecord> = {};
  private botCarts: Record<string, BotCartEntry[]> = {};
  private processedUpdateIds = new Set<number>();
  private processedUpdateIdOrder: number[] = [];
  private processedCallbackIds = new Set<string>();
  private processedCallbackIdOrder: string[] = [];

  private async withChatLock(chatId: number, fn: () => Promise<void>): Promise<void> {
    const prev = this.chatLocks.get(chatId) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const queued = prev.then(() => gate);
    this.chatLocks.set(chatId, queued);
    try {
      await prev;
      await fn();
    } finally {
      release();
      if (this.chatLocks.get(chatId) === queued) {
        this.chatLocks.delete(chatId);
      }
    }
  }

  constructor(deps: TelegramBotServerDeps) {
    this.deps = deps;
    this.config = this.loadConfig();
    this.snapshot = this.loadSnapshot();
    this.userPhones = this.loadUserPhones();
    this.botCarts = this.loadBotCarts();
    this.loadUpdateOffsetState();
    this.loadChatSessions();
  }

  private loadUpdateOffsetState(): void {
    try {
      if (fs.existsSync(OFFSET_FILE)) {
        const raw = fs.readFileSync(OFFSET_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.updateOffset === 'number' && Number.isFinite(parsed.updateOffset) && parsed.updateOffset > 0) {
            this.updateOffset = parsed.updateOffset;
          }
          if (Array.isArray(parsed.processedUpdateIds)) {
            const recent = parsed.processedUpdateIds
              .filter((x: unknown): x is number => typeof x === 'number' && Number.isFinite(x))
              .slice(-400);
            this.processedUpdateIdOrder = recent;
            this.processedUpdateIds = new Set(recent);
          }
        }
      }
    } catch {
      // ignore corrupted offset file
    }
  }

  private saveUpdateOffsetState(): void {
    ensureDataDir();
    try {
      const tmp = `${OFFSET_FILE}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({
          updateOffset: this.updateOffset,
          processedUpdateIds: this.processedUpdateIdOrder.slice(-400),
          updatedAt: new Date().toISOString(),
        }),
        'utf8'
      );
      fs.renameSync(tmp, OFFSET_FILE);
    } catch {
      // ignore non-fatal write error
    }
  }

  private claimUpdateForProcessing(update: any): boolean {
    if (!update || typeof update !== 'object') return false;
    const updateId = typeof update.update_id === 'number' ? update.update_id : null;
    if (updateId !== null) {
      if (this.processedUpdateIds.has(updateId)) {
        return false;
      }
      this.processedUpdateIds.add(updateId);
      this.processedUpdateIdOrder.push(updateId);
      if (this.processedUpdateIdOrder.length > 400) {
        const dropped = this.processedUpdateIdOrder.shift();
        if (dropped !== undefined) this.processedUpdateIds.delete(dropped);
      }
      if (updateId >= this.updateOffset) {
        this.updateOffset = updateId + 1;
      }
      this.saveUpdateOffsetState();
    }
    const cqId = update.callback_query?.id ? String(update.callback_query.id) : '';
    if (cqId) {
      if (this.processedCallbackIds.has(cqId)) {
        return false;
      }
      this.processedCallbackIds.add(cqId);
      this.processedCallbackIdOrder.push(cqId);
      if (this.processedCallbackIdOrder.length > 300) {
        const droppedCq = this.processedCallbackIdOrder.shift();
        if (droppedCq !== undefined) this.processedCallbackIds.delete(droppedCq);
      }
    }
    return true;
  }

  private loadConfig(): TelegramBotPersistedConfig {
    let loaded: Partial<TelegramBotPersistedConfig> = {};
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        loaded = JSON.parse(raw) || {};
      }
    } catch {
      // ignore corrupted file
    }

    const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const envAdminChat = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
    const envStorageChat = (process.env.TELEGRAM_STORAGE_CHAT_ID || '').trim();

    return {
      botToken: (loaded.botToken || envToken || '').trim(),
      botId: loaded.botId,
      botUsername: loaded.botUsername,
      botFirstName: loaded.botFirstName,
      webAppUrl: sanitizeHttpsUrl(loaded.webAppUrl),
      menuOpenUrl: sanitizeMenuOpenUrl(loaded.menuOpenUrl),
      mode: loaded.mode === 'webhook' ? 'webhook' : 'polling',
      adminChatId: (loaded.adminChatId || envAdminChat || '').trim(),
      storageChatId: (loaded.storageChatId || envStorageChat || '').trim(),
      enabled: typeof loaded.enabled === 'boolean' ? loaded.enabled : Boolean(loaded.botToken || envToken),
      webhookSecret: loaded.webhookSecret || crypto.randomBytes(16).toString('hex'),
      updatedAt: loaded.updatedAt,
    };
  }

  private saveConfig(): void {
    ensureDataDir();
    try {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2), 'utf8');
    } catch {
      // ignore write failure
    }
  }

  private loadSnapshot(): TelegramSyncedSnapshot {
    try {
      if (fs.existsSync(SNAPSHOT_FILE)) {
        const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            settings: parsed.settings || {},
            productOverrides: parsed.productOverrides || {},
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            updatedAt: parsed.updatedAt || new Date().toISOString(),
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      settings: {},
      productOverrides: {},
      orders: [],
      updatedAt: new Date().toISOString(),
    };
  }

  private saveSnapshot(): void {
    ensureDataDir();
    try {
      fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(this.snapshot, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  private loadUserPhones(): Record<string, TelegramVerifiedPhoneRecord> {
    try {
      if (fs.existsSync(PHONES_FILE)) {
        const raw = fs.readFileSync(PHONES_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, TelegramVerifiedPhoneRecord>;
        }
      }
    } catch {
      // ignore
    }
    return {};
  }

  private saveUserPhones(): void {
    ensureDataDir();
    try {
      fs.writeFileSync(PHONES_FILE, JSON.stringify(this.userPhones, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  private loadBotCarts(): Record<string, BotCartEntry[]> {
    try {
      if (fs.existsSync(CARTS_FILE)) {
        const raw = fs.readFileSync(CARTS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const out: Record<string, BotCartEntry[]> = {};
          for (const [k, list] of Object.entries(parsed)) {
            if (!Array.isArray(list)) continue;
            out[k] = list
              .filter((e: any) => e && e.productId && e.packageId)
              .map((e: any) => ({
                uid: typeof e.uid === 'string' && e.uid ? e.uid : createShortCartUid(),
                productId: String(e.productId),
                packageId: String(e.packageId),
                quantity: Math.max(1, Number(e.quantity) || 1),
                ...(typeof e.customQty === 'number' && e.customQty > 0 ? { customQty: e.customQty } : {}),
              }));
          }
          return out;
        }
      }
    } catch {
      // ignore
    }
    return {};
  }

  private saveBotCarts(): void {
    ensureDataDir();
    try {
      for (const k of Object.keys(this.botCarts)) {
        if (!Array.isArray(this.botCarts[k]) || this.botCarts[k].length === 0) {
          delete this.botCarts[k];
        }
      }
      const tmpFile = `${CARTS_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.botCarts, null, 2), 'utf8');
      fs.renameSync(tmpFile, CARTS_FILE);
    } catch {
      try {
        fs.writeFileSync(CARTS_FILE, JSON.stringify(this.botCarts, null, 2), 'utf8');
      } catch {
        // ignore
      }
    }
  }

  private loadChatSessions(): void {
    try {
      if (fs.existsSync(SESSIONS_FILE)) {
        const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            const cid = Number(k);
            if (Number.isFinite(cid) && v && typeof v === 'object') {
              this.chatSessions.set(cid, v as ChatSessionState);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  private saveChatSessions(): void {
    ensureDataDir();
    try {
      const obj: Record<string, ChatSessionState> = {};
      for (const [cid, st] of this.chatSessions.entries()) {
        if (st && (st.awaiting || st.checkoutStep || st.checkoutDraft || st.customQtyProductId)) {
          obj[String(cid)] = st;
        }
      }
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }

  private resolveProductFromRef(ref: string, catalog?: StoreProduct[]): StoreProduct | undefined {
    const list = catalog || mergeCatalogProducts(this.snapshot);
    const trimmed = String(ref || '').trim();
    if (!trimmed) return undefined;
    return list.find((p) => p.id === trimmed || makeShortProductRef(p.id) === trimmed);
  }

  private getChatCart(chatId: number): BotCartEntry[] {
    return this.botCarts[String(chatId)] || [];
  }

  private getChatCartItemCount(chatId: number): number {
    return this.getChatCart(chatId).reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
  }

  private addToChatCart(
    chatId: number,
    productId: string,
    packageId: string,
    quantity = 1,
    customQty?: number
  ): void {
    const key = String(chatId);
    const list = [...(this.botCarts[key] || [])];
    const idx = list.findIndex(
      (x) =>
        x.productId === productId &&
        x.packageId === packageId &&
        (x.customQty || 0) === (customQty || 0)
    );
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        uid: list[idx].uid || createShortCartUid(),
        quantity: list[idx].quantity + Math.max(1, quantity),
      };
    } else {
      list.push({
        uid: createShortCartUid(),
        productId,
        packageId,
        quantity: Math.max(1, quantity),
        ...(customQty && customQty > 0 ? { customQty } : {}),
      });
    }
    this.botCarts[key] = list;
    this.saveBotCarts();
  }

  private updateChatCartByUid(chatId: number, uid: string, delta: number): void {
    const key = String(chatId);
    const list = [...(this.botCarts[key] || [])];
    const idx = list.findIndex((x) => x.uid === uid);
    if (idx < 0) return;
    const nextQty = (list[idx].quantity || 1) + delta;
    if (nextQty <= 0) {
      list.splice(idx, 1);
    } else {
      list[idx] = { ...list[idx], quantity: nextQty };
    }
    if (list.length === 0) {
      delete this.botCarts[key];
    } else {
      this.botCarts[key] = list;
    }
    this.saveBotCarts();
  }

  private updateChatCartIndexQty(chatId: number, idx: number, delta: number): void {
    const key = String(chatId);
    const list = [...(this.botCarts[key] || [])];
    if (idx < 0 || idx >= list.length) return;
    const nextQty = (list[idx].quantity || 1) + delta;
    if (nextQty <= 0) {
      list.splice(idx, 1);
    } else {
      list[idx] = { ...list[idx], quantity: nextQty };
    }
    if (list.length === 0) {
      delete this.botCarts[key];
    } else {
      this.botCarts[key] = list;
    }
    this.saveBotCarts();
  }

  private clearChatCart(chatId: number): void {
    delete this.botCarts[String(chatId)];
    this.saveBotCarts();
  }

  private resolveChatCartSummary(
    chatId: number,
    deliveryMethodOverride?: CustomerOrder['deliveryMethod']
  ): {
    items: CartItem[];
    itemUids: string[];
    totalWeightKg: number;
    estimatedVolumeM3: number;
    tonnage: number;
    vehicleClassLabel: string;
    recommendedMethod: DeliveryMethodId;
    shippingOptions: ShippingOptionEvaluation[];
    shippingFormulaSummaryFa: string;
    subtotalToman: number;
    discountToman: number;
    shippingEstimateToman: number;
    freeShippingApplied: boolean;
    distanceKm: number;
    distanceOriginLabel: string;
    distanceNoteFa: string;
    finalPayableToman: number;
  } {
    const entries = this.getChatCart(chatId);
    const catalog = mergeCatalogProducts(this.snapshot);
    const items: CartItem[] = [];
    const itemUids: string[] = [];
    let subtotalToman = 0;
    let totalWeightKg = 0;
    let discountToman = 0;

    for (const entry of entries) {
      const prod = catalog.find((p) => p.id === entry.productId);
      if (!prod || !prod.inStock) continue;

      let pkg: PackageOption | undefined;
      if (entry.customQty && entry.customQty > 0) {
        pkg = buildCustomWeightPackageOption(prod, entry.customQty).packageOption;
      } else {
        pkg = (prod.packagingOptions || []).find((o) => o.id === entry.packageId);
      }

      if (!pkg || pkg.isOutOfStock) continue;
      const qty = Math.max(1, Number(entry.quantity) || 1);
      const lineTotal = pkg.priceToman * qty;
      const pkgDiscount =
        pkg.originalPriceToman && pkg.originalPriceToman > pkg.priceToman
          ? (pkg.originalPriceToman - pkg.priceToman) * qty
          : (pkg.discountToman || 0) * qty;
      subtotalToman += lineTotal;
      discountToman += pkgDiscount;
      totalWeightKg += (pkg.nominalWeightKg || 0) * qty;
      itemUids.push(entry.uid || createShortCartUid());
      items.push({
        id: `${prod.id}-${pkg.id}`,
        product: { ...prod, imageUrl: prod.imageUrl?.startsWith('data:') ? '' : prod.imageUrl },
        selectedPackage: pkg,
        quantity: qty,
        unitPrice: pkg.priceToman,
        totalPrice: lineTotal,
      });
    }

    const draft = this.getSession(chatId)?.checkoutDraft;
    const explicitMethod = deliveryMethodOverride || draft?.deliveryMethod;

    const smart = evaluateSmartShipping({
      items,
      totalWeightKg,
      subtotalToman,
      selectedMethod: explicitMethod,
      settings: this.snapshot.settings || {},
      destinationProvince: draft?.province,
      destinationCity: draft?.city,
    });

    return {
      items,
      itemUids,
      totalWeightKg: smart.dimensions.actualWeightKg,
      estimatedVolumeM3: smart.dimensions.estimatedVolumeM3,
      tonnage: smart.dimensions.tonnage,
      vehicleClassLabel: smart.dimensions.vehicleClassLabel,
      recommendedMethod: smart.recommendedMethod,
      shippingOptions: smart.options,
      shippingFormulaSummaryFa: smart.selectedOption.formulaSummaryFa,
      subtotalToman,
      discountToman,
      shippingEstimateToman: smart.shippingEstimate,
      freeShippingApplied: smart.freeShippingApplied,
      distanceKm: smart.distanceKm,
      distanceOriginLabel: smart.distanceOriginLabel,
      distanceNoteFa: smart.distanceNoteFa,
      finalPayableToman: subtotalToman + smart.shippingEstimate,
    };
  }

  private setVerifiedUserPhone(
    telegramUserId: number | string,
    rawPhone: string,
    meta?: { fullName?: string; username?: string }
  ): string {
    const normalized = normalizeIranPhoneNumber(rawPhone);
    if (!normalized) return '';
    const key = String(telegramUserId);
    this.userPhones[key] = {
      phoneNumber: normalized,
      fullName: meta?.fullName || this.userPhones[key]?.fullName,
      username: meta?.username || this.userPhones[key]?.username,
      updatedAt: new Date().toISOString(),
    };
    this.saveUserPhones();
    return normalized;
  }

  private getWorkshopName(): string {
    const raw =
      this.snapshot.settings.storeName?.trim() ||
      this.snapshot.settings.workshopName?.trim() ||
      '';
    if (!raw || /صفری|گروه\s*تولیدی.*مهندس/i.test(raw)) {
      return 'روستار';
    }
    return raw;
  }

  private getEffectiveWebAppUrl(): string {
    if (typeof this.snapshot.settings?.telegramWebAppUrl === 'string') {
      return sanitizeHttpsUrl(this.snapshot.settings.telegramWebAppUrl);
    }
    return sanitizeHttpsUrl(this.config.webAppUrl);
  }

  private getEffectiveMenuOpenUrl(): string {
    if (typeof this.snapshot.settings?.telegramMenuOpenUrl === 'string') {
      const dedicated = sanitizeMenuOpenUrl(this.snapshot.settings.telegramMenuOpenUrl);
      if (dedicated) return dedicated;
      return this.getEffectiveWebAppUrl();
    }
    const dedicatedFromConfig = sanitizeMenuOpenUrl(this.config.menuOpenUrl);
    if (dedicatedFromConfig) return dedicatedFromConfig;
    return this.getEffectiveWebAppUrl();
  }

  private async tgCall<T = any>(
    method: string,
    body?: Record<string, unknown>,
    tokenOverride?: string,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; result?: T; description?: string; error_code?: number }> {
    const token = (tokenOverride ?? this.config.botToken).trim();
    if (!token) {
      return { ok: false, description: 'توکن ربات تلگرام تنظیم نشده است.' };
    }
    const url = `https://api.telegram.org/bot${token}/${method}`;
    const resp = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: signal || AbortSignal.timeout(32000),
    });
    const json = (await resp.json().catch(() => null)) as any;
    if (!json || typeof json !== 'object') {
      return { ok: false, description: `پاسخ نامعتبر از سرور تلگرام (HTTP ${resp.status})` };
    }
    return json;
  }

  private async isPublicWebhookReachable(baseUrl: string): Promise<boolean> {
    if (!isHttpsUrl(baseUrl)) return false;
    try {
      const probeUrl = `${baseUrl.replace(/\/+$/, '')}/api/app-version`;
      const resp = await fetch(probeUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      if ([301, 302, 303, 307, 308, 401, 403].includes(resp.status)) {
        return false;
      }
      const ct = String(resp.headers.get('content-type') || '').toLowerCase();
      return resp.ok && ct.includes('application/json');
    } catch {
      return false;
    }
  }

  public getStatus(): TelegramBotPublicStatus {
    const products = mergeCatalogProducts(this.snapshot);
    const webAppUrl = this.getEffectiveWebAppUrl();
    const botUsername = this.config.botUsername;
    const isRunning =
      this.config.enabled &&
      Boolean(this.config.botToken) &&
      (this.botVerified || this.config.mode === 'webhook' || this.isPollingRunning);
    const effectiveMode: 'polling' | 'webhook' | 'standby' =
      this.config.mode === 'polling' && this.conflictActive ? 'standby' : this.config.mode;

    return {
      hasToken: Boolean(this.config.botToken),
      tokenMasked: maskToken(this.config.botToken),
      enabled: this.config.enabled,
      isRunning,
      botVerified: this.botVerified,
      conflictActive: this.conflictActive,
      conflictMessage: this.conflictMessage,
      effectiveMode,
      mode: this.config.mode,
      botId: this.config.botId,
      botUsername,
      botFirstName: this.config.botFirstName,
      botLink: botUsername ? `https://t.me/${botUsername}` : undefined,
      miniAppUrl: botUsername ? `https://t.me/${botUsername}` : undefined,
      menuOpenUrl: this.getEffectiveMenuOpenUrl(),
      webAppUrl,
      isWebAppUrlHttps: isHttpsUrl(webAppUrl),
      adminChatId: this.config.adminChatId,
      storageChatId: this.config.storageChatId || '',
      syncedProductsCount: products.length,
      syncedOrdersCount: this.snapshot.orders.length,
      knownUsersCount: this.knownChatIds.size,
      lastError: this.lastError,
      lastUpdateAt: this.lastUpdateAt,
    };
  }

  public getBotToken(): string {
    return (this.config.botToken || '').trim();
  }

  public getAdminChatId(): string {
    return (this.config.adminChatId || '').trim();
  }

  public getStorageChatId(): string {
    return (this.config.storageChatId || '').trim();
  }

  public getUserPhonesCopy(): Record<string, TelegramVerifiedPhoneRecord> {
    return { ...this.userPhones };
  }

  public mergeUserPhones(incoming: Record<string, TelegramVerifiedPhoneRecord>): void {
    let changed = false;
    for (const [uid, rec] of Object.entries(incoming || {})) {
      if (!rec || !rec.phoneNumber) continue;
      const existing = this.userPhones[uid];
      if (!existing || (rec.updatedAt && (!existing.updatedAt || rec.updatedAt > existing.updatedAt))) {
        this.userPhones[uid] = rec;
        changed = true;
      }
    }
    if (changed) {
      this.saveUserPhones();
    }
  }

  private getEffectiveCapabilities(): BotCapabilityItem[] {
    const saved = this.snapshot.settings?.botCapabilities;
    if (!Array.isArray(saved) || saved.length === 0) {
      return DEFAULT_BOT_CAPABILITIES;
    }
    const defMap = new Map<string, BotCapabilityItem>(DEFAULT_BOT_CAPABILITIES.map((d) => [d.id, d]));
    const seen = new Set<string>();
    const ordered: BotCapabilityItem[] = [];
    for (const item of saved) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const def = defMap.get(item.id);
      ordered.push(def ? { ...def, ...item } : item);
    }
    for (const def of DEFAULT_BOT_CAPABILITIES) {
      if (!seen.has(def.id)) {
        ordered.push(def);
      }
    }
    return ordered;
  }

  private getCapability(id: string): BotCapabilityItem | undefined {
    return this.getEffectiveCapabilities().find((c) => c.id === id);
  }

  private isCapEnabled(id: string): boolean {
    const cap = this.getCapability(id);
    return cap ? cap.enabled !== false : true;
  }

  private getCapButtonTitle(id: string, fallback: string): string {
    const cap = this.getCapability(id);
    if (!cap || !cap.title?.trim()) return fallback;
    const icon = (cap.icon || '').trim();
    return icon ? `${icon} ${cap.title.trim()}` : cap.title.trim();
  }

  public syncStoreSnapshot(input: {
    settings?: Partial<WorkshopStoreSettings>;
    productOverrides?: Record<string, Partial<StoreProduct>>;
    orders?: CustomerOrder[];
    vermiPricePerKg?: number;
  }): TelegramBotPublicStatus {
    const prevEffectiveUrl = this.getEffectiveWebAppUrl();
    const prevMenuOpenUrl = this.getEffectiveMenuOpenUrl();
    const prevMetaSignature = JSON.stringify({
      caps: this.snapshot.settings?.botCapabilities || null,
      links: this.snapshot.settings?.botDeepLinks || null,
      workshopName: this.snapshot.settings?.workshopName || '',
      webAppUrl: prevEffectiveUrl,
      menuOpenUrl: prevMenuOpenUrl,
    });

    if (input.settings && typeof input.settings === 'object') {
      // Strip sensitive admin credentials before saving snapshot
      const { adminPassword: _pw, ...safeSettings } = input.settings;
      const hasWebField = typeof safeSettings.telegramWebAppUrl === 'string';
      const hasMenuOpenField = typeof safeSettings.telegramMenuOpenUrl === 'string';
      const incomingWebUrl = sanitizeHttpsUrl(safeSettings.telegramWebAppUrl);
      const incomingMenuOpenUrl = sanitizeMenuOpenUrl(safeSettings.telegramMenuOpenUrl);
      this.snapshot.settings = {
        ...safeSettings,
        ...(hasWebField ? { telegramWebAppUrl: incomingWebUrl } : {}),
        ...(hasMenuOpenField ? { telegramMenuOpenUrl: incomingMenuOpenUrl } : {}),
      };
      let cfgDirty = false;
      if (hasWebField && incomingWebUrl !== (this.config.webAppUrl || '')) {
        this.config.webAppUrl = incomingWebUrl;
        cfgDirty = true;
      }
      if (hasMenuOpenField && incomingMenuOpenUrl !== (this.config.menuOpenUrl || '')) {
        this.config.menuOpenUrl = incomingMenuOpenUrl;
        cfgDirty = true;
      }
      if (cfgDirty) {
        this.saveConfig();
      }
    }
    if (input.productOverrides && typeof input.productOverrides === 'object') {
      this.snapshot.productOverrides = input.productOverrides;
    }
    if (Array.isArray(input.orders)) {
      this.snapshot.orders = input.orders.slice(0, 300);
    }
    if (typeof input.vermiPricePerKg === 'number' && input.vermiPricePerKg > 0) {
      this.snapshot.vermiPricePerKg = input.vermiPricePerKg;
    }
    this.snapshot.updatedAt = new Date().toISOString();
    this.saveSnapshot();

    const nextEffectiveUrl = this.getEffectiveWebAppUrl();
    const nextMenuOpenUrl = this.getEffectiveMenuOpenUrl();
    const nextMetaSignature = JSON.stringify({
      caps: this.snapshot.settings?.botCapabilities || null,
      links: this.snapshot.settings?.botDeepLinks || null,
      workshopName: this.snapshot.settings?.workshopName || '',
      webAppUrl: nextEffectiveUrl,
      menuOpenUrl: nextMenuOpenUrl,
    });

    if (this.config.botToken && nextMetaSignature !== prevMetaSignature) {
      void this.registerBotMetadataWithTelegram();
    } else if (
      nextMenuOpenUrl &&
      nextMenuOpenUrl !== prevMenuOpenUrl &&
      this.config.botToken
    ) {
      void this.syncAllMenuButtons();
    }
    return this.getStatus();
  }

  public async refreshBotMetadata(): Promise<{ ok: boolean; status: TelegramBotPublicStatus; message: string }> {
    if (!this.config.botToken) {
      return {
        ok: false,
        status: this.getStatus(),
        message: 'توکن ربات تنظیم نشده است.',
      };
    }
    await this.registerBotMetadataWithTelegram();
    return {
      ok: true,
      status: this.getStatus(),
      message: 'دستورات، منو و لینک‌های ربات زنده تلگرام به‌روزرسانی شد ✓',
    };
  }

  public reloadRuntimeConfigFromEnv(): void {
    const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const envAdmin = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
    const envStorage = (process.env.TELEGRAM_STORAGE_CHAT_ID || '').trim();
    let changed = false;
    if (envToken && envToken !== this.config.botToken) {
      this.config.botToken = envToken;
      this.config.enabled = true;
      changed = true;
    }
    if (envAdmin && envAdmin !== this.config.adminChatId) {
      this.config.adminChatId = envAdmin;
      changed = true;
    }
    if (envStorage && envStorage !== (this.config.storageChatId || '')) {
      this.config.storageChatId = envStorage;
      changed = true;
    }
    if (changed) {
      this.saveConfig();
      if (this.config.botToken && this.config.enabled) {
        void this.autoStartIfConfigured();
      }
    }
  }

  private async syncAllMenuButtons(): Promise<void> {
    if (!this.config.botToken) return;
    const openUrl = this.buildMenuOpenUrlForChat();
    try {
      if (!this.isCapEnabled('cap-menu-btn') || !openUrl || !isHttpsUrl(openUrl)) {
        await this.tgCall('setChatMenuButton', {
          menu_button: { type: 'commands' },
        });
      } else {
        await this.tgCall('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: TELEGRAM_MENU_BUTTON_LABEL,
            web_app: { url: openUrl },
          },
        });
      }
      this.syncedMenuChats.clear();
      for (const uid of Object.keys(this.userPhones)) {
        const numId = Number(uid);
        if (Number.isFinite(numId) && numId > 0) {
          await this.syncUserChatMenuButton(numId);
        }
      }
    } catch {
      // non-fatal menu refresh
    }
  }

  public upsertOrderInSnapshot(order: CustomerOrder): void {
    const existingIdx = this.snapshot.orders.findIndex((o) => o.orderNumber === order.orderNumber);
    if (existingIdx >= 0) {
      this.snapshot.orders[existingIdx] = order;
    } else {
      this.snapshot.orders.unshift(order);
    }
    this.snapshot.orders = this.snapshot.orders.slice(0, 300);
    this.snapshot.updatedAt = new Date().toISOString();
    this.saveSnapshot();
  }

  public async configureAndStart(params: {
    botToken?: string;
    webAppUrl?: string;
    menuOpenUrl?: string;
    mode?: TelegramTransportMode;
    adminChatId?: string;
    storageChatId?: string;
    enabled?: boolean;
  }): Promise<{ ok: boolean; status: TelegramBotPublicStatus; message: string }> {
    const incomingToken = typeof params.botToken === 'string' ? params.botToken.trim() : '';
    const nextToken = incomingToken || this.config.botToken;

    if (!nextToken) {
      return {
        ok: false,
        status: this.getStatus(),
        message: 'لطفاً توکن ربات دریافت‌شده از BotFather را وارد کنید.',
      };
    }

    // Verify token cleanly against Telegram servers
    const meRes = await this.tgCall<{ id: number; username?: string; first_name?: string }>('getMe', undefined, nextToken);
    if (!meRes.ok || !meRes.result) {
      const errDesc = meRes.description || 'توکن ربات نامعتبر است یا ارتباط با سرور تلگرام برقرار نشد.';
      this.botVerified = false;
      this.conflictActive = false;
      this.conflictMessage = null;
      this.lastError = errDesc;
      return {
        ok: false,
        status: this.getStatus(),
        message: `خطا در تایید توکن ربات تلگرام: ${errDesc}`,
      };
    }

    this.botVerified = true;
    this.conflictActive = false;
    this.conflictMessage = null;
    this.config.botToken = nextToken;
    this.config.botId = meRes.result.id;
    this.config.botUsername = meRes.result.username || '';
    this.config.botFirstName = meRes.result.first_name || `فروشگاه ${this.getWorkshopName()}`;
    if (this.config.botUsername) {
      this.snapshot.settings = {
        ...this.snapshot.settings,
        telegramBotUsername: this.config.botUsername,
      };
      this.saveSnapshot();
    }

    if (typeof params.webAppUrl === 'string') {
      const cleanUrl = sanitizeHttpsUrl(params.webAppUrl);
      this.config.webAppUrl = cleanUrl;
      this.snapshot.settings = {
        ...this.snapshot.settings,
        telegramWebAppUrl: cleanUrl,
      };
      this.saveSnapshot();
      this.deps.onWebAppUrlConfigured?.(cleanUrl);
    }
    if (typeof params.menuOpenUrl === 'string') {
      const cleanMenuOpen = sanitizeMenuOpenUrl(params.menuOpenUrl);
      this.config.menuOpenUrl = cleanMenuOpen;
      this.snapshot.settings = {
        ...this.snapshot.settings,
        telegramMenuOpenUrl: cleanMenuOpen,
      };
      this.saveSnapshot();
    }
    if (params.mode === 'webhook' || params.mode === 'polling') {
      this.config.mode = params.mode;
    }
    if (typeof params.adminChatId === 'string') {
      this.config.adminChatId = params.adminChatId.trim();
    }
    if (typeof params.storageChatId === 'string') {
      this.config.storageChatId = params.storageChatId.trim();
    }
    this.config.enabled = params.enabled !== false;
    this.config.updatedAt = new Date().toISOString();
    if (!this.config.webhookSecret) {
      this.config.webhookSecret = crypto.randomBytes(16).toString('hex');
    }
    this.lastError = null;
    this.saveConfig();

    // Register commands, description & Telegram Menu Button WebApp automatically
    await this.registerBotMetadataWithTelegram();

    if (!this.config.enabled) {
      await this.stopBot(false);
      return {
        ok: true,
        status: this.getStatus(),
        message: `اطلاعات ربات @${this.config.botUsername} ذخیره شد (وضعیت: متوقف).`,
      };
    }

    if (this.config.mode === 'webhook') {
      const webAppUrl = this.getEffectiveWebAppUrl();
      const reachable = await this.isPublicWebhookReachable(webAppUrl);
      if (!isHttpsUrl(webAppUrl) || !reachable) {
        this.config.mode = 'polling';
        this.saveConfig();
        await this.startPolling();
        return {
          ok: true,
          status: this.getStatus(),
          message: !isHttpsUrl(webAppUrl)
            ? `ربات @${this.config.botUsername} با حالت Long-Polling متصل شد (برای حالت Webhook آدرس HTTPS الزامی است).`
            : `نشانی فعلی پشت لایه احراز هویت پیش‌نمایش است؛ ربات @${this.config.botUsername} به‌طور خودکار در حالت Long-Polling فعال و متصل شد ✓`,
        };
      }
      this.stopPollingLoop();
      const webhookUrl = `${webAppUrl}/api/telegram/webhook/${this.config.webhookSecret}`;
      const whRes = await this.tgCall('setWebhook', {
        url: webhookUrl,
        secret_token: this.config.webhookSecret,
        allowed_updates: ['message', 'callback_query'],
      });
      if (!whRes.ok) {
        this.lastError = whRes.description || 'ثبت Webhook ناموفق بود';
        return {
          ok: false,
          status: this.getStatus(),
          message: `خطا در ثبت Webhook: ${this.lastError}`,
        };
      }
      return {
        ok: true,
        status: this.getStatus(),
        message: `ربات @${this.config.botUsername} و وب‌اپ فروشگاه با موفقیت روی سرور تلگرام راه‌اندازی شدند ✓`,
      };
    }

    // Polling mode
    await this.startPolling();
    return {
      ok: true,
      status: this.getStatus(),
      message: `ربات @${this.config.botUsername} با موفقیت به تلگرام متصل و فعال شد ✓`,
    };
  }

  private async registerBotMetadataWithTelegram(): Promise<void> {
    const workshopName = this.getWorkshopName();
    const commands: Array<{ command: string; description: string }> = [
      { command: 'start', description: 'شروع و منوی اصلی فروشگاه + باز کردن وب‌اپ' },
      ...(this.isCapEnabled('cap-live-catalog')
        ? [{ command: 'shop', description: 'لیست کامل محصولات، عکس، معرفی و قیمت روز' }]
        : []),
      ...(this.isCapEnabled('cap-cart-checkout')
        ? [{ command: 'cart', description: 'سبد خرید من و ثبت سفارش مستقیم در تلگرام' }]
        : []),
      ...(this.isCapEnabled('cap-search')
        ? [{ command: 'search', description: 'جستجوی سریع محصول در کاتالوگ فروشگاه' }]
        : []),
      ...(this.isCapEnabled('cap-card-receipt')
        ? [{ command: 'payment', description: 'شماره کارت و شبا جهت واریز و ارسال رسید پرداخت' }]
        : []),
      ...(this.isCapEnabled('cap-calculator')
        ? [{ command: 'calculator', description: 'محاسبه‌گر هوشمند دوز کود و برنامه تغذیه' }]
        : []),
      ...(this.isCapEnabled('cap-tips')
        ? [{ command: 'tips', description: 'نکات طلایی باغبانی و کشاورزی' }]
        : []),
      ...(this.isCapEnabled('cap-weather')
        ? [{ command: 'weather', description: 'هواشناسی کشاورزی و زمان طلایی سمپاشی' }]
        : []),
      ...(this.isCapEnabled('cap-tracking')
        ? [{ command: 'orders', description: 'پیگیری وضعیت سفارش و پیش‌فاکتور' }]
        : []),
      ...(this.isCapEnabled('cap-consultant')
        ? [{ command: 'consultant', description: `مشاوره تخصصی آنلاین با تیم فنی ${workshopName}`.slice(0, 64) }]
        : []),
      ...(this.isCapEnabled('cap-contact')
        ? [{ command: 'contact', description: 'نشانی کارگاه و شماره‌های تماس پشتیبانی' }]
        : []),
      ...(this.isCapEnabled('cap-phone-sync')
        ? [{ command: 'phone', description: 'تایید خودکار شماره موبایل برای خرید سریع' }]
        : []),
      { command: 'myid', description: 'دریافت شناسه عددی تلگرام شما (Chat ID)' },
    ];

    try {
      await this.tgCall('setMyCommands', { commands });
      await this.tgCall('setMyCommands', { commands, language_code: 'fa' });
      await this.tgCall('setMyShortDescription', {
        short_description: `${workshopName} | فروشگاه مستقیم محصولات و مینی‌اپ باغبانی`.slice(0, 120),
      });
      await this.tgCall('setMyDescription', {
        description: `فروشگاه آنلاین ${workshopName}\n\n🛒 خرید مستقیم ورمیکمپوست، کمپوست، ورمی‌تی و زئولیت\n🧮 محاسبه‌گر دوز مصرف گیاهان\n🌦 هواشناسی کشاورزی و سمپاشی\n🤖 مشاور هوشمند ۲۴ ساعته`,
      });

      const menuOpenTarget = this.buildMenuOpenUrlForChat();
      if (this.isCapEnabled('cap-menu-btn') && menuOpenTarget && isHttpsUrl(menuOpenTarget)) {
        await this.tgCall('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: TELEGRAM_MENU_BUTTON_LABEL,
            web_app: { url: menuOpenTarget },
          },
        });
        this.syncedMenuChats.clear();
        for (const uid of Object.keys(this.userPhones)) {
          const numId = Number(uid);
          if (Number.isFinite(numId) && numId > 0) {
            await this.syncUserChatMenuButton(numId);
          }
        }
      } else {
        await this.tgCall('setChatMenuButton', {
          menu_button: { type: 'commands' },
        });
      }
    } catch {
      // Non-fatal metadata update
    }
  }

  public async autoStartIfConfigured(): Promise<void> {
    if (!this.config.botToken || !this.config.enabled) return;
    try {
      const meRes = await this.tgCall<{ id: number; username?: string; first_name?: string }>('getMe');
      if (meRes.ok && meRes.result) {
        this.botVerified = true;
        this.conflictActive = false;
        this.conflictMessage = null;
        this.lastError = null;
        this.config.botId = meRes.result.id;
        this.config.botUsername = meRes.result.username || this.config.botUsername;
        this.config.botFirstName = meRes.result.first_name || this.config.botFirstName;
        if (this.config.botUsername && this.snapshot.settings.telegramBotUsername !== this.config.botUsername) {
          this.snapshot.settings = {
            ...this.snapshot.settings,
            telegramBotUsername: this.config.botUsername,
          };
          this.saveSnapshot();
        }
        this.saveConfig();
        await this.registerBotMetadataWithTelegram();
      } else {
        this.botVerified = false;
        this.lastError = meRes.description || 'خطا در تایید توکن ربات';
        return;
      }

      if (this.config.mode === 'webhook') {
        const webAppUrl = this.getEffectiveWebAppUrl();
        const reachable = await this.isPublicWebhookReachable(webAppUrl);
        if (reachable) {
          const webhookUrl = `${webAppUrl}/api/telegram/webhook/${this.config.webhookSecret}`;
          await this.tgCall('setWebhook', {
            url: webhookUrl,
            secret_token: this.config.webhookSecret,
            allowed_updates: ['message', 'callback_query'],
          });
          return;
        }
        // Fallback smoothly to Long-Polling on Preview/cookie-gated environments
        this.config.mode = 'polling';
        this.saveConfig();
      }

      // Brief startup grace period so a terminating server process releases its getUpdates socket cleanly
      await this.startPolling(1200);
    } catch (err: any) {
      if (!this.botVerified) {
        this.lastError = err?.message || 'خطا در اتصال خودکار ربات';
      }
    }
  }

  public async claimPolling(): Promise<{ ok: boolean; status: TelegramBotPublicStatus; message: string }> {
    if (!this.config.botToken) {
      return {
        ok: false,
        status: this.getStatus(),
        message: 'توکن ربات تنظیم نشده است.',
      };
    }
    this.config.enabled = true;
    this.config.mode = 'polling';
    this.consecutive409 = 0;
    this.conflictActive = false;
    this.conflictMessage = null;
    this.lastError = null;
    this.saveConfig();

    try {
      await this.tgCall('deleteWebhook', { drop_pending_updates: false });
    } catch {
      // ignore webhook deletion error
    }

    await this.startPolling(50);
    await new Promise((r) => setTimeout(r, 250));
    return {
      ok: true,
      status: this.getStatus(),
      message: `دریافت پیام‌های ورودی ربات @${this.config.botUsername || 'تلگرام'} روی همین محیط فعال شد ✓`,
    };
  }

  private stopPollingLoop(): void {
    this.pollingGen += 1;
    this.isPollingRunning = false;
    if (this.pollingTimer) {
      clearTimeout(this.pollingTimer);
      this.pollingTimer = null;
    }
    if (this.pollingAbortController) {
      try {
        this.pollingAbortController.abort();
      } catch {
        // ignore
      }
      this.pollingAbortController = null;
    }
  }

  public async stopBot(clearEnabledFlag = true): Promise<TelegramBotPublicStatus> {
    this.stopPollingLoop();
    if (clearEnabledFlag) {
      this.config.enabled = false;
      this.saveConfig();
    }
    if (this.config.botToken && this.config.mode === 'webhook') {
      try {
        await this.tgCall('deleteWebhook', { drop_pending_updates: false });
      } catch {
        // ignore
      }
    }
    return this.getStatus();
  }

  private async startPolling(initialDelayMs = 150): Promise<void> {
    this.stopPollingLoop();
    if (!this.config.botToken || !this.config.enabled) return;

    const myGen = ++this.pollingGen;
    this.consecutive409 = 0;

    // Only call deleteWebhook if an active webhook URL actually exists
    try {
      const whInfo = await this.tgCall<{ url?: string }>('getWebhookInfo');
      if (myGen !== this.pollingGen) return;
      if (whInfo.ok && whInfo.result?.url) {
        await this.tgCall('deleteWebhook', { drop_pending_updates: false });
        if (myGen !== this.pollingGen) return;
      }
    } catch {
      // ignore non-fatal check
    }

    this.isPollingRunning = true;
    this.scheduleNextPoll(initialDelayMs, myGen);
  }

  private scheduleNextPoll(delayMs: number, gen: number): void {
    if (
      gen !== this.pollingGen ||
      !this.isPollingRunning ||
      !this.config.enabled ||
      this.config.mode !== 'polling'
    ) {
      return;
    }
    if (this.pollingTimer) clearTimeout(this.pollingTimer);
    this.pollingTimer = setTimeout(() => {
      void this.pollOnce(gen);
    }, delayMs);
  }

  private async pollOnce(gen: number): Promise<void> {
    if (
      gen !== this.pollingGen ||
      !this.isPollingRunning ||
      !this.config.enabled ||
      this.config.mode !== 'polling'
    ) {
      return;
    }
    if (this.pollInFlight) {
      this.scheduleNextPoll(500, gen);
      return;
    }

    this.pollInFlight = true;
    const ctrl = new AbortController();
    this.pollingAbortController = ctrl;

    try {
      const res = await this.tgCall<any[]>(
        'getUpdates',
        {
          offset: this.updateOffset,
          timeout: 22,
          allowed_updates: ['message', 'callback_query'],
        },
        undefined,
        ctrl.signal
      );

      if (gen !== this.pollingGen) return;

      if (!res.ok) {
        const desc = res.description || 'خطا در دریافت پیام‌های ربات';
        if (res.error_code === 409) {
          this.botVerified = true;
          this.lastError = null;
          this.consecutive409 += 1;
          if (this.consecutive409 <= 2) {
            this.conflictActive = false;
            this.conflictMessage = null;
            const waitMs = this.consecutive409 === 1 ? 4500 : 8000;
            this.scheduleNextPoll(waitMs, gen);
            return;
          }
          // Another active environment (Dev vs Preview) currently holds the single Telegram getUpdates slot.
          // Outbound notifications, payment alerts, and Telegram Cloud DB remain 100% live and operational.
          this.conflictActive = true;
          this.conflictMessage =
            'یک محیط هم‌زمان دیگر (Dev یا نسخه منتشرشده) در حال دریافت پیام‌های ورودی ربات است. ارسال اعلان سفارش‌ها و دیتابیس ابری تلگرام در این محیط کاملاً متصل و فعال است.';
          const backoffSchedule = [15000, 25000, 40000];
          const idx = Math.min(this.consecutive409 - 3, backoffSchedule.length - 1);
          this.scheduleNextPoll(backoffSchedule[idx], gen);
          return;
        }
        if (res.error_code === 401 || res.error_code === 404) {
          this.botVerified = false;
          this.conflictActive = false;
          this.conflictMessage = null;
          this.lastError = desc;
        } else if (!this.botVerified) {
          this.lastError = desc;
        }
        this.scheduleNextPoll(5500, gen);
        return;
      }

      this.botVerified = true;
      this.consecutive409 = 0;
      this.conflictActive = false;
      this.conflictMessage = null;
      this.lastError = null;
      const updates = Array.isArray(res.result) ? res.result : [];
      for (const upd of updates) {
        if (gen !== this.pollingGen) return;
        if (typeof upd.update_id === 'number' && upd.update_id >= this.updateOffset) {
          this.updateOffset = upd.update_id + 1;
        }
        await this.handleUpdate(upd);
      }
      this.scheduleNextPoll(150, gen);
    } catch (err: any) {
      if (gen !== this.pollingGen) return;
      if (err?.name !== 'AbortError' && !this.botVerified) {
        this.lastError = err?.message || 'خطا در ارتباط با تلگرام';
      }
      this.scheduleNextPoll(3500, gen);
    } finally {
      if (this.pollingAbortController === ctrl) {
        this.pollingAbortController = null;
      }
      this.pollInFlight = false;
    }
  }

  private buildWebAppUrlForChat(
    tab?: string,
    extraParams?: Record<string, string>,
    chatId?: number | string
  ): string | null {
    const base = this.getEffectiveWebAppUrl();
    if (!isHttpsUrl(base)) return null;
    const query: Record<string, string> = { ...(extraParams || {}) };
    // All in-bot entries must open as compact mobile sheet (ONLY Menu "Open" button opens fullscreen)
    query.view = 'mini';
    if (tab) {
      query.tab = tab === 'workshop_info' ? 'profile' : tab;
    }

    // When Bot Mini App points to static GitHub Pages, attach live backend API URL
    try {
      const parsedBase = new URL(base);
      const isStaticHost =
        parsedBase.hostname.endsWith('.github.io') ||
        parsedBase.hostname.endsWith('.pages.dev') ||
        parsedBase.hostname.endsWith('.netlify.app') ||
        parsedBase.hostname.endsWith('.vercel.app');
      if (isStaticHost && !query.api) {
        const backendUrl =
          sanitizeHttpsUrl(this.snapshot.settings?.githubApiBaseUrl) ||
          sanitizeHttpsUrl(process.env.PUBLIC_APP_URL || process.env.APP_URL);
        if (backendUrl && backendUrl !== base) {
          query.api = backendUrl;
        }
      }
    } catch {
      // ignore URL check
    }

    if (chatId !== undefined && chatId !== null) {
      const uid = String(chatId).trim();
      const phoneRec = this.userPhones[uid];
      if (phoneRec?.phoneNumber) {
        query.tg_phone = phoneRec.phoneNumber;
        query.tg_uid = uid;
        if (phoneRec.username) query.tg_username = phoneRec.username;
        if (phoneRec.fullName) query.tg_name = phoneRec.fullName;
      }
    }
    return Object.keys(query).length > 0 ? appendQueryParams(base, query) : base;
  }

  private buildMenuOpenUrlForChat(chatId?: number | string): string | null {
    const base = this.getEffectiveMenuOpenUrl();
    if (!isHttpsUrl(base)) return null;
    try {
      const u = new URL(base);
      if (u.hostname.endsWith('.github.io') && /^\/(?:rostar|fertilierstore)\/?$/i.test(u.pathname)) {
        u.pathname = '/Rostar/';
      }
      // ONLY Telegram Chat Menu "Open" button launches Fullscreen Mini App
      u.searchParams.set('view', 'fullscreen');
      const isStaticHost =
        u.hostname.endsWith('.github.io') ||
        u.hostname.endsWith('.pages.dev') ||
        u.hostname.endsWith('.netlify.app') ||
        u.hostname.endsWith('.vercel.app');
      if (isStaticHost && !u.searchParams.has('api')) {
        const backendUrl =
          sanitizeHttpsUrl(this.snapshot.settings?.githubApiBaseUrl) ||
          sanitizeHttpsUrl(process.env.PUBLIC_APP_URL || process.env.APP_URL);
        if (backendUrl && backendUrl !== base) {
          u.searchParams.set('api', backendUrl);
        }
      }
      if (chatId !== undefined && chatId !== null) {
        const uid = String(chatId).trim();
        const phoneRec = this.userPhones[uid];
        if (phoneRec?.phoneNumber) {
          u.searchParams.set('tg_phone', phoneRec.phoneNumber);
          u.searchParams.set('tg_uid', uid);
          if (phoneRec.username) u.searchParams.set('tg_username', phoneRec.username);
          if (phoneRec.fullName) u.searchParams.set('tg_name', phoneRec.fullName);
        }
      }
      return u.toString();
    } catch {
      return base;
    }
  }

  private async syncUserChatMenuButton(chatId: number): Promise<void> {
    const url = this.buildMenuOpenUrlForChat(chatId);
    if (!this.isCapEnabled('cap-menu-btn') || !url || !isHttpsUrl(url)) {
      try {
        await this.tgCall('setChatMenuButton', {
          chat_id: chatId,
          menu_button: { type: 'commands' },
        });
      } catch {
        // non-fatal
      }
      return;
    }
    try {
      await this.tgCall('setChatMenuButton', {
        chat_id: chatId,
        menu_button: {
          type: 'web_app',
          text: TELEGRAM_MENU_BUTTON_LABEL,
          web_app: { url },
        },
      });
      this.syncedMenuChats.add(chatId);
    } catch {
      // non-fatal per-chat menu update
    }
  }

  private webAppButton(
    text: string,
    tab?: string,
    extraParams?: Record<string, string>,
    chatId?: number | string
  ) {
    const targetUrl = this.buildWebAppUrlForChat(tab, extraParams, chatId);
    if (!targetUrl) return null;
    return {
      text,
      web_app: { url: targetUrl },
    };
  }

  private buildMainMenuKeyboard(chatId?: number) {
    const rows: any[][] = [];

    if (this.isCapEnabled('cap-menu-btn')) {
      const launchCap = this.getCapability('cap-menu-btn');
      const launchTitle = this.getCapButtonTitle(
        'cap-menu-btn',
        '🌐 باز کردن نسخه کامل فروشگاه (وب‌اپ)'
      );
      const dedicatedBtnUrl = sanitizeHttpsUrl(launchCap?.customUrl);
      const launchBtn = dedicatedBtnUrl
        ? buildUrlOrWebAppButton(launchTitle, dedicatedBtnUrl)
        : this.webAppButton(launchTitle, undefined, undefined, chatId);
      if (launchBtn) {
        rows.push([launchBtn]);
      }
    }

    const cartCount = chatId ? this.getChatCartItemCount(chatId) : 0;
    const gridButtons: any[] = [];
    const caps = this.getEffectiveCapabilities();

    const builtinGridActionMap: Record<string, () => any | null> = {
      'cap-live-catalog': () => ({
        text: this.getCapButtonTitle('cap-live-catalog', '🛍 محصولات و قیمت روز'),
        callback_data: 'cb:shop',
      }),
      'cap-cart-checkout': () => {
        const cartBase = this.getCapButtonTitle('cap-cart-checkout', '🧺 سبد خرید من');
        return {
          text: cartCount > 0 ? `${cartBase} (${cartCount})` : cartBase,
          callback_data: 'cb:bot_cart',
        };
      },
      'cap-search': () => ({
        text: this.getCapButtonTitle('cap-search', '🔍 جستجوی محصول'),
        callback_data: 'cb:search',
      }),
      'cap-calculator': () => ({
        text: this.getCapButtonTitle('cap-calculator', '🧮 محاسبه دوز کود'),
        callback_data: 'cb:calc',
      }),
      'cap-tips': () => ({
        text: this.getCapButtonTitle('cap-tips', '🌿 نکات طلایی باغبانی'),
        callback_data: 'cb:tips',
      }),
      'cap-weather': () => ({
        text: this.getCapButtonTitle('cap-weather', '🌦 هواشناسی کشاورزی'),
        callback_data: 'cb:weather',
      }),
      'cap-consultant': () => ({
        text: this.getCapButtonTitle('cap-consultant', '🤖 مشاوره هوشمند باغبانی'),
        callback_data: 'cb:consultant',
      }),
      'cap-tracking': () => ({
        text: this.getCapButtonTitle('cap-tracking', '📦 پیگیری سفارش'),
        callback_data: 'cb:orders',
      }),
    };

    const reservedNonGridIds = new Set([
      'cap-menu-btn',
      'cap-card-receipt',
      'cap-phone-sync',
      'cap-contact',
      'cap-voice-in-app',
    ]);

    for (const cap of caps) {
      if (!cap || cap.enabled === false || reservedNonGridIds.has(cap.id)) continue;
      const dedicatedCustomUrl = sanitizeHttpsUrl(cap.customUrl);
      if (builtinGridActionMap[cap.id]) {
        const btn = builtinGridActionMap[cap.id]();
        if (btn) {
          gridButtons.push(
            dedicatedCustomUrl ? buildUrlOrWebAppButton(btn.text, dedicatedCustomUrl) : btn
          );
        }
        continue;
      }

      const label = `${(cap.icon || '✨').trim()} ${cap.title.trim()}`.trim().slice(0, 44);
      const actType = cap.actionType || 'text_reply';
      if (actType === 'webapp_tab') {
        const webBtn = dedicatedCustomUrl
          ? buildUrlOrWebAppButton(label, dedicatedCustomUrl)
          : this.webAppButton(label, cap.targetTab || 'catalog', undefined, chatId);
        if (webBtn) gridButtons.push(webBtn);
      } else if (actType === 'custom_url' && cap.actionValue && /^https:\/\//i.test(cap.actionValue.trim())) {
        gridButtons.push({ text: label, url: cap.actionValue.trim() });
      } else if (dedicatedCustomUrl) {
        gridButtons.push(buildUrlOrWebAppButton(label, dedicatedCustomUrl));
      } else {
        gridButtons.push({ text: label, callback_data: `cb:cap_act:${cap.id.slice(0, 48)}` });
      }
    }

    for (const row of packAdaptiveButtons(gridButtons, 21)) {
      rows.push(row);
    }

    if (this.isCapEnabled('cap-card-receipt')) {
      const receiptCap = this.getCapability('cap-card-receipt');
      const receiptTitle = this.getCapButtonTitle('cap-card-receipt', '💳 شماره کارت و شبا (ارسال رسید واریز)');
      const receiptUrl = sanitizeHttpsUrl(receiptCap?.customUrl);
      rows.push([
        receiptUrl
          ? buildUrlOrWebAppButton(receiptTitle, receiptUrl)
          : { text: receiptTitle, callback_data: 'cb:payment' },
      ]);
    }

    // Custom admin-added deep links (outside standard built-in IDs) shown dynamically in bot menu
    const standardDlIds = new Set([
      'dl-bot-home',
      'dl-catalog',
      'dl-calc',
      'dl-tips',
      'dl-weather',
      'dl-cart',
      'dl-orders',
      'dl-profile',
      'dl-workshop',
    ]);
    const customLinks: BotDeepLinkItem[] = (this.snapshot.settings?.botDeepLinks || []).filter(
      (lnk) => lnk && lnk.enabled !== false && !standardDlIds.has(lnk.id) && lnk.label
    );
    for (const lnk of customLinks.slice(0, 6)) {
      const customLinkUrl = sanitizeHttpsUrl(lnk.customUrl);
      if (customLinkUrl) {
        rows.push([buildUrlOrWebAppButton(lnk.label.slice(0, 40), customLinkUrl)]);
      } else {
        const btn = this.webAppButton(lnk.label.slice(0, 40), lnk.tab || 'catalog', undefined, chatId);
        if (btn) rows.push([btn]);
      }
    }

    const footerRow: any[] = [];
    if (this.isCapEnabled('cap-phone-sync') && chatId && !this.userPhones[String(chatId)]) {
      footerRow.push({
        text: this.getCapButtonTitle('cap-phone-sync', '📱 تایید شماره برای خرید سریع'),
        callback_data: 'cb:ask_phone',
      });
    }
    if (this.isCapEnabled('cap-contact')) {
      const contactCap = this.getCapability('cap-contact');
      const contactTitle = this.getCapButtonTitle('cap-contact', '📞 تماس و نشانی کارگاه');
      const contactUrl = sanitizeHttpsUrl(contactCap?.customUrl);
      footerRow.push(
        contactUrl
          ? buildUrlOrWebAppButton(contactTitle, contactUrl)
          : { text: contactTitle, callback_data: 'cb:contact' }
      );
    }
    if (footerRow.length > 0) {
      rows.push(footerRow);
    }

    return { inline_keyboard: rows };
  }

  private async sendMessage(chatId: number | string, htmlText: string, replyMarkup?: unknown): Promise<boolean> {
    const res = await this.tgCall('sendMessage', {
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return Boolean(res.ok);
  }

  private async tgUploadMultipart(params: {
    method: 'sendPhoto' | 'sendAudio' | 'sendVoice' | 'sendDocument' | 'sendVideo';
    fieldName: 'photo' | 'audio' | 'voice' | 'document' | 'video';
    chatId: number | string;
    buffer: Buffer;
    mimeType: string;
    filename: string;
    caption?: string;
    extraFields?: Record<string, string>;
    replyMarkup?: unknown;
  }): Promise<{ ok: boolean; description?: string; messageId?: number }> {
    const token = (this.config.botToken || '').trim();
    if (!token) return { ok: false, description: 'توکن ربات تنظیم نشده است.' };

    const rawCaption = params.caption
      ? params.caption.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
      : '';
    const safeCaption = rawCaption ? truncateTelegramHtmlSafely(rawCaption, 950) : '';

    const maxRetries = 2;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const form = new FormData();
        form.append('chat_id', String(params.chatId));
        if (safeCaption) {
          form.append('caption', safeCaption);
          form.append('parse_mode', 'HTML');
        }
        if (params.extraFields) {
          for (const [k, v] of Object.entries(params.extraFields)) {
            if (v !== undefined && v !== null) {
              form.append(k, String(v));
            }
          }
        }
        if (params.replyMarkup) {
          form.append('reply_markup', JSON.stringify(params.replyMarkup));
        }
        const blob = new Blob([new Uint8Array(params.buffer)], {
          type: params.mimeType || 'application/octet-stream',
        });
        form.append(params.fieldName, blob, params.filename);

        const resp = await fetch(`https://api.telegram.org/bot${token}/${params.method}`, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(55000),
        });
        const json = (await resp.json().catch(() => null)) as any;

        if ((json?.error_code === 429 || resp.status === 429) && attempt < maxRetries) {
          const waitSec = Math.max(1, Math.min(30, Number(json?.parameters?.retry_after || 3)));
          await new Promise((r) => setTimeout(r, waitSec * 1000 + 350));
          continue;
        }

        const isTransient = resp.status === 500 || resp.status === 502 || resp.status === 503 || resp.status === 504;
        if ((!json || isTransient) && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
          continue;
        }

        return {
          ok: Boolean(json?.ok),
          description: json?.description || (!json?.ok ? `HTTP ${resp.status}` : undefined),
          messageId: typeof json?.result?.message_id === 'number' ? json.result.message_id : undefined,
        };
      } catch (err: any) {
        if (attempt >= maxRetries) {
          return { ok: false, description: err?.message || 'خطا در ارسال فایل به تلگرام' };
        }
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
      }
    }
    return { ok: false, description: 'خطا در ارسال فایل به تلگرام' };
  }

  private async resolveImageSourceToBotMedia(
    rawSrc: string,
    p: StoreProduct
  ): Promise<
    | { kind: 'url'; url: string }
    | { kind: 'buffer'; buffer: Buffer; mimeType: string; filename: string }
    | null
  > {
    const imgUrl = String(rawSrc || '').trim();
    if (!imgUrl) return null;

    // 1. Stored media file in Telegram Cloud DB (/api/telegram/db/media/<fileId> or full URL)
    const tgMediaMatch = /(?:^|\/)api\/telegram\/db\/media\/([^?#]+)/i.exec(imgUrl);
    if (tgMediaMatch && tgMediaMatch[1] && this.deps.getMediaBufferByFileId) {
      const fileId = decodeURIComponent(tgMediaMatch[1]).trim();
      if (fileId) {
        const fetched = await this.deps.getMediaBufferByFileId(fileId).catch(() => null);
        if (fetched && fetched.buffer.length > 0) {
          const converted = await ensureTelegramCompatiblePhotoBuffer(
            fetched.buffer,
            fetched.mimeType || 'image/jpeg',
            fetched.filename || `${p.id}.jpg`
          );
          return { kind: 'buffer', ...converted };
        }
      }
      return null;
    }

    // 2. Embedded Data URL image uploaded from Admin Panel
    const dataMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/is.exec(imgUrl);
    if (dataMatch) {
      const mimeType = dataMatch[1].toLowerCase();
      const buffer = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length > 0) {
        const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
        const converted = await ensureTelegramCompatiblePhotoBuffer(buffer, mimeType, `${p.id}.${ext}`);
        return { kind: 'buffer', ...converted };
      }
      return null;
    }

    // 3. External HTTPS URL (other than dead/self /api/telegram/db/media)
    if (/^https:\/\//i.test(imgUrl)) {
      return { kind: 'url', url: imgUrl };
    }

    // 4. Local asset relative path (e.g. img/products/vermicompost-grade-a.webp or pwa-512x512.png)
    const relClean = imgUrl.replace(/^\/+/, '').split('?')[0].split('#')[0];
    if (relClean && !relClean.includes('..')) {
      for (const rootDir of [PUBLIC_DIR, DIST_DIR]) {
        const candidatePath = path.resolve(rootDir, relClean);
        if (!candidatePath.startsWith(rootDir + path.sep)) continue;
        try {
          if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
            const buffer = fs.readFileSync(candidatePath);
            if (buffer.length > 0) {
              const ext = path.extname(candidatePath).toLowerCase();
              const mimeType =
                ext === '.png'
                  ? 'image/png'
                  : ext === '.webp'
                  ? 'image/webp'
                  : ext === '.jpg' || ext === '.jpeg'
                  ? 'image/jpeg'
                  : 'image/webp';
              const converted = await ensureTelegramCompatiblePhotoBuffer(
                buffer,
                mimeType,
                path.basename(candidatePath)
              );
              return { kind: 'buffer', ...converted };
            }
          }
        } catch {
          // try next dir
        }
      }
    }

    return null;
  }

  private async resolveProductPhotoCandidatesForBot(p: StoreProduct): Promise<
    Array<
      | { kind: 'url'; url: string }
      | { kind: 'buffer'; buffer: Buffer; mimeType: string; filename: string }
    >
  > {
    const baseProduct = getStoreProducts().find((bp) => bp.id === p.id);
    const candidateSources: string[] = [];
    const seen = new Set<string>();
    const pushCandidate = (src?: string | null) => {
      const clean = String(src || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      candidateSources.push(clean);
    };

    pushCandidate(p.imageUrl);
    if (Array.isArray(p.galleryImages)) {
      for (const g of p.galleryImages) {
        if (g?.src) pushCandidate(g.src);
      }
    }
    if (baseProduct?.imageUrl) {
      pushCandidate(baseProduct.imageUrl);
    }
    if (p.slug) {
      pushCandidate(`img/products/${p.slug}.webp`);
    }
    pushCandidate(DEFAULT_PRODUCT_IMAGE_BY_ID[p.id]);
    pushCandidate(DEFAULT_PRODUCT_IMAGE_BY_CATEGORY[p.category]);
    pushCandidate('img/products/vermicompost-grade-a.webp');
    pushCandidate('pwa-512x512.png');

    const resolvedList: Array<
      | { kind: 'url'; url: string }
      | { kind: 'buffer'; buffer: Buffer; mimeType: string; filename: string }
    > = [];
    for (const src of candidateSources) {
      const media = await this.resolveImageSourceToBotMedia(src, p).catch(() => null);
      if (media) {
        resolvedList.push(media);
        // Stop once we have a local/verified buffer fallback (external URLs stay before buffer in case we also want a buffer backup)
        if (media.kind === 'buffer') break;
      }
    }
    return resolvedList;
  }

  private async resolveProductPhotoForBot(p: StoreProduct): Promise<
    | { kind: 'url'; url: string }
    | { kind: 'buffer'; buffer: Buffer; mimeType: string; filename: string }
    | null
  > {
    const candidates = await this.resolveProductPhotoCandidatesForBot(p);
    return candidates[0] || null;
  }

  private async safeDeleteMessage(chatId: number, messageId?: number): Promise<boolean> {
    if (!messageId) return false;
    try {
      const res = await this.tgCall('deleteMessage', { chat_id: chatId, message_id: messageId });
      return Boolean(res.ok);
    } catch {
      return false;
    }
  }

  private async clearMessageInlineButtons(chatId: number, messageId?: number): Promise<void> {
    if (!messageId) return;
    try {
      await this.tgCall('editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] },
      });
    } catch {
      // ignore if already removed or unchanged
    }
  }

  private async editOrSendMessage(
    chatId: number,
    messageId: number | undefined,
    htmlText: string,
    replyMarkup?: unknown,
    deleteOld = false
  ): Promise<void> {
    if (messageId) {
      if (deleteOld) {
        const deleted = await this.safeDeleteMessage(chatId, messageId);
        if (!deleted) {
          await this.clearMessageInlineButtons(chatId, messageId);
        }
      } else {
        await this.clearMessageInlineButtons(chatId, messageId);
      }
    }
    await this.sendMessage(chatId, htmlText, replyMarkup);
  }

  public async sendTestAdminMessage(): Promise<{ ok: boolean; message: string }> {
    if (!this.config.botToken) {
      return { ok: false, message: 'ابتدا توکن ربات تلگرام را متصل کنید.' };
    }
    const adminId = this.config.adminChatId.trim();
    if (!adminId) {
      return { ok: false, message: 'شناسه عددی تلگرام مدیر (Admin Chat ID) وارد نشده است.' };
    }
    const sent = await this.sendMessage(
      adminId,
      `✅ <b>تست اتصال ربات فروشگاه با موفقیت انجام شد</b>\n\n` +
        `🏢 مجموعه: <b>${escapeHtml(this.getWorkshopName())}</b>\n` +
        `🤖 ربات: @${escapeHtml(this.config.botUsername || '')}\n` +
        `📦 سفارش‌های جدید مشتریان و پیام‌های پیگیری از این پس فوراً به این چت ارسال می‌شوند.`
    );
    return sent
      ? { ok: true, message: 'پیام تست با موفقیت به تلگرام مدیر ارسال شد ✓' }
      : { ok: false, message: 'ارسال پیام تست ناموفق بود. مطمئن شوید مدیر قبلاً داخل ربات /start را زده باشد و Chat ID صحیح باشد.' };
  }

  public async notifyNewOrder(order: CustomerOrder, telegramUserId?: number): Promise<void> {
    this.upsertOrderInSnapshot(order);
    if (!this.config.botToken) return;

    const itemsSummary = (order.items || [])
      .slice(0, 8)
      .map(
        (it, idx) =>
          `${idx + 1}. ${escapeHtml(it.product?.name || 'محصول')} — ${escapeHtml(it.selectedPackage?.weightOrVolume || '')} × <b>${it.quantity}</b> (${formatToman(it.totalPrice)})`
      )
      .join('\n');

    const distanceLine =
      order.distanceKm && order.distanceKm > 0
        ? `🛣 مسافت مسیر (${escapeHtml(order.originCityLabel || 'مبدأ کارگاه')} ← ${escapeHtml(order.city)}): <b>~${order.distanceKm.toLocaleString('fa-IR')} کیلومتر</b>\n`
        : '';
    const adminDiscountLine =
      order.adminDiscountToman && order.adminDiscountToman > 0
        ? `🎁 تخفیف ویژه مدیریت: <b>-${formatToman(order.adminDiscountToman)}</b>${
            order.adminDiscountNote ? ` (${escapeHtml(order.adminDiscountNote)})` : ''
          }\n`
        : '';

    const adminId = this.config.adminChatId.trim();
    if (adminId) {
      const openOrdersBtn = this.webAppButton('📦 مشاهده در وب‌اپ فروشگاه', 'orders');
      const adminText =
        `🛒 <b>سفارش جدید ثبت شد!</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `🔖 کد سفارش: <code>${escapeHtml(order.orderNumber)}</code>\n` +
        `👤 نام خریدار: <b>${escapeHtml(order.customerName)}</b>\n` +
        `📱 تماس: <code>${escapeHtml(order.phoneNumber)}</code>\n` +
        `📍 مقصد: ${escapeHtml(order.province)} / ${escapeHtml(order.city)}\n` +
        distanceLine +
        `📬 نشانی: ${escapeHtml(order.deliveryAddress)}\n` +
        `🚚 روش ارسال: ${escapeHtml(formatDeliveryMethodFa(order.deliveryMethod))}\n\n` +
        `📋 <b>اقلام سفارش:</b>\n${itemsSummary || '-'}\n\n` +
        `⚖️ وزن کل: <b>${Math.round(order.totalWeightKg || 0).toLocaleString('fa-IR')} کیلوگرم</b>\n` +
        `🚚 هزینه حمل و باربری (قیمت تخمینی): <b>${formatToman(order.shippingEstimateToman || 0)}</b>\n` +
        adminDiscountLine +
        `💳 جمع نهایی سفارش: <b>${formatToman(order.finalPayableToman || 0)}</b>\n` +
        (order.orderNotes ? `📝 یادداشت خریدار: ${escapeHtml(order.orderNotes)}\n` : '');

      await this.sendMessage(
        adminId,
        adminText,
        openOrdersBtn ? { inline_keyboard: [[openOrdersBtn]] } : undefined
      );
    }

    if (telegramUserId) {
      const openOrdersBtn = this.webAppButton('📄 مشاهده رسید و پیش‌فاکتور در وب‌اپ', 'orders');
      const customerMsg =
        `✅ <b>سفارش شما با موفقیت ثبت شد!</b>\n\n` +
        `🔖 کد پیگیری سفارش: <code>${escapeHtml(order.orderNumber)}</code>\n` +
        `📦 اقلام: ${order.items?.length || 0} قلم · وزن کل ${Math.round(order.totalWeightKg || 0).toLocaleString('fa-IR')} کیلوگرم\n` +
        distanceLine +
        `🚚 هزینه حمل و باربری (قیمت تخمینی): ${formatToman(order.shippingEstimateToman || 0)}\n` +
        adminDiscountLine +
        `💳 مبلغ کل: <b>${formatToman(order.finalPayableToman || 0)}</b>\n\n` +
        `همکاران ما در ${escapeHtml(this.getWorkshopName())} سفارش شما را بررسی و هماهنگی ارسال را انجام می‌دهند.`;
      await this.sendMessage(
        telegramUserId,
        customerMsg,
        openOrdersBtn ? { inline_keyboard: [[openOrdersBtn]] } : undefined
      );
    }
  }

  private resolveCustomerTelegramChatIds(
    order: CustomerOrder,
    explicitTelegramUserId?: number
  ): number[] {
    const ids = new Set<number>();
    if (typeof explicitTelegramUserId === 'number' && Number.isFinite(explicitTelegramUserId) && explicitTelegramUserId > 0) {
      ids.add(explicitTelegramUserId);
    }
    const cleanPhone = normalizeIranPhoneNumber(order.phoneNumber || '').slice(-10);
    if (cleanPhone.length >= 9) {
      for (const [uidStr, rec] of Object.entries(this.userPhones || {})) {
        const recPhone = normalizeIranPhoneNumber(rec?.phoneNumber || '').slice(-10);
        const uidNum = Number(uidStr);
        if (recPhone === cleanPhone && Number.isFinite(uidNum) && uidNum > 0) {
          ids.add(uidNum);
        }
      }
    }
    if (order.customerId) {
      const m = String(order.customerId).match(/^tg-(\d+)$/i);
      if (m && m[1]) {
        const parsed = Number(m[1]);
        if (Number.isFinite(parsed) && parsed > 0) ids.add(parsed);
      }
    }
    return Array.from(ids);
  }

  public async notifyOrderStatusChange(params: {
    order: CustomerOrder;
    previousStatus?: string;
    note?: string;
    explicitTelegramUserId?: number;
  }): Promise<{ notifiedAdmin: boolean; notifiedCustomerCount: number }> {
    const { order } = params;
    this.upsertOrderInSnapshot(order);
    if (!this.config.botToken) {
      return { notifiedAdmin: false, notifiedCustomerCount: 0 };
    }

    const statusLabels: Record<string, string> = {
      registered: '📝 ثبت اولیه سفارش',
      confirmed: '✅ تایید و صدور پیش‌فاکتور',
      processing: '⚙️ در حال آماده‌سازی و بارگیری',
      shipped: '🚚 ارسال شده (تحویل باربری / راننده)',
      delivered: '🎉 تحویل نهایی به مشتری',
      cancelled: '❌ لغو شده',
    };
    const nextLabel = statusLabels[order.status] || order.status;
    const prevLabel = params.previousStatus ? statusLabels[params.previousStatus] || params.previousStatus : '';
    const trackingBlock = order.trackingNumber?.trim()
      ? `\n🔎 <b>کد رهگیری مرسوله / بارنامه:</b> <code>${escapeHtml(order.trackingNumber.trim())}</code>`
      : '';
    const noteBlock = (params.note || order.adminNotes || '').trim()
      ? `\n📝 یادداشت واحد فروش: ${escapeHtml((params.note || order.adminNotes || '').trim())}`
      : '';

    const customerIds = this.resolveCustomerTelegramChatIds(order, params.explicitTelegramUserId);
    let notifiedCustomerCount = 0;
    const customerOrdersBtn = this.webAppButton('📦 مشاهده مراحل سفارش در وب‌اپ', 'orders');
    const customerText =
      `📢 <b>به‌روزرسانی وضعیت سفارش شما</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `🔖 کد سفارش: <code>${escapeHtml(order.orderNumber)}</code>\n` +
      `📌 وضعیت جدید: <b>${nextLabel}</b>` +
      (prevLabel && prevLabel !== nextLabel ? `\n⏮ مرحله قبلی: ${prevLabel}` : '') +
      trackingBlock +
      noteBlock +
      `\n💳 مبلغ قابل پرداخت: <b>${formatToman(order.finalPayableToman || 0)}</b>\n\n` +
      `🌿 ${escapeHtml(this.getWorkshopName())}`;

    for (const cid of customerIds) {
      const ok = await this.sendMessage(
        cid,
        customerText,
        customerOrdersBtn ? { inline_keyboard: [[customerOrdersBtn]] } : undefined
      );
      if (ok) notifiedCustomerCount += 1;
    }

    let notifiedAdmin = false;
    const adminId = this.config.adminChatId.trim();
    if (adminId) {
      const adminBtn = this.webAppButton('📦 باز کردن سفارش در پنل', 'orders');
      const adminText =
        `🔔 <b>تغییر وضعیت سفارش</b>\n` +
        `🔖 کد سفارش: <code>${escapeHtml(order.orderNumber)}</code> (${escapeHtml(order.customerName)})\n` +
        `📌 وضعیت فعلی: <b>${nextLabel}</b>` +
        trackingBlock +
        noteBlock +
        (notifiedCustomerCount > 0 ? `\n✈️ اطلاع‌رسانی تلگرامی برای مشتری ارسال شد (${notifiedCustomerCount})` : '');
      notifiedAdmin = await this.sendMessage(
        adminId,
        adminText,
        adminBtn ? { inline_keyboard: [[adminBtn]] } : undefined
      );
    }

    return { notifiedAdmin, notifiedCustomerCount };
  }

  public async publishSocialPost(params: {
    chatId?: string;
    text: string;
    photoDataUrlOrPath?: string;
    mediaDataUrls?: string[];
    videoDataUrlOrBuffer?: string | { buffer: Buffer; mimeType?: string; filename?: string };
    mode?: 'auto' | 'photo' | 'carousel' | 'video' | 'text';
  }): Promise<{ ok: boolean; error?: string; mediaType?: string; messageId?: number }> {
    const token = (this.config.botToken || '').trim();
    if (!token) {
      return { ok: false, error: 'توکن ربات تلگرام هنوز تنظیم نشده است.' };
    }
    const targetChat =
      (params.chatId || '').trim() ||
      (this.snapshot.settings?.telegramChannelId || '').trim() ||
      this.config.adminChatId.trim();
    if (!targetChat) {
      return {
        ok: false,
        error: 'آیدی کانال تلگرام (@channel یا شناسه عددی -100...) یا چت مدیر مشخص نشده است.',
      };
    }

    const cleanText = String(params.text || '').trim();
    if (!cleanText) {
      return { ok: false, error: 'متن پست برای انتشار خالی است.' };
    }

    // 1. Reels Video upload (sendVideo)
    if (params.videoDataUrlOrBuffer && (params.mode === 'video' || params.mode === 'auto' || !params.mode)) {
      let videoBuf: Buffer | null = null;
      let videoMime = 'video/mp4';
      let filename = `reel_${Date.now()}.mp4`;
      if (typeof params.videoDataUrlOrBuffer === 'string') {
        const vm = params.videoDataUrlOrBuffer.trim().match(/^data:(video\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
        if (vm) {
          videoMime = vm[1].toLowerCase();
          videoBuf = Buffer.from(vm[2], 'base64');
          filename = `reel_${Date.now()}.${videoMime.includes('webm') ? 'webm' : 'mp4'}`;
        }
      } else if (Buffer.isBuffer(params.videoDataUrlOrBuffer.buffer)) {
        videoBuf = params.videoDataUrlOrBuffer.buffer;
        videoMime = params.videoDataUrlOrBuffer.mimeType || 'video/mp4';
        filename = params.videoDataUrlOrBuffer.filename || filename;
      }

      if (videoBuf && videoBuf.length > 0) {
        const res = await this.tgUploadMultipart({
          method: 'sendVideo',
          fieldName: 'video',
          chatId: targetChat,
          buffer: videoBuf,
          mimeType: videoMime,
          filename,
          caption: cleanText.slice(0, 1000),
          extraFields: { supports_streaming: 'true' },
        });
        if (res.ok) {
          return { ok: true, mediaType: 'video', messageId: res.messageId };
        }
        return {
          ok: false,
          error: res.description || 'ارسال ویدیو ریلز به کانال تلگرام ناموفق بود.',
        };
      }
    }

    // 2. Carousel multi-image upload (sendMediaGroup)
    const carouselUrls = Array.isArray(params.mediaDataUrls)
      ? params.mediaDataUrls.filter((u) => typeof u === 'string' && u.startsWith('data:image/')).slice(0, 10)
      : [];
    if (carouselUrls.length >= 2 && (params.mode === 'carousel' || params.mode === 'auto' || !params.mode)) {
      try {
        const form = new FormData();
        form.append('chat_id', String(targetChat));
        const mediaArr: Array<Record<string, unknown>> = [];
        carouselUrls.forEach((dataUrl, idx) => {
          const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (!m) return;
          const mimeType = m[1];
          const buffer = Buffer.from(m[2], 'base64');
          const ext = mimeType.includes('png') ? 'png' : 'jpg';
          const attachName = `slide_${idx}`;
          const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
          form.append(attachName, blob, `slide_${idx + 1}.${ext}`);
          const entry: Record<string, unknown> = {
            type: 'photo',
            media: `attach://${attachName}`,
          };
          if (idx === 0) {
            entry.caption = cleanText.slice(0, 1000);
            entry.parse_mode = 'HTML';
          }
          mediaArr.push(entry);
        });
        if (mediaArr.length >= 2) {
          form.append('media', JSON.stringify(mediaArr));
          const resp = await fetch(`https://api.telegram.org/bot${token}/sendMediaGroup`, {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(45000),
          });
          const json = (await resp.json().catch(() => null)) as any;
          if (json?.ok) {
            return {
              ok: true,
              mediaType: 'carousel',
              messageId: Array.isArray(json.result) ? json.result[0]?.message_id : undefined,
            };
          }
        }
      } catch {
        // fallback cleanly below to single photo
      }
    }

    // 3. Single photo upload (sendPhoto)
    const photoSrc = String(params.photoDataUrlOrPath || carouselUrls[0] || '').trim();
    if (photoSrc && params.mode !== 'text') {
      if (photoSrc.startsWith('data:image/')) {
        const m = photoSrc.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (m) {
          const mimeType = m[1];
          const buffer = Buffer.from(m[2], 'base64');
          const ext = mimeType.includes('png') ? 'png' : 'jpg';
          const res = await this.tgUploadMultipart({
            method: 'sendPhoto',
            fieldName: 'photo',
            chatId: targetChat,
            buffer,
            mimeType,
            filename: `post_${Date.now()}.${ext}`,
            caption: cleanText.slice(0, 1000),
          });
          if (res.ok) return { ok: true, mediaType: 'photo', messageId: res.messageId };
        }
      } else if (/^https?:\/\//i.test(photoSrc)) {
        const res = await this.tgCall('sendPhoto', {
          chat_id: targetChat,
          photo: photoSrc,
          caption: cleanText.slice(0, 1000),
          parse_mode: 'HTML',
        });
        if (res.ok) return { ok: true, mediaType: 'photo' };
      }
    }

    // 4. Formatted HTML text fallback
    const msgRes = await this.tgCall('sendMessage', {
      chat_id: targetChat,
      text: cleanText.slice(0, 4000),
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    });
    if (!msgRes.ok) {
      return {
        ok: false,
        error: msgRes.description || 'ارسال پیام به کانال تلگرام ناموفق بود (مطمئن شوید ربات ادمین کانال است).',
      };
    }
    return { ok: true, mediaType: 'text' };
  }

  public async handleUpdate(update: any): Promise<void> {
    if (!update || typeof update !== 'object') return;
    if (!this.claimUpdateForProcessing(update)) return;
    this.lastUpdateAt = new Date().toISOString();

    try {
      if (update.callback_query) {
        const cq = update.callback_query;
        const chatId: number | undefined = cq.message?.chat?.id;
        const messageId: number | undefined = cq.message?.message_id;
        const data = String(cq.data || '');
        if (chatId) {
          this.knownChatIds.add(chatId);
          if (chatId > 0 && !this.syncedMenuChats.has(chatId)) {
            void this.syncUserChatMenuButton(chatId);
          }
          await this.withChatLock(chatId, async () => {
            await this.handleCallback(chatId, messageId, data, cq.id ? String(cq.id) : undefined);
          });
        } else if (cq.id) {
          void this.tgCall('answerCallbackQuery', { callback_query_id: cq.id });
        }
        return;
      }

      if (update.message) {
        const msg = update.message;
        const chatId: number | undefined = msg.chat?.id;
        if (!chatId) return;
        this.knownChatIds.add(chatId);
        if (chatId > 0 && !this.syncedMenuChats.has(chatId)) {
          void this.syncUserChatMenuButton(chatId);
        }
        const firstName = String(msg.from?.first_name || 'همراه گرامی');
        const fullName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim();

        await this.withChatLock(chatId, async () => {
          if (msg.contact && msg.contact.phone_number) {
            const contactOwnerId = msg.contact.user_id || msg.from?.id || chatId;
            if (!msg.from?.id || Number(contactOwnerId) === Number(msg.from.id)) {
              const savedPhone = this.setVerifiedUserPhone(contactOwnerId, msg.contact.phone_number, {
                fullName: fullName || undefined,
                username: msg.from?.username,
              });
              if (savedPhone) {
                await this.syncUserChatMenuButton(chatId);
                const sess = this.getSession(chatId);
                if (sess.awaiting === 'checkout_phone' || sess.checkoutStep === 2) {
                  sess.checkoutDraft = { ...(sess.checkoutDraft || {}), phoneNumber: savedPhone };
                  sess.awaiting = 'checkout_city';
                  sess.checkoutStep = 3;
                  this.saveChatSessions();
                  await this.sendMessage(
                    chatId,
                    `✅ شماره همراه <code>${escapeHtml(savedPhone)}</code> برای سفارش ثبت شد.`,
                    { remove_keyboard: true }
                  );
                  await this.promptCheckoutCity(chatId);
                  return;
                }
                await this.sendMessage(
                  chatId,
                  `✅ شماره موبایل <code>${escapeHtml(savedPhone)}</code> با موفقیت شناسایی و به حساب فروشگاه شما متصل شد.\n\n` +
                    `از این پس هنگام خرید داخل ربات یا باز کردن «فروشگاه»، شماره شما به‌صورت پیش‌فرض تکمیل می‌شود.`,
                  { remove_keyboard: true }
                );
                await this.sendWelcome(chatId, firstName);
                return;
              }
            }
          }

          const text = String(msg.text || '').trim();
          const caption = String(msg.caption || '').trim();
          const username = msg.from?.username ? String(msg.from.username) : undefined;

          if (Array.isArray(msg.photo) && msg.photo.length > 0) {
            const bestPhoto = msg.photo[msg.photo.length - 1];
            if (bestPhoto?.file_id) {
              await this.handlePaymentReceiptSubmission({
                chatId,
                firstName,
                fullName,
                username,
                kind: 'photo',
                fileId: String(bestPhoto.file_id),
                captionOrText: caption,
              });
              return;
            }
          }

          if (msg.document?.file_id) {
            await this.handlePaymentReceiptSubmission({
              chatId,
              firstName,
              fullName,
              username,
              kind: 'document',
              fileId: String(msg.document.file_id),
              fileName: msg.document.file_name ? String(msg.document.file_name) : undefined,
              captionOrText: caption,
            });
            return;
          }

          await this.handleTextMessage(chatId, text, firstName, { fullName, username });
        });
      }
    } catch (err: any) {
      this.lastError = err?.message || 'خطا در پردازش پیام ربات';
    }
  }

  private getSession(chatId: number): ChatSessionState {
    let s = this.chatSessions.get(chatId);
    if (!s) {
      s = {};
      this.chatSessions.set(chatId, s);
    }
    return s;
  }

  private async handleTextMessage(
    chatId: number,
    text: string,
    firstName: string,
    senderMeta?: { fullName?: string; username?: string }
  ): Promise<void> {
    const session = this.getSession(chatId);

    if (text.startsWith('/start') || text.startsWith('/menu')) {
      session.awaiting = null;
      session.checkoutStep = null;
      session.customQtyProductId = undefined;
      this.saveChatSessions();
      const startArg = text.replace(/^\/start\s*/i, '').trim();
      if (startArg) {
        const prodRef = startArg.replace(/^(?:prod_|prod:|p_|p:|product_)/i, '').trim();
        const targetProd =
          this.resolveProductFromRef(prodRef) ||
          mergeCatalogProducts(this.snapshot).find((p) => p.slug === prodRef || p.id === startArg);
        if (targetProd) {
          await this.showProductDetail(chatId, undefined, targetProd.id);
          return;
        }
      }
      await this.sendWelcome(chatId, firstName);
      return;
    }

    if (text === '/myid') {
      session.awaiting = null;
      this.saveChatSessions();
      await this.sendMessage(
        chatId,
        `🆔 <b>شناسه عددی تلگرام شما (Chat ID):</b>\n\n<code>${chatId}</code>\n\n` +
          `مدیر گرامی می‌توانید این عدد را در پنل مدیریت ← تب <b>ربات تلگرام و مینی‌اپ</b> وارد کنید تا تمام سفارش‌های جدید مستقیماً به تلگرام شما ارسال شوند.`
      );
      return;
    }

    if (text === '/shop') {
      session.awaiting = null;
      session.checkoutStep = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-live-catalog')) {
        await this.sendMessage(chatId, '⚠️ بخش کاتالوگ محصولات در ربات موقتاً توسط مدیریت غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showCatalogMenu(chatId);
      return;
    }

    if (text === '/cart') {
      session.awaiting = null;
      session.checkoutStep = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-cart-checkout')) {
        await this.sendMessage(chatId, '⚠️ بخش سبد خرید درون ربات موقتاً توسط مدیریت غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showBotCart(chatId);
      return;
    }

    if (text.startsWith('/search')) {
      if (!this.isCapEnabled('cap-search')) {
        await this.sendMessage(chatId, '⚠️ بخش جستجوی سریع موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      const q = text.replace(/^\/search\s*/i, '').trim();
      if (q) {
        session.awaiting = null;
        this.saveChatSessions();
        await this.showProductSearchResults(chatId, q);
      } else {
        session.awaiting = 'product_search';
        this.saveChatSessions();
        await this.showSearchPrompt(chatId);
      }
      return;
    }

    if (text === '/payment') {
      if (!this.isCapEnabled('cap-card-receipt')) {
        await this.sendMessage(chatId, '⚠️ بخش اطلاعات بانکی و ارسال رسید موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showPaymentInfo(chatId);
      return;
    }

    if (text === '/calculator') {
      session.awaiting = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-calculator')) {
        await this.sendMessage(chatId, '⚠️ بخش محاسبه‌گر دوز موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showCalculatorMenu(chatId);
      return;
    }

    if (text === '/tips') {
      session.awaiting = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-tips')) {
        await this.sendMessage(chatId, '⚠️ بخش نکات باغبانی موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showTipsCategories(chatId);
      return;
    }

    if (text.startsWith('/weather')) {
      session.awaiting = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-weather')) {
        await this.sendMessage(chatId, '⚠️ بخش هواشناسی کشاورزی موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      const cityArg = text.replace(/^\/weather\s*/i, '').trim();
      if (cityArg) {
        await this.sendWeatherForCity(chatId, cityArg);
      } else {
        await this.showWeatherMenu(chatId);
      }
      return;
    }

    if (text === '/orders') {
      if (!this.isCapEnabled('cap-tracking')) {
        await this.sendMessage(chatId, '⚠️ بخش پیگیری سفارش در ربات موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      session.awaiting = 'order_search';
      this.saveChatSessions();
      await this.showOrdersPrompt(chatId);
      return;
    }

    if (text === '/consultant') {
      if (!this.isCapEnabled('cap-consultant')) {
        await this.sendMessage(chatId, '⚠️ بخش مشاوره آنلاین موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      session.awaiting = 'consultant';
      this.saveChatSessions();
      await this.showConsultantPrompt(chatId);
      return;
    }

    if (text === '/contact') {
      session.awaiting = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-contact')) {
        await this.sendMessage(chatId, '⚠️ بخش اطلاعات تماس موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.showContactInfo(chatId);
      return;
    }

    if (text === '/phone') {
      session.awaiting = null;
      this.saveChatSessions();
      if (!this.isCapEnabled('cap-phone-sync')) {
        await this.sendMessage(chatId, '⚠️ بخش همگام‌سازی شماره موبایل موقتاً غیرفعال شده است.', this.buildMainMenuKeyboard(chatId));
        return;
      }
      await this.sendPhoneRequestKeyboard(chatId);
      return;
    }

    if (text === 'بازگشت به منوی اصلی 🔙' || text === 'انصراف از ثبت سفارش ❌') {
      session.awaiting = null;
      session.checkoutStep = null;
      session.customQtyProductId = undefined;
      this.saveChatSessions();
      await this.sendMessage(chatId, 'به منوی اصلی بازگشتید ✓', { remove_keyboard: true });
      await this.sendWelcome(chatId, firstName);
      return;
    }

    if (session.awaiting === 'custom_prod_qty' && session.customQtyProductId && text) {
      const prod = this.resolveProductFromRef(session.customQtyProductId);
      const asciiDigits = text
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
        .replace(/[^\d.]/g, '');
      const parsedNum = Number(asciiDigits);
      if (!prod || !prod.inStock) {
        session.awaiting = null;
        session.customQtyProductId = undefined;
        this.saveChatSessions();
        await this.showCatalogMenu(chatId);
        return;
      }
      if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
        await this.sendMessage(
          chatId,
          '⚠️ لطفاً فقط یک عدد معتبر به عنوان مقدار یا وزن (مثلاً <code>150</code>) وارد کنید:'
        );
        return;
      }
      session.awaiting = null;
      session.customQtyProductId = undefined;
      this.saveChatSessions();
      await this.handleAddCustomQtyToCart(chatId, prod, parsedNum);
      return;
    }

    // Conversational inputs based on user context
    if (session.awaiting === 'checkout_name' && text) {
      session.checkoutDraft = { ...(session.checkoutDraft || {}), fullName: text };
      this.saveChatSessions();
      await this.promptCheckoutPhone(chatId);
      return;
    }

    if (session.awaiting === 'checkout_phone' && text) {
      const normalizedPhone = normalizeIranPhoneNumber(text);
      if (normalizedPhone.length < 10) {
        await this.sendMessage(
          chatId,
          '⚠️ شماره همراه واردشده معتبر نیست. لطفاً شماره ۱۱ رقمی صحیح (مثل <code>09123456789</code>) یا دکمه «ارسال شماره من» را انتخاب کنید.'
        );
        return;
      }
      this.setVerifiedUserPhone(chatId, normalizedPhone, {
        fullName: session.checkoutDraft?.fullName || senderMeta?.fullName,
        username: senderMeta?.username,
      });
      session.checkoutDraft = { ...(session.checkoutDraft || {}), phoneNumber: normalizedPhone };
      this.saveChatSessions();
      await this.sendMessage(chatId, `✓ شماره <code>${escapeHtml(normalizedPhone)}</code> ثبت شد.`, { remove_keyboard: true });
      await this.promptCheckoutCity(chatId);
      return;
    }

    if (session.awaiting === 'checkout_city' && text) {
      const parts = text.split(/[-–/،,]/).map((s) => s.trim()).filter(Boolean);
      const province = parts.length >= 2 ? parts[0] : parts[0];
      const city = parts.length >= 2 ? parts.slice(1).join(' ') : parts[0];
      session.checkoutDraft = { ...(session.checkoutDraft || {}), province, city };
      this.saveChatSessions();
      await this.promptCheckoutAddress(chatId);
      return;
    }

    if (session.awaiting === 'checkout_address' && text) {
      session.checkoutDraft = { ...(session.checkoutDraft || {}), deliveryAddress: text };
      this.saveChatSessions();
      await this.promptCheckoutDeliveryMethod(chatId);
      return;
    }

    if (session.awaiting === 'checkout_notes' && text) {
      const cleanNote = text === 'ندارم' || text === '-' ? '' : text;
      session.checkoutDraft = { ...(session.checkoutDraft || {}), orderNotes: cleanNote };
      session.awaiting = null;
      this.saveChatSessions();
      await this.showCheckoutConfirmSummary(chatId);
      return;
    }

    if (session.awaiting === 'product_search' && text) {
      session.awaiting = null;
      this.saveChatSessions();
      await this.showProductSearchResults(chatId, text);
      return;
    }

    if (session.awaiting === 'payment_receipt' && text) {
      await this.handlePaymentReceiptSubmission({
        chatId,
        firstName,
        fullName: senderMeta?.fullName,
        username: senderMeta?.username,
        kind: 'text',
        captionOrText: text,
      });
      return;
    }

    if (session.awaiting === 'weather_city' && text) {
      session.awaiting = null;
      this.saveChatSessions();
      await this.sendWeatherForCity(chatId, text);
      return;
    }

    if (session.awaiting === 'order_search' && text) {
      await this.lookupOrdersByQuery(chatId, text);
      return;
    }

    if (session.awaiting === 'consultant' && text) {
      await this.replyWithConsultant(chatId, text);
      return;
    }

    if (session.checkoutStep && session.checkoutStep >= 1 && session.checkoutStep <= 7) {
      await this.showActiveCheckoutStep(chatId, session.checkoutStep);
      return;
    }

    // Smart auto-detection for free text even without command
    if (/^ORD-/i.test(text) || /^09\d{9}$/.test(text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)))) {
      await this.lookupOrdersByQuery(chatId, text);
      return;
    }

    if (text.length >= 4) {
      await this.replyWithConsultant(chatId, text);
      return;
    }

    await this.sendWelcome(chatId, firstName);
  }

  private async showActiveCheckoutStep(chatId: number, step: 1 | 2 | 3 | 4 | 5 | 6 | 7, messageId?: number): Promise<void> {
    switch (step) {
      case 1:
        await this.startBotCheckout(chatId, messageId);
        return;
      case 2:
        await this.promptCheckoutPhone(chatId, messageId);
        return;
      case 3:
        await this.promptCheckoutCity(chatId, messageId);
        return;
      case 4:
        await this.promptCheckoutAddress(chatId, messageId);
        return;
      case 5:
        await this.promptCheckoutDeliveryMethod(chatId, messageId);
        return;
      case 6:
        await this.promptCheckoutNotes(chatId, messageId);
        return;
      case 7:
        await this.showCheckoutConfirmSummary(chatId, messageId);
        return;
    }
  }

  private async handleCallback(
    chatId: number,
    messageId: number | undefined,
    data: string,
    callbackQueryId?: string
  ): Promise<void> {
    const session = this.getSession(chatId);
    let callbackAnswered = false;
    const ackCallback = async (text?: string, showAlert = false) => {
      if (!callbackQueryId || callbackAnswered) return;
      callbackAnswered = true;
      await this.tgCall('answerCallbackQuery', {
        callback_query_id: callbackQueryId,
        ...(text ? { text } : {}),
        ...(showAlert ? { show_alert: true } : {}),
      });
    };

    try {
      if (data === 'cb:home') {
        session.awaiting = null;
        session.checkoutStep = null;
        session.customQtyProductId = undefined;
        this.saveChatSessions();
        await ackCallback();
        await this.editOrSendMessage(chatId, messageId, this.buildWelcomeText('همراه گرامی'), this.buildMainMenuKeyboard(chatId), true);
        return;
      }

      if (data === 'cb:shop') {
        session.awaiting = null;
        session.checkoutStep = null;
        session.customQtyProductId = undefined;
        this.saveChatSessions();
        await ackCallback();
        await this.showCatalogMenu(chatId, messageId, 'all');
        return;
      }

      if (data.startsWith('cb:shop_cat:')) {
        session.awaiting = null;
        session.checkoutStep = null;
        this.saveChatSessions();
        const cat = data.slice('cb:shop_cat:'.length);
        await ackCallback();
        await this.showCatalogMenu(chatId, messageId, cat);
        return;
      }

      if (data === 'cb:search') {
        session.awaiting = 'product_search';
        session.checkoutStep = null;
        this.saveChatSessions();
        await ackCallback();
        await this.showSearchPrompt(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:p:') || data.startsWith('cb:prod:')) {
        const ref = data.startsWith('cb:p:') ? data.slice('cb:p:'.length) : data.slice('cb:prod:'.length);
        const prod = this.resolveProductFromRef(ref);
        await ackCallback();
        await this.showProductDetail(chatId, messageId, prod?.id || ref);
        return;
      }

      if (data.startsWith('cb:pv:') || data.startsWith('cb:prod_voice:')) {
        const ref = data.startsWith('cb:pv:') ? data.slice('cb:pv:'.length) : data.slice('cb:prod_voice:'.length);
        const prod = this.resolveProductFromRef(ref);
        await ackCallback('🎙️ در حال آماده‌سازی معرفی صوتی...');
        await this.handleProductVoiceIntro(chatId, prod?.id || ref);
        return;
      }

      if (data.startsWith('cb:cq:')) {
        const ref = data.slice('cb:cq:'.length);
        const prod = this.resolveProductFromRef(ref);
        await ackCallback();
        if (prod) {
          await this.promptCustomProductQuantity(chatId, prod, messageId);
        } else {
          await this.showCatalogMenu(chatId, messageId);
        }
        return;
      }

      if (data.startsWith('cb:cqp:')) {
        const rest = data.slice('cb:cqp:'.length);
        const lastColon = rest.lastIndexOf(':');
        if (lastColon > 0) {
          const ref = rest.slice(0, lastColon);
          const qty = Number(rest.slice(lastColon + 1));
          const prod = this.resolveProductFromRef(ref);
          if (prod && Number.isFinite(qty) && qty > 0) {
            await ackCallback('✅ به سبد خرید اضافه شد');
            await this.handleAddCustomQtyToCart(chatId, prod, qty);
            return;
          }
        }
        await ackCallback();
        return;
      }

      if (data.startsWith('cb:ca:') || data.startsWith('cb:cart_add:')) {
        const rest = data.startsWith('cb:ca:') ? data.slice('cb:ca:'.length) : data.slice('cb:cart_add:'.length);
        const lastColon = rest.lastIndexOf(':');
        if (lastColon > 0) {
          const prodRef = rest.slice(0, lastColon);
          const pkgIdx = Number(rest.slice(lastColon + 1));
          const prod = this.resolveProductFromRef(prodRef);
          await ackCallback('✅ به سبد اضافه شد');
          await this.handleAddCartCallback(chatId, prod?.id || prodRef, pkgIdx);
          return;
        }
        await ackCallback();
        return;
      }

      if (data === 'cb:bot_cart') {
        session.awaiting = null;
        session.checkoutStep = null;
        session.customQtyProductId = undefined;
        this.saveChatSessions();
        await ackCallback();
        await this.showBotCart(chatId, messageId);
        return;
      }

      // UID-based cart operations (fixes swapped product edits/deletions) + index fallback for legacy messages
      if (data.startsWith('cb:ci:') || data.startsWith('cb:cart_inc:')) {
        if (data.startsWith('cb:ci:')) {
          this.updateChatCartByUid(chatId, data.slice('cb:ci:'.length), 1);
        } else {
          this.updateChatCartIndexQty(chatId, Number(data.slice('cb:cart_inc:'.length)), 1);
        }
        await ackCallback();
        await this.showBotCart(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:cd:') || data.startsWith('cb:cart_dec:')) {
        if (data.startsWith('cb:cd:')) {
          this.updateChatCartByUid(chatId, data.slice('cb:cd:'.length), -1);
        } else {
          this.updateChatCartIndexQty(chatId, Number(data.slice('cb:cart_dec:'.length)), -1);
        }
        if (this.getChatCart(chatId).length === 0) {
          session.awaiting = null;
          session.checkoutStep = null;
          session.customQtyProductId = undefined;
          session.checkoutDraft = undefined;
          this.saveChatSessions();
        }
        await ackCallback();
        await this.showBotCart(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:cx:') || data.startsWith('cb:cart_del:')) {
        if (data.startsWith('cb:cx:')) {
          this.updateChatCartByUid(chatId, data.slice('cb:cx:'.length), -99999);
        } else {
          this.updateChatCartIndexQty(chatId, Number(data.slice('cb:cart_del:'.length)), -99999);
        }
        if (this.getChatCart(chatId).length === 0) {
          session.awaiting = null;
          session.checkoutStep = null;
          session.customQtyProductId = undefined;
          session.checkoutDraft = undefined;
          this.saveChatSessions();
        }
        await ackCallback('🗑 از سبد حذف شد');
        await this.showBotCart(chatId, messageId);
        return;
      }

      if (data === 'cb:cart_clear') {
        this.clearChatCart(chatId);
        session.awaiting = null;
        session.checkoutStep = null;
        session.customQtyProductId = undefined;
        session.checkoutDraft = undefined;
        this.saveChatSessions();
        await ackCallback('🧹 سبد خرید کاملاً خالی شد');
        await this.showBotCart(chatId, messageId);
        return;
      }

      if (data === 'cb:checkout_start') {
        await ackCallback();
        await this.startBotCheckout(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:chk_back:')) {
        const target = Number(data.slice('cb:chk_back:'.length)) as 1 | 2 | 3 | 4 | 5 | 6;
        if (target >= 1 && target <= 6) {
          await ackCallback();
          await this.showActiveCheckoutStep(chatId, target, messageId);
          return;
        }
      }

      if (data === 'cb:chk_use_saved_name' || data.startsWith('cb:chk_use_name:')) {
        if (session.checkoutStep && session.checkoutStep !== 1) {
          await ackCallback('⚠️ این دکمه مربوط به مرحله قبل است؛ ادامه مرحله فعلی...');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        const savedFullName = this.userPhones[String(chatId)]?.fullName?.trim();
        const nm =
          savedFullName ||
          (data.startsWith('cb:chk_use_name:')
            ? decodeURIComponent(data.slice('cb:chk_use_name:'.length)).trim()
            : '');
        await ackCallback();
        if (nm) {
          session.checkoutDraft = { ...(session.checkoutDraft || {}), fullName: nm };
          this.saveChatSessions();
          await this.promptCheckoutPhone(chatId, messageId);
        } else {
          await this.startBotCheckout(chatId, messageId);
        }
        return;
      }

      if (data === 'cb:chk_use_saved_phone') {
        if (session.checkoutStep && session.checkoutStep !== 2) {
          await ackCallback('⚠️ این دکمه مربوط به مرحله قبل است؛ ادامه مرحله فعلی...');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        await ackCallback();
        const saved = this.userPhones[String(chatId)]?.phoneNumber;
        if (saved) {
          session.checkoutDraft = { ...(session.checkoutDraft || {}), phoneNumber: saved };
          this.saveChatSessions();
          await this.promptCheckoutCity(chatId, messageId);
        } else {
          await this.promptCheckoutPhone(chatId, messageId);
        }
        return;
      }

      if (data.startsWith('cb:chk_city:')) {
        if (session.checkoutStep && session.checkoutStep !== 3) {
          await ackCallback('⚠️ این دکمه مربوط به مرحله قبل است؛ ادامه مرحله فعلی...');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        const arg = data.slice('cb:chk_city:'.length);
        const asIdx = Number(arg);
        let prov = '';
        let city = '';
        if (/^\d+$/.test(arg) && PRESET_CHECKOUT_CITIES[asIdx]) {
          prov = PRESET_CHECKOUT_CITIES[asIdx].province;
          city = PRESET_CHECKOUT_CITIES[asIdx].city;
        } else {
          const [p1, p2] = arg.split('|');
          prov = p1 || arg;
          city = p2 || p1 || arg;
        }
        session.checkoutDraft = { ...(session.checkoutDraft || {}), province: prov, city };
        this.saveChatSessions();
        await ackCallback();
        await this.promptCheckoutAddress(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:chk_deliv:')) {
        if (session.checkoutStep && session.checkoutStep < 5) {
          await ackCallback('⚠️ این دکمه مربوط به مرحله قبل است؛ ادامه مرحله فعلی...');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        const method = data.slice('cb:chk_deliv:'.length) as CustomerOrder['deliveryMethod'];
        session.checkoutDraft = { ...(session.checkoutDraft || {}), deliveryMethod: method };
        this.saveChatSessions();
        await ackCallback();
        await this.promptCheckoutNotes(chatId, messageId);
        return;
      }

      if (data === 'cb:chk_skip_notes') {
        if (session.checkoutStep && session.checkoutStep !== 6) {
          await ackCallback('⚠️ این دکمه مربوط به مرحله قبل است؛ ادامه مرحله فعلی...');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        session.checkoutDraft = { ...(session.checkoutDraft || {}), orderNotes: '' };
        session.awaiting = null;
        this.saveChatSessions();
        await ackCallback();
        await this.showCheckoutConfirmSummary(chatId, messageId);
        return;
      }

      if (data === 'cb:chk_confirm') {
        if (session.checkoutStep && session.checkoutStep !== 7) {
          await ackCallback('⚠️ ابتدا مراحل قبلی سفارش را تکمیل کنید.');
          await this.clearMessageInlineButtons(chatId, messageId);
          await this.showActiveCheckoutStep(chatId, session.checkoutStep);
          return;
        }
        if (this.checkoutSubmittingChats.has(chatId)) {
          await ackCallback('⏳ سفارش شما در حال ثبت نهایی است...');
          return;
        }
        await ackCallback('⏳ در حال ثبت نهایی سفارش...');
        await this.finalizeBotOrder(chatId, messageId);
        return;
      }

      if (data === 'cb:calc') {
        session.awaiting = null;
        session.checkoutStep = null;
        this.saveChatSessions();
        await ackCallback();
        await this.showCalculatorMenu(chatId, messageId);
        return;
      }

      if (data.startsWith('cb:calc_cat:')) {
        const cat = data.slice('cb:calc_cat:'.length);
        await ackCallback();
        await this.showCalculatorPlantsByCategory(chatId, messageId, cat);
        return;
      }

      if (data.startsWith('cb:calc_plant:')) {
        const plantId = data.slice('cb:calc_plant:'.length);
        await ackCallback();
        await this.showCalculatorPlantDose(chatId, messageId, plantId);
        return;
      }

    if (data.startsWith('cb:calc_qty:')) {
      const parts = data.slice('cb:calc_qty:'.length).split(':');
      const plantId = parts[0];
      const unitsCount = Math.max(1, Number(parts[1]) || 10);
      await this.showCalculatorPlantDose(chatId, messageId, plantId, unitsCount);
      return;
    }

    if (data.startsWith('cb:calc_cart:')) {
      const parts = data.slice('cb:calc_cart:'.length).split(':');
      const plantId = parts[0];
      const unitsCount = Math.max(1, Number(parts[1]) || 10);
      await this.addCalculatedPlantPackToBotCart(chatId, plantId, unitsCount);
      return;
    }

    if (data === 'cb:tips') {
      session.awaiting = null;
      await this.showTipsCategories(chatId, messageId);
      return;
    }

    if (data.startsWith('cb:tip_cat:')) {
      const rest = data.slice('cb:tip_cat:'.length);
      const [cat, pageStr] = rest.split(':');
      const page = Math.max(0, parseInt(pageStr || '0', 10) || 0);
      await this.showTipsList(chatId, messageId, cat, page);
      return;
    }

    if (data.startsWith('cb:tip:')) {
      const tipId = data.slice('cb:tip:'.length);
      await this.showTipDetail(chatId, messageId, tipId);
      return;
    }

    if (data === 'cb:weather') {
      session.awaiting = 'weather_city';
      await this.showWeatherMenu(chatId, messageId);
      return;
    }

    if (data.startsWith('cb:wc:')) {
      session.awaiting = null;
      const idx = parseInt(data.slice('cb:wc:'.length), 10);
      const city =
        (Array.isArray(session.quickWeatherCities) ? session.quickWeatherCities[idx] : undefined) ||
        'تهران';
      await this.sendWeatherForCity(chatId, city, messageId);
      return;
    }

    if (data.startsWith('cb:weather_city:')) {
      session.awaiting = null;
      const city = data.slice('cb:weather_city:'.length);
      await this.sendWeatherForCity(chatId, city, messageId);
      return;
    }

    if (data === 'cb:orders') {
      session.awaiting = 'order_search';
      await this.showOrdersPrompt(chatId, messageId);
      return;
    }

    if (data === 'cb:orders_my_phone') {
      const savedPhone = this.userPhones[String(chatId)]?.phoneNumber;
      if (savedPhone) {
        await this.lookupOrdersByQuery(chatId, savedPhone);
      } else {
        await this.showOrdersPrompt(chatId, messageId);
      }
      return;
    }

    if (data === 'cb:consultant') {
      session.awaiting = 'consultant';
      await this.showConsultantPrompt(chatId, messageId);
      return;
    }

    if (data.startsWith('cb:faq:')) {
      const faqId = data.slice('cb:faq:'.length);
      const item = CONSULTANT_FAQ_ITEMS.find((f) => f.id === faqId);
      if (item) {
        const backMarkup = {
          inline_keyboard: [
            ...(this.webAppButton('💬 گفتگوی کامل در وب‌اپ', 'tips')
              ? [[this.webAppButton('💬 گفتگوی کامل در وب‌اپ', 'tips')!]]
              : []),
            [{ text: '🔙 بازگشت به سوالات پرتکرار', callback_data: 'cb:consultant' }],
          ],
        };
        await this.editOrSendMessage(
          chatId,
          messageId,
          `❓ <b>${escapeHtml(item.question)}</b>\n\n` +
            `🌿 <b>پاسخ تخصصی کارشناس ${escapeHtml(this.getWorkshopName())}:</b>\n${escapeHtml(item.advisorAnswer)}\n\n` +
            `📊 <b>مقدار مصرف:</b> ${escapeHtml(item.dosageHighlight)}\n` +
            `⚠️ <b>نکته احتیاطی:</b> ${escapeHtml(item.cautionNote)}\n` +
            `🛒 <b>محصول پیشنهادی:</b> ${escapeHtml(item.recommendedProductName)}`,
          backMarkup
        );
      }
      return;
    }

    if (data === 'cb:payment') {
      await this.showPaymentInfo(chatId, messageId);
      return;
    }

    if (data === 'cb:send_receipt') {
      session.awaiting = 'payment_receipt';
      await this.sendMessage(
        chatId,
        `📤 <b>ارسال رسید واریز وجه</b>\n\n` +
          `لطفاً هم‌اکنون <b>عکس فیش واریزی</b>، <b>فایل PDF رسید</b> یا <b>شماره پیگیری / متن تراکنش بانکی</b> را همینجا در چت ارسال کنید تا مستقیماً به مدیریت تحویل داده شود:`,
        { inline_keyboard: [[{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]] }
      );
      return;
    }

    if (data === 'cb:contact') {
      session.awaiting = null;
      await this.showContactInfo(chatId, messageId);
      return;
    }

    if (data === 'cb:ask_phone') {
      session.awaiting = null;
      await this.sendPhoneRequestKeyboard(chatId);
      return;
    }

    if (data.startsWith('cb:cap_act:')) {
      session.awaiting = null;
      const capId = data.slice('cb:cap_act:'.length);
      const cap = this.getCapability(capId);
      if (cap) {
        const bodyText = (cap.actionValue || cap.description || cap.title || '').trim();
        const webShopBtn = this.webAppButton('🛍 باز کردن فروشگاه (وب‌اپ)', 'catalog', undefined, chatId);
        const replyRows: any[][] = [];
        if (webShopBtn) replyRows.push([webShopBtn]);
        replyRows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);
        await this.editOrSendMessage(
          chatId,
          messageId,
          `${escapeHtml(cap.icon || '✨')} <b>${escapeHtml(cap.title)}</b>\n\n${escapeHtml(bodyText)}`,
          { inline_keyboard: replyRows }
        );
      } else {
        await this.editOrSendMessage(chatId, messageId, this.buildWelcomeText('همراه گرامی'), this.buildMainMenuKeyboard(chatId));
      }
      return;
    }
    } catch (err: any) {
      this.lastError = err?.message || 'خطا در پردازش دکمه ربات';
    } finally {
      await ackCallback();
    }
  }

  private buildWelcomeText(firstName: string): string {
    const s = this.snapshot.settings;
    const workshop = this.getWorkshopName();
    const tagline = s.appTagline || 'فروشگاه آنلاین و سامانه تخصصی تغذیه زیست‌فناوری';
    const address = s.workshopAddress ? `\n📍 ${escapeHtml(s.workshopAddress)}` : '';
    const phone = s.supportPhone ? `\n📞 پشتیبانی: <code>${escapeHtml(s.supportPhone)}</code>` : '';
    const webNotice = isHttpsUrl(this.getEffectiveWebAppUrl())
      ? '\n✨ <b>برای خرید مستقیم و دسترسی کامل به سبد خرید، فاکتور قابل چاپ و پخش صوتی محصولات، دکمه زیر را لمس کنید:</b>'
      : '\n📌 از منوی زیر تمام محصولات، قیمت‌ها، محاسبه دوز، هواشناسی و نکات طلایی را مشاهده کنید:';

    return (
      `سلام <b>${escapeHtml(firstName)}</b> عزیز 🌱\n` +
      `به ربات فروشگاه <b>${escapeHtml(workshop)}</b> خوش آمدید!\n` +
      `<i>${escapeHtml(tagline)}</i>` +
      `${address}${phone}\n` +
      `${webNotice}`
    );
  }

  private async sendWelcome(chatId: number, firstName: string): Promise<void> {
    if (!this.syncedMenuChats.has(chatId)) {
      void this.syncUserChatMenuButton(chatId);
    }
    await this.sendMessage(chatId, this.buildWelcomeText(firstName), this.buildMainMenuKeyboard(chatId));
  }

  private async sendPhoneRequestKeyboard(chatId: number): Promise<void> {
    await this.sendMessage(
      chatId,
      `📱 <b>اتصال سریع شماره موبایل تلگرام به فروشگاه</b>\n\n` +
        `برای اینکه هنگام ورود و ثبت‌نام در وب‌اپ شماره موبایل شما به‌صورت پیش‌فرض و خودکار تکمیل شود، دکمه پایین صفحه را لمس کنید:`,
      {
        keyboard: [
          [{ text: '📱 ارسال و تایید شماره موبایل من', request_contact: true }],
          [{ text: 'بازگشت به منوی اصلی 🔙' }],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      }
    );
  }

  private async showCatalogMenu(chatId: number, messageId?: number, categoryFilter = 'all'): Promise<void> {
    const allProducts = mergeCatalogProducts(this.snapshot);
    const categories = [
      { id: 'all', label: 'همه' },
      { id: 'vermicompost', label: 'ورمیکمپوست' },
      { id: 'compost', label: 'کمپوست' },
      { id: 'liquid', label: 'ورمی‌تی مایع' },
      { id: 'mineral', label: 'زئولیت و معدنی' },
      { id: 'substrate', label: 'بستر کشت' },
      { id: 'starter', label: 'کرم زنده' },
    ].filter((c) => c.id === 'all' || allProducts.some((p) => p.category === c.id));

    const products =
      categoryFilter === 'all'
        ? allProducts
        : allProducts.filter((p) => p.category === categoryFilter);

    const lines = products.slice(0, 12).map((p, idx) => {
      const minPkg = [...(p.packagingOptions || [])]
        .filter((o) => !o.isOutOfStock)
        .sort((a, b) => a.priceToman - b.priceToman)[0];
      const stockBadge = p.inStock ? '✅ موجود' : '⏳ ناموجود';
      const unitFallbackRate =
        p.unitPricingConfig?.enabled && p.unitPricingConfig.baseUnitRateToman > 0
          ? `از <b>${formatToman(p.unitPricingConfig.baseUnitRateToman + (p.unitPricingConfig.packagingFeePerUnitToman || 0))}</b> / ${escapeHtml(p.unitPricingConfig.unitLabel || p.baseUnitLabel || 'کیلوگرم')}`
          : p.baseUnitPriceToman && p.baseUnitPriceToman > 0
          ? `هر ${escapeHtml(p.baseUnitLabel || 'کیلوگرم')} <b>${formatToman(p.baseUnitPriceToman)}</b>`
          : '';
      const priceStr = minPkg
        ? `از <b>${formatToman(minPkg.priceToman)}</b> (${escapeHtml(minPkg.weightOrVolume)})`
        : unitFallbackRate;
      return `${idx + 1}. <b>${escapeHtml(p.name)}</b>\n   ${stockBadge}${priceStr ? ` · ${priceStr}` : ''}`;
    });

    const buttons: any[][] = [];
    // Category filter rows (adaptive width so labels never get truncated on mobile)
    const categoryButtons = categories.map((c) => ({
      text: `${categoryFilter === c.id ? '● ' : ''}${c.label}`,
      callback_data: c.id === 'all' ? 'cb:shop' : `cb:shop_cat:${c.id}`,
    }));
    for (const row of packAdaptiveButtons(categoryButtons, 15)) {
      buttons.push(row);
    }

    for (const p of products.slice(0, 12)) {
      const minPkg = [...(p.packagingOptions || [])]
        .filter((o) => !o.isOutOfStock)
        .sort((a, b) => a.priceToman - b.priceToman)[0];
      const pRef = makeShortProductRef(p.id);
      const baseBtnLabel = `${p.inStock ? '🟢' : '🔴'} ${p.name}`;
      const compactPrice = minPkg ? ` · ${Math.round(minPkg.priceToman / 1000).toLocaleString('fa-IR')}هزارت` : '';
      const fullBtnText =
        compactPrice && baseBtnLabel.length + compactPrice.length <= 38
          ? `${baseBtnLabel}${compactPrice}`
          : fitButtonText(baseBtnLabel, 58);
      buttons.push([
        {
          text: fullBtnText,
          callback_data: `cb:p:${pRef}`,
        },
      ]);
    }

    const cartCount = this.getChatCartItemCount(chatId);
    buttons.push([
      { text: '🔍 جستجوی محصول', callback_data: 'cb:search' },
      { text: cartCount > 0 ? `🧺 سبد خرید (${cartCount})` : '🧺 سبد خرید', callback_data: 'cb:bot_cart' },
    ]);
    const webShopBtn = this.webAppButton('🌐 باز کردن فروشگاه در وب‌اپ', 'catalog', undefined, chatId);
    if (webShopBtn) buttons.push([webShopBtn]);
    buttons.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🛍 <b>کاتالوگ محصولات و قیمت روز (${products.length} محصول)</b>\n\n` +
        `${lines.length > 0 ? lines.join('\n\n') : 'محصولی در این دسته یافت نشد.'}\n\n` +
        `👇 روی نام هر محصول بزنید تا <b>صفحه اختصاصی کالا (تصویر + مشخصات + معرفی محصول و خرید)</b> باز شود:`,
      { inline_keyboard: buttons },
      true
    );
  }

  private async showSearchPrompt(chatId: number, messageId?: number): Promise<void> {
    await this.editOrSendMessage(
      chatId,
      messageId,
      `🔍 <b>جستجوی سریع در محصولات کارگاه</b>\n\n` +
        `نام محصول یا نیاز خود را همینجا بنویسید و ارسال کنید\n(مثال: <code>ورمیکمپوست</code>، <code>زئولیت</code>، <code>قهوه</code>، <code>ورمی‌تی</code>):`,
      {
        inline_keyboard: [
          [{ text: '🛍 مشاهده همه محصولات', callback_data: 'cb:shop' }],
          [{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }],
        ],
      }
    );
  }

  private async showProductSearchResults(chatId: number, query: string): Promise<void> {
    const q = query.trim().toLowerCase();
    const products = mergeCatalogProducts(this.snapshot).filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );

    if (products.length === 0) {
      await this.sendMessage(
        chatId,
        `🔍 محصولی با عبارت «<b>${escapeHtml(query)}</b>» یافت نشد.\nمی‌توانید عبارت دیگری جستجو کنید یا فهرست کامل محصولات را ببینید:`,
        {
          inline_keyboard: [
            [{ text: '🛍 همه محصولات', callback_data: 'cb:shop' }],
            [{ text: '🔍 جستجوی مجدد', callback_data: 'cb:search' }],
            [{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }],
          ],
        }
      );
      return;
    }

    const buttons: any[][] = products.slice(0, 10).map((p) => {
      const minPkg = [...(p.packagingOptions || [])]
        .filter((o) => !o.isOutOfStock)
        .sort((a, b) => a.priceToman - b.priceToman)[0];
      const baseBtnLabel = `${p.inStock ? '🟢' : '🔴'} ${p.name}`;
      const compactPrice = minPkg ? ` · ${Math.round(minPkg.priceToman / 1000).toLocaleString('fa-IR')}هزارت` : '';
      const fullBtnText =
        compactPrice && baseBtnLabel.length + compactPrice.length <= 38
          ? `${baseBtnLabel}${compactPrice}`
          : fitButtonText(baseBtnLabel, 58);
      return [
        {
          text: fullBtnText,
          callback_data: `cb:p:${makeShortProductRef(p.id)}`,
        },
      ];
    });
    buttons.push([
      { text: '🛍 همه محصولات', callback_data: 'cb:shop' },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);

    await this.sendMessage(
      chatId,
      `🔍 <b>نتیجه جستجو برای «${escapeHtml(query)}» (${products.length} مورد):</b>\n👇 روی محصول دلخواه بزنید تا صفحه کامل کالا باز شود:`,
      { inline_keyboard: buttons }
    );
  }

  private async showProductDetail(chatId: number, messageId: number | undefined, prodId: string): Promise<void> {
    const products = mergeCatalogProducts(this.snapshot);
    const p = products.find((item) => item.id === prodId || makeShortProductRef(item.id) === prodId || item.slug === prodId);
    if (!p) {
      await this.showCatalogMenu(chatId, messageId);
      return;
    }

    const pRef = makeShortProductRef(p.id);
    const pkgs = p.packagingOptions || [];
    const pkgLines = pkgs.map((pkg) => {
      const disc = pkg.discountPercent && pkg.discountPercent > 0 ? ` (${pkg.discountPercent}٪ تخفیف)` : '';
      const stock = pkg.isOutOfStock ? ' ❌ ناموجود' : '';
      return `• <b>${escapeHtml(pkg.title || pkg.weightOrVolume)}</b>: ${formatToman(pkg.priceToman)}${disc}${stock}`;
    });

    const unitCfg = p.unitPricingConfig?.enabled
      ? normalizeUnitPricingConfig(
          p.unitPricingConfig,
          p.baseUnitPriceToman || 0,
          p.baseUnitLabel || (p.category === 'liquid' ? 'لیتر' : 'کیلوگرم')
        )
      : null;

    let tieredPricingBlock = '';
    if (unitCfg && unitCfg.enabled) {
      const perUnitPkg = unitCfg.packagingFeePerUnitToman || 0;
      const tierRowsText =
        unitCfg.tiers.length > 0
          ? unitCfg.tiers
              .map((t) => {
                const discPct = getTierDiscountPercent(t, unitCfg.baseUnitRateToman);
                const discTag = discPct > 0 ? ` [<b>${discPct.toLocaleString('fa-IR')}٪ تخفیف</b>]` : '';
                const withPkgRate = t.unitPriceToman + perUnitPkg;
                if (perUnitPkg > 0) {
                  return (
                    `▫️ ${escapeHtml(formatTierRangeLabel(t, unitCfg.unitLabel))}${discTag}:\n` +
                    `   نرخ با بسته‌بندی: <b>${formatToman(withPkgRate)}</b> / ${escapeHtml(unitCfg.unitLabel)} ` +
                    `(خالص کالا ${formatToman(t.unitPriceToman)} + بسته‌بندی ${formatToman(perUnitPkg)})`
                  );
                }
                return `▫️ ${escapeHtml(formatTierRangeLabel(t, unitCfg.unitLabel))}${discTag}: <b>${formatToman(t.unitPriceToman)}</b> / ${escapeHtml(unitCfg.unitLabel)}`;
              })
              .join('\n')
          : `▫️ نرخ واحد: <b>${formatToman(unitCfg.baseUnitRateToman + perUnitPkg)}</b> / ${escapeHtml(unitCfg.unitLabel)}`;
      const pkgOrderNote =
        (unitCfg.packagingFeePerOrderToman || 0) > 0
          ? `\n📦 هزینه ثابت بسته‌بندی سفارش: +${formatToman(unitCfg.packagingFeePerOrderToman || 0)}`
          : '';
      tieredPricingBlock =
        `\n\n📐 <b>نرخ‌گذاری پلکانی و سفارش وزن دلخواه (گام ${unitCfg.stepQuantity.toLocaleString('fa-IR')} ${escapeHtml(unitCfg.unitLabel)}):</b>\n` +
        `${tierRowsText}${pkgOrderNote}`;
    }

    const allSpecs = Array.isArray(p.specs) ? p.specs.filter((sp) => sp && (sp.label || sp.value)) : [];
    const specLines = allSpecs.map((sp) => `▫️ ${escapeHtml(sp.label)}: <b>${escapeHtml(sp.value)}</b>`);
    const highlightLines = Array.isArray(p.highlights)
      ? p.highlights.filter(Boolean).slice(0, 4).map((h) => `✨ ${escapeHtml(h)}`)
      : [];
    const coaLine =
      p.showLabCertificate && p.coaStandard
        ? `🧪 <b>گواهی و استاندارد:</b> ${escapeHtml(p.coaStandard)}${p.coaBatchCode ? ` (کد بچ: <code>${escapeHtml(p.coaBatchCode)}</code>)` : ''}`
        : '';

    const descText = String(p.description || p.tagline || '').trim();
    const taglineText = String(p.tagline || '').trim();
    const packagingBlock =
      pkgLines.length > 0
        ? `💰 <b>بسته‌بندی‌ها و نرخ مستقیم کارگاه:</b>\n${pkgLines.join('\n')}`
        : tieredPricingBlock
        ? `💰 <b>نرخ مستقیم کارگاه (فروش وزنی/پلکانی بدون بسته ثابت):</b>`
        : `💰 <b>نرخ مستقیم کارگاه:</b>\nتماس با پشتیبانی`;

    const headerBlock =
      `📦 <b>${escapeHtml(p.name)}</b>\n` +
      `🏷 ${escapeHtml(p.categoryLabel)} · ${p.inStock ? '✅ موجود در انبار' : '⏳ ناموجود'} · 🚚 ${escapeHtml(p.deliveryTimeDays || '۱ تا ۳ روز کاری')}` +
      (coaLine ? `\n${coaLine}` : '');

    const fullTextRaw =
      `${headerBlock}\n\n` +
      (descText ? `📝 ${escapeHtml(descText)}\n\n` : '') +
      (specLines.length > 0 ? `🔬 <b>مشخصات فنی و آنالیز محصول:</b>\n${specLines.join('\n')}\n\n` : '') +
      (highlightLines.length > 0 ? `🌟 <b>ویژگی‌های شاخص:</b>\n${highlightLines.join('\n')}\n\n` : '') +
      packagingBlock +
      tieredPricingBlock;

    const fullText = truncateTelegramHtmlSafely(fullTextRaw, 3850);

    const minPkg = [...pkgs].filter((o) => !o.isOutOfStock).sort((a, b) => a.priceToman - b.priceToman)[0];
    const quickPriceSummary = minPkg
      ? `💰 <b>شروع قیمت:</b> از ${formatToman(minPkg.priceToman)} (${escapeHtml(minPkg.weightOrVolume)})`
      : unitCfg && unitCfg.enabled
      ? `💰 <b>نرخ پایه:</b> ${formatToman(unitCfg.baseUnitRateToman + (unitCfg.packagingFeePerUnitToman || 0))} / ${escapeHtml(unitCfg.unitLabel)}`
      : '';

    const compactPhotoCaption = truncateTelegramHtmlSafely(
      `${headerBlock}\n` +
        (taglineText ? `📝 ${escapeHtml(taglineText)}\n` : '') +
        (specLines.length > 0 ? `\n🔬 <b>مشخصات فنی محصول:</b>\n${specLines.join('\n')}\n` : '') +
        (quickPriceSummary ? `\n${quickPriceSummary}\n` : '') +
        `\n👇 <i>توضیحات کامل، لیست بسته‌بندی‌ها و دکمه‌های خرید در پیام بعدی نمایش داده شد:</i>`,
      940
    );

    const rows: any[][] = [];
    // Clicking Product Voice Intro plays native audio directly inside Telegram without opening the Mini-App
    rows.push([{ text: '🎙️ معرفی صوتی محصول (پخش در تلگرام)', callback_data: `cb:pv:${pRef}` }]);

    const quickBuyBtn = this.webAppButton(
      '🛍 خرید سریع و ثبت سفارش در مینی‌اپ',
      'catalog',
      { product: p.id, quickbuy: '1' },
      chatId
    );
    if (quickBuyBtn) {
      rows.push([quickBuyBtn]);
    }

    if (p.inStock) {
      if (unitCfg && unitCfg.enabled && unitCfg.pricingMode !== 'fixed_packages') {
        rows.push([
          {
            text: `🔢 خرید مقدار سفارشی / پلکانی (بر حسب ${unitCfg.unitLabel})`,
            callback_data: `cb:cq:${pRef}`,
          },
        ]);
        const presetQtys = Array.from(
          new Set([
            unitCfg.minQuantity,
            unitCfg.minQuantity + unitCfg.stepQuantity * 2,
            ...(unitCfg.tiers.slice(1, 3).map((t) => Math.max(unitCfg.minQuantity, t.minQty + unitCfg.stepQuantity))),
          ])
        )
          .filter((q) => q > 0)
          .slice(0, 3);
        if (presetQtys.length > 0) {
          rows.push(
            presetQtys.map((q) => {
              const ev = evaluateUnitPricing(p, q);
              return {
                text: `➕ ${ev.effectiveQty.toLocaleString('fa-IR')} ${unitCfg.unitLabel}`,
                callback_data: `cb:cqp:${pRef}:${ev.effectiveQty}`,
              };
            })
          );
        }
      }

      if (!unitCfg || unitCfg.pricingMode !== 'unit_tiered') {
        pkgs.forEach((pkg, idx) => {
          if (!pkg.isOutOfStock) {
            rows.push([
              {
                text: fitButtonText(`🛒 ${pkg.title || pkg.weightOrVolume} · ${formatToman(pkg.priceToman)}`, 58),
                callback_data: `cb:ca:${pRef}:${idx}`,
              },
            ]);
          }
        });
      }
    }

    const cartCount = this.getChatCartItemCount(chatId);
    rows.push([
      {
        text: cartCount > 0 ? `🧺 مشاهده سبد خرید (${cartCount})` : '🧺 سبد خرید من',
        callback_data: 'cb:bot_cart',
      },
      { text: '🔙 لیست محصولات', callback_data: 'cb:shop' },
    ]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    const markup = { inline_keyboard: rows };
    const photoCandidates = await this.resolveProductPhotoCandidatesForBot(p);
    const fitsInSinglePhotoCaption = getTelegramHtmlVisibleLength(fullText) <= 940;
    const captionToUse = fitsInSinglePhotoCaption ? truncateTelegramHtmlSafely(fullText, 940) : compactPhotoCaption;

    if (photoCandidates.length > 0) {
      await this.clearMessageInlineButtons(chatId, messageId);
      for (const photoMedia of photoCandidates) {
        let photoSent = false;
        if (photoMedia.kind === 'buffer') {
          const upRes = await this.tgUploadMultipart({
            method: 'sendPhoto',
            fieldName: 'photo',
            chatId,
            buffer: photoMedia.buffer,
            mimeType: photoMedia.mimeType,
            filename: photoMedia.filename,
            caption: captionToUse,
            ...(fitsInSinglePhotoCaption ? { replyMarkup: markup } : {}),
          });
          photoSent = upRes.ok;
        } else {
          const photoRes = await this.tgCall('sendPhoto', {
            chat_id: chatId,
            photo: photoMedia.url,
            caption: captionToUse,
            parse_mode: 'HTML',
            ...(fitsInSinglePhotoCaption ? { reply_markup: markup } : {}),
          });
          photoSent = Boolean(photoRes.ok);
        }

        if (photoSent) {
          if (!fitsInSinglePhotoCaption) {
            await this.sendMessage(chatId, fullText, markup);
          }
          return;
        }
      }
    }

    await this.editOrSendMessage(chatId, messageId, fullText, markup, false);
  }

  private async promptCustomProductQuantity(
    chatId: number,
    prod: StoreProduct,
    messageId?: number
  ): Promise<void> {
    const unitCfg = normalizeUnitPricingConfig(
      prod.unitPricingConfig,
      prod.baseUnitPriceToman || 0,
      prod.baseUnitLabel || 'کیلوگرم'
    );
    const session = this.getSession(chatId);
    session.awaiting = 'custom_prod_qty';
    session.customQtyProductId = prod.id;
    this.saveChatSessions();

    const pRef = makeShortProductRef(prod.id);
    const perUnitPkg = unitCfg.packagingFeePerUnitToman || 0;
    const tierLines = unitCfg.tiers
      .map((t) => {
        const discPct = getTierDiscountPercent(t, unitCfg.baseUnitRateToman);
        const discTag = discPct > 0 ? ` (${discPct.toLocaleString('fa-IR')}٪ تخفیف)` : '';
        const withPkg = t.unitPriceToman + perUnitPkg;
        if (perUnitPkg > 0) {
          return (
            `• ${escapeHtml(formatTierRangeLabel(t, unitCfg.unitLabel))}${discTag}: <b>${formatToman(withPkg)}</b> با بسته‌بندی ` +
            `(کالا ${formatToman(t.unitPriceToman)} + بسته ${formatToman(perUnitPkg)})`
          );
        }
        return `• ${escapeHtml(formatTierRangeLabel(t, unitCfg.unitLabel))}${discTag}: <b>${formatToman(t.unitPriceToman)}</b> / ${escapeHtml(unitCfg.unitLabel)}`;
      })
      .join('\n');

    const sampleQtys = Array.from(
      new Set([
        unitCfg.minQuantity,
        unitCfg.minQuantity + unitCfg.stepQuantity,
        unitCfg.minQuantity + unitCfg.stepQuantity * 4,
        ...(unitCfg.tiers.map((t) => Math.max(unitCfg.minQuantity, t.minQty + (t.minQty > 0 ? unitCfg.stepQuantity : 0)))),
      ])
    )
      .filter((q) => q >= unitCfg.minQuantity)
      .sort((a, b) => a - b)
      .slice(0, 6);

    const presetRows: any[][] = [];
    for (let i = 0; i < sampleQtys.length; i += 2) {
      presetRows.push(
        sampleQtys.slice(i, i + 2).map((q) => {
          const ev = evaluateUnitPricing(prod, q);
          return {
            text: `${ev.effectiveQty.toLocaleString('fa-IR')} ${unitCfg.unitLabel} (${formatToman(ev.subtotalToman)})`,
            callback_data: `cb:cqp:${pRef}:${ev.effectiveQty}`,
          };
        })
      );
    }

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🔢 <b>سفارش مقدار دلخواه: ${escapeHtml(prod.name)}</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `📏 واحد: <b>${escapeHtml(unitCfg.unitLabel)}</b> · گام تغییر: <b>${unitCfg.stepQuantity.toLocaleString('fa-IR')}</b> · حداقل سفارش: <b>${unitCfg.minQuantity.toLocaleString('fa-IR')}</b>\n` +
        ((unitCfg.packagingFeePerUnitToman || 0) > 0
          ? `📦 نرخ بسته‌بندی: <b>+${formatToman(unitCfg.packagingFeePerUnitToman || 0)}</b> به ازای هر ${escapeHtml(unitCfg.unitLabel)}\n`
          : '') +
        (tierLines ? `\n📊 <b>جدول پلکانی:</b>\n${tierLines}\n` : '') +
        `\n👇 یکی از مقادیر آماده زیر را لمس کنید یا <b>عدد مورد نظر خود را تایپ و ارسال نمایید</b>:`,
      {
        inline_keyboard: [
          ...presetRows,
          [{ text: '📦 بازگشت به صفحه محصول', callback_data: `cb:p:${pRef}` }],
        ],
      }
    );
  }

  private async handleAddCustomQtyToCart(
    chatId: number,
    prod: StoreProduct,
    requestedQty: number
  ): Promise<void> {
    if (!prod.inStock) {
      await this.sendMessage(chatId, '⏳ این محصول در حال حاضر در انبار موجود نیست.');
      return;
    }
    const { packageOption, evaluation } = buildCustomWeightPackageOption(prod, requestedQty);
    this.addToChatCart(chatId, prod.id, packageOption.id, 1, evaluation.effectiveQty);
    const summary = this.resolveChatCartSummary(chatId);
    const totalCount = this.getChatCartItemCount(chatId);
    const pRef = makeShortProductRef(prod.id);

    await this.sendMessage(
      chatId,
      `✅ <b>سفارش سفارشی با نرخ پلکانی به سبد اضافه شد!</b>\n\n` +
        `📦 محصول: <b>${escapeHtml(prod.name)}</b>\n` +
        `⚖️ مقدار انتخابی: <b>${evaluation.effectiveQty.toLocaleString('fa-IR')} ${escapeHtml(evaluation.unitLabel)}</b>\n` +
        (evaluation.commodityDiscountPercent > 0
          ? `🏷 تخفیف پله اعمال‌شده: <b>${evaluation.commodityDiscountPercent.toLocaleString('fa-IR')}٪</b>\n`
          : '') +
        `💰 نرخ هر ${escapeHtml(evaluation.unitLabel)} با بسته‌بندی: <b>${formatToman(evaluation.effectiveUnitWithPackagingToman)}</b>\n` +
        `🧾 تفکیک هزینه: خالص کالا <b>${formatToman(evaluation.commodityTotalToman)}</b>` +
        (evaluation.packagingTotalToman > 0
          ? ` + بسته‌بندی <b>${formatToman(evaluation.packagingTotalToman)}</b>`
          : ' (بدون هزینه بسته‌بندی)') +
        `\n💵 جمع کل این ردیف: <b>${formatToman(evaluation.subtotalToman)}</b>\n\n` +
        `🧺 جمع کل سبد (${totalCount} ردیف): <b>${formatToman(summary.finalPayableToman)}</b>`,
      {
        inline_keyboard: [
          [
            { text: '🧺 مشاهده سبد و ثبت سفارش', callback_data: 'cb:bot_cart' },
            { text: '🔢 مقدار دیگر از همین کالا', callback_data: `cb:cq:${pRef}` },
          ],
          [
            { text: '🛍 خرید محصولات دیگر', callback_data: 'cb:shop' },
            { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
          ],
        ],
      }
    );
  }

  private async handleProductVoiceIntro(chatId: number, prodId: string): Promise<void> {
    const products = mergeCatalogProducts(this.snapshot);
    const p = products.find((item) => item.id === prodId || makeShortProductRef(item.id) === prodId);
    if (!p) {
      await this.showCatalogMenu(chatId);
      return;
    }

    const pRef = makeShortProductRef(p.id);
    // Play voice intro automatically inside Telegram chat without entering the Mini-App
    void this.tgCall('sendChatAction', { chat_id: chatId, action: 'record_voice' });

    const clip = this.deps.getProductVoiceClip
      ? await this.deps.getProductVoiceClip(p).catch(() => null)
      : null;

    const fallbackScript =
      (clip?.scriptText && clip.scriptText.trim().length > 10 ? clip.scriptText.trim() : '') ||
      (p.voiceIntroText && p.voiceIntroText.trim().length > 15 ? p.voiceIntroText.trim() : '') ||
      `معرفی محصول «${p.name}» از دسته ${p.categoryLabel}: ${p.description || p.tagline}`;

    const actionRows: any[][] = [];
    const firstAvailIdx = (p.packagingOptions || []).findIndex((o) => !o.isOutOfStock);
    if (p.inStock && firstAvailIdx >= 0) {
      const pkg = p.packagingOptions[firstAvailIdx];
      actionRows.push([
        {
          text: `🛒 افزودن ${pkg.weightOrVolume} به سبد (${formatToman(pkg.priceToman)})`,
          callback_data: `cb:ca:${pRef}:${firstAvailIdx}`,
        },
      ]);
    }
    actionRows.push([
      { text: '📦 بازگشت به صفحه محصول', callback_data: `cb:p:${pRef}` },
      { text: '🧺 سبد خرید', callback_data: 'cb:bot_cart' },
    ]);
    actionRows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    const markup = { inline_keyboard: actionRows };
    const voiceCaption = `🎙️ <b>معرفی صوتی محصول: ${escapeHtml(p.name)}</b>\n🏷 ${escapeHtml(p.categoryLabel)}`;

    if (clip?.buffer && clip.buffer.length > 0) {
      const mimeLower = String(clip.mimeType || '').toLowerCase();
      const oggBuffer = mimeLower.includes('ogg') || mimeLower.includes('opus')
        ? clip.buffer
        : await transcodeAudioBufferToTelegramOggOpus(clip.buffer);

      if (oggBuffer && oggBuffer.length > 0) {
        const voiceRes = await this.tgUploadMultipart({
          method: 'sendVoice',
          fieldName: 'voice',
          chatId,
          buffer: oggBuffer,
          mimeType: 'audio/ogg',
          filename: `${p.id}.ogg`,
          caption: voiceCaption,
          replyMarkup: markup,
        });
        if (voiceRes.ok) return;
      }

      const audioExt = mimeLower.includes('wav')
        ? 'wav'
        : mimeLower.includes('m4a') || mimeLower.includes('mp4')
        ? 'm4a'
        : mimeLower.includes('ogg') || mimeLower.includes('opus')
        ? 'ogg'
        : mimeLower.includes('webm')
        ? 'webm'
        : mimeLower.includes('aac')
        ? 'aac'
        : mimeLower.includes('flac')
        ? 'flac'
        : 'mp3';

      const audioRes = await this.tgUploadMultipart({
        method: 'sendAudio',
        fieldName: 'audio',
        chatId,
        buffer: clip.buffer,
        mimeType: clip.mimeType || 'audio/mpeg',
        filename: `${p.id}.${audioExt}`,
        caption: voiceCaption,
        extraFields: {
          title: p.name.slice(0, 64),
          performer: this.getWorkshopName().slice(0, 64),
        },
        replyMarkup: markup,
      });
      if (audioRes.ok) return;
    }

    await this.sendMessage(
      chatId,
      `🎙️ <b>معرفی تخصصی محصول «${escapeHtml(p.name)}»</b>\n\n` +
        `${escapeHtml(fallbackScript)}`,
      markup
    );
  }

  private async handleAddCartCallback(chatId: number, prodId: string, pkgIdx: number): Promise<void> {
    const products = mergeCatalogProducts(this.snapshot);
    const prod = products.find((p) => p.id === prodId || makeShortProductRef(p.id) === prodId);
    if (!prod || !prod.inStock) {
      await this.sendMessage(chatId, '⏳ این محصول در حال حاضر در انبار موجود نیست.');
      return;
    }
    const pkg = (prod.packagingOptions || [])[pkgIdx];
    if (!pkg || pkg.isOutOfStock) {
      await this.sendMessage(chatId, '⏳ بسته‌بندی انتخاب‌شده در حال حاضر ناموجود است.');
      return;
    }

    const pRef = makeShortProductRef(prod.id);
    this.addToChatCart(chatId, prod.id, pkg.id, 1);
    const summary = this.resolveChatCartSummary(chatId);
    const totalCount = this.getChatCartItemCount(chatId);

    await this.sendMessage(
      chatId,
      `✅ <b>به سبد خرید تلگرام اضافه شد!</b>\n\n` +
        `📦 محصول: <b>${escapeHtml(prod.name)}</b>\n` +
        `⚖️ بسته: <b>${escapeHtml(pkg.title || pkg.weightOrVolume)}</b> (${formatToman(pkg.priceToman)})\n\n` +
        `🧺 جمع کل سبد فعلی: <b>${totalCount} عدد</b> · قابل پرداخت: <b>${formatToman(summary.finalPayableToman)}</b>`,
      {
        inline_keyboard: [
          [
            { text: '➕ ۱ عدد دیگر اضافه کن', callback_data: `cb:ca:${pRef}:${pkgIdx}` },
            { text: '🧺 مشاهده سبد و ثبت سفارش', callback_data: 'cb:bot_cart' },
          ],
          [
            { text: '🛍 خرید محصولات دیگر', callback_data: 'cb:shop' },
            { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
          ],
        ],
      }
    );
  }

  private async showBotCart(chatId: number, messageId?: number): Promise<void> {
    const summary = this.resolveChatCartSummary(chatId);
    if (summary.items.length === 0) {
      if ((this.botCarts[String(chatId)] || []).length > 0) {
        this.clearChatCart(chatId);
      }
      await this.editOrSendMessage(
        chatId,
        messageId,
        `🧺 <b>سبد خرید شما در ربات خالی است</b>\n\n` +
          `می‌توانید مستقیم از کاتالوگ محصولات، بسته‌بندی دلخواه خود را به سبد اضافه کنید و سفارش خود را ثبت نمایید:`,
        {
          inline_keyboard: [
            [{ text: '🛍 مشاهده محصولات و قیمت روز', callback_data: 'cb:shop' }],
            [{ text: '🧮 محاسبه‌گر دوز کود', callback_data: 'cb:calc' }],
            [{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }],
          ],
        },
        true
      );
      return;
    }

    const lines = summary.items.map((it, idx) => {
      const pkg = it.selectedPackage;
      const splitPart =
        pkg.commodityTotalToman != null && pkg.packagingTotalToman != null && pkg.packagingTotalToman > 0
          ? `\n   تفکیک: کالا ${formatToman(pkg.commodityTotalToman * it.quantity)} + بسته‌بندی ${formatToman(pkg.packagingTotalToman * it.quantity)}`
          : '';
      const discPart =
        pkg.discountPercent && pkg.discountPercent > 0
          ? ` (${pkg.discountPercent.toLocaleString('fa-IR')}٪ تخفیف)`
          : '';
      return (
        `${idx + 1}. <b>${escapeHtml(it.product.name)}</b>\n` +
        `   بسته: ${escapeHtml(pkg.title || pkg.weightOrVolume)}${discPart} × <b>${it.quantity}</b> = <b>${formatToman(it.totalPrice)}</b>` +
        splitPart
      );
    });

    const weightStr =
      summary.totalWeightKg >= 1000
        ? `${(summary.totalWeightKg / 1000).toFixed(2)} تن (${summary.totalWeightKg} کیلوگرم)`
        : `${summary.totalWeightKg} کیلوگرم`;

    const shippingStr = summary.freeShippingApplied
      ? 'رایگان ✓'
      : formatToman(summary.shippingEstimateToman);

    const text =
      `🧺 <b>سبد خرید شما (${summary.items.length} ردیف)</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `${lines.join('\n\n')}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `⚖️ مجموع وزن بار: <b>${weightStr}</b> · 📏 حجم تخمینی: <b>${summary.estimatedVolumeM3} مترمکعب</b>\n` +
      `🚛 پیشنهاد هوشمند حمل: <b>${escapeHtml(formatDeliveryMethodFa(summary.recommendedMethod))}</b>\n` +
      (summary.discountToman > 0 ? `🎁 سود تخفیف بسته‌بندی/پلکانی: <b>${formatToman(summary.discountToman)}</b>\n` : '') +
      `🚚 هزینه حمل برآوردی: <b>${shippingStr}</b>\n` +
      `💳 <b>مبلغ کل قابل پرداخت: ${formatToman(summary.finalPayableToman)}</b>`;

    const rows: any[][] = [];
    summary.items.forEach((it, idx) => {
      const uid = summary.itemUids[idx] || createShortCartUid();
      const itemFullLabel = fitButtonText(
        `📦 ${it.product.name} (${it.selectedPackage.weightOrVolume})`,
        56
      );
      const pRef = makeShortProductRef(it.product.id);
      rows.push([{ text: itemFullLabel, callback_data: `cb:p:${pRef}` }]);
      rows.push([
        { text: '➖', callback_data: `cb:cd:${uid}` },
        { text: `تعداد: ${it.quantity.toLocaleString('fa-IR')}`, callback_data: `cb:p:${pRef}` },
        { text: '➕', callback_data: `cb:ci:${uid}` },
        { text: '🗑 حذف', callback_data: `cb:cx:${uid}` },
      ]);
    });

    rows.push([{ text: '✅ تکمیل خرید و ثبت نهایی سفارش در ربات', callback_data: 'cb:checkout_start' }]);
    rows.push([
      { text: '🛍 افزودن کالای دیگر', callback_data: 'cb:shop' },
      { text: '🧹 خالی کردن سبد', callback_data: 'cb:cart_clear' },
    ]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(chatId, messageId, text, { inline_keyboard: rows }, true);
  }

  private async startBotCheckout(chatId: number, messageId?: number): Promise<void> {
    const summary = this.resolveChatCartSummary(chatId);
    if (summary.items.length === 0) {
      await this.showBotCart(chatId, messageId);
      return;
    }

    const session = this.getSession(chatId);
    const verified = this.userPhones[String(chatId)];
    session.checkoutDraft = {
      ...(session.checkoutDraft || {}),
      fullName: session.checkoutDraft?.fullName || verified?.fullName,
      phoneNumber: session.checkoutDraft?.phoneNumber || verified?.phoneNumber,
    };
    session.awaiting = 'checkout_name';
    session.checkoutStep = 1;
    this.saveChatSessions();

    const rows: any[][] = [];
    const presetName = verified?.fullName?.trim();
    if (presetName) {
      rows.push([
        {
          text: `✅ استفاده از نام: ${presetName.slice(0, 40)}`,
          callback_data: 'cb:chk_use_saved_name',
        },
      ]);
    }
    rows.push([{ text: '🔙 بازگشت به سبد خرید', callback_data: 'cb:bot_cart' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `📝 <b>ثبت نهایی سفارش (مرحله ۱ از ۵)</b>\n\n` +
        `لطفاً <b>نام و نام خانوادگی خریدار / تحویل‌گیرنده</b> را تایپ و ارسال کنید:`,
      { inline_keyboard: rows },
      false
    );
  }

  private async promptCheckoutPhone(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = 'checkout_phone';
    session.checkoutStep = 2;
    this.saveChatSessions();
    const saved = this.userPhones[String(chatId)]?.phoneNumber;

    if (saved) {
      await this.editOrSendMessage(
        chatId,
        messageId,
        `📱 <b>شماره همراه هماهنگی باربری (مرحله ۲ از ۵)</b>\n\n` +
          `شماره تاییدشده شما: <code>${escapeHtml(saved)}</code>\n` +
          `می‌توانید از همین شماره استفاده کنید یا شماره جدیدی را تایپ نمایید:`,
        {
          inline_keyboard: [
            [{ text: `✅ استفاده از ${saved}`, callback_data: 'cb:chk_use_saved_phone' }],
            [
              { text: '⬅️ مرحله قبل', callback_data: 'cb:chk_back:1' },
              { text: '🔙 سبد خرید', callback_data: 'cb:bot_cart' },
            ],
          ],
        },
        false
      );
      return;
    }

    await this.clearMessageInlineButtons(chatId, messageId);
    await this.sendMessage(
      chatId,
      `📱 <b>شماره همراه هماهنگی باربری (مرحله ۲ از ۵)</b>\n\n` +
        `لطفاً شماره موبایل خود را تایپ کنید (مثال: <code>09123456789</code>) یا دکمه پایین را لمس کنید:`,
      {
        keyboard: [
          [{ text: '📱 ارسال خودکار شماره موبایل من', request_contact: true }],
          [{ text: 'انصراف از ثبت سفارش ❌' }],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      }
    );
  }

  private async promptCheckoutCity(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = 'checkout_city';
    session.checkoutStep = 3;
    this.saveChatSessions();

    const rows: any[][] = [];
    for (let i = 0; i < PRESET_CHECKOUT_CITIES.length; i += 3) {
      rows.push(
        PRESET_CHECKOUT_CITIES.slice(i, i + 3).map((item, offset) => ({
          text: `📍 ${item.city}`,
          callback_data: `cb:chk_city:${i + offset}`,
        }))
      );
    }
    rows.push([
      { text: '⬅️ مرحله قبل', callback_data: 'cb:chk_back:2' },
      { text: '🔙 سبد خرید', callback_data: 'cb:bot_cart' },
    ]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `📍 <b>استان و شهر مقصد ارسال (مرحله ۳ از ۵)</b>\n\n` +
        `یکی از شهرهای زیر را انتخاب کنید یا <b>نام استان و شهر خودتان</b> را تایپ کنید (مثال: <code>همدان - تویسرکان</code>):`,
      { inline_keyboard: rows },
      false
    );
  }

  private async promptCheckoutAddress(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = 'checkout_address';
    session.checkoutStep = 4;
    this.saveChatSessions();
    await this.editOrSendMessage(
      chatId,
      messageId,
      `📬 <b>نشانی دقیق تخلیه بار (مرحله ۴ از ۵)</b>\n\n` +
        `لطفاً نشانی دقیق باغ، گلخانه، زمین یا منزل خود را بنویسید و ارسال کنید:`,
      {
        inline_keyboard: [
          [
            { text: '⬅️ مرحله قبل', callback_data: 'cb:chk_back:3' },
            { text: '🔙 سبد خرید', callback_data: 'cb:bot_cart' },
          ],
        ],
      },
      false
    );
  }

  private async promptCheckoutDeliveryMethod(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = null;
    session.checkoutStep = 5;
    this.saveChatSessions();

    const summary = this.resolveChatCartSummary(chatId);
    const weightStr =
      summary.totalWeightKg >= 1000
        ? `${summary.tonnage} تن (${summary.totalWeightKg} کیلوگرم)`
        : `${summary.totalWeightKg} کیلوگرم`;

    const optionButtons = summary.shippingOptions.map((opt) => {
      const recTag = opt.isRecommended ? '⭐ ' : !opt.isSuitable ? '⚠️ ' : '';
      const costTag =
        opt.freeShippingApplied || opt.costToman === 0
          ? 'رایگان'
          : formatToman(opt.costToman);
      return [
        {
          text: fitButtonText(`${recTag}${opt.label} (${costTag})`, 58),
          callback_data: `cb:chk_deliv:${opt.method}`,
        },
      ];
    });

    const recOpt = summary.shippingOptions.find((o) => o.isRecommended);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🚚 <b>انتخاب هوشمند روش ارسال بار (مرحله ۵ از ۵)</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `⚖️ وزن بار: <b>${weightStr}</b> · 📏 حجم تخمینی: <b>${summary.estimatedVolumeM3} مترمکعب</b>\n` +
        (summary.distanceKm > 0
          ? `🛣 مسافت برآوردی مسیر: <b>${escapeHtml(summary.distanceNoteFa)}</b>\n`
          : '') +
        `🚛 کلاس استاندارد پیشنهادی: <b>${escapeHtml(summary.vehicleClassLabel)}</b>\n` +
        (recOpt
          ? `⭐ <b>بهترین انتخاب خودکار:</b> ${escapeHtml(recOpt.label)} (${recOpt.costToman === 0 ? 'رایگان' : formatToman(recOpt.costToman)})\n` +
            `ℹ️ ${escapeHtml(recOpt.suitabilityNote)}\n` +
            `📐 <i>${escapeHtml(recOpt.formulaSummaryFa)}</i>\n\n`
          : '\n') +
        `روش حمل‌ونقل مورد نظر خود را انتخاب کنید:`,
      {
        inline_keyboard: [
          ...optionButtons,
          [
            { text: '⬅️ مرحله قبل', callback_data: 'cb:chk_back:4' },
            { text: '🔙 سبد خرید', callback_data: 'cb:bot_cart' },
          ],
        ],
      },
      false
    );
  }

  private async promptCheckoutNotes(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = 'checkout_notes';
    session.checkoutStep = 6;
    this.saveChatSessions();

    const selectedMethod = session.checkoutDraft?.deliveryMethod;
    const summary = this.resolveChatCartSummary(chatId, selectedMethod);
    const shippingLabel =
      selectedMethod === 'pickup_factory'
        ? 'رایگان (تحویل حضوری درب کارگاه)'
        : summary.freeShippingApplied
        ? 'رایگان ✓'
        : formatToman(summary.shippingEstimateToman);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `✅ روش ارسال انتخاب شد: <b>${escapeHtml(formatDeliveryMethodFa(selectedMethod))}</b>\n` +
        `🚚 هزینه حمل محاسبه‌شده: <b>${shippingLabel}</b>\n` +
        `💳 جمع نهایی به‌روزرسانی‌شده: <b>${formatToman(summary.finalPayableToman)}</b>\n\n` +
        `📝 <b>توضیحات یا یادداشت تکمیلی (اختیاری)</b>\n` +
        `اگر ساعتی برای تماس یا نکته‌ای برای راننده باربری دارید بنویسید؛ در غیر این صورت دکمه «رد شدن» را بزنید:`,
      {
        inline_keyboard: [
          [{ text: '⏭ ندارم / مشاهده جمع‌بندی نهایی', callback_data: 'cb:chk_skip_notes' }],
          [{ text: '⬅️ تغییر روش ارسال', callback_data: 'cb:chk_back:5' }],
        ],
      },
      false
    );
  }

  private async showCheckoutConfirmSummary(chatId: number, messageId?: number): Promise<void> {
    const session = this.getSession(chatId);
    session.awaiting = null;
    session.checkoutStep = 7;
    this.saveChatSessions();

    const draft = session.checkoutDraft || {};
    const summary = this.resolveChatCartSummary(chatId, draft.deliveryMethod);
    if (summary.items.length === 0) {
      session.checkoutStep = null;
      this.saveChatSessions();
      await this.showBotCart(chatId, messageId);
      return;
    }

    const itemsText = summary.items
      .map(
        (it, idx) =>
          `${idx + 1}. ${escapeHtml(it.product.name)} (${escapeHtml(it.selectedPackage.weightOrVolume)}) × <b>${it.quantity}</b> = ${formatToman(it.totalPrice)}`
      )
      .join('\n');

    await this.editOrSendMessage(
      chatId,
      messageId,
      `📋 <b>تایید نهایی پیش‌فاکتور سفارش</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `👤 نام خریدار: <b>${escapeHtml(draft.fullName || 'مشتری تلگرام')}</b>\n` +
        `📱 موبایل: <code>${escapeHtml(draft.phoneNumber || '-')}</code>\n` +
        `📍 مقصد: <b>${escapeHtml(draft.province || '')} - ${escapeHtml(draft.city || '')}</b>\n` +
        (summary.distanceKm > 0 ? `🛣 مسافت: <b>${escapeHtml(summary.distanceNoteFa)}</b>\n` : '') +
        `📬 نشانی: ${escapeHtml(draft.deliveryAddress || '-')}\n` +
        `🚚 ارسال: <b>${escapeHtml(formatDeliveryMethodFa(draft.deliveryMethod))}</b>\n\n` +
        `🛒 <b>اقلام:</b>\n${itemsText}\n\n` +
        `⚖️ وزن کل: <b>${summary.totalWeightKg} کیلوگرم</b>\n` +
        `🚚 هزینه حمل و باربری (${draft.deliveryMethod === 'pickup_factory' ? 'تحویل کارگاه' : 'بر اساس وزن و مسافت'}): <b>${draft.deliveryMethod === 'pickup_factory' || summary.freeShippingApplied ? 'رایگان ✓' : formatToman(summary.shippingEstimateToman)}</b>\n` +
        `💳 <b>جمع نهایی قابل پرداخت: ${formatToman(summary.finalPayableToman)}</b>`,
      {
        inline_keyboard: [
          [{ text: '✅ تایید و ثبت قطعی سفارش', callback_data: 'cb:chk_confirm' }],
          [
            { text: '⬅️ تغییر روش ارسال', callback_data: 'cb:chk_back:5' },
            { text: '✏️ ویرایش سبد', callback_data: 'cb:bot_cart' },
          ],
          [{ text: '🏠 انصراف / منوی اصلی', callback_data: 'cb:home' }],
        ],
      },
      false
    );
  }

  private async finalizeBotOrder(chatId: number, messageId?: number): Promise<void> {
    if (this.checkoutSubmittingChats.has(chatId)) return;
    this.checkoutSubmittingChats.add(chatId);
    try {
      const session = this.getSession(chatId);
      const draft = session.checkoutDraft || {};
      const summary = this.resolveChatCartSummary(chatId, draft.deliveryMethod);
      if (summary.items.length === 0) {
        session.checkoutStep = null;
        session.awaiting = null;
        this.saveChatSessions();
        await this.showBotCart(chatId, messageId);
        return;
      }

      const todayCompact = getCurrentPersianDate().replace(/\//g, '');
      const todayDisplay = new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      const order: CustomerOrder = {
        orderNumber: `ORD-${todayCompact}-${Math.floor(1000 + Math.random() * 9000)}`,
        orderDate: todayDisplay,
        customerName: (draft.fullName || 'مشتری تلگرام').trim(),
        phoneNumber: normalizeIranPhoneNumber(draft.phoneNumber || '') || '09000000000',
        province: (draft.province || 'تهران').trim(),
        city: (draft.city || 'تهران').trim(),
        deliveryAddress: (draft.deliveryAddress || 'هماهنگی تلفنی').trim(),
        farmingType: 'orchard',
        deliveryMethod: draft.deliveryMethod || summary.recommendedMethod || 'freight_terminal',
        items: summary.items,
        totalWeightKg: summary.totalWeightKg,
        subtotalToman: summary.subtotalToman,
        discountToman: summary.discountToman,
        shippingEstimateToman: summary.shippingEstimateToman,
        distanceKm: summary.distanceKm > 0 ? summary.distanceKm : undefined,
        originCityLabel: summary.distanceOriginLabel || undefined,
        finalPayableToman: summary.finalPayableToman,
        orderNotes: (draft.orderNotes || 'ثبت مستقیم از طریق ربات تلگرام').trim(),
        status: 'registered',
        updatedAt: todayDisplay,
        updatedAtMs: Date.now(),
      };

      if (this.deps.onBotOrderCreated) {
        await this.deps.onBotOrderCreated(order, chatId);
      } else {
        this.upsertOrderInSnapshot(order);
      }

      this.clearChatCart(chatId);
      session.checkoutDraft = undefined;
      session.awaiting = null;
      session.checkoutStep = null;
      this.saveChatSessions();

      // Notify workshop admin & customer immediately
      await this.notifyNewOrder(order, chatId);

      await this.editOrSendMessage(
        chatId,
        messageId,
        `🎉 <b>سفارش شما با موفقیت در سیستم کارگاه ثبت شد!</b>\n\n` +
          `🔖 کد پیگیری سفارش: <code>${escapeHtml(order.orderNumber)}</code>\n` +
          `💳 مبلغ قابل پرداخت: <b>${formatToman(order.finalPayableToman)}</b>\n\n` +
          `برای تکمیل واریز و ارسال تصویر فیش پرداختی، دکمه زیر را لمس کنید:`,
        {
          inline_keyboard: [
            [{ text: '💳 مشاهده شماره کارت و شبا + ارسال رسید', callback_data: 'cb:payment' }],
            [{ text: '📦 پیگیری وضعیت سفارش', callback_data: 'cb:orders' }],
            [{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }],
          ],
        },
        false
      );
    } finally {
      this.checkoutSubmittingChats.delete(chatId);
    }
  }

  private async showCalculatorMenu(chatId: number, messageId?: number): Promise<void> {
    const webBtn = this.webAppButton('🧮 باز کردن محاسبه‌گر پیشرفته متراژ و سبد خودکار (وب‌اپ)', 'calculator', undefined, chatId);
    const rows: any[][] = [];
    if (webBtn) rows.push([webBtn]);
    rows.push([
      { text: '🌳 باغات و درختان میوه', callback_data: 'cb:calc_cat:orchard' },
      { text: '🪴 گیاهان آپارتمانی', callback_data: 'cb:calc_cat:houseplants' },
    ]);
    rows.push([
      { text: '🍅 گلخانه و صیفی‌جات', callback_data: 'cb:calc_cat:greenhouse' },
      { text: '🌾 زراعت و غلات', callback_data: 'cb:calc_cat:farming' },
    ]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🧮 <b>محاسبه‌گر علمی دوز مصرف کودهای ${escapeHtml(this.getWorkshopName())}</b>\n\n` +
        `در حال حاضر <b>${COMPREHENSIVE_PLANT_PROFILES.length} پروفیل گیاهی تخصصی</b> در سامانه ثبت شده است.\n` +
        `گروه گیاه خود را انتخاب کنید تا دوز علمی و پکیج خرید مستقیم کارگاه برایتان محاسبه شود:`,
      { inline_keyboard: rows }
    );
  }

  private async showCalculatorPlantsByCategory(chatId: number, messageId: number | undefined, cat: string): Promise<void> {
    const plants = COMPREHENSIVE_PLANT_PROFILES.filter((p) => p.category === cat).slice(0, 14);
    const rows: any[][] = plants.map((pl) => [
      { text: `🌱 ${pl.name}`, callback_data: `cb:calc_plant:${pl.id}` },
    ]);
    rows.push([
      { text: '🔙 دسته‌بندی گیاهان', callback_data: 'cb:calc' },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);
    await this.editOrSendMessage(
      chatId,
      messageId,
      `🌱 <b>انتخاب گیاه جهت مشاهده برنامه کودی و خرید مستقیم پکیج:</b>`,
      { inline_keyboard: rows }
    );
  }

  private computeBotCalculatorRecommendation(plantId: string, unitsCount: number): {
    plantName: string;
    unitLabel: string;
    totalVermiKg: number;
    recommendedProd?: StoreProduct;
    recommendedPkg?: PackageOption;
    pkgCount: number;
    estimatedCostToman: number;
  } | null {
    const pl = COMPREHENSIVE_PLANT_PROFILES.find((p) => p.id === plantId);
    if (!pl) return null;
    const d = pl.scientificDose;
    const perUnitVermi = d.vermiKgPerUnit || (pl.category === 'houseplants' ? 0.3 : 4);
    const totalVermiKg = Math.round(perUnitVermi * unitsCount * 10) / 10;

    const catalog = mergeCatalogProducts(this.snapshot);
    const prod =
      catalog.find((p) => p.id === 'prod-vermicompost-grade-a' && p.inStock) ||
      catalog.find((p) => p.category === 'vermicompost' && p.inStock) ||
      catalog[0];
    if (!prod) {
      return {
        plantName: pl.name,
        unitLabel: d.unitLabel,
        totalVermiKg,
        pkgCount: 0,
        estimatedCostToman: 0,
      };
    }

    const availPkgs = (prod.packagingOptions || []).filter((o) => !o.isOutOfStock);
    const opts = availPkgs.length > 0 ? availPkgs : prod.packagingOptions || [];
    const selectedPkg =
      (totalVermiKg >= 950 ? opts.find((o) => o.nominalWeightKg >= 900) : undefined) ||
      (totalVermiKg >= 90 ? opts.find((o) => o.nominalWeightKg === 50) : undefined) ||
      opts.find((o) => o.nominalWeightKg === 25) ||
      opts[0];

    const pkgWeight = selectedPkg?.nominalWeightKg || 25;
    const pkgCount = selectedPkg ? Math.max(1, Math.ceil(totalVermiKg / pkgWeight)) : 0;
    const estimatedCostToman = selectedPkg ? pkgCount * selectedPkg.priceToman : 0;

    return {
      plantName: pl.name,
      unitLabel: d.unitLabel,
      totalVermiKg,
      recommendedProd: prod,
      recommendedPkg: selectedPkg,
      pkgCount,
      estimatedCostToman,
    };
  }

  private async showCalculatorPlantDose(
    chatId: number,
    messageId: number | undefined,
    plantId: string,
    unitsCount?: number
  ): Promise<void> {
    const pl = COMPREHENSIVE_PLANT_PROFILES.find((p) => p.id === plantId);
    if (!pl) {
      await this.showCalculatorMenu(chatId, messageId);
      return;
    }
    const d = pl.scientificDose;
    const doseLines: string[] = [];
    if (d.vermiKgPerUnit) doseLines.push(`🪱 ورمیکمپوست درجه ۱: <b>${d.vermiKgPerUnit} کیلوگرم</b> به ازای هر ${escapeHtml(d.unitLabel)}`);
    if (d.compostKgPerUnit) doseLines.push(`🍂 کمپوست سنتی غنی‌شده: <b>${d.compostKgPerUnit} کیلوگرم</b> به ازای هر ${escapeHtml(d.unitLabel)}`);
    if (d.zeoliteKgPerUnit) doseLines.push(`🪨 زئولیت کشاورزی شکری: <b>${d.zeoliteKgPerUnit} کیلوگرم</b> به ازای هر ${escapeHtml(d.unitLabel)}`);
    if (d.liquidTeaLiterPerUnit) doseLines.push(`💧 عصاره ورمی‌تی مایع: <b>${d.liquidTeaLiterPerUnit} لیتر</b> به ازای هر ${escapeHtml(d.unitLabel)}`);
    if (d.substrateKgPerUnit) doseLines.push(`🪴 بستر کشت تفاله قهوه: <b>${d.substrateKgPerUnit} کیلوگرم</b> به ازای هر ${escapeHtml(d.unitLabel)}`);

    const chosenCount = unitsCount || (pl.category === 'houseplants' ? 10 : 20);
    const rec = this.computeBotCalculatorRecommendation(plantId, chosenCount);
    const recBlock =
      rec && rec.recommendedProd && rec.recommendedPkg
        ? `\n\n🧮 <b>محاسبه برای ${chosenCount.toLocaleString('fa-IR')} ${escapeHtml(rec.unitLabel)}:</b>\n` +
          `⚖️ نیاز کل ورمیکمپوست: <b>${rec.totalVermiKg.toLocaleString('fa-IR')} کیلوگرم</b>\n` +
          `📦 پیشنهاد خرید: <b>${rec.pkgCount} × ${escapeHtml(rec.recommendedPkg.title || rec.recommendedPkg.weightOrVolume)}</b> ${escapeHtml(rec.recommendedProd.name)}\n` +
          `💰 برآورد مبلغ: <b>${formatToman(rec.estimatedCostToman)}</b>`
        : '';

    const presets = pl.category === 'houseplants' ? [5, 10, 25, 50] : [10, 25, 50, 100];
    const rows: any[][] = [];
    rows.push(
      presets.map((cnt) => ({
        text: `${cnt === chosenCount ? '● ' : ''}${cnt.toLocaleString('fa-IR')} ${d.unitLabel.slice(0, 12)}`,
        callback_data: `cb:calc_qty:${pl.id}:${cnt}`,
      }))
    );
    if (rec && rec.recommendedProd && rec.recommendedPkg && rec.pkgCount > 0) {
      rows.push([
        {
          text: `🛒 افزودن ${rec.pkgCount} بسته پیشنهادی به سبد (${formatToman(rec.estimatedCostToman)})`,
          callback_data: `cb:calc_cart:${pl.id}:${chosenCount}`,
        },
      ]);
    }
    const webBtn = this.webAppButton('🧮 محاسبه‌گر پیشرفته متراژ در وب‌اپ', 'calculator', undefined, chatId);
    if (webBtn) rows.push([webBtn]);
    rows.push([
      { text: '🔙 برگشت به لیست گیاهان', callback_data: `cb:calc_cat:${pl.category}` },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🌿 <b>برنامه تغذیه علمی: ${escapeHtml(pl.name)}</b>\n` +
        `🏷 گروه: ${escapeHtml(pl.categoryLabel)}\n\n` +
        `📊 <b>مقدار مصرف استاندارد:</b>\n${doseLines.join('\n')}\n\n` +
        `🗓 <b>بهترین زمان مصرف:</b> ${escapeHtml(d.bestMonthsFa)}\n` +
        `📋 <b>روش اجرا:</b> ${escapeHtml(d.instructions)}` +
        recBlock,
      { inline_keyboard: rows }
    );
  }

  private async addCalculatedPlantPackToBotCart(chatId: number, plantId: string, unitsCount: number): Promise<void> {
    const rec = this.computeBotCalculatorRecommendation(plantId, unitsCount);
    if (!rec || !rec.recommendedProd || !rec.recommendedPkg || rec.pkgCount <= 0) {
      await this.sendMessage(chatId, '⚠️ محصول پیشنهادی در حال حاضر در انبار موجود نیست.');
      return;
    }
    this.addToChatCart(chatId, rec.recommendedProd.id, rec.recommendedPkg.id, rec.pkgCount);
    await this.sendMessage(
      chatId,
      `✅ <b>پکیج تغذیه ${escapeHtml(rec.plantName)} (${unitsCount} ${escapeHtml(rec.unitLabel)}) به سبد اضافه شد!</b>\n\n` +
        `📦 ${rec.pkgCount} × ${escapeHtml(rec.recommendedPkg.title || rec.recommendedPkg.weightOrVolume)} (${escapeHtml(rec.recommendedProd.name)})\n` +
        `💰 جمع: <b>${formatToman(rec.estimatedCostToman)}</b>`,
      {
        inline_keyboard: [
          [{ text: '🧺 مشاهده سبد خرید و ثبت نهایی سفارش', callback_data: 'cb:bot_cart' }],
          [{ text: '🛍 ادامه خرید', callback_data: 'cb:shop' }],
        ],
      }
    );
  }

  private async showTipsCategories(chatId: number, messageId?: number): Promise<void> {
    const cats = TIP_CATEGORIES.filter((c) => c.id !== 'all');
    const rows: any[][] = [];
    const webBtn = this.webAppButton('🔊 مشاهده نکات طلایی با پخش صوتی در وب‌اپ', 'tips');
    if (webBtn) rows.push([webBtn]);
    for (const c of cats) {
      const count = AGRICULTURAL_GOLDEN_TIPS.filter((t) => t.category === c.id).length;
      rows.push([{ text: `${c.icon} ${c.label} (${count} نکته)`, callback_data: `cb:tip_cat:${c.id}:0` }]);
    }
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🌿 <b>گنجینه نکات طلایی کشاورزی و باغبانی (${AGRICULTURAL_GOLDEN_TIPS.length} مقاله کاربردی)</b>\n\nدسته‌بندی مورد نظر را انتخاب کنید:`,
      { inline_keyboard: rows }
    );
  }

  private async showTipsList(
    chatId: number,
    messageId: number | undefined,
    category: string,
    page = 0
  ): Promise<void> {
    const allTips = AGRICULTURAL_GOLDEN_TIPS.filter((t) => t.category === category);
    const PAGE_SIZE = 10;
    const totalPages = Math.max(1, Math.ceil(allTips.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(0, page), totalPages - 1);
    const tips = allTips.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
    const catLabel = TIP_CATEGORIES.find((c) => c.id === category)?.label || 'نکات تخصصی';

    const rows: any[][] = tips.map((t, idx) => {
      const globalNum = safePage * PAGE_SIZE + idx + 1;
      return [
        { text: fitButtonText(`${globalNum}. ${t.icon} ${t.title}`, 58), callback_data: `cb:tip:${t.id}` },
      ];
    });

    if (totalPages > 1) {
      const navRow: any[] = [];
      if (safePage > 0) {
        navRow.push({ text: '➡️ صفحه قبلی', callback_data: `cb:tip_cat:${category}:${safePage - 1}` });
      }
      if (safePage < totalPages - 1) {
        navRow.push({ text: '◀️ صفحه بعدی', callback_data: `cb:tip_cat:${category}:${safePage + 1}` });
      }
      if (navRow.length > 0) rows.push(navRow);
    }

    rows.push([
      { text: '🔙 دسته‌بندی نکات', callback_data: 'cb:tips' },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);
    await this.editOrSendMessage(
      chatId,
      messageId,
      `✨ <b>${escapeHtml(catLabel)}</b> — صفحه ${safePage + 1} از ${totalPages} (مجموع ${allTips.length} مقاله):\nروی هر مقاله بزنید تا ترفند طلایی و مراحل اجرا نمایش داده شود:`,
      { inline_keyboard: rows }
    );
  }

  private async showTipDetail(chatId: number, messageId: number | undefined, tipId: string): Promise<void> {
    const tip = AGRICULTURAL_GOLDEN_TIPS.find((t) => t.id === tipId);
    if (!tip) {
      await this.showTipsCategories(chatId, messageId);
      return;
    }
    const categoryTips = AGRICULTURAL_GOLDEN_TIPS.filter((t) => t.category === tip.category);
    const indexInCategory = categoryTips.findIndex((t) => t.id === tip.id);
    const tipPage = indexInCategory >= 0 ? Math.floor(indexInCategory / 10) : 0;
    const stepsText = (tip.steps || []).map((st, idx) => `${idx + 1}. ${escapeHtml(st)}`).join('\n');
    const rows: any[][] = [];
    const webBtn = this.webAppButton('🔊 گوش دادن و مطالعه کامل در وب‌اپ', 'tips');
    if (webBtn) rows.push([webBtn]);
    rows.push([
      { text: '🔙 لیست نکات', callback_data: `cb:tip_cat:${tip.category}:${tipPage}` },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `${tip.icon} <b>${escapeHtml(tip.title)}</b>\n` +
        `🏷 ${escapeHtml(tip.categoryLabel)} · 🗓 فصل مناسب: ${escapeHtml(tip.bestSeason)}\n\n` +
        `📌 ${escapeHtml(tip.summary)}\n\n` +
        `💎 <b>ترفند طلایی ${escapeHtml(this.getWorkshopName())}:</b>\n${escapeHtml(tip.goldenTrick)}\n\n` +
        `✅ <b>مراحل اجرا:</b>\n${stepsText}\n\n` +
        `⚠️ <b>اشتباه رایج:</b> ${escapeHtml(tip.commonMistake)}\n` +
        `🛒 <b>محصول پیشنهادی:</b> ${escapeHtml(tip.recommendedProductLabel)}`,
      { inline_keyboard: rows }
    );
  }

  private async showWeatherMenu(chatId: number, messageId?: number): Promise<void> {
    const defaultCity = this.snapshot.settings.managerCity || 'تهران';
    const quickCities = Array.from(
      new Set([defaultCity, 'تهران', 'کرج', 'شیراز', 'اصفهان', 'رفسنجان', 'مشهد', 'رشت', 'ساری', 'تبریز', 'اهواز', 'همدان'])
    ).slice(0, 12);

    const session = this.getSession(chatId);
    session.quickWeatherCities = quickCities;
    this.saveChatSessions();

    const rows: any[][] = [];
    const webBtn = this.webAppButton('🌦 نمودار ۷ روزه و هشدارهای باغبانی در وب‌اپ', 'weather');
    if (webBtn) rows.push([webBtn]);

    for (let i = 0; i < quickCities.length; i += 3) {
      rows.push(
        quickCities.slice(i, i + 3).map((c, j) => ({
          text: `📍 ${c}`,
          callback_data: `cb:wc:${i + j}`,
        }))
      );
    }
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🌦 <b>سامانه زنده هواشناسی کشاورزی و زمان طلایی سمپاشی</b>\n\n` +
        `یکی از شهرهای زیر را انتخاب کنید یا <b>نام شهر خودتان را همینجا تایپ و ارسال کنید</b> (مثال: <code>تویسرکان</code> یا <code>کرمان</code>):`,
      { inline_keyboard: rows }
    );
  }

  private async sendWeatherForCity(chatId: number, city: string, messageId?: number): Promise<void> {
    const province = this.snapshot.settings.managerProvince || city;
    try {
      const payload = await this.deps.getAgriculturalWeather(province, city);
      const cur = payload.current || {};
      const advisories = Array.isArray(payload.advisories) ? payload.advisories.slice(0, 3) : [];
      const advLines = advisories
        .map((a: any) => `• <b>${escapeHtml(a.title)}</b>\n  ${escapeHtml(a.detail)}`)
        .join('\n\n');

      const rows: any[][] = [];
      const webBtn = this.webAppButton('🌦 پیش‌بینی ۷ روزه و رطوبت خاک در وب‌اپ', 'weather');
      if (webBtn) rows.push([webBtn]);
      rows.push([
        { text: '🔄 شهر دیگر', callback_data: 'cb:weather' },
        { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
      ]);

      const soilLine =
        typeof cur.soilTemp === 'number'
          ? `\n🌱 دمای سطح خاک: <b>${Math.round(cur.soilTemp)}°C</b>`
          : '';

      await this.editOrSendMessage(
        chatId,
        messageId,
        `🌦 <b>گزارش هواشناسی کشاورزی: ${escapeHtml(payload.location?.city || city)}</b>\n\n` +
          `☁️ وضعیت: <b>${escapeHtml(cur.conditionLabel || '')}</b>\n` +
          `🌡 دما: <b>${cur.temperature}°C</b> (احساس: ${cur.apparentTemperature}°C)\n` +
          `💧 رطوبت هوا: <b>${cur.humidity}٪</b> | 💨 باد: <b>${cur.windSpeed} km/h</b>\n` +
          `🌧 احتمال بارش: <b>${cur.precipitationProbability}٪</b>` +
          `${soilLine}\n\n` +
          `🌿 <b>توصیه‌های تخصصی امروز:</b>\n${advLines}`,
        { inline_keyboard: rows }
      );
    } catch {
      await this.sendMessage(
        chatId,
        `⚠️ دریافت اطلاعات هواشناسی شهر «${escapeHtml(city)}» موقتاً با تاخیر روبه‌رو شد. لطفاً دوباره نام شهر را وارد کنید یا از تب هواشناسی در وب‌اپ استفاده نمایید.`,
        { inline_keyboard: [[{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]] }
      );
    }
  }

  private async showOrdersPrompt(chatId: number, messageId?: number): Promise<void> {
    const verifiedPhone = this.userPhones[String(chatId)]?.phoneNumber;
    const rows: any[][] = [];
    if (verifiedPhone) {
      rows.push([{ text: `📦 مشاهده سفارش‌های شماره ${verifiedPhone}`, callback_data: 'cb:orders_my_phone' }]);
    }
    const webBtn = this.webAppButton('📦 مشاهده سابقه سفارشات و چاپ پیش‌فاکتور در وب‌اپ', 'orders', undefined, chatId);
    if (webBtn) rows.push([webBtn]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `📦 <b>پیگیری آنلاین سفارش و وضعیت باربری</b>\n\n` +
        (verifiedPhone
          ? `می‌توانید با لمس دکمه زیر سفارش‌های شماره <code>${escapeHtml(verifiedPhone)}</code> را ببینید یا <b>کد سفارش</b> دیگری را تایپ و ارسال کنید:`
          : `لطفاً <b>کد سفارش</b> (مثال: <code>ORD-1404...</code>) یا <b>شماره موبایل ثبت‌شده</b> خود را همینجا ارسال کنید تا آخرین وضعیت و کد رهگیری نمایش داده شود:`),
      { inline_keyboard: rows }
    );
  }

  private async lookupOrdersByQuery(chatId: number, rawQuery: string): Promise<void> {
    const norm = rawQuery
      .replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1776 + 48))
      .trim()
      .toLowerCase();

    const matched = this.snapshot.orders.filter((o) => {
      const num = (o.orderNumber || '').toLowerCase();
      const phone = (o.phoneNumber || '')
        .replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1776 + 48))
        .toLowerCase();
      return (norm.length >= 4 && num.includes(norm)) || (norm.length >= 7 && phone.includes(norm));
    });

    const rows: any[][] = [];
    const webBtn = this.webAppButton('📦 نمایش کارت سه‌بعدی و چاپ فاکتور در وب‌اپ', 'orders');
    if (webBtn) rows.push([webBtn]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    if (matched.length === 0) {
      await this.sendMessage(
        chatId,
        `🔍 سفارشی با مشخصات «<code>${escapeHtml(rawQuery)}</code>» در داده‌های همگام‌شده یافت نشد.\n` +
          `اگر سفارش خود را به‌تازگی ثبت کرده‌اید، از داخل <b>وب‌اپ فروشگاه ← تب سفارشات</b> به‌صورت زنده قابل مشاهده است.`,
        { inline_keyboard: rows }
      );
      return;
    }

    const blocks = matched.slice(0, 3).map((ord) => {
      const trackLine = ord.trackingNumber ? `\n🚛 کد رهگیری باربری: <code>${escapeHtml(ord.trackingNumber)}</code>` : '';
      const distLine =
        ord.distanceKm && ord.distanceKm > 0
          ? `\n🛣 مسافت برآوردی مسیر: ~${ord.distanceKm.toLocaleString('fa-IR')} کیلومتر`
          : '';
      const adminDiscLine =
        ord.adminDiscountToman && ord.adminDiscountToman > 0
          ? `\n🎁 تخفیف ویژه مدیریت: -${formatToman(ord.adminDiscountToman)}`
          : '';
      return (
        `🔖 کد: <code>${escapeHtml(ord.orderNumber)}</code>\n` +
        `👤 خریدار: ${escapeHtml(ord.customerName)} (${escapeHtml(ord.city)})\n` +
        `📊 وضعیت: <b>${formatOrderStatusFa(ord.status)}</b>\n` +
        `⚖️ وزن: ${Math.round(ord.totalWeightKg || 0).toLocaleString('fa-IR')} کیلوگرم · 💳 مبلغ: ${formatToman(ord.finalPayableToman || 0)}` +
        distLine +
        adminDiscLine +
        trackLine
      );
    });

    await this.sendMessage(
      chatId,
      `📦 <b>نتیجه پیگیری سفارش (${matched.length} مورد):</b>\n\n${blocks.join('\n\n━━━━━━━━━━\n\n')}`,
      { inline_keyboard: rows }
    );
  }

  private async showConsultantPrompt(chatId: number, messageId?: number): Promise<void> {
    const faqButtons: any[][] = CONSULTANT_FAQ_ITEMS.slice(0, 5).map((f) => [
      { text: fitButtonText(`❓ ${f.question}`, 58), callback_data: `cb:faq:${f.id}` },
    ]);
    const webBtn = this.webAppButton('💬 پنل کامل مشاور هوشمند در وب‌اپ', 'tips');
    if (webBtn) faqButtons.unshift([webBtn]);
    faqButtons.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(
      chatId,
      messageId,
      `🤖 <b>مشاور هوشمند تخصصی باغبانی (${escapeHtml(this.getWorkshopName())})</b>\n\n` +
        `همین الان <b>سوال کشاورزی یا کودی خود را تایپ و ارسال کنید</b> (مثلاً درباره درخت پسته، زردی برگ گیاه آپارتمانی، زمان چالکود یا دوز ورمی‌تی) یا یکی از سوالات پرتکرار زیر را انتخاب نمایید:`,
      { inline_keyboard: faqButtons }
    );
  }

  private async replyWithConsultant(chatId: number, question: string): Promise<void> {
    const s = this.snapshot.settings;
    const reply = await this.deps.getConsultantReply(question, {
      province: s.managerProvince,
      city: s.managerCity,
    });
    const rows: any[][] = [];
    const webBtn = this.webAppButton('🛒 مشاهده محصولات پیشنهادی در وب‌اپ', 'catalog');
    if (webBtn) rows.push([webBtn]);
    rows.push([
      { text: '❓ سوالات پرتکرار', callback_data: 'cb:consultant' },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);

    await this.sendMessage(
      chatId,
      `🌿 <b>پاسخ تخصصی کارشناس ${escapeHtml(this.getWorkshopName())}:</b>\n\n${escapeHtml(reply.slice(0, 3400))}`,
      { inline_keyboard: rows }
    );
  }

  private async showContactInfo(chatId: number, messageId?: number): Promise<void> {
    const s = this.snapshot.settings;
    const rows: any[][] = [];
    const webBtn = this.webAppButton('فروشگاه', 'profile', undefined, chatId);
    if (webBtn) rows.push([webBtn]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    const extraConsultantsText = Array.isArray(s.workshopConsultants)
      ? s.workshopConsultants
          .filter((c) => c && c.isActive !== false && (c.name?.trim() || c.phone?.trim()))
          .map(
            (c) =>
              `🧑‍🌾 ${escapeHtml(c.name)} (${escapeHtml(c.roleTitle || 'مشاور کارگاه')}): <code>${escapeHtml(c.phone)}</code>`
          )
          .join('\n')
      : '';

    await this.editOrSendMessage(
      chatId,
      messageId,
      `📞 <b>اطلاعات تماس و پشتیبانی ${escapeHtml(this.getWorkshopName())}</b>\n\n` +
        `👤 کارشناس تغذیه: <b>${escapeHtml(s.agronomistName || this.getWorkshopName())}</b> (${escapeHtml(s.agronomistTitle || 'متخصص خاک‌شناسی و تغذیه زیستی')})\n` +
        `☎️ تلفن مشاوره و فروش: <code>${escapeHtml(s.agronomistPhone || s.supportPhone || '09151182490')}</code>\n` +
        (s.supportPhone ? `📱 پشتیبانی پیگیری سفارش: <code>${escapeHtml(s.supportPhone)}</code>\n` : '') +
        (extraConsultantsText ? `\n<b>سایر مشاوران کارگاه:</b>\n${extraConsultantsText}\n` : '') +
        (s.workshopAddress ? `📍 نشانی کارگاه: ${escapeHtml(s.workshopAddress)}\n` : '') +
        (s.workingHours ? `🕒 ساعات پاسخگویی: ${escapeHtml(s.workingHours)}\n` : ''),
      { inline_keyboard: rows }
    );
  }

  private async showPaymentInfo(chatId: number, messageId?: number): Promise<void> {
    const s = this.snapshot.settings;
    const session = this.getSession(chatId);
    session.awaiting = 'payment_receipt';

    const rawCard = String(s.paymentCardNumber || '')
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();
    const copyableCardDigits = rawCard.replace(/[^0-9]/g, '');
    const cardDisplay = copyableCardDigits || rawCard;

    const rawIban = String(s.paymentIban || '')
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/\s+/g, '')
      .toUpperCase();
    const holder = String(s.paymentCardHolder || '').trim();
    const bankName = String(s.paymentBankName || '').trim();
    const hasPaymentAccount = Boolean(cardDisplay || rawIban);

    const lines: string[] = [
      `💳 <b>اطلاعات شماره کارت و شبا جهت واریز وجه (${escapeHtml(this.getWorkshopName())})</b>`,
      '',
    ];

    if (hasPaymentAccount) {
      if (bankName) lines.push(`🏦 بانک: <b>${escapeHtml(bankName)}</b>`);
      if (holder) lines.push(`👤 به نام: <b>${escapeHtml(holder)}</b>`);
      if (cardDisplay) {
        lines.push(`💳 شماره کارت (برای کپی لمس کنید):\n<code>${escapeHtml(cardDisplay)}</code>`);
      }
      if (rawIban) {
        lines.push(`🔢 شماره شبا (برای کپی لمس کنید):\n<code>${escapeHtml(rawIban)}</code>`);
      }
      if (s.paymentTermsNotice) {
        lines.push(`\n🛡️ <i>${escapeHtml(s.paymentTermsNotice)}</i>`);
      }
      lines.push(
        `\n━━━━━━━━━━━━━━━━━━\n` +
          `📤 <b>ارسال رسید پرداخت:</b>\n` +
          `پس از انجام واریز، <b>عکس فیش واریزی</b>، <b>فایل رسید</b> یا <b>شماره پیگیری / متن تراکنش</b> را <u>همین الان در همین چت ارسال کنید</u> تا بلافاصله برای مدیریت ثبت و بررسی شود.`
      );
    } else {
      lines.push(
        `⏳ شماره کارت و شبا هنوز در تنظیمات مدیریت وارد نشده است.\n` +
          `لطفاً برای دریافت شماره حساب با واحد فروش تماس بگیرید:\n` +
          `📞 <code>${escapeHtml(s.supportPhone || s.agronomistPhone || '09151182490')}</code>\n\n` +
          `📤 اگر واریز را انجام داده‌اید، همینجا عکس یا متن رسید پرداخت خود را ارسال کنید تا مستقیم به مدیر تحویل داده شود.`
      );
    }

    const rows: any[][] = [];
    rows.push([{ text: '📤 همینجا رسید واریز می‌فرستم', callback_data: 'cb:send_receipt' }]);
    const ordersBtn = this.webAppButton('📦 مشاهده سفارش‌های من در فروشگاه', 'orders', undefined, chatId);
    if (ordersBtn) rows.push([ordersBtn]);
    rows.push([{ text: '🏠 منوی اصلی', callback_data: 'cb:home' }]);

    await this.editOrSendMessage(chatId, messageId, lines.join('\n'), { inline_keyboard: rows });
  }

  private async handlePaymentReceiptSubmission(params: {
    chatId: number;
    firstName: string;
    fullName?: string;
    username?: string;
    kind: 'photo' | 'document' | 'text';
    fileId?: string;
    fileName?: string;
    captionOrText?: string;
  }): Promise<void> {
    const session = this.getSession(params.chatId);
    session.awaiting = null;

    const phoneRec = this.userPhones[String(params.chatId)];
    const customerPhone = phoneRec?.phoneNumber || '';
    const displayName =
      params.fullName || phoneRec?.fullName || params.firstName || 'مشتری تلگرام';
    const resolvedUsername = params.username || phoneRec?.username;
    const tehranTime = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date());

    const normPhone = normalizeIranPhoneNumber(customerPhone);
    const matchingOrder = this.snapshot.orders.find((o) => {
      if (o.status === 'cancelled') return false;
      if (normPhone && normalizeIranPhoneNumber(o.phoneNumber) === normPhone) return true;
      if (!normPhone && displayName && o.customerName?.trim() === displayName.trim()) return true;
      return false;
    });

    const summaryForDb =
      `💳 رسید پرداخت از ربات تلگرام (${tehranTime})` +
      (params.kind === 'photo'
        ? ' [تصویر فیش]'
        : params.kind === 'document'
        ? ` [فایل: ${params.fileName || 'رسید'}]`
        : '') +
      (params.captionOrText ? `: ${params.captionOrText.slice(0, 180)}` : '');

    let attachedOrder: CustomerOrder | null = matchingOrder || null;
    if (this.deps.onPaymentReceiptReceived) {
      const hookOrder = this.deps.onPaymentReceiptReceived({
        chatId: params.chatId,
        phoneNumber: customerPhone || undefined,
        fullName: displayName,
        username: resolvedUsername,
        kind: params.kind,
        contentSummary: summaryForDb,
      });
      if (hookOrder) attachedOrder = hookOrder;
    }

    const adminId = (this.config.adminChatId || '').trim();
    if (adminId) {
      const orderLine = attachedOrder
        ? `\n🔖 مرتبط با سفارش: <code>${escapeHtml(attachedOrder.orderNumber)}</code> (${formatToman(attachedOrder.finalPayableToman || 0)})`
        : '';
      const adminText =
        `💳 <b>رسید واریز جدید از مشتری دریافت شد!</b>\n\n` +
        `👤 نام مشتری: <b>${escapeHtml(displayName)}</b>` +
        (resolvedUsername ? ` (@${escapeHtml(resolvedUsername)})` : '') +
        `\n📱 موبایل: ${customerPhone ? `<code>${escapeHtml(customerPhone)}</code>` : 'ثبت‌نشده'}` +
        `\n🆔 شناسه چت تلگرام: <code>${params.chatId}</code>` +
        orderLine +
        `\n🕒 زمان ثبت: ${escapeHtml(tehranTime)}` +
        (params.captionOrText ? `\n📝 توضیح / شماره پیگیری مشتری:\n<code>${escapeHtml(params.captionOrText)}</code>` : '');

      if (params.kind === 'photo' && params.fileId) {
        await this.tgCall('sendPhoto', {
          chat_id: adminId,
          photo: params.fileId,
          caption: adminText.slice(0, 1000),
          parse_mode: 'HTML',
        });
      } else if (params.kind === 'document' && params.fileId) {
        await this.tgCall('sendDocument', {
          chat_id: adminId,
          document: params.fileId,
          caption: adminText.slice(0, 1000),
          parse_mode: 'HTML',
        });
      } else {
        await this.sendMessage(adminId, adminText);
      }
    }

    const replyRows: any[][] = [];
    const shopBtn = this.webAppButton('فروشگاه', 'orders', undefined, params.chatId);
    if (shopBtn) replyRows.push([shopBtn]);
    replyRows.push([
      { text: '💳 مشاهده دوباره شماره کارت و شبا', callback_data: 'cb:payment' },
      { text: '🏠 منوی اصلی', callback_data: 'cb:home' },
    ]);

    await this.sendMessage(
      params.chatId,
      `✅ <b>رسید پرداخت شما با موفقیت ثبت و برای مدیریت ارسال شد!</b>\n\n` +
        (attachedOrder
          ? `🔖 سفارش مرتبط: <code>${escapeHtml(attachedOrder.orderNumber)}</code>\n`
          : '') +
        `همکاران ما در <b>${escapeHtml(this.getWorkshopName())}</b> پس از بررسی واریز، تایید و زمان بارگیری را با شما هماهنگ خواهند کرد 🙏`,
      { inline_keyboard: replyRows }
    );
  }

  public async sendAdminNotificationHtml(htmlText: string): Promise<boolean> {
    const adminId = (this.config.adminChatId || '').trim();
    const token = (this.config.botToken || '').trim();
    if (!adminId || !token || !htmlText.trim()) return false;
    return this.sendMessage(adminId, htmlText);
  }

  public verifyWebAppInitData(initDataRaw: string): {
    valid: boolean;
    user?: { id: number; first_name?: string; last_name?: string; username?: string };
    error?: string;
  } {
    if (!this.config.botToken) {
      return { valid: false, error: 'توکن ربات در سرور تنظیم نشده است.' };
    }
    try {
      const params = new URLSearchParams(initDataRaw);
      const hash = params.get('hash');
      if (!hash) {
        return { valid: false, error: 'امضای امنیتی Telegram initData یافت نشد.' };
      }
      params.delete('hash');
      const dataCheckString = Array.from(params.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n');

      const secretKey = crypto.createHmac('sha256', 'WebAppData').update(this.config.botToken).digest();
      const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

      if (computedHash !== hash) {
        return { valid: false, error: 'عدم تطابق امضای امنیتی تلگرام.' };
      }
      const userRaw = params.get('user');
      const parsedUser = userRaw ? JSON.parse(userRaw) : undefined;
      return { valid: true, user: parsedUser };
    } catch {
      return { valid: false, error: 'خطا در بررسی داده تلگرام.' };
    }
  }

  public registerRoutes(
    app: Express,
    authDeps?: {
      requireAdminBearer?: RequestHandler;
      requirePermission?: (perm: any) => RequestHandler;
      publicWriteRateLimit?: RequestHandler;
      verifyOrderExists?: (orderNumber: string) => boolean;
    }
  ): void {
    const adminMw: RequestHandler[] = authDeps?.requireAdminBearer ? [authDeps.requireAdminBearer] : [];
    const tgPermMw: RequestHandler[] =
      authDeps?.requireAdminBearer && authDeps?.requirePermission
        ? [authDeps.requireAdminBearer, authDeps.requirePermission('telegram')]
        : adminMw;
    const ordPermMw: RequestHandler[] =
      authDeps?.requireAdminBearer && authDeps?.requirePermission
        ? [authDeps.requireAdminBearer, authDeps.requirePermission('orders')]
        : adminMw;
    const pubRateMw: RequestHandler[] = authDeps?.publicWriteRateLimit ? [authDeps.publicWriteRateLimit] : [];

    app.get('/api/telegram/status', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.json({ status: this.getStatus() });
    });

    app.post('/api/telegram/configure', ...tgPermMw, async (req: Request, res: Response) => {
      try {
        const body = req.body || {};
        const result = await this.configureAndStart({
          botToken: typeof body.botToken === 'string' ? body.botToken : undefined,
          webAppUrl: typeof body.webAppUrl === 'string' ? body.webAppUrl.trim() : undefined,
          menuOpenUrl: typeof body.menuOpenUrl === 'string' ? body.menuOpenUrl.trim() : undefined,
          mode: body.mode === 'webhook' ? 'webhook' : body.mode === 'polling' ? 'polling' : undefined,
          adminChatId: typeof body.adminChatId === 'string' ? body.adminChatId : undefined,
          storageChatId: typeof body.storageChatId === 'string' ? body.storageChatId : undefined,
          enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
        });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({
          ok: false,
          status: this.getStatus(),
          message: 'خطا در پیکربندی ربات تلگرام',
        });
      }
    });

    app.post('/api/telegram/claim-polling', ...tgPermMw, async (_req: Request, res: Response) => {
      try {
        const result = await this.claimPolling();
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({
          ok: false,
          status: this.getStatus(),
          message: 'خطا در انتقال دریافت پیام‌ها به این محیط',
        });
      }
    });

    app.post('/api/telegram/sync-state', ...adminMw, async (req: Request, res: Response) => {
      try {
        const { settings, productOverrides, orders } = req.body || {};
        if (this.deps.onClientSyncState) {
          await this.deps.onClientSyncState({ settings, productOverrides, orders });
        } else {
          this.syncStoreSnapshot({ settings, productOverrides, orders });
        }
        res.json({ ok: true, status: this.getStatus() });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در همگام‌سازی ربات' });
      }
    });

    app.post('/api/telegram/notify-order', ...pubRateMw, async (req: Request, res: Response) => {
      try {
        const { order, telegramUserId } = req.body || {};
        if (!order || !order.orderNumber) {
          res.status(400).json({ ok: false, error: 'اطلاعات سفارش نامعتبر است.' });
          return;
        }
        if (authDeps?.verifyOrderExists && !authDeps.verifyOrderExists(String(order.orderNumber))) {
          res.status(404).json({ ok: false, error: 'سفارش ثبت‌شده با این شماره یافت نشد.' });
          return;
        }
        await this.notifyNewOrder(order as CustomerOrder, typeof telegramUserId === 'number' ? telegramUserId : undefined);
        res.json({ ok: true });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ارسال اعلان سفارش تلگرام' });
      }
    });

    app.post('/api/telegram/notify-order-status', ...ordPermMw, async (req: Request, res: Response) => {
      try {
        const { order, previousStatus, note, telegramUserId } = req.body || {};
        if (!order || !order.orderNumber) {
          res.status(400).json({ ok: false, error: 'اطلاعات سفارش نامعتبر است.' });
          return;
        }
        const summary = await this.notifyOrderStatusChange({
          order: order as CustomerOrder,
          previousStatus: typeof previousStatus === 'string' ? previousStatus : undefined,
          note: typeof note === 'string' ? note : undefined,
          explicitTelegramUserId: typeof telegramUserId === 'number' ? telegramUserId : undefined,
        });
        res.json({ ok: true, ...summary });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ارسال اعلان تغییر وضعیت سفارش' });
      }
    });

    app.post('/api/telegram/test-admin-message', ...tgPermMw, async (_req: Request, res: Response) => {
      const result = await this.sendTestAdminMessage();
      res.status(result.ok ? 200 : 400).json(result);
    });

    app.post('/api/telegram/refresh-metadata', ...tgPermMw, async (_req: Request, res: Response) => {
      try {
        const result = await this.refreshBotMetadata();
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({
          ok: false,
          status: this.getStatus(),
          message: 'خطا در به‌روزرسانی منوی ربات تلگرام',
        });
      }
    });

    app.post('/api/telegram/stop', ...tgPermMw, async (_req: Request, res: Response) => {
      const status = await this.stopBot(true);
      res.json({ ok: true, status, message: 'ربات تلگرام موقتاً متوقف شد.' });
    });

    app.post('/api/telegram/verify-webapp', (req: Request, res: Response) => {
      const { initData } = req.body || {};
      if (!initData || typeof initData !== 'string') {
        res.status(400).json({ valid: false, error: 'initData الزامی است.' });
        return;
      }
      res.json(this.verifyWebAppInitData(initData));
    });

    app.get('/api/telegram/verified-phones', ...tgPermMw, (_req: Request, res: Response) => {
      const phones = Object.entries(this.userPhones).map(([telegramUserId, rec]) => ({
        telegramUserId,
        phoneNumber: rec.phoneNumber,
        fullName: rec.fullName || '',
        username: rec.username || '',
        updatedAt: rec.updatedAt,
      }));
      res.json({ ok: true, phones });
    });

    app.post('/api/telegram/webapp-phone', (req: Request, res: Response) => {
      const { initData, telegramUserId } = req.body || {};
      let resolvedUserId: string | null = null;

      if (typeof initData === 'string' && initData.trim()) {
        const verified = this.verifyWebAppInitData(initData.trim());
        if (verified.valid && verified.user?.id) {
          resolvedUserId = String(verified.user.id);
        } else if (typeof telegramUserId === 'number' || typeof telegramUserId === 'string') {
          const candidate = String(telegramUserId).trim();
          if (/^\d{4,20}$/.test(candidate)) {
            resolvedUserId = candidate;
          }
        }
      } else if (typeof telegramUserId === 'number' || typeof telegramUserId === 'string') {
        const candidate = String(telegramUserId).trim();
        if (/^\d{4,20}$/.test(candidate)) {
          resolvedUserId = candidate;
        }
      }

      if (!resolvedUserId) {
        res.json({ ok: true, phoneNumber: '', fullName: '', username: '', telegramUserId: '' });
        return;
      }

      const record = this.userPhones[resolvedUserId];
      res.json({
        ok: true,
        phoneNumber: record?.phoneNumber || '',
        fullName: record?.fullName || '',
        username: record?.username || '',
        telegramUserId: record ? resolvedUserId : '',
      });
    });

    app.post('/api/telegram/save-webapp-phone', (req: Request, res: Response) => {
      const { initData, telegramUserId, phoneNumber, fullName, username } = req.body || {};
      let resolvedUserId: string | null = null;
      let resolvedFullName = typeof fullName === 'string' ? fullName.trim() : '';
      let resolvedUsername = typeof username === 'string' ? username.trim() : '';

      if (typeof initData === 'string' && initData.trim()) {
        const verified = this.verifyWebAppInitData(initData.trim());
        if (verified.valid && verified.user?.id) {
          resolvedUserId = String(verified.user.id);
          resolvedFullName =
            resolvedFullName ||
            [verified.user.first_name, verified.user.last_name].filter(Boolean).join(' ').trim();
          resolvedUsername = resolvedUsername || verified.user.username || '';
        }
      }
      if (!resolvedUserId && (typeof telegramUserId === 'number' || typeof telegramUserId === 'string')) {
        const candidate = String(telegramUserId).trim();
        if (/^\d{4,20}$/.test(candidate)) {
          resolvedUserId = candidate;
        }
      }

      if (!resolvedUserId) {
        res.status(400).json({ ok: false, error: 'شناسه معتبر تلگرام برای ذخیره شماره یافت نشد.' });
        return;
      }

      const normalized = this.setVerifiedUserPhone(resolvedUserId, String(phoneNumber || ''), {
        fullName: resolvedFullName || undefined,
        username: resolvedUsername || undefined,
      });

      if (!normalized || normalized.length < 10) {
        res.status(400).json({ ok: false, error: 'شماره موبایل نامعتبر است.' });
        return;
      }

      const numericChatId = Number(resolvedUserId);
      if (Number.isFinite(numericChatId) && numericChatId > 0) {
        void this.syncUserChatMenuButton(numericChatId);
      }

      res.json({ ok: true, phoneNumber: normalized });
    });

    app.post('/api/telegram/webhook/:secret', async (req: Request, res: Response) => {
      const secretParam = req.params.secret;
      const secretHeader = String(req.headers['x-telegram-bot-api-secret-token'] || '');
      if (secretParam !== this.config.webhookSecret || (secretHeader && secretHeader !== this.config.webhookSecret)) {
        res.status(403).json({ ok: false });
        return;
      }
      res.status(200).json({ ok: true });
      await this.handleUpdate(req.body);
    });
  }
}

export function createTelegramStoreBotService(deps: TelegramBotServerDeps): TelegramStoreBotService {
  return new TelegramStoreBotService(deps);
}
