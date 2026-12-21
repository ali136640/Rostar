import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { Express, Request, RequestHandler, Response } from 'express';
import type {
  AdminPermissionKey,
  AuditLogEntry,
  BotReplyLogItem,
  ContactLeadItem,
  CustomerOrder,
  CustomerReviewItem,
  CustomerQuestionItem,
  NewsletterSubscriberItem,
  StockNotificationItem,
  StoreProduct,
  UserAccount,
  VoiceClip,
  WorkshopStoreSettings,
} from '../src/types/storefront';
import { DEFAULT_CUSTOMER_REVIEWS } from '../src/data/defaultCustomerReviews';
import { localizeLegacyCustomerReviewsToKhorasan } from '../src/utils/customerReviewsMigration';
import type { GoldenTipItem } from '../src/data/agriculturalGoldenTips';
import { mergeGoldenTipsZeroWipe } from '../src/utils/goldenTipsHelper';

export interface TelegramVoiceClipRecord {
  id: string;
  kind: 'product' | 'tip' | 'weather';
  targetId: string;
  scriptText: string;
  mimeType: string;
  updatedAt: string;
  updatedAtMs: number;
  telegramFileId: string;
  telegramMessageId?: number;
  sha256: string;
  sizeBytes: number;
}

export interface TelegramMediaAssetRecord {
  sha256: string;
  telegramFileId: string;
  telegramMessageId?: number;
  mimeType: string;
  sizeBytes: number;
  filename: string;
  updatedAt: string;
}

export interface TelegramVerifiedPhoneExport {
  phoneNumber: string;
  fullName?: string;
  username?: string;
  updatedAt: string;
}

export interface PinnedBackupEntry {
  fileId: string;
  messageId?: number;
  filename: string;
  createdAt: string;
  summary: string;
}

export interface AdminTwoFactorConfig {
  enabled: boolean;
  method: 'totp' | 'telegram' | 'both';
  totpSecret?: string;
  updatedAt: string;
}

export interface TelegramCloudDbSnapshot {
  version: 1;
  dbVersionMs: number;
  lastRestoredAtMs?: number;
  updatedAt: string;
  lastTelegramSyncAt: string | null;
  pinnedMessageId: number | null;
  pinnedFileId: string | null;
  pinnedBackups?: PinnedBackupEntry[];
  settings: Partial<WorkshopStoreSettings> & Record<string, any>;
  productOverrides: Record<string, Partial<StoreProduct>>;
  orders: CustomerOrder[];
  deletedOrderNumbers: string[];
  deletedUserIds: string[];
  users: Array<UserAccount & { passwordHash?: string }>;
  workshop: Record<string, any> | null;
  voiceClips: Record<string, TelegramVoiceClipRecord>;
  mediaBySha: Record<string, TelegramMediaAssetRecord>;
  mediaByFileId: Record<string, TelegramMediaAssetRecord>;
  goldenTips?: GoldenTipItem[];
  telegramPhones?: Record<string, TelegramVerifiedPhoneExport>;
  leads?: ContactLeadItem[];
  stockNotifications?: StockNotificationItem[];
  newsletterSubscribers?: NewsletterSubscriberItem[];
  auditLogs?: AuditLogEntry[];
  botReplyLogs?: BotReplyLogItem[];
  adminTwoFactor?: AdminTwoFactorConfig;
}

export interface TelegramCloudDbStatus {
  hasBotConnection: boolean;
  hasTargetChat: boolean;
  targetChatId: string;
  storageChatId: string;
  adminChatId: string;
  hasData: boolean;
  dbVersionMs: number;
  updatedAt: string;
  lastTelegramSyncAt: string | null;
  pinnedMessageId: number | null;
  pinnedFileId: string | null;
  isBootstrappedFromTelegram: boolean;
  isSyncingToTelegram: boolean;
  pendingPublish?: boolean;
  pendingDomains?: string[];
  ephemeralStorageWarning?: boolean;
  gzipEnabled?: boolean;
  lastSnapshotBytes?: number;
  lastGzipBytes?: number;
  lastSyncError: string | null;
  counts: {
    productOverrides: number;
    orders: number;
    users: number;
    voiceClips: number;
    mediaFiles: number;
    leads?: number;
    stockNotifications?: number;
    newsletterSubscribers?: number;
    auditLogs?: number;
  };
}

export interface TelegramDbHostDeps {
  getBotToken: () => string;
  getAdminChatId: () => string;
  getStorageChatId: () => string;
  getUserPhones: () => Record<string, TelegramVerifiedPhoneExport>;
  mergeUserPhones: (phones: Record<string, TelegramVerifiedPhoneExport>) => void;
  onNotifyAdminText?: (htmlText: string) => Promise<boolean> | void;
  onSnapshotChanged?: (snap: {
    settings: Partial<WorkshopStoreSettings>;
    productOverrides: Record<string, Partial<StoreProduct>>;
    orders: CustomerOrder[];
    vermiPricePerKg?: number;
  }) => void;
  onVoiceClipsDeleted?: (
    deleted: Array<{ clipId: string; kind: 'product' | 'tip' | 'weather'; targetId: string }>
  ) => void;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CLOUD_DB_FILE = path.join(DATA_DIR, 'telegram-cloud-db.json');
const MEDIA_CACHE_DIR = path.join(DATA_DIR, 'telegram-media-cache');
const CUSTOMER_AUTH_SECRET_FILE = path.join(DATA_DIR, 'customer-auth-secret.txt');
const LEGACY_SAMPLE_ORDER_NUMBER = 'ORD-1403-1082';
const DB_BACKUP_FILE_PREFIX = 'Rostar-telegram-db';

function isTelegramDbBackupFilename(rawName: unknown): boolean {
  const lower = String(rawName || '').trim().toLowerCase();
  return lower.startsWith('rostar-telegram-db') || lower.startsWith('safari-telegram-db');
}
const CUSTOMER_TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000;

let cachedCustomerHmacSecret: string | null = null;
function getCustomerHmacSecret(): string {
  if (cachedCustomerHmacSecret) return cachedCustomerHmacSecret;
  const envSecret = String(process.env.CUSTOMER_AUTH_SECRET || '').trim();
  if (envSecret.length >= 16) {
    cachedCustomerHmacSecret = envSecret;
    return cachedCustomerHmacSecret;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    if (fs.existsSync(CUSTOMER_AUTH_SECRET_FILE)) {
      const existing = fs.readFileSync(CUSTOMER_AUTH_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) {
        cachedCustomerHmacSecret = existing;
        return cachedCustomerHmacSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(CUSTOMER_AUTH_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    cachedCustomerHmacSecret = generated;
    return generated;
  } catch {
    cachedCustomerHmacSecret = crypto.randomBytes(32).toString('hex');
    return cachedCustomerHmacSecret;
  }
}

export interface CustomerSessionClaims {
  sub: string;
  phoneNumber: string;
  role: 'customer';
  exp: number;
}

export function issueCustomerToken(user: { id?: string; phoneNumber?: string }): string {
  const payload: CustomerSessionClaims = {
    sub: String(user.id || '').trim() || `cust-${Date.now()}`,
    phoneNumber: normalizeIranPhone(user.phoneNumber || ''),
    role: 'customer',
    exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCustomerHmacSecret())
    .update(encoded)
    .digest('base64url');
  return `sc1.${encoded}.${sig}`;
}

export function verifyCustomerToken(token?: string | null): CustomerSessionClaims | null {
  const raw = String(token || '').trim();
  if (!raw.startsWith('sc1.')) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getCustomerHmacSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as CustomerSessionClaims;
    if (!parsed || parsed.role !== 'customer' || !parsed.sub || Number(parsed.exp) <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerHeaderToken(req: Request): string {
  const auth = String(req.headers.authorization || '').trim();
  if (!auth.toLowerCase().startsWith('bearer ')) return '';
  return auth.slice(7).trim();
}

export interface TelegramDbRouteAuthDeps {
  requireAdminBearer?: RequestHandler;
  requirePermission?: (perm: AdminPermissionKey) => RequestHandler;
  getAdminSession?: (req: Request) => {
    username?: string;
    userId?: string;
    fullName?: string;
    role?: 'admin' | 'operator';
    permissions?: AdminPermissionKey[];
  } | null;
  rateLimiters?: {
    auth?: RequestHandler;
    publicWrite?: RequestHandler;
  };
}

function toAsciiDigits(str: string): string {
  return String(str || '')
    .replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1776 + 48))
    .replace(/[٠-٩]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1632 + 48));
}

function buildAppSyncedBackupTimeMeta(clientHint?: {
  clientFileStamp?: string;
  clientDateTimeLabel?: string;
}): { filename: string; dateStr: string } {
  const safeClientStamp = String(clientHint?.clientFileStamp || '')
    .replace(/[^0-9_-]/g, '')
    .slice(0, 24);
  const safeClientLabel = String(clientHint?.clientDateTimeLabel || '').trim().slice(0, 60);

  if (safeClientStamp && /^\d{8}-\d{6}$/.test(safeClientStamp)) {
    return {
      filename: `${DB_BACKUP_FILE_PREFIX}-${safeClientStamp}.json`,
      dateStr:
        safeClientLabel ||
        new Intl.DateTimeFormat('fa-IR', {
          timeZone: 'Asia/Tehran',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(new Date()),
    };
  }

  const now = new Date();
  let fileStamp = '';
  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const getPart = (t: string) => toAsciiDigits(parts.find((p) => p.type === t)?.value || '');
    const y = getPart('year').padStart(4, '0');
    const m = getPart('month').padStart(2, '0');
    const d = getPart('day').padStart(2, '0');
    const hh = getPart('hour').replace('24', '00').padStart(2, '0');
    const mm = getPart('minute').padStart(2, '0');
    const ss = getPart('second').padStart(2, '0');
    if (y.length === 4 && m && d) {
      fileStamp = `${y}${m}${d}-${hh}${mm}${ss}`;
    }
  } catch {
    // ignore
  }

  if (!fileStamp) {
    const tehranFallback = new Date(now.getTime() + 3.5 * 3600 * 1000);
    fileStamp = tehranFallback.toISOString().replace(/[-:T]/g, '').slice(0, 15).replace(/^(\d{8})(\d{6}).*/, '$1-$2');
  }

  const dateStr =
    safeClientLabel ||
    new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);

  return {
    filename: `${DB_BACKUP_FILE_PREFIX}-${fileStamp}.json`,
    dateStr,
  };
}

function ensureDirs(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(MEDIA_CACHE_DIR)) {
      fs.mkdirSync(MEDIA_CACHE_DIR, { recursive: true });
    }
  } catch {
    // ignore fs errors
  }
}

function normalizeDigits(str: unknown): string {
  return String(str ?? '')
    .replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1776 + 48))
    .replace(/[٠-٩]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 1632 + 48))
    .trim();
}

function normalizeIranPhone(raw: unknown): string {
  const digits = normalizeDigits(raw).replace(/[\s\-().]/g, '');
  if (!digits) return '';
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

function isDeadLegacyAiStudioUrl(_raw: unknown): boolean {
  return false;
}

function hashPasswordScrypt(plain: string): string {
  const clean = String(plain || '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(plain: string, stored: string): boolean {
  const candidate = String(plain || '');
  const ref = String(stored || '');
  if (!candidate || !ref || !ref.startsWith('scrypt$')) return false;
  const parts = ref.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(candidate, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

const TRIVIAL_ADMIN_PASSCODES = new Set([
  '12345678',
  '87654321',
  '123456789',
  '987654321',
  '00000000',
  '11111111',
  '22222222',
  'password',
  'password1',
  'admin123',
  'admin1234',
  'qwertyui',
  'abcdefgh',
]);

export function validateAdminPasscodeStrength(raw: string): { ok: boolean; error?: string } {
  const clean = String(raw || '').trim();
  if (clean.length < 8) {
    return {
      ok: false,
      error: 'رمز عبور مدیریت باید حداقل ۸ کاراکتر و ترکیبی غیرقابل حدس باشد.',
    };
  }
  const lower = clean.toLowerCase();
  if (TRIVIAL_ADMIN_PASSCODES.has(lower) || /^(.)\1{5,}$/.test(lower)) {
    return {
      ok: false,
      error: 'رمز عبور انتخابی بسیار ساده یا تکراری است؛ لطفاً از رمز قوی‌تری استفاده کنید.',
    };
  }
  return { ok: true };
}

function decodePossibleGzipJsonBuffer(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return zlib.gunzipSync(buf).toString('utf8');
  }
  return buf.toString('utf8');
}

function constantTimeStringEqual(aRaw: string, bRaw: string): boolean {
  if (!aRaw || !bRaw) return false;
  const a = crypto.createHash('sha256').update(aRaw).digest();
  const b = crypto.createHash('sha256').update(bRaw).digest();
  return crypto.timingSafeEqual(a, b);
}

const ALL_ADMIN_PERMISSION_KEYS: AdminPermissionKey[] = [
  'orders',
  'analytics',
  'products',
  'inventory',
  'production',
  'loyalty',
  'settings',
  'telegram',
  'backups',
  'audit',
  'users',
];

function sanitizeOperatorPermissions(raw: unknown): AdminPermissionKey[] {
  if (!Array.isArray(raw)) return ['orders'];
  const allowed = new Set<string>(ALL_ADMIN_PERMISSION_KEYS);
  const cleaned = raw.filter((p): p is AdminPermissionKey => typeof p === 'string' && allowed.has(p));
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : ['orders'];
}

function escapeHtmlTelegram(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(byteLen = 20): string {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function computeHotpCode(secret: string, counter: number): string {
  const key = decodeBase32(secret);
  if (key.length === 0) return '';
  const buf = Buffer.alloc(8);
  let c = Math.floor(counter);
  for (let i = 7; i >= 0; i -= 1) {
    buf[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1000000).padStart(6, '0');
}

function verifyTotpCode(secret: string, rawCode: string, windowSteps = 1): boolean {
  const cleanCode = normalizeDigits(rawCode).replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode) || !secret) return false;
  const currentStep = Math.floor(Date.now() / 30000);
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = computeHotpCode(secret, currentStep + offset);
    if (expected && constantTimeStringEqual(cleanCode, expected)) {
      return true;
    }
  }
  return false;
}

function sanitizeSettingsUrls(settings: Record<string, any>): Record<string, any> {
  const next = { ...(settings || {}) };
  const isLegacyBrandStr = (val: unknown): boolean =>
    /صفری|گروه\s*تولیدی\s*(?:و\s*زیست[‌\s]*فناوری\s*)?مهندس/i.test(String(val || '').trim());
  const replaceLegacyTokens = (raw: string): string =>
    raw
      .replace(/گروه\s*تولیدی\s*(?:و\s*)?زیست[‌\s]*فناوری\s*مهندس\s*صفری/g, 'رُستار')
      .replace(/گروه\s*زیست[‌\s]*فناوری\s*مهندس\s*صفری/g, 'رُستار')
      .replace(/کارگاه\s*تولیدی\s*ورمیکمپوست\s*صفری/g, 'رُستار')
      .replace(/(?:کارگاه|فروشگاه)\s*(?:مهندس\s*)?صفری/g, 'کارگاه رُستار')
      .replace(/ورمیکمپوست\s*(?:مهندس\s*)?صفری/g, 'ورمیکمپوست رُستار')
      .replace(/مهندس\s*صفری/g, 'رُستار')
      .replace(/روستار/g, 'رُستار')
      .trim();

  if (isLegacyBrandStr(next.storeName)) {
    next.storeName = 'رُستار';
  } else if (typeof next.storeName === 'string' && next.storeName.includes('روستار')) {
    next.storeName = next.storeName.replace(/روستار/g, 'رُستار');
  }
  if (isLegacyBrandStr(next.workshopName)) {
    next.workshopName = 'رُستار';
  } else if (typeof next.workshopName === 'string' && next.workshopName.includes('روستار')) {
    next.workshopName = next.workshopName.replace(/روستار/g, 'رُستار');
  }
  if (!next.storeName && next.workshopName) {
    next.storeName = next.workshopName;
  }
  if (!next.workshopName && next.storeName) {
    next.workshopName = next.storeName;
  }
  for (const key of [
    'invoiceSealTitle',
    'pwaAppName',
    'seoTitleTemplate',
    'seoDefaultDescription',
    'seoKeywords',
    'footerAboutText',
    'footerCopyrightText',
    'footerBottomCopyrightText',
    'minOrderNotice',
    'invoiceFooterNote',
    'agronomistName',
    'managerFullName',
    'salesAdvisorName',
  ]) {
    if (typeof next[key] === 'string' && /صفری|روستار/.test(next[key])) {
      next[key] =
        key === 'managerFullName' && /صفری/.test(next[key])
          ? 'مهندس علی وفایی'
          : key === 'agronomistName' && /صفری/.test(next[key])
          ? 'تیم تخصصی رُستار'
          : replaceLegacyTokens(next[key]);
    }
  }

  if (typeof next.githubRepo === 'string' && next.githubRepo.trim().toLowerCase() === 'fertilierstore') {
    next.githubRepo = 'Rostar';
  }
  if (typeof next.telegramMenuOpenUrl === 'string') {
    const trimmedOpen = next.telegramMenuOpenUrl.trim();
    if (/^https?:\/\/ali136640\.github\.io\/(?:fertilierstore|rostar)\/?$/i.test(trimmedOpen)) {
      next.telegramMenuOpenUrl = 'https://ali136640.github.io/Rostar/';
    }
  }
  if (typeof next.telegramWebAppUrl === 'string') {
    const trimmedWeb = next.telegramWebAppUrl.trim().replace(/\/+$/, '');
    if (/^https?:\/\/ali136640\.github\.io\/fertilierstore$/i.test(trimmedWeb)) {
      next.telegramWebAppUrl = 'https://ali136640.github.io/Rostar';
    }
  }
  if (typeof next.telegramShareBaseUrl === 'string') {
    const trimmedShare = next.telegramShareBaseUrl.trim().replace(/\/+$/, '');
    if (/^https?:\/\/ali136640\.github\.io\/fertilierstore$/i.test(trimmedShare)) {
      next.telegramShareBaseUrl = 'https://ali136640.github.io/Rostar';
    }
  }
  if (Array.isArray(next.botDeepLinks)) {
    next.botDeepLinks = next.botDeepLinks.map((lnk: any) => {
      if (!lnk || typeof lnk.customUrl !== 'string') return lnk;
      const updatedUrl = lnk.customUrl
        .replace(/https?:\/\/ali136640\.github\.io\/fertilierstore/gi, 'https://ali136640.github.io/Rostar')
        .replace(/https?:\/\/t\.me\/fertilierstorebot/gi, 'https://t.me/Rostar051bot');
      return updatedUrl !== lnk.customUrl ? { ...lnk, customUrl: updatedUrl } : lnk;
    });
  }
  if (typeof next.telegramBotUsername === 'string' && next.telegramBotUsername.replace(/^@+/, '').trim().toLowerCase() === 'fertilierstorebot') {
    next.telegramBotUsername = 'rostarbot';
  }
  if (typeof next.instagramUsername === 'string' && next.instagramUsername.replace(/^@+/, '').trim().toLowerCase() === 'fertilier.store') {
    next.instagramUsername = 'rostar.store';
  }
  if (typeof next.instagramUrl === 'string' && /instagram\.com\/fertilier\.store\/?$/i.test(next.instagramUrl.trim())) {
    next.instagramUrl = 'https://www.instagram.com/rostar.store/';
  }

  const envAppUrl = String(process.env.PUBLIC_APP_URL || process.env.APP_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (!next.githubApiBaseUrl && envAppUrl) {
    next.githubApiBaseUrl = envAppUrl;
  }
  if (!Array.isArray(next.customerReviews) || next.customerReviews.length === 0) {
    next.customerReviews = [...DEFAULT_CUSTOMER_REVIEWS];
  } else {
    const localized = localizeLegacyCustomerReviewsToKhorasan(next.customerReviews);
    if (localized.changed) {
      next.customerReviews = localized.reviews;
    }
  }
  if (Array.isArray(next.workshopConsultants)) {
    next.workshopConsultants = next.workshopConsultants
      .filter((c: any) => Boolean(c && typeof c === 'object'))
      .map((c: any, idx: number) => ({
        id: String(c.id || `consultant-${idx + 1}`).trim(),
        name: replaceLegacyTokens(String(c.name || '').trim()).slice(0, 100),
        roleTitle: replaceLegacyTokens(String(c.roleTitle || 'مشاور تخصصی کارگاه').trim()).slice(0, 120),
        specialty: c.specialty ? replaceLegacyTokens(String(c.specialty).trim()).slice(0, 160) : '',
        phone: String(c.phone || '').trim().slice(0, 32),
        workingHours: c.workingHours ? String(c.workingHours).trim().slice(0, 100) : '',
        isActive: c.isActive !== false,
      }))
      .filter((c: any) => Boolean(c.name || c.phone))
      .slice(0, 30);
  }
  return next;
}

function cleanBase64String(raw: unknown): string {
  return String(raw ?? '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .trim();
}

function parseDataUrl(raw: unknown): { mimeType: string; buffer: Buffer } | null {
  const s = String(raw ?? '').trim();
  const match = /^data:([^;,]+);base64,(.+)$/is.exec(s);
  if (!match) return null;
  const mimeType = match[1].trim().toLowerCase() || 'application/octet-stream';
  const cleanB64 = match[2].replace(/\s+/g, '');
  if (!cleanB64) return null;
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0) return null;
  return { mimeType, buffer };
}

function sanitizeTelegramCaption(raw: unknown, maxCodePoints = 900): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim();
  if (!cleaned) return '';
  const codePoints = Array.from(cleaned);
  return codePoints.length > maxCodePoints ? codePoints.slice(0, maxCodePoints).join('') : cleaned;
}

function detectAudioFormatFromBuffer(buffer: Buffer): { mimeType: string; ext: string } | null {
  if (!buffer || buffer.length < 4) return null;
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return { mimeType: 'audio/wav', ext: 'wav' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return { mimeType: 'audio/ogg', ext: 'ogg' };
  }
  if (
    buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    return { mimeType: 'audio/mpeg', ext: 'mp3' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'fLaC') {
    return { mimeType: 'audio/flac', ext: 'flac' };
  }
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { mimeType: 'audio/webm', ext: 'webm' };
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mimeType: 'audio/mp4', ext: 'm4a' };
  }
  return null;
}

function extFromMime(mimeType: string): string {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('svg')) return 'svg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('opus')) return 'opus';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('webm')) return 'webm';
  if (m.includes('aac')) return 'aac';
  if (m.includes('flac')) return 'flac';
  if (m.includes('amr')) return 'amr';
  if (m.includes('3gp')) return '3gp';
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('json')) return 'json';
  return 'bin';
}

function safeCacheKey(rawKey: string): string {
  return String(rawKey || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
}

function filterLegacyOrders(orders: CustomerOrder[]): CustomerOrder[] {
  return orders.filter(
    (o) =>
      o &&
      o.orderNumber &&
      o.orderNumber !== LEGACY_SAMPLE_ORDER_NUMBER &&
      !(o.customerName === 'حاج رضا کریمی' && o.phoneNumber === '09123456789')
  );
}

export class TelegramCloudDatabaseService {
  private deps: TelegramDbHostDeps;
  private snapshot: TelegramCloudDbSnapshot;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private activePushPromise: Promise<{ ok: boolean; error?: string; pinnedMessageId?: number | null }> | null = null;
  private pendingPushRequested = false;
  private isBootstrappedFromTelegram = false;
  private lastSyncError: string | null = null;
  private lastClientClockHint: { clientFileStamp?: string; clientDateTimeLabel?: string } = {};
  private sseClients = new Set<Response>();
  private sseHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private pinnedWatcherTimer: ReturnType<typeof setInterval> | null = null;
  private lastPinnedCheckAtMs = 0;
  private activePinnedCheckPromise: Promise<boolean> | null = null;
  private telegramWriteChain: Promise<unknown> = Promise.resolve();
  private telegramUploadChain: Promise<unknown> = Promise.resolve();
  private lastTelegramUploadAtMs = 0;
  private activeWriteLockCount = 0;
  private suppressPinnedSyncUntilMs = 0;
  private dirtyProductImageIds = new Set<string>();
  private dirtySettingsImageFields = new Set<string>();
  private pendingTelegramPublish = false;
  private pendingTelegramPublishDomains = new Set<string>();
  private lastSnapshotBytes = 0;
  private lastGzipBytes = 0;
  private ephemeralTelegramOtp: {
    codeHash: string;
    expiresAtMs: number;
    attempts: number;
    sentAtMs: number;
  } | null = null;

  constructor(deps: TelegramDbHostDeps) {
    this.deps = deps;
    this.snapshot = this.loadSnapshotFromDisk();
  }

  private markPendingPublish(domains: string[] = []): void {
    this.pendingTelegramPublish = true;
    for (const d of domains) {
      if (d) this.pendingTelegramPublishDomains.add(d);
    }
  }

  private markWriteActivity(cooldownMs = 12000): void {
    this.suppressPinnedSyncUntilMs = Math.max(this.suppressPinnedSyncUntilMs, Date.now() + cooldownMs);
  }

  private async enqueueTelegramUpload<T>(fn: () => Promise<T>, minGapMs = 350): Promise<T> {
    const run = async () => {
      const elapsed = Date.now() - this.lastTelegramUploadAtMs;
      if (elapsed < minGapMs) {
        await new Promise((r) => setTimeout(r, minGapMs - elapsed));
      }
      try {
        return await fn();
      } finally {
        this.lastTelegramUploadAtMs = Date.now();
      }
    };
    const next = this.telegramUploadChain.then(run, run);
    this.telegramUploadChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async withTelegramWriteLock<T>(fn: () => Promise<T>): Promise<T> {
    this.activeWriteLockCount += 1;
    this.markWriteActivity(15000);
    const run = async () => {
      try {
        return await fn();
      } finally {
        this.activeWriteLockCount = Math.max(0, this.activeWriteLockCount - 1);
        this.markWriteActivity(8000);
      }
    };
    const next = this.telegramWriteChain.then(run, run);
    this.telegramWriteChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private ensureSseHeartbeat(): void {
    if (this.sseHeartbeatTimer) return;
    this.sseHeartbeatTimer = setInterval(() => {
      if (this.sseClients.size === 0) {
        if (this.sseHeartbeatTimer) {
          clearInterval(this.sseHeartbeatTimer);
          this.sseHeartbeatTimer = null;
        }
        return;
      }
      for (const clientRes of Array.from(this.sseClients)) {
        try {
          clientRes.write(`: ping ${Date.now()}\n\n`);
        } catch {
          this.sseClients.delete(clientRes);
        }
      }
    }, 20000);
  }

  public broadcastSseUpdate(domains: string[]): void {
    if (this.sseClients.size === 0) return;
    const payload = JSON.stringify({
      type: 'db_update',
      dbVersionMs: this.snapshot.dbVersionMs,
      restoredAtMs: this.snapshot.lastRestoredAtMs || 0,
      domains,
      updatedAt: this.snapshot.updatedAt,
    });
    const frame = `event: db_update\ndata: ${payload}\n\n`;
    for (const clientRes of Array.from(this.sseClients)) {
      try {
        clientRes.write(frame);
      } catch {
        this.sseClients.delete(clientRes);
      }
    }
  }

  public closeSseClients(): void {
    if (this.sseHeartbeatTimer) {
      clearInterval(this.sseHeartbeatTimer);
      this.sseHeartbeatTimer = null;
    }
    if (this.pinnedWatcherTimer) {
      clearInterval(this.pinnedWatcherTimer);
      this.pinnedWatcherTimer = null;
    }
    for (const clientRes of Array.from(this.sseClients)) {
      try {
        clientRes.end();
      } catch {
        // ignore
      }
    }
    this.sseClients.clear();
  }

  private createEmptySnapshot(): TelegramCloudDbSnapshot {
    return {
      version: 1,
      dbVersionMs: 0,
      updatedAt: new Date(0).toISOString(),
      lastTelegramSyncAt: null,
      pinnedMessageId: null,
      pinnedFileId: null,
      pinnedBackups: [],
      settings: {},
      productOverrides: {},
      orders: [],
      deletedOrderNumbers: [],
      deletedUserIds: [],
      users: [],
      workshop: null,
      voiceClips: {},
      mediaBySha: {},
      mediaByFileId: {},
      goldenTips: mergeGoldenTipsZeroWipe({}),
      leads: [],
      stockNotifications: [],
      newsletterSubscribers: [],
      auditLogs: [],
      botReplyLogs: [],
      adminTwoFactor: {
        enabled: false,
        method: 'totp',
        updatedAt: new Date(0).toISOString(),
      },
    };
  }

  private loadSnapshotFromDisk(): TelegramCloudDbSnapshot {
    try {
      if (fs.existsSync(CLOUD_DB_FILE)) {
        const raw = fs.readFileSync(CLOUD_DB_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return this.normalizeSnapshot(parsed);
        }
      }
    } catch {
      // fall through to seed/empty
    }

    // Seed non-destructively from existing telegram-bot-state.json if present (no dbVersionMs bump unless it actually has real edits)
    const empty = this.createEmptySnapshot();
    try {
      const botStatePath = path.join(DATA_DIR, 'telegram-bot-state.json');
      if (fs.existsSync(botStatePath)) {
        const parsed = JSON.parse(fs.readFileSync(botStatePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          const orders = Array.isArray(parsed.orders) ? filterLegacyOrders(parsed.orders) : [];
          const hasMeaningfulSettings = parsed.settings && Object.keys(parsed.settings).length > 0;
          const hasOverrides = parsed.productOverrides && Object.keys(parsed.productOverrides).length > 0;
          if (hasMeaningfulSettings || hasOverrides || orders.length > 0) {
            empty.settings = parsed.settings || {};
            empty.productOverrides = parsed.productOverrides || {};
            empty.orders = orders;
            empty.updatedAt = parsed.updatedAt || new Date().toISOString();
            empty.dbVersionMs = Date.parse(empty.updatedAt) || Date.now();
          }
        }
      }
    } catch {
      // ignore seed failure
    }
    return empty;
  }

  private normalizeSnapshot(raw: any): TelegramCloudDbSnapshot {
    const base = this.createEmptySnapshot();
    return {
      ...base,
      version: 1,
      dbVersionMs: Number(raw?.dbVersionMs || 0),
      lastRestoredAtMs: Number(raw?.lastRestoredAtMs || 0) || undefined,
      updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
      lastTelegramSyncAt: typeof raw?.lastTelegramSyncAt === 'string' ? raw.lastTelegramSyncAt : null,
      pinnedMessageId: typeof raw?.pinnedMessageId === 'number' ? raw.pinnedMessageId : null,
      pinnedFileId: typeof raw?.pinnedFileId === 'string' ? raw.pinnedFileId : null,
      pinnedBackups: Array.isArray(raw?.pinnedBackups)
        ? raw.pinnedBackups.filter((x: any) => x && typeof x.fileId === 'string').slice(0, 15)
        : [],
      settings: sanitizeSettingsUrls(raw?.settings && typeof raw.settings === 'object' ? raw.settings : {}),
      productOverrides:
        raw?.productOverrides && typeof raw.productOverrides === 'object' && !Array.isArray(raw.productOverrides)
          ? raw.productOverrides
          : {},
      orders: Array.isArray(raw?.orders) ? filterLegacyOrders(raw.orders) : [],
      deletedOrderNumbers: Array.isArray(raw?.deletedOrderNumbers)
        ? raw.deletedOrderNumbers.filter((x: unknown): x is string => typeof x === 'string').slice(-300)
        : [],
      deletedUserIds: Array.isArray(raw?.deletedUserIds)
        ? raw.deletedUserIds.filter((x: unknown): x is string => typeof x === 'string').slice(-300)
        : [],
      users: Array.isArray(raw?.users) ? raw.users : [],
      workshop: raw?.workshop && typeof raw.workshop === 'object' ? raw.workshop : null,
      voiceClips: raw?.voiceClips && typeof raw.voiceClips === 'object' ? raw.voiceClips : {},
      mediaBySha: raw?.mediaBySha && typeof raw.mediaBySha === 'object' ? raw.mediaBySha : {},
      mediaByFileId: raw?.mediaByFileId && typeof raw.mediaByFileId === 'object' ? raw.mediaByFileId : {},
      goldenTips: mergeGoldenTipsZeroWipe({
        incomingTips: Array.isArray(raw?.goldenTips) ? raw.goldenTips : undefined,
        voiceRecords: raw?.voiceClips && typeof raw.voiceClips === 'object' ? raw.voiceClips : undefined,
      }),
      telegramPhones:
        raw?.telegramPhones && typeof raw.telegramPhones === 'object' ? raw.telegramPhones : undefined,
      leads: Array.isArray(raw?.leads) ? raw.leads.slice(0, 300) : [],
      stockNotifications: Array.isArray(raw?.stockNotifications) ? raw.stockNotifications.slice(0, 300) : [],
      newsletterSubscribers: Array.isArray(raw?.newsletterSubscribers)
        ? raw.newsletterSubscribers.slice(0, 500)
        : [],
      auditLogs: Array.isArray(raw?.auditLogs) ? raw.auditLogs.slice(0, 500) : [],
      botReplyLogs: Array.isArray(raw?.botReplyLogs) ? raw.botReplyLogs.slice(0, 300) : [],
      adminTwoFactor:
        raw?.adminTwoFactor && typeof raw.adminTwoFactor === 'object'
          ? {
              enabled: Boolean(raw.adminTwoFactor.enabled),
              method:
                raw.adminTwoFactor.method === 'telegram' || raw.adminTwoFactor.method === 'both'
                  ? raw.adminTwoFactor.method
                  : 'totp',
              totpSecret:
                typeof raw.adminTwoFactor.totpSecret === 'string' && raw.adminTwoFactor.totpSecret.trim()
                  ? raw.adminTwoFactor.totpSecret.trim()
                  : undefined,
              updatedAt:
                typeof raw.adminTwoFactor.updatedAt === 'string'
                  ? raw.adminTwoFactor.updatedAt
                  : new Date().toISOString(),
            }
          : base.adminTwoFactor,
    };
  }

  private saveSnapshotToDisk(): void {
    ensureDirs();
    try {
      fs.writeFileSync(CLOUD_DB_FILE, JSON.stringify(this.snapshot), 'utf8');
    } catch (err) {
      console.error('Failed writing telegram-cloud-db.json:', err);
    }
  }

  private bumpDbVersion(): number {
    const next = Math.max(Date.now(), this.snapshot.dbVersionMs + 1);
    this.snapshot.dbVersionMs = next;
    this.snapshot.updatedAt = new Date().toISOString();
    return next;
  }

  private resolveWorkshopVermiPricePerKg(): number {
    const rawPrice = Number(this.snapshot.workshop?.config?.sellingPricePerKg || 0);
    return Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 24000;
  }

  private notifyHostSnapshot(): void {
    if (this.deps.onSnapshotChanged) {
      this.deps.onSnapshotChanged({
        settings: this.snapshot.settings,
        productOverrides: this.snapshot.productOverrides,
        orders: this.snapshot.orders,
        vermiPricePerKg: this.resolveWorkshopVermiPricePerKg(),
      });
    }
  }

  private getTargetChatId(): string {
    const storageId = (this.deps.getStorageChatId() || '').trim();
    if (storageId) return storageId;
    return (this.deps.getAdminChatId() || '').trim();
  }

  private getCachePaths(cacheKey: string): { binPath: string; metaPath: string } {
    const safe = safeCacheKey(cacheKey);
    return {
      binPath: path.join(MEDIA_CACHE_DIR, `${safe}.bin`),
      metaPath: path.join(MEDIA_CACHE_DIR, `${safe}.meta.json`),
    };
  }

  private writeMediaCache(cacheKeys: string[], buffer: Buffer, mimeType: string, filename: string): void {
    ensureDirs();
    for (const key of cacheKeys) {
      if (!key) continue;
      try {
        const { binPath, metaPath } = this.getCachePaths(key);
        fs.writeFileSync(binPath, buffer);
        fs.writeFileSync(metaPath, JSON.stringify({ mimeType, filename }), 'utf8');
      } catch {
        // ignore disk cache write failure
      }
    }
  }

  private readMediaCache(cacheKey: string): { buffer: Buffer; mimeType: string; filename: string } | null {
    try {
      const { binPath, metaPath } = this.getCachePaths(cacheKey);
      if (!fs.existsSync(binPath)) return null;
      const buffer = fs.readFileSync(binPath);
      if (buffer.length === 0) return null;
      let mimeType = 'application/octet-stream';
      let filename = cacheKey;
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta?.mimeType) mimeType = String(meta.mimeType);
        if (meta?.filename) filename = String(meta.filename);
      }
      return { buffer, mimeType, filename };
    } catch {
      return null;
    }
  }

  private deleteMediaCacheKeys(keys: string[]): void {
    for (const key of keys) {
      if (!key) continue;
      try {
        const { binPath, metaPath } = this.getCachePaths(key);
        if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
        if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
      } catch {
        // ignore disk cache delete failure
      }
    }
  }

  private isMediaStillReferenced(sha256: string, telegramFileId?: string): boolean {
    if (sha256) {
      for (const rec of Object.values(this.snapshot.voiceClips || {})) {
        if (rec && rec.sha256 === sha256) return true;
      }
    }
    const cleanFid = String(telegramFileId || '').trim();
    if (!cleanFid) return false;
    const mediaPathNeedle = `/api/telegram/db/media/${cleanFid}`;
    const containsNeedle = (val: unknown): boolean => {
      if (!val) return false;
      if (typeof val === 'string') return val.includes(mediaPathNeedle) || val === cleanFid;
      if (Array.isArray(val)) return val.some(containsNeedle);
      if (typeof val === 'object') return Object.values(val as Record<string, unknown>).some(containsNeedle);
      return false;
    };
    return (
      containsNeedle(this.snapshot.settings) ||
      containsNeedle(this.snapshot.productOverrides) ||
      containsNeedle(this.snapshot.orders)
    );
  }

  private async tgApiJson<T = any>(
    method: string,
    body?: Record<string, unknown>,
    retries = 2
  ): Promise<{ ok: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } }> {
    const token = (this.deps.getBotToken() || '').trim();
    if (!token) {
      return { ok: false, description: 'توکن ربات تلگرام تنظیم نشده است.' };
    }

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const resp = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
          method: body ? 'POST' : 'GET',
          headers: body ? { 'Content-Type': 'application/json' } : undefined,
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(45000),
        });
        const json = (await resp.json().catch(() => null)) as any;
        if (json && !json.ok && json.error_code === 429 && attempt < retries) {
          const waitSec = Number(json.parameters?.retry_after || 2);
          await new Promise((r) => setTimeout(r, Math.min(waitSec, 15) * 1000 + 300));
          continue;
        }
        return json || { ok: false, description: `HTTP ${resp.status}` };
      } catch (err: any) {
        if (attempt >= retries) {
          return { ok: false, description: err?.message || 'خطا در ارتباط با سرور تلگرام' };
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    }
    return { ok: false, description: 'خطای ناشناخته تلگرام' };
  }

  private async tgUploadDocument(params: {
    chatId: string;
    buffer: Buffer;
    filename: string;
    mimeType: string;
    caption?: string;
    retries?: number;
  }): Promise<{ ok: boolean; fileId?: string; messageId?: number; description?: string; retryAfterSec?: number }> {
    const token = (this.deps.getBotToken() || '').trim();
    if (!token) {
      return { ok: false, description: 'توکن ربات تلگرام تنظیم نشده است.' };
    }
    if (params.buffer.length > 49 * 1024 * 1024) {
      return { ok: false, description: 'حجم فایل صوتی از سقف مجاز ۵۰ مگابایت ربات تلگرام بیشتر است.' };
    }
    const maxRetries = params.retries ?? 4;
    const safeCaption = params.caption ? sanitizeTelegramCaption(params.caption, 900) : '';

    return this.enqueueTelegramUpload(async () => {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const form = new FormData();
          form.append('chat_id', params.chatId);
          form.append('disable_notification', 'true');
          if (safeCaption) {
            form.append('caption', safeCaption);
          }
          const blob = new Blob([new Uint8Array(params.buffer)], {
            type: params.mimeType || 'application/octet-stream',
          });
          form.append('document', blob, params.filename);

          const resp = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(65000),
          });
          const json = (await resp.json().catch(() => null)) as any;

          if ((json?.error_code === 429 || resp.status === 429)) {
            const waitSec = Math.max(1, Number(json?.parameters?.retry_after || 4));
            if (attempt < maxRetries) {
              await new Promise((r) => setTimeout(r, Math.min(waitSec, 65) * 1000 + 400));
              continue;
            }
            return {
              ok: false,
              retryAfterSec: waitSec,
              description: `محدودیت نرخ ارسال تلگرام (لطفاً ${waitSec} ثانیه بعد دوباره تلاش کنید)`,
            };
          }

          const isTransientHttp = resp.status === 500 || resp.status === 502 || resp.status === 503 || resp.status === 504;
          if ((!json || isTransientHttp) && attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 1100 * (attempt + 1)));
            continue;
          }

          if (!json?.ok || !json?.result) {
            return {
              ok: false,
              description: json?.description || `آپلود فایل در تلگرام ناموفق بود (HTTP ${resp.status})`,
            };
          }

          const msg = json.result;
          const fileId: string | undefined =
            msg.document?.file_id ||
            msg.audio?.file_id ||
            msg.voice?.file_id ||
            (Array.isArray(msg.photo) && msg.photo.length > 0 ? msg.photo[msg.photo.length - 1]?.file_id : undefined);

          if (!fileId) {
            return { ok: false, description: 'شناسه فایل (file_id) از تلگرام دریافت نشد.' };
          }

          return {
            ok: true,
            fileId,
            messageId: typeof msg.message_id === 'number' ? msg.message_id : undefined,
          };
        } catch (err: any) {
          if (attempt >= maxRetries) {
            return { ok: false, description: err?.message || 'خطا در ارسال فایل به تلگرام' };
          }
          await new Promise((r) => setTimeout(r, 1100 * (attempt + 1)));
        }
      }
      return { ok: false, description: 'آپلود به تلگرام ناموفق بود.' };
    });
  }

  public async getMediaBufferByFileId(fileId: string): Promise<{ buffer: Buffer; mimeType: string; filename: string } | null> {
    if (!fileId) return null;
    return this.downloadTelegramFile(fileId);
  }

  private resolveMissingMediaFallback(
    fileId: string
  ): { buffer: Buffer; mimeType: string; filename: string } | null {
    const cleanFid = String(fileId || '').trim();
    if (!cleanFid || cleanFid.startsWith('sha:')) return null;

    const meta = this.snapshot.mediaByFileId?.[cleanFid];
    const fnameLower = String(meta?.filename || '').toLowerCase();
    const mimeLower = String(meta?.mimeType || '').toLowerCase();

    // Never return an image fallback for missing audio/voice assets
    if (
      mimeLower.startsWith('audio/') ||
      /\.(mp3|wav|ogg|m4a|webm)$/i.test(fnameLower) ||
      fnameLower.startsWith('tip_') ||
      fnameLower.startsWith('weather_')
    ) {
      return null;
    }

    const publicDir = path.resolve(process.cwd(), 'public');
    const needle = `/api/telegram/db/media/${cleanFid}`;
    const settings = (this.snapshot.settings || {}) as Record<string, any>;

    const isSettingsBrandingImage =
      fnameLower.startsWith('setting_applogo') ||
      fnameLower.startsWith('setting_pwaappicon') ||
      fnameLower.startsWith('setting_trustbadge') ||
      fnameLower.startsWith('setting_invoiceseal') ||
      String(settings.appLogoDataUrl || '').includes(needle) ||
      String(settings.pwaAppIconDataUrl || '').includes(needle) ||
      String(settings.trustBadgeImageDataUrl || '').includes(needle) ||
      String(settings.invoiceSealImageDataUrl || '').includes(needle);

    if (isSettingsBrandingImage) {
      for (const candidateName of ['pwa-512x512.png', 'pwa-192x192.png']) {
        const p = path.join(publicDir, candidateName);
        try {
          if (fs.existsSync(p)) {
            const buffer = fs.readFileSync(p);
            if (buffer.length > 0) {
              return { buffer, mimeType: 'image/png', filename: candidateName };
            }
          }
        } catch {
          // try next
        }
      }
      return null;
    }

    let matchedProdId = '';
    if (fnameLower.startsWith('prod_')) {
      matchedProdId = fnameLower;
    } else {
      for (const [pid, ov] of Object.entries(this.snapshot.productOverrides || {})) {
        if (!ov || typeof ov !== 'object') continue;
        const imgUrl = String((ov as any).imageUrl || '');
        const galleryHit = Array.isArray((ov as any).galleryImages)
          ? (ov as any).galleryImages.some((g: any) => String(g?.src || '').includes(needle))
          : false;
        if (imgUrl.includes(needle) || galleryHit) {
          matchedProdId = pid.toLowerCase();
          break;
        }
      }
    }

    if (matchedProdId) {
      let prodRel = 'img/products/vermicompost-grade-a.webp';
      if (matchedProdId.includes('traditional-compost') || matchedProdId.includes('thermo')) {
        prodRel = 'img/products/thermo-compost.webp';
      } else if (matchedProdId.includes('worm-tea') || matchedProdId.includes('vermi-tea') || matchedProdId.includes('liquid')) {
        prodRel = 'img/products/vermi-tea-liquid.webp';
      } else if (matchedProdId.includes('coffee') || matchedProdId.includes('substrate')) {
        prodRel = 'img/products/coffee-zeolite-substrate.webp';
      } else if (matchedProdId.includes('zeolite')) {
        prodRel = 'img/products/agricultural-zeolite.webp';
      } else if (matchedProdId.includes('earthworm') || matchedProdId.includes('starter')) {
        prodRel = 'img/products/live-worm-starter.webp';
      }
      const p = path.resolve(publicDir, prodRel);
      try {
        if (p.startsWith(publicDir + path.sep) && fs.existsSync(p)) {
          const buffer = fs.readFileSync(p);
          if (buffer.length > 0) {
            return { buffer, mimeType: 'image/webp', filename: path.basename(p) };
          }
        }
      } catch {
        // ignore fs error
      }
    }

    return null;
  }

  private async downloadTelegramFile(fileId: string): Promise<{ buffer: Buffer; mimeType: string; filename: string } | null> {
    if (fileId.startsWith('sha:')) {
      const shaHex = fileId.slice(4).trim();
      if (!/^[a-f0-9]{64}$/i.test(shaHex)) {
        return null;
      }
      return this.readMediaCache(shaHex);
    }
    const cached = this.readMediaCache(fileId);
    if (cached) {
      return cached;
    }

    const token = (this.deps.getBotToken() || '').trim();
    if (!token || !fileId) return null;

    const infoRes = await this.tgApiJson<{ file_id: string; file_path?: string }>('getFile', {
      file_id: fileId,
    });
    const filePath = infoRes.result?.file_path;
    if (!infoRes.ok || !filePath) {
      return null;
    }

    const fileUrl = `https://api.telegram.org/file/bot${token}/${filePath}`;
    const fileResp = await fetch(fileUrl, { signal: AbortSignal.timeout(45000) });
    if (!fileResp.ok) {
      return null;
    }
    const arrBuf = await fileResp.arrayBuffer();
    const buffer = Buffer.from(arrBuf);
    if (buffer.length === 0) return null;

    const knownMeta = this.snapshot.mediaByFileId[fileId];
    const ext = path.extname(filePath).toLowerCase();
    const guessedMime =
      knownMeta?.mimeType ||
      (ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
        ? 'image/webp'
        : ext === '.wav'
        ? 'audio/wav'
        : ext === '.ogg'
        ? 'audio/ogg'
        : ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.json'
        ? 'application/json'
        : 'application/octet-stream');
    const filename = knownMeta?.filename || path.basename(filePath) || `${fileId}.bin`;

    this.writeMediaCache([fileId, knownMeta?.sha256 || ''], buffer, guessedMime, filename);
    return { buffer, mimeType: guessedMime, filename };
  }

  private async ensureBinaryStoredOnTelegram(params: {
    buffer: Buffer;
    mimeType: string;
    filename: string;
    caption: string;
    retries?: number;
  }): Promise<{ record?: TelegramMediaAssetRecord; uploadedNew?: boolean; error?: string; retryAfterSec?: number }> {
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const existing = this.snapshot.mediaBySha[sha256];
    if (existing && existing.telegramFileId) {
      this.writeMediaCache([sha256, existing.telegramFileId], params.buffer, existing.mimeType, existing.filename);
      return { record: existing, uploadedNew: false };
    }

    const targetChatId = this.getTargetChatId();
    const token = (this.deps.getBotToken() || '').trim();
    if (!token || !targetChatId) {
      return {
        error: !token
          ? 'توکن ربات تلگرام تنظیم نشده است.'
          : 'شناسه عددی چت تلگرام مدیر یا کانال پشتیبان (Admin/Storage Chat ID) تنظیم نشده است.',
      };
    }

    const uploaded = await this.tgUploadDocument({
      chatId: targetChatId,
      buffer: params.buffer,
      filename: params.filename,
      mimeType: params.mimeType,
      caption: params.caption,
      retries: params.retries ?? 4,
    });
    if (!uploaded.ok || !uploaded.fileId) {
      return {
        error: uploaded.description || 'آپلود فایل در تلگرام با خطا مواجه شد.',
        retryAfterSec: uploaded.retryAfterSec,
      };
    }

    const record: TelegramMediaAssetRecord = {
      sha256,
      telegramFileId: uploaded.fileId,
      telegramMessageId: uploaded.messageId,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      filename: params.filename,
      updatedAt: new Date().toISOString(),
    };
    this.snapshot.mediaBySha[sha256] = record;
    this.snapshot.mediaByFileId[uploaded.fileId] = record;
    this.writeMediaCache([sha256, uploaded.fileId], params.buffer, params.mimeType, params.filename);
    return { record, uploadedNew: true };
  }

  private async offloadEmbeddedDataUrl(
    val: unknown,
    nameHint: string,
    caption: string,
    allowTelegramUpload = true
  ): Promise<{ value: string | undefined; uploadedNew: boolean; uploadFailed?: boolean }> {
    if (typeof val !== 'string') return { value: val as undefined, uploadedNew: false };
    const trimmed = val.trim();
    const isImageDataUrl = /^data:image\//i.test(trimmed);
    if (!trimmed.startsWith('data:') || (isImageDataUrl ? trimmed.length < 256 : trimmed.length < 6000)) {
      return { value: trimmed, uploadedNew: false };
    }
    const parsed = parseDataUrl(trimmed);
    if (!parsed) return { value: trimmed, uploadedNew: false };

    // Always deduplicate locally against existing mediaBySha with zero Telegram upload
    const sha256 = crypto.createHash('sha256').update(parsed.buffer).digest('hex');
    const existing = this.snapshot.mediaBySha[sha256];
    if (existing && existing.telegramFileId) {
      this.writeMediaCache([sha256, existing.telegramFileId], parsed.buffer, existing.mimeType, existing.filename);
      return {
        value: `/api/telegram/db/media/${existing.telegramFileId}`,
        uploadedNew: false,
      };
    }

    // If this image did NOT change compared to the latest DB, NEVER upload it again alongside JSON
    if (!allowTelegramUpload) {
      return { value: trimmed, uploadedNew: false };
    }

    const ext = extFromMime(parsed.mimeType);
    const filename = `${nameHint.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}.${ext}`;
    const stored = await this.ensureBinaryStoredOnTelegram({
      buffer: parsed.buffer,
      mimeType: parsed.mimeType,
      filename,
      caption,
    });
    if (stored.record?.telegramFileId) {
      return {
        value: `/api/telegram/db/media/${stored.record.telegramFileId}`,
        uploadedNew: Boolean(stored.uploadedNew),
      };
    }
    return { value: trimmed, uploadedNew: false, uploadFailed: true };
  }

  private async offloadAllLargeMediaInSettingsAndProducts(
    settings: Partial<WorkshopStoreSettings> & Record<string, any>,
    productOverrides: Record<string, Partial<StoreProduct>>,
    orders?: CustomerOrder[],
    options?: {
      changedSettingsFields?: Set<string>;
      changedProductIds?: Set<string>;
    }
  ): Promise<{
    cleanedSettings: Partial<WorkshopStoreSettings> & Record<string, any>;
    cleanedOverrides: Record<string, Partial<StoreProduct>>;
    cleanedOrders?: CustomerOrder[];
    uploadedCount: number;
    convertedCount: number;
  }> {
    let uploadedCount = 0;
    let convertedCount = 0;
    const cleanedSettings: Record<string, any> = { ...(settings || {}) };
    const imageFields = [
      'appLogoDataUrl',
      'pwaAppIconDataUrl',
      'invoiceSealImageDataUrl',
      'trustBadgeImageDataUrl',
    ];
    for (const field of imageFields) {
      const val = cleanedSettings[field];
      if (typeof val === 'string' && val.startsWith('data:') && val.length >= 256) {
        const allowUpload = options?.changedSettingsFields ? options.changedSettingsFields.has(field) : false;
        const res = await this.offloadEmbeddedDataUrl(
          val,
          `setting_${field}`,
          `🖼️ تصویر تنظیمات: ${field}`,
          allowUpload
        );
        if (res.uploadedNew) uploadedCount += 1;
        if (res.value && res.value !== val) {
          convertedCount += 1;
          this.dirtySettingsImageFields.delete(field);
        } else if (allowUpload && !res.uploadFailed) {
          this.dirtySettingsImageFields.delete(field);
        }
        cleanedSettings[field] = res.value;
      } else {
        this.dirtySettingsImageFields.delete(field);
      }
    }

    if (Array.isArray(cleanedSettings.customerReviews)) {
      const prevReviews: CustomerReviewItem[] = Array.isArray(this.snapshot.settings?.customerReviews)
        ? this.snapshot.settings.customerReviews
        : [];
      const nextReviews: CustomerReviewItem[] = [];
      for (const rev of cleanedSettings.customerReviews) {
        if (!rev || typeof rev !== 'object') continue;
        const pUrl = typeof rev.photoDataUrl === 'string' ? rev.photoDataUrl.trim() : '';
        if (pUrl && pUrl.startsWith('data:') && pUrl.length >= 256) {
          const prevMatch = prevReviews.find((pr) => pr?.id === rev.id);
          const allowUpload = !prevMatch || String(prevMatch.photoDataUrl || '') !== pUrl;
          const res = await this.offloadEmbeddedDataUrl(
            pUrl,
            `review_${rev.id || Date.now()}`,
            `📸 عکس ارسالی مشتری: ${rev.customerName || 'همراه'}`,
            allowUpload
          );
          if (res.uploadedNew) uploadedCount += 1;
          if (res.value && res.value !== pUrl) convertedCount += 1;
          nextReviews.push({ ...rev, photoDataUrl: res.value });
        } else {
          nextReviews.push(rev);
        }
      }
      cleanedSettings.customerReviews = nextReviews;
    }

    const cleanedOverrides: Record<string, Partial<StoreProduct>> = {};
    for (const [pid, ov] of Object.entries(productOverrides || {})) {
      if (!ov || typeof ov !== 'object') continue;
      const nextOv = { ...ov };
      if (typeof nextOv.imageUrl === 'string' && nextOv.imageUrl.startsWith('data:') && nextOv.imageUrl.length >= 256) {
        const allowUpload = options?.changedProductIds ? options.changedProductIds.has(pid) : false;
        const res = await this.offloadEmbeddedDataUrl(
          nextOv.imageUrl,
          `prod_${pid}`,
          `🖼️ تصویر محصول: ${nextOv.name || pid}`,
          allowUpload
        );
        if (res.uploadedNew) uploadedCount += 1;
        if (res.value && res.value !== nextOv.imageUrl) {
          convertedCount += 1;
          this.dirtyProductImageIds.delete(pid);
        } else if (allowUpload && !res.uploadFailed) {
          this.dirtyProductImageIds.delete(pid);
        }
        nextOv.imageUrl = res.value;
      } else {
        this.dirtyProductImageIds.delete(pid);
      }
      if (Array.isArray(nextOv.galleryImages)) {
        const allowUpload = options?.changedProductIds ? options.changedProductIds.has(pid) : false;
        const cleanedGallery: { src: string; alt: string; caption?: string }[] = [];
        for (let gi = 0; gi < nextOv.galleryImages.length; gi++) {
          const gItem = nextOv.galleryImages[gi];
          if (!gItem || typeof gItem.src !== 'string') continue;
          const srcTrimmed = gItem.src.trim();
          if (srcTrimmed.startsWith('data:') && srcTrimmed.length >= 256) {
            const gRes = await this.offloadEmbeddedDataUrl(
              srcTrimmed,
              `prod_${pid}_gal_${gi}`,
              `🖼️ تصویر گالری محصول: ${nextOv.name || pid}`,
              allowUpload
            );
            if (gRes.uploadedNew) uploadedCount += 1;
            if (gRes.value && gRes.value !== srcTrimmed) convertedCount += 1;
            cleanedGallery.push({ ...gItem, src: gRes.value || srcTrimmed });
          } else {
            cleanedGallery.push(gItem);
          }
        }
        nextOv.galleryImages = cleanedGallery;
      }
      cleanedOverrides[pid] = nextOv;
    }

    let cleanedOrders: CustomerOrder[] | undefined;
    if (Array.isArray(orders)) {
      cleanedOrders = [];
      for (const ord of orders) {
        if (!ord || typeof ord !== 'object') continue;
        const recUrl = (ord as any).receiptImageDataUrl;
        if (typeof recUrl === 'string' && recUrl.startsWith('data:') && recUrl.length >= 256) {
          const prevOrd = (this.snapshot.orders || []).find((o) => o.orderNumber === ord.orderNumber);
          const allowUpload = !prevOrd || String((prevOrd as any).receiptImageDataUrl || '') !== recUrl;
          const res = await this.offloadEmbeddedDataUrl(
            recUrl,
            `receipt_${ord.orderNumber || Date.now()}`,
            `🧾 تصویر رسید سفارش ${ord.orderNumber || ''}`,
            allowUpload
          );
          if (res.uploadedNew) uploadedCount += 1;
          if (res.value && res.value !== recUrl) convertedCount += 1;
          cleanedOrders.push({ ...(ord as any), receiptImageDataUrl: res.value });
        } else {
          cleanedOrders.push(ord);
        }
      }
    }

    return { cleanedSettings, cleanedOverrides, cleanedOrders, uploadedCount, convertedCount };
  }

  public getStatus(): TelegramCloudDbStatus {
    const token = (this.deps.getBotToken() || '').trim();
    const adminChatId = (this.deps.getAdminChatId() || '').trim();
    const storageChatId = (this.deps.getStorageChatId() || '').trim();
    const targetChatId = this.getTargetChatId();

    return {
      hasBotConnection: Boolean(token),
      hasTargetChat: Boolean(token && targetChatId),
      targetChatId,
      storageChatId,
      adminChatId,
      hasData: this.snapshot.dbVersionMs > 0,
      dbVersionMs: this.snapshot.dbVersionMs,
      updatedAt: this.snapshot.updatedAt,
      lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
      pinnedMessageId: this.snapshot.pinnedMessageId,
      pinnedFileId: this.snapshot.pinnedFileId,
      isBootstrappedFromTelegram: this.isBootstrappedFromTelegram,
      isSyncingToTelegram: Boolean(this.activePushPromise),
      pendingPublish: this.pendingTelegramPublish,
      pendingDomains: Array.from(this.pendingTelegramPublishDomains),
      ephemeralStorageWarning: true,
      gzipEnabled: true,
      lastSnapshotBytes: this.lastSnapshotBytes,
      lastGzipBytes: this.lastGzipBytes,
      lastSyncError: this.lastSyncError,
      counts: {
        productOverrides: Object.keys(this.snapshot.productOverrides || {}).length,
        orders: (this.snapshot.orders || []).length,
        users: (this.snapshot.users || []).length,
        voiceClips: Object.keys(this.snapshot.voiceClips || {}).length,
        mediaFiles: Object.keys(this.snapshot.mediaBySha || {}).length,
        leads: (this.snapshot.leads || []).length,
        stockNotifications: (this.snapshot.stockNotifications || []).length,
        newsletterSubscribers: (this.snapshot.newsletterSubscribers || []).length,
        auditLogs: (this.snapshot.auditLogs || []).length,
      },
    };
  }

  public async bootstrapFromTelegramPinnedMessage(
    explicitFileId?: string,
    forceRestore = false
  ): Promise<{ ok: boolean; restored: boolean; message: string; status: TelegramCloudDbStatus }> {
    const token = (this.deps.getBotToken() || '').trim();
    const targetChatId = this.getTargetChatId();
    if (!token || !targetChatId) {
      return {
        ok: false,
        restored: false,
        message: 'ربات تلگرام یا شناسه تلگرام مدیر (Admin Chat ID) تنظیم نشده است.',
        status: this.getStatus(),
      };
    }

    try {
      let fileIdToDownload = explicitFileId?.trim() || '';
      let pinnedMessageId: number | null = this.snapshot.pinnedMessageId;

      if (!fileIdToDownload) {
        const chatRes = await this.tgApiJson<any>('getChat', { chat_id: targetChatId });
        if (!chatRes.ok || !chatRes.result) {
          return {
            ok: false,
            restored: false,
            message: chatRes.description || 'خواندن پیام پین‌شده از تلگرام ناموفق بود.',
            status: this.getStatus(),
          };
        }
        const pinned = chatRes.result.pinned_message;
        const doc = pinned?.document;
        if (!doc?.file_id) {
          return {
            ok: true,
            restored: false,
            message: 'هنوز نسخه پین‌شده پایگاه داده در چت تلگرام مدیر ثبت نشده است.',
            status: this.getStatus(),
          };
        }
        const fname = String(doc.file_name || '');
        if (!isTelegramDbBackupFilename(fname)) {
          return {
            ok: true,
            restored: false,
            message: 'آخرین پیام پین‌شده مربوط به فایل پایگاه داده فروشگاه نیست.',
            status: this.getStatus(),
          };
        }
        fileIdToDownload = doc.file_id;
        pinnedMessageId = typeof pinned.message_id === 'number' ? pinned.message_id : pinnedMessageId;
      }

      const downloaded = await this.downloadTelegramFile(fileIdToDownload);
      if (!downloaded) {
        return {
          ok: false,
          restored: false,
          message: 'دانلود فایل پایگاه داده از سرور تلگرام انجام نشد.',
          status: this.getStatus(),
        };
      }

      const parsed = JSON.parse(decodePossibleGzipJsonBuffer(downloaded.buffer));
      if (!parsed || typeof parsed !== 'object' || Number(parsed.version) !== 1) {
        return {
          ok: false,
          restored: false,
          message: 'ساختار فایل بازیابی‌شده از تلگرام معتبر نیست.',
          status: this.getStatus(),
        };
      }

      const remoteVersionMs = Number(parsed.dbVersionMs || 0);
      if (!forceRestore && this.snapshot.dbVersionMs > 0 && remoteVersionMs <= this.snapshot.dbVersionMs) {
        this.isBootstrappedFromTelegram = true;
        return {
          ok: true,
          restored: false,
          message: 'نسخه محلی سرور به‌روزتر یا هم‌تراز با پیام پین‌شده تلگرام است.',
          status: this.getStatus(),
        };
      }

      const prevVersionMs = Number(this.snapshot.dbVersionMs || 0);
      const prevAdminUser = this.snapshot.settings?.adminUsername;
      const prevAdminHash = this.snapshot.settings?.adminPasswordHash;
      const prevPinnedHistory = Array.isArray(this.snapshot.pinnedBackups) ? this.snapshot.pinnedBackups : [];
      const prevVoiceClips = this.snapshot.voiceClips || {};
      const prevGoldenTips = Array.isArray(this.snapshot.goldenTips) ? this.snapshot.goldenTips : [];
      const prevMediaBySha = this.snapshot.mediaBySha || {};
      const prevMediaByFileId = this.snapshot.mediaByFileId || {};

      const restoredSnap = this.normalizeSnapshot(parsed);
      restoredSnap.pinnedMessageId = pinnedMessageId ?? restoredSnap.pinnedMessageId;
      restoredSnap.pinnedFileId = fileIdToDownload;

      // Preserve existing voice clips/media index if the restored older backup had 0 voice clips while server already has valid voice clips
      if (Object.keys(restoredSnap.voiceClips || {}).length === 0 && Object.keys(prevVoiceClips).length > 0) {
        restoredSnap.voiceClips = prevVoiceClips;
      }
      restoredSnap.goldenTips = mergeGoldenTipsZeroWipe({
        existingTips: prevGoldenTips,
        incomingTips: restoredSnap.goldenTips,
        voiceRecords: restoredSnap.voiceClips,
      });
      restoredSnap.mediaBySha = { ...prevMediaBySha, ...(restoredSnap.mediaBySha || {}) };
      restoredSnap.mediaByFileId = { ...prevMediaByFileId, ...(restoredSnap.mediaByFileId || {}) };

      // Preserve current server admin hash if the older backup lacked one
      if (!restoredSnap.settings.adminPasswordHash && prevAdminHash) {
        restoredSnap.settings.adminPasswordHash = prevAdminHash;
        if (!restoredSnap.settings.adminUsername && prevAdminUser) {
          restoredSnap.settings.adminUsername = prevAdminUser;
        }
      }

      if (prevPinnedHistory.length > 0) {
        const mergedHist = new Map<string, PinnedBackupEntry>();
        for (const entry of [...(restoredSnap.pinnedBackups || []), ...prevPinnedHistory]) {
          if (entry?.fileId && !mergedHist.has(entry.fileId)) {
            mergedHist.set(entry.fileId, entry);
          }
        }
        restoredSnap.pinnedBackups = Array.from(mergedHist.values()).slice(0, 15);
      }

      if (forceRestore) {
        const authoritativeTs = Math.max(Date.now(), prevVersionMs + 1000, restoredSnap.dbVersionMs + 1000);
        const nowIso = new Date().toISOString();
        restoredSnap.dbVersionMs = authoritativeTs;
        restoredSnap.lastRestoredAtMs = authoritativeTs;
        restoredSnap.updatedAt = nowIso;
        restoredSnap.settings = {
          ...restoredSnap.settings,
          updatedAtMs: authoritativeTs,
          updatedAt: nowIso,
        };
      }

      this.snapshot = restoredSnap;

      if (restoredSnap.telegramPhones) {
        this.deps.mergeUserPhones(restoredSnap.telegramPhones);
      }

      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(forceRestore ? ['all', 'restored'] : ['all']);
      this.isBootstrappedFromTelegram = true;
      this.lastSyncError = null;
      this.markWriteActivity(10000);

      if (forceRestore) {
        // Persist & pin the restored authoritative snapshot back into Telegram DB + trigger GitHub live-db sync
        await this.pushMasterSnapshotToTelegram(true).catch(() => null);
      }

      const restoredVoicesCount = Object.keys(this.snapshot.voiceClips || {}).length;
      return {
        ok: true,
        restored: true,
        message: forceRestore
          ? `کل پایگاه داده (${restoredVoicesCount.toLocaleString('fa-IR')} فایل صوتی) بازیابی و به‌صورت ریل‌تایم در برنامه و دیتابیس تلگرام ثبت شد ✓`
          : 'کل پایگاه داده با موفقیت از پیام پین‌شده تلگرام بازیابی شد ✓',
        status: this.getStatus(),
      };
    } catch (err: any) {
      const msg = err?.message || 'خطا در بازیابی پایگاه داده از تلگرام';
      this.lastSyncError = msg;
      return {
        ok: false,
        restored: false,
        message: msg,
        status: this.getStatus(),
      };
    }
  }

  /**
   * Lightweight cross-instance check (e.g. Shared App URL vs Dev URL):
   * Checks Telegram's pinned_message file_id (1 small getChat call, throttled)
   * and ONLY downloads/restores if Telegram has a newer pinned snapshot than local memory.
   */
  public async syncLatestFromTelegramPinnedIfStale(minIntervalMs = 10000): Promise<boolean> {
    const token = (this.deps.getBotToken() || '').trim();
    const targetChatId = this.getTargetChatId();
    if (!token || !targetChatId) return false;

    // Never pull over a local write currently uploading/pushing to Telegram or within cooldown
    if (
      this.activePushPromise ||
      this.pushTimer ||
      this.activeWriteLockCount > 0 ||
      Date.now() < this.suppressPinnedSyncUntilMs
    ) {
      return false;
    }

    const now = Date.now();
    if (this.lastPinnedCheckAtMs > 0 && now - this.lastPinnedCheckAtMs < minIntervalMs) {
      return false;
    }

    if (this.activePinnedCheckPromise) {
      return this.activePinnedCheckPromise;
    }

    this.lastPinnedCheckAtMs = now;
    this.activePinnedCheckPromise = (async () => {
      try {
        const chatRes = await this.tgApiJson<any>('getChat', { chat_id: targetChatId }, 0);
        if (!chatRes.ok || !chatRes.result) return false;

        const pinned = chatRes.result.pinned_message;
        const doc = pinned?.document;
        const fname = String(doc?.file_name || '');
        const remoteFileId = String(doc?.file_id || '').trim();
        if (!remoteFileId || !isTelegramDbBackupFilename(fname)) {
          return false;
        }
        if (this.snapshot.pinnedFileId && remoteFileId === this.snapshot.pinnedFileId) {
          this.isBootstrappedFromTelegram = true;
          return false;
        }
        const res = await this.bootstrapFromTelegramPinnedMessage(remoteFileId, false);
        return Boolean(res.restored);
      } catch {
        return false;
      } finally {
        this.activePinnedCheckPromise = null;
      }
    })();

    return this.activePinnedCheckPromise;
  }

  public startPinnedWatcher(): void {
    if (this.pinnedWatcherTimer) return;
    this.pinnedWatcherTimer = setInterval(() => {
      void this.syncLatestFromTelegramPinnedIfStale(18000);
    }, 20000);
    if (typeof this.pinnedWatcherTimer.unref === 'function') {
      this.pinnedWatcherTimer.unref();
    }
  }

  public scheduleTelegramMasterPush(delayMs = 1500): void {
    const token = (this.deps.getBotToken() || '').trim();
    const targetChatId = this.getTargetChatId();
    if (!token || !targetChatId) return;

    if (this.pushTimer) {
      clearTimeout(this.pushTimer);
    }
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      void this.pushMasterSnapshotToTelegram(false);
    }, delayMs);
  }

  public async pushMasterSnapshotToTelegram(
    forceImmediate = false,
    clientClockHint?: { clientFileStamp?: string; clientDateTimeLabel?: string }
  ): Promise<{
    ok: boolean;
    error?: string;
    pinnedMessageId?: number | null;
    filename?: string;
    uploadedMediaCount?: number;
    jsonOnlyBackup?: boolean;
  }> {
    if (clientClockHint?.clientFileStamp || clientClockHint?.clientDateTimeLabel) {
      this.lastClientClockHint = clientClockHint;
    }
    const token = (this.deps.getBotToken() || '').trim();
    const targetChatId = this.getTargetChatId();
    if (!token || !targetChatId) {
      return { ok: false, error: 'توکن ربات یا شناسه چت تلگرام مدیر تنظیم نشده است.' };
    }

    if (this.pushTimer && forceImmediate) {
      clearTimeout(this.pushTimer);
      this.pushTimer = null;
    }

    if (this.activePushPromise) {
      this.pendingPushRequested = true;
      return this.activePushPromise;
    }

    this.activePushPromise = this.withTelegramWriteLock(async () => {
      try {
        // Only upload product/settings images that actually changed since the last DB and haven't uploaded yet.
        // Unchanged product images from the latest DB are NEVER uploaded in realtime alongside the JSON file.
        const { cleanedSettings, cleanedOverrides, uploadedCount, convertedCount } =
          await this.offloadAllLargeMediaInSettingsAndProducts(
            this.snapshot.settings,
            this.snapshot.productOverrides,
            undefined,
            {
              changedSettingsFields: new Set(this.dirtySettingsImageFields),
              changedProductIds: new Set(this.dirtyProductImageIds),
            }
          );
        this.snapshot.settings = cleanedSettings;
        this.snapshot.productOverrides = cleanedOverrides;
        this.snapshot.telegramPhones = this.deps.getUserPhones();

        // Retry uploading any Voice Studio clips that failed initial Telegram sync and exist in disk cache (capped per cycle to prevent HTTP/timeout saturation)
        let pendingVoiceUploadedCount = 0;
        for (const [clipId, vRec] of Object.entries(this.snapshot.voiceClips || {})) {
          if (pendingVoiceUploadedCount >= 20) break;
          if (!vRec || vRec.telegramFileId || !vRec.sha256) continue;
          const cachedAudio = this.readMediaCache(vRec.sha256) || this.readMediaCache(`local_voice_${vRec.sha256}`);
          if (!cachedAudio || cachedAudio.buffer.length === 0) continue;
          const kindFa = vRec.kind === 'product' ? 'محصول' : vRec.kind === 'tip' ? 'نکته طلایی' : 'هواشناسی';
          const detected = detectAudioFormatFromBuffer(cachedAudio.buffer);
          const mimeType =
            (vRec.mimeType && vRec.mimeType !== 'application/octet-stream' ? vRec.mimeType : '') ||
            detected?.mimeType ||
            cachedAudio.mimeType ||
            'audio/mpeg';
          const ext = extFromMime(mimeType) !== 'bin' ? extFromMime(mimeType) : detected?.ext || 'mp3';
          const upRes = await this.ensureBinaryStoredOnTelegram({
            buffer: cachedAudio.buffer,
            mimeType,
            filename: `${clipId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.${ext}`,
            caption: `🎙️ آرشیو صوتی ${kindFa} (همگام‌سازی بکاپ) | شناسه: ${vRec.targetId}`,
            retries: 3,
          });
          if (upRes.record?.telegramFileId) {
            this.snapshot.voiceClips[clipId] = {
              ...vRec,
              mimeType,
              telegramFileId: upRes.record.telegramFileId,
              telegramMessageId: upRes.record.telegramMessageId,
            };
            pendingVoiceUploadedCount++;
          } else if (upRes.retryAfterSec && upRes.retryAfterSec > 15) {
            break;
          }
        }

        if (convertedCount > 0 || uploadedCount > 0 || pendingVoiceUploadedCount > 0) {
          this.bumpDbVersion();
          this.saveSnapshotToDisk();
          this.notifyHostSnapshot();
          this.broadcastSseUpdate(['settings', 'products', 'orders', ...(pendingVoiceUploadedCount > 0 ? ['voice'] : [])]);
        }

        const payloadToUpload: TelegramCloudDbSnapshot = {
          ...this.snapshot,
          lastTelegramSyncAt: new Date().toISOString(),
        };

        const jsonBuffer = Buffer.from(JSON.stringify(payloadToUpload), 'utf8');
        const gzBuffer = zlib.gzipSync(jsonBuffer, { level: 9 });
        this.lastSnapshotBytes = jsonBuffer.length;
        this.lastGzipBytes = gzBuffer.length;
        const { filename: baseFilename, dateStr } = buildAppSyncedBackupTimeMeta(
          clientClockHint || this.lastClientClockHint
        );
        const syncedFilename = baseFilename.endsWith('.gz') ? baseFilename : `${baseFilename}.gz`;
        const kbRaw = Math.max(1, Math.round(jsonBuffer.length / 1024));
        const kbGz = Math.max(1, Math.round(gzBuffer.length / 1024));
        const mediaModeLine =
          uploadedCount > 0
            ? `🆕 تصاویر جدید بارگذاری‌شده (یک‌بار): ${uploadedCount} | کل رسانه آرشیو: ${Object.keys(payloadToUpload.mediaBySha).length}`
            : `📄 حالت پشتیبان فشرده (Gzip ${kbGz}KB از ${kbRaw}KB) بدون آپلود مجدد عکس/صوت`;
        const captionBrand = String(
          payloadToUpload.settings?.storeName || payloadToUpload.settings?.workshopName || 'رُستار'
        ).trim();
        const caption =
          `🗄️ نسخه کامل پایگاه داده ${captionBrand}\n` +
          `📁 فایل: ${syncedFilename}\n` +
          `🕒 زمان همگام‌سازی: ${dateStr}\n` +
          `🛍 محصولات ویرایش‌شده: ${Object.keys(payloadToUpload.productOverrides).length} | 📦 سفارش‌ها: ${payloadToUpload.orders.length}\n` +
          `👥 کاربران: ${payloadToUpload.users.length} | 🎙️ فایل‌های صوتی: ${Object.keys(payloadToUpload.voiceClips).length}\n` +
          mediaModeLine;

        const uploaded = await this.tgUploadDocument({
          chatId: targetChatId,
          buffer: gzBuffer,
          filename: syncedFilename,
          mimeType: 'application/gzip',
          caption,
        });

        if (!uploaded.ok || !uploaded.fileId) {
          this.lastSyncError = uploaded.description || 'ارسال نسخه کامل به تلگرام ناموفق بود.';
          return { ok: false, error: this.lastSyncError };
        }

        if (uploaded.messageId) {
          await this.tgApiJson('pinChatMessage', {
            chat_id: targetChatId,
            message_id: uploaded.messageId,
            disable_notification: true,
          });
          this.snapshot.pinnedMessageId = uploaded.messageId;
        }
        this.snapshot.pinnedFileId = uploaded.fileId;
        this.snapshot.lastTelegramSyncAt = payloadToUpload.lastTelegramSyncAt;
        const backupSummary = `${payloadToUpload.orders.length} سفارش · ${Object.keys(payloadToUpload.productOverrides).length} محصول · ${Object.keys(payloadToUpload.voiceClips).length} صوت`;
        const prevList = Array.isArray(this.snapshot.pinnedBackups) ? this.snapshot.pinnedBackups : [];
        const newEntry: PinnedBackupEntry = {
          fileId: uploaded.fileId,
          messageId: uploaded.messageId,
          filename: syncedFilename,
          createdAt: payloadToUpload.lastTelegramSyncAt || new Date().toISOString(),
          summary: backupSummary,
        };
        this.snapshot.pinnedBackups = [
          newEntry,
          ...prevList.filter((item) => item.fileId !== uploaded.fileId),
        ].slice(0, 15);
        this.pendingTelegramPublish = false;
        this.pendingTelegramPublishDomains.clear();
        this.lastSyncError = null;
        this.saveSnapshotToDisk();
        this.notifyHostSnapshot();
        this.broadcastSseUpdate(['meta']);

        return {
          ok: true,
          pinnedMessageId: this.snapshot.pinnedMessageId,
          filename: syncedFilename,
          uploadedMediaCount: uploadedCount,
          jsonOnlyBackup: uploadedCount === 0,
        };
      } catch (err: any) {
        this.lastSyncError = err?.message || 'خطا در ثبت نسخه پایگاه داده در تلگرام';
        return { ok: false, error: this.lastSyncError || undefined };
      } finally {
        this.activePushPromise = null;
        if (this.pendingPushRequested) {
          this.pendingPushRequested = false;
          this.scheduleTelegramMasterPush(1000);
        }
      }
    });

    return this.activePushPromise;
  }

  private scrubPublicSettings(rawSettings: Partial<WorkshopStoreSettings> & Record<string, any>): Record<string, any> {
    const {
      adminPassword: _hiddenPw,
      adminPasswordHash: _hiddenHash,
      adminUsername: _hiddenAdminUser,
      admin2faEnabled: _hidden2fa,
      admin2faMethod: _hidden2faMethod,
      contentStudioLocalPath: _hiddenLocalPath,
      smartAutoResponder: rawSmartBot,
      customerReviews: rawReviews,
      customerQuestions: rawQuestions,
      couponCodes: rawCoupons,
      ...rest
    } = rawSettings || {};

    const safeReviews = Array.isArray(rawReviews)
      ? rawReviews
          .filter((r: any) => r && r.approved !== false)
          .map(({ customerPhoneMasked: _omitPhone, ...pubReview }) => pubReview)
      : undefined;

    const safeQuestions = Array.isArray(rawQuestions)
      ? rawQuestions.filter(
          (q: any) => q && q.status === 'answered' && q.showInFaq !== false && String(q.answer || '').trim()
        )
      : undefined;

    const safeCoupons = Array.isArray(rawCoupons)
      ? rawCoupons.filter((c: any) => c && c.active && c.publicVisible)
      : undefined;

    return {
      ...rest,
      ...(safeReviews !== undefined ? { customerReviews: safeReviews } : {}),
      ...(safeQuestions !== undefined ? { customerQuestions: safeQuestions } : {}),
      ...(safeCoupons !== undefined ? { couponCodes: safeCoupons } : {}),
      ...(rawSmartBot ? { smartAutoResponder: { enabled: Boolean(rawSmartBot.enabled) } } : {}),
    };
  }

  public getPublicBootstrapPayload(sinceVersionMs = 0) {
    if (sinceVersionMs > 0 && sinceVersionMs >= this.snapshot.dbVersionMs) {
      return {
        ok: true,
        unchanged: true,
        hasData: this.snapshot.dbVersionMs > 0,
        dbVersionMs: this.snapshot.dbVersionMs,
        lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
      };
    }

    return {
      ok: true,
      unchanged: false,
      hasData: this.snapshot.dbVersionMs > 0,
      dbVersionMs: this.snapshot.dbVersionMs,
      restoredAtMs: this.snapshot.lastRestoredAtMs || 0,
      updatedAt: this.snapshot.updatedAt,
      lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
      pinnedMessageId: this.snapshot.pinnedMessageId,
      vermiPricePerKg: this.resolveWorkshopVermiPricePerKg(),
      settings: this.scrubPublicSettings(this.snapshot.settings || {}),
      productOverrides: this.snapshot.productOverrides,
      goldenTips: mergeGoldenTipsZeroWipe({
        existingTips: this.snapshot.goldenTips,
        voiceRecords: this.snapshot.voiceClips,
      }),
      voiceIndex: this.getVoiceIndex(),
    };
  }

  public getBootstrapPayload(sinceVersionMs = 0) {
    return this.getPublicBootstrapPayload(sinceVersionMs);
  }

  public getAdminBootstrapPayload(sinceVersionMs = 0) {
    if (sinceVersionMs > 0 && sinceVersionMs >= this.snapshot.dbVersionMs) {
      return {
        ok: true,
        unchanged: true,
        hasData: this.snapshot.dbVersionMs > 0,
        dbVersionMs: this.snapshot.dbVersionMs,
        lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
      };
    }

    const { adminPassword: _hiddenPw, adminPasswordHash: _hiddenHash, ...safeSettings } =
      this.snapshot.settings || {};
    safeSettings.admin2faEnabled = Boolean(this.snapshot.adminTwoFactor?.enabled);
    safeSettings.admin2faMethod = this.snapshot.adminTwoFactor?.method || 'totp';
    const deletedUserSet = new Set(this.snapshot.deletedUserIds || []);
    const safeUsers = (this.snapshot.users || [])
      .filter((u) => !deletedUserSet.has(u.id) && !deletedUserSet.has(normalizeDigits(u.phoneNumber)))
      .map(({ password: _uPw, passwordHash: _uHash, ...safeUser }) => ({
        ...safeUser,
        password: '',
      }));

    return {
      ok: true,
      unchanged: false,
      hasData: this.snapshot.dbVersionMs > 0,
      dbVersionMs: this.snapshot.dbVersionMs,
      restoredAtMs: this.snapshot.lastRestoredAtMs || 0,
      updatedAt: this.snapshot.updatedAt,
      lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
      pinnedMessageId: this.snapshot.pinnedMessageId,
      vermiPricePerKg: this.resolveWorkshopVermiPricePerKg(),
      settings: safeSettings,
      productOverrides: this.snapshot.productOverrides,
      orders: this.snapshot.orders,
      deletedOrderNumbers: this.snapshot.deletedOrderNumbers,
      deletedUserIds: this.snapshot.deletedUserIds || [],
      users: safeUsers,
      workshop: this.snapshot.workshop,
      goldenTips: mergeGoldenTipsZeroWipe({
        existingTips: this.snapshot.goldenTips,
        voiceRecords: this.snapshot.voiceClips,
      }),
      voiceIndex: this.getVoiceIndex(),
    };
  }

  public getOrdersForCustomer(params: { customerId?: string; phoneNumber?: string }): CustomerOrder[] {
    const deletedSet = new Set(this.snapshot.deletedOrderNumbers || []);
    const targetId = String(params.customerId || '').trim();
    const targetPhoneSuffix = normalizeIranPhone(params.phoneNumber || '').slice(-10);
    return (this.snapshot.orders || []).filter((o) => {
      if (!o || !o.orderNumber || deletedSet.has(o.orderNumber)) return false;
      if (targetId && o.customerId && o.customerId === targetId) return true;
      const ordPhone = normalizeIranPhone(o.phoneNumber || '').slice(-10);
      return Boolean(targetPhoneSuffix.length >= 9 && ordPhone === targetPhoneSuffix);
    });
  }

  public trackOrderSecure(params: { orderNumber: string; phoneNumber: string }): {
    ok: boolean;
    order?: CustomerOrder;
    error?: string;
  } {
    const cleanNum = String(params.orderNumber || '').trim();
    const normPhone = normalizeIranPhone(params.phoneNumber || '');
    if (!cleanNum || normPhone.length < 10) {
      return { ok: false, error: 'شماره سفارش و شماره موبایل ثبت‌کننده هر دو الزامی هستند.' };
    }
    const deletedSet = new Set(this.snapshot.deletedOrderNumbers || []);
    if (deletedSet.has(cleanNum)) {
      return { ok: false, error: 'سفارشی با این مشخصات یافت نشد.' };
    }
    const found = (this.snapshot.orders || []).find((o) => {
      if (!o) return false;
      const ordNumMatch = o.orderNumber.trim().toLowerCase() === cleanNum.toLowerCase();
      if (!ordNumMatch) return false;
      const ordPhone = normalizeIranPhone(o.phoneNumber || '').slice(-10);
      return ordPhone.length >= 9 && ordPhone === normPhone.slice(-10);
    });
    if (!found) {
      return { ok: false, error: 'شماره سفارش یا شماره همراه مطابقت ندارد.' };
    }
    return { ok: true, order: found };
  }

  public getOrderByNumber(orderNumber: string): CustomerOrder | null {
    const cleanNum = String(orderNumber || '').trim();
    if (!cleanNum) return null;
    const deletedSet = new Set(this.snapshot.deletedOrderNumbers || []);
    if (deletedSet.has(cleanNum)) return null;
    return (
      (this.snapshot.orders || []).find(
        (o) => o && o.orderNumber.trim().toLowerCase() === cleanNum.toLowerCase()
      ) || null
    );
  }

  public appendBotReplyLog(entry: BotReplyLogItem): void {
    const prev = Array.isArray(this.snapshot.botReplyLogs) ? this.snapshot.botReplyLogs : [];
    this.snapshot.botReplyLogs = [entry, ...prev].slice(0, 250);
    this.markPendingPublish(['bot']);
    this.saveSnapshotToDisk();
  }

  public getBotReplyLogs(limit = 100): BotReplyLogItem[] {
    return (Array.isArray(this.snapshot.botReplyLogs) ? this.snapshot.botReplyLogs : []).slice(0, limit);
  }

  public updateBotReplyLog(id: string, patch: Partial<BotReplyLogItem>): BotReplyLogItem | null {
    const cleanId = String(id || '').trim();
    if (!cleanId) return null;
    const prev = Array.isArray(this.snapshot.botReplyLogs) ? [...this.snapshot.botReplyLogs] : [];
    const idx = prev.findIndex((item) => item && item.id === cleanId);
    if (idx < 0) return null;
    const updated: BotReplyLogItem = { ...prev[idx], ...patch, id: prev[idx].id };
    prev[idx] = updated;
    this.snapshot.botReplyLogs = prev;
    this.markPendingPublish(['bot']);
    this.saveSnapshotToDisk();
    return updated;
  }

  public saveReviewReplyMutation(params: {
    reviewId: string;
    replyText: string;
    publishReply?: boolean;
  }): { ok: boolean; review?: CustomerReviewItem; error?: string } {
    const targetId = String(params.reviewId || '').trim();
    const reply = String(params.replyText || '').trim().slice(0, 1200);
    if (!targetId || !reply) {
      return { ok: false, error: 'شناسه نظر یا متن پاسخ نامعتبر است.' };
    }
    const reviews: CustomerReviewItem[] = Array.isArray(this.snapshot.settings?.customerReviews)
      ? [...this.snapshot.settings.customerReviews]
      : [];
    const idx = reviews.findIndex((r) => r.id === targetId);
    if (idx < 0) {
      return { ok: false, error: 'نظر مورد نظر در لیست دیدگاه‌های مشتریان یافت نشد.' };
    }
    const nowFa = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date());
    const updatedReview: CustomerReviewItem = {
      ...reviews[idx],
      adminReply: reply,
      adminReplyAt: nowFa,
      ...(params.publishReply ? { approved: true } : {}),
    };
    reviews[idx] = updatedReview;
    this.snapshot.settings = {
      ...(this.snapshot.settings || {}),
      customerReviews: reviews,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Math.max(Date.now(), this.snapshot.dbVersionMs + 1000),
    };
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(['settings']);
    return { ok: true, review: updatedReview };
  }

  public getStoreBotSnapshot(): {
    settings: Partial<WorkshopStoreSettings>;
    productOverrides: Record<string, Partial<StoreProduct>>;
    orders: CustomerOrder[];
    vermiPricePerKg?: number;
  } {
    return {
      settings: this.snapshot.settings,
      productOverrides: this.snapshot.productOverrides,
      orders: this.snapshot.orders,
      vermiPricePerKg: this.resolveWorkshopVermiPricePerKg(),
    };
  }

  public attachPaymentReceiptToLatestOrder(params: {
    phoneNumber?: string;
    customerName?: string;
    receiptSummary: string;
  }): CustomerOrder | null {
    const normPhone = normalizeDigits(params.phoneNumber || '');
    const cleanName = String(params.customerName || '').trim();
    if (!normPhone && !cleanName) return null;

    const matchIndex = this.snapshot.orders.findIndex((o) => {
      if (o.status === 'cancelled') return false;
      const oPhone = normalizeDigits(o.phoneNumber || '');
      if (normPhone && normPhone.length >= 9 && oPhone === normPhone) return true;
      if (!normPhone && cleanName && o.customerName?.trim() === cleanName) return true;
      return false;
    });

    if (matchIndex < 0) return null;

    const existing = this.snapshot.orders[matchIndex];
    const prevNotes = (existing.adminNotes || '').trim();
    const combinedNotes = prevNotes
      ? `${prevNotes}\n${params.receiptSummary}`
      : params.receiptSummary;

    const updatedOrder: CustomerOrder = {
      ...existing,
      adminNotes: combinedNotes,
      updatedAt: new Date().toLocaleDateString('fa-IR'),
      updatedAtMs: Math.max(Date.now(), Number(existing.updatedAtMs || 0) + 1),
    };
    this.snapshot.orders[matchIndex] = updatedOrder;

    this.bumpDbVersion();
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(['orders']);
    this.scheduleTelegramMasterPush(700);
    return updatedOrder;
  }

  public getVoiceIndex(): Record<
    string,
    {
      kind: 'product' | 'tip' | 'weather';
      targetId: string;
      scriptText: string;
      updatedAt: string;
      telegramFileId: string;
      telegramSynced: boolean;
      source: 'telegram' | 'local';
    }
  > {
    const index: Record<string, any> = {};
    for (const [clipId, rec] of Object.entries(this.snapshot.voiceClips || {})) {
      if (!rec) continue;
      const synced = Boolean(rec.telegramFileId && String(rec.telegramFileId).trim());
      index[clipId] = {
        kind: rec.kind,
        targetId: rec.targetId,
        scriptText: rec.scriptText || '',
        updatedAt: rec.updatedAt || '',
        telegramFileId: rec.telegramFileId || '',
        telegramSynced: synced,
        source: synced ? 'telegram' : 'local',
      };
    }
    return index;
  }

  public saveOrderMutation(params: {
    action: 'upsert' | 'delete';
    order?: CustomerOrder;
    orderNumber?: string;
    immediateBackupPush?: boolean;
  }): { ok: boolean; dbVersionMs: number } {
    if (params.action === 'delete') {
      const targetNum = String(params.orderNumber || params.order?.orderNumber || '').trim();
      if (targetNum) {
        this.snapshot.orders = this.snapshot.orders.filter((o) => o.orderNumber !== targetNum);
        if (!this.snapshot.deletedOrderNumbers.includes(targetNum)) {
          this.snapshot.deletedOrderNumbers = [...this.snapshot.deletedOrderNumbers, targetNum].slice(-300);
        }
      }
    } else if (params.order && params.order.orderNumber) {
      const ord = params.order;
      if (
        ord.orderNumber === LEGACY_SAMPLE_ORDER_NUMBER ||
        (ord.customerName === 'حاج رضا کریمی' && ord.phoneNumber === '09123456789')
      ) {
        return { ok: true, dbVersionMs: this.snapshot.dbVersionMs };
      }
      this.snapshot.deletedOrderNumbers = this.snapshot.deletedOrderNumbers.filter(
        (num) => num !== ord.orderNumber
      );
      const idx = this.snapshot.orders.findIndex((o) => o.orderNumber === ord.orderNumber);
      if (idx >= 0) {
        const existingMs = Number(this.snapshot.orders[idx].updatedAtMs || 0);
        const incomingMs = Number(ord.updatedAtMs || Date.now());
        if (incomingMs >= existingMs) {
          this.snapshot.orders[idx] = { ...this.snapshot.orders[idx], ...ord };
        }
      } else {
        this.snapshot.orders.unshift(ord);
      }
    }

    const dbVersionMs = this.bumpDbVersion();
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(params.immediateBackupPush ? ['orders', 'users'] : ['orders']);
    if (params.immediateBackupPush) {
      void this.pushMasterSnapshotToTelegram(true);
    } else {
      this.scheduleTelegramMasterPush(700);
    }
    return { ok: true, dbVersionMs };
  }

  public markOrderPaidMutation(params: {
    orderNumber: string;
    gateway: 'zarinpal' | 'idpay';
    refId: string;
    amountToman?: number;
  }): { ok: boolean; order?: CustomerOrder; error?: string } {
    const cleanNum = String(params.orderNumber || '').trim();
    if (!cleanNum) {
      return { ok: false, error: 'شماره سفارش نامعتبر است.' };
    }
    const idx = this.snapshot.orders.findIndex((o) => o.orderNumber === cleanNum);
    if (idx < 0) {
      return { ok: false, error: 'سفارش یافت نشد.' };
    }
    const existing = this.snapshot.orders[idx];
    const tehranTime = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const prevHistory = Array.isArray(existing.statusHistory) ? [...existing.statusHistory] : [];
    const gatewayLabel = params.gateway === 'idpay' ? 'آیدی‌پی' : 'زرین‌پال';
    prevHistory.push({
      status: existing.status === 'registered' ? 'confirmed' : existing.status,
      timestamp: tehranTime,
      note: `پرداخت آنلاین موفق از طریق ${gatewayLabel} — کد پیگیری: ${params.refId}`,
    });

    const updatedOrder: CustomerOrder = {
      ...existing,
      status: existing.status === 'registered' ? 'confirmed' : existing.status,
      paymentMethod: params.gateway,
      paymentStatus: 'paid',
      paymentGatewayRef: params.refId,
      statusHistory: prevHistory,
      adminNotes: `${(existing.adminNotes || '').trim()}\n✅ پرداخت آنلاین (${gatewayLabel}) تایید شد — کد پیگیری: ${params.refId}`.trim(),
      updatedAt: tehranTime,
      updatedAtMs: Math.max(Date.now(), Number(existing.updatedAtMs || 0) + 1),
    };
    this.snapshot.orders[idx] = updatedOrder;
    this.bumpDbVersion();
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(['orders']);
    this.scheduleTelegramMasterPush(700);
    return { ok: true, order: updatedOrder };
  }

  public saveUserMutation(
    user: UserAccount,
    options?: { deferPush?: boolean; allowOperatorRole?: boolean }
  ): { ok: boolean; dbVersionMs: number; user: UserAccount } {
    const normPhone = normalizeDigits(user.phoneNumber);
    const cleanPassword = typeof user.password === 'string' ? user.password.trim() : '';
    const idx = this.snapshot.users.findIndex(
      (u) =>
        (user.id && u.id === user.id) ||
        (normPhone && normalizeDigits(u.phoneNumber) === normPhone) ||
        (user.username && u.username && u.username.toLowerCase() === user.username.toLowerCase())
    );

    const prev = idx >= 0 ? this.snapshot.users[idx] : undefined;
    const nextHash = cleanPassword
      ? hashPasswordScrypt(cleanPassword)
      : prev?.passwordHash || (prev?.password ? hashPasswordScrypt(prev.password) : undefined);

    const requestedRole = String(user.role || '').toLowerCase();
    const resolvedRole: UserAccount['role'] =
      prev?.role === 'admin'
        ? 'admin'
        : options?.allowOperatorRole && requestedRole === 'operator'
        ? 'operator'
        : prev?.role === 'operator' && requestedRole !== 'customer'
        ? 'operator'
        : 'customer';

    const resolvedPermissions =
      resolvedRole === 'operator'
        ? sanitizeOperatorPermissions(user.permissions !== undefined ? user.permissions : prev?.permissions)
        : undefined;

    const stamped: UserAccount & { passwordHash?: string } = {
      ...(prev || {}),
      ...user,
      role: resolvedRole,
      ...(resolvedPermissions ? { permissions: resolvedPermissions } : { permissions: undefined }),
      isSuspended: Boolean(user.isSuspended ?? prev?.isSuspended),
      phoneNumber: normPhone || user.phoneNumber,
      password: '',
      ...(nextHash ? { passwordHash: nextHash } : {}),
      telegramLinked: user.telegramLinked || prev?.telegramLinked,
      telegramUserId: user.telegramUserId || prev?.telegramUserId,
      telegramUsername: user.telegramUsername || prev?.telegramUsername,
      telegramFullName: user.telegramFullName || prev?.telegramFullName,
      updatedAtMs: user.updatedAtMs || Date.now(),
    };

    // Un-delete if previously deleted and explicitly re-created
    this.snapshot.deletedUserIds = (this.snapshot.deletedUserIds || []).filter(
      (d) => d !== stamped.id && d !== normPhone
    );

    if (idx >= 0) {
      this.snapshot.users[idx] = stamped;
    } else {
      this.snapshot.users.push(stamped);
    }

    const dbVersionMs = this.bumpDbVersion();
    this.saveSnapshotToDisk();
    if (!options?.deferPush) {
      this.markPendingPublish(['users']);
      this.broadcastSseUpdate(['users']);
    }
    const { passwordHash: _ph, ...publicUser } = stamped;
    return { ok: true, dbVersionMs, user: { ...publicUser, password: '' } };
  }

  public deleteUserMutation(userIdOrPhone: string): { ok: boolean; dbVersionMs: number; error?: string } {
    const raw = String(userIdOrPhone || '').trim();
    const norm = normalizeDigits(raw);
    if (!raw) {
      return { ok: false, dbVersionMs: this.snapshot.dbVersionMs, error: 'شناسه کاربر نامعتبر است.' };
    }
    const target = (this.snapshot.users || []).find(
      (u) => u.id === raw || (norm && normalizeDigits(u.phoneNumber) === norm)
    );
    if (target?.role === 'admin') {
      return { ok: false, dbVersionMs: this.snapshot.dbVersionMs, error: 'حساب مدیریت اصلی قابل حذف نیست.' };
    }
    const nextDeleted = new Set(this.snapshot.deletedUserIds || []);
    if (target?.id) nextDeleted.add(target.id);
    if (target?.phoneNumber) nextDeleted.add(normalizeDigits(target.phoneNumber));
    nextDeleted.add(raw);
    if (norm) nextDeleted.add(norm);
    this.snapshot.deletedUserIds = Array.from(nextDeleted).slice(-300);

    this.snapshot.users = (this.snapshot.users || []).filter(
      (u) => u.id !== raw && !(norm && normalizeDigits(u.phoneNumber) === norm)
    );

    const dbVersionMs = this.bumpDbVersion();
    this.markPendingPublish(['users']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['users']);
    return { ok: true, dbVersionMs };
  }

  public getAdminAuthStatus(): {
    isConfigured: boolean;
    hasEnvPasscode: boolean;
    adminUsername: string;
    twoFactorEnabled: boolean;
    twoFactorMethod: 'totp' | 'telegram' | 'both';
  } {
    const envPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
    const settings = this.snapshot.settings || {};
    const hasSavedAdminPass = Boolean(settings.adminPasswordHash || settings.adminPassword);
    return {
      isConfigured: Boolean(envPasscode || hasSavedAdminPass),
      hasEnvPasscode: Boolean(envPasscode),
      adminUsername: String(settings.adminUsername || 'Vafaii'),
      twoFactorEnabled: Boolean(this.snapshot.adminTwoFactor?.enabled),
      twoFactorMethod: this.snapshot.adminTwoFactor?.method || 'totp',
    };
  }

  public claimInitialAdminCredentials(params: {
    username?: string;
    password: string;
  }): { ok: boolean; error?: string; username?: string } {
    const status = this.getAdminAuthStatus();
    if (status.isConfigured) {
      return { ok: false, error: 'حساب مدیریت قبلاً تنظیم شده است.' };
    }
    const cleanPass = String(params.password || '').trim();
    const strength = validateAdminPasscodeStrength(cleanPass);
    if (!strength.ok) {
      return { ok: false, error: strength.error };
    }
    const cleanUser = String(params.username || status.adminUsername || 'Vafaii').trim() || 'Vafaii';
    this.snapshot.settings = {
      ...this.snapshot.settings,
      adminUsername: cleanUser,
      adminPasswordHash: hashPasswordScrypt(cleanPass),
      updatedAtMs: Date.now(),
      updatedAt: new Date().toISOString(),
    };
    delete this.snapshot.settings.adminPassword;
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['settings']);
    return { ok: true, username: cleanUser };
  }

  public verifyAdminLogin(identifier: string, password: string): { ok: boolean; user?: UserAccount } {
    const staff = this.verifyStaffLogin(identifier, password);
    if (staff.ok && staff.isPrimaryAdmin && staff.user) {
      return { ok: true, user: staff.user };
    }
    return { ok: false };
  }

  public verifyStaffLogin(
    identifier: string,
    password: string
  ): {
    ok: boolean;
    user?: UserAccount;
    isPrimaryAdmin?: boolean;
    permissions?: AdminPermissionKey[];
    error?: string;
  } {
    const rawId = String(identifier || '').trim();
    const cleanId = normalizeDigits(rawId);
    const rawPass = String(password || '').trim();
    const cleanPass = normalizeDigits(rawPass);
    if (!rawId || !rawPass) return { ok: false };

    const settings = this.snapshot.settings || {};
    const storedAdminUser = String(settings.adminUsername || 'Vafaii');
    const normManagerPhone = normalizeDigits(settings.managerPhone || '');
    const isAdminUsername =
      cleanId.toLowerCase() === storedAdminUser.toLowerCase() ||
      rawId.toLowerCase() === storedAdminUser.toLowerCase();
    const isAdminPhone =
      cleanId === '09151182490' ||
      (normManagerPhone.length >= 10 && cleanId === normManagerPhone);

    if (isAdminUsername || isAdminPhone) {
      const envPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
      let passOk = false;
      if (envPasscode) {
        passOk =
          constantTimeStringEqual(rawPass, envPasscode) ||
          constantTimeStringEqual(cleanPass, normalizeDigits(envPasscode));
      } else if (settings.adminPasswordHash) {
        passOk =
          verifyPasswordScrypt(rawPass, String(settings.adminPasswordHash)) ||
          verifyPasswordScrypt(cleanPass, String(settings.adminPasswordHash));
      } else if (settings.adminPassword) {
        passOk =
          constantTimeStringEqual(rawPass, String(settings.adminPassword)) ||
          constantTimeStringEqual(cleanPass, normalizeDigits(settings.adminPassword));
        if (passOk) {
          settings.adminPasswordHash = hashPasswordScrypt(rawPass);
          delete settings.adminPassword;
          this.saveSnapshotToDisk();
        }
      }
      if (!passOk) return { ok: false };

      const adminUser = (this.snapshot.users || []).find((u) => u.role === 'admin');
      return {
        ok: true,
        isPrimaryAdmin: true,
        permissions: [...ALL_ADMIN_PERMISSION_KEYS],
        user: {
          id: adminUser?.id || 'usr-admin-vafaii',
          username: storedAdminUser,
          phoneNumber: normManagerPhone || adminUser?.phoneNumber || '09151182490',
          password: '',
          fullName: String(settings.managerFullName || adminUser?.fullName || 'مدیریت کارگاه (مهندس علی وفایی)'),
          role: 'admin',
          permissions: [...ALL_ADMIN_PERMISSION_KEYS],
          province: String(settings.managerProvince || adminUser?.province || 'خراسان رضوی'),
          city: String(settings.managerCity || adminUser?.city || 'گلبهار'),
          address: String(settings.managerAddress || settings.workshopAddress || adminUser?.address || ''),
          createdAt: adminUser?.createdAt || '۱۴۰۳/۰۱/۰۱',
        },
      };
    }

    // Check active operator accounts stored in Telegram DB
    const deletedSet = new Set(this.snapshot.deletedUserIds || []);
    const operator = (this.snapshot.users || []).find((u) => {
      if (u.role !== 'operator') return false;
      if (deletedSet.has(u.id) || deletedSet.has(normalizeDigits(u.phoneNumber))) return false;
      const uPhoneNorm = normalizeDigits(u.phoneNumber);
      const matchPhone = uPhoneNorm === cleanId || String(u.phoneNumber || '').trim() === rawId;
      const matchUser =
        u.username &&
        (u.username.toLowerCase() === rawId.toLowerCase() || u.username.toLowerCase() === cleanId.toLowerCase());
      return Boolean(matchPhone || matchUser);
    });

    if (!operator) return { ok: false };
    if (operator.isSuspended) {
      return { ok: false, error: 'دسترسی این حساب اپراتور موقتاً توسط مدیر کل مسدود شده است.' };
    }
    const storedRef = String(operator.passwordHash || operator.password || '');
    const opPassOk = verifyPasswordScrypt(rawPass, storedRef) || verifyPasswordScrypt(cleanPass, storedRef);
    if (!opPassOk) return { ok: false };

    const { passwordHash: _ph, password: _pw, ...safeOp } = operator;
    const opPerms = sanitizeOperatorPermissions(operator.permissions);
    return {
      ok: true,
      isPrimaryAdmin: false,
      permissions: opPerms,
      user: {
        ...safeOp,
        role: 'operator',
        permissions: opPerms,
        password: '',
      },
    };
  }

  public getAdminTwoFactorStatus(): {
    enabled: boolean;
    method: 'totp' | 'telegram' | 'both';
    hasTotpSecret: boolean;
    hasTelegramBot: boolean;
    updatedAt?: string;
  } {
    const cfg = this.snapshot.adminTwoFactor || {
      enabled: false,
      method: 'totp' as const,
      updatedAt: '',
    };
    const hasTelegramBot = Boolean((this.deps.getBotToken() || '').trim() && (this.deps.getAdminChatId() || '').trim());
    return {
      enabled: Boolean(cfg.enabled),
      method: cfg.method || 'totp',
      hasTotpSecret: Boolean(cfg.totpSecret),
      hasTelegramBot,
      updatedAt: cfg.updatedAt,
    };
  }

  public setupAdminTwoFactor(method: 'totp' | 'telegram' | 'both'): {
    ok: boolean;
    method: 'totp' | 'telegram' | 'both';
    totpSecret?: string;
    otpauthUri?: string;
    error?: string;
  } {
    const cleanMethod: 'totp' | 'telegram' | 'both' =
      method === 'telegram' || method === 'both' ? method : 'totp';
    const hasTelegramBot = Boolean((this.deps.getBotToken() || '').trim() && (this.deps.getAdminChatId() || '').trim());
    if ((cleanMethod === 'telegram' || cleanMethod === 'both') && !hasTelegramBot) {
      return {
        ok: false,
        method: cleanMethod,
        error: 'برای دریافت کد دو‌مرحله‌ای تلگرامی، ابتدا توکن ربات و شناسه چت مدیر باید تنظیم شوند.',
      };
    }

    let secret = this.snapshot.adminTwoFactor?.totpSecret;
    if (cleanMethod === 'totp' || cleanMethod === 'both') {
      secret = generateBase32Secret(20);
      this.snapshot.adminTwoFactor = {
        enabled: Boolean(this.snapshot.adminTwoFactor?.enabled),
        method: this.snapshot.adminTwoFactor?.method || cleanMethod,
        totpSecret: secret,
        updatedAt: new Date().toISOString(),
      };
      this.saveSnapshotToDisk();
    }

    const adminUser = String(this.snapshot.settings?.adminUsername || 'Vafaii');
    const issuer = encodeURIComponent('Rostar');
    const account = encodeURIComponent(adminUser);
    const otpauthUri = secret
      ? `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`
      : undefined;

    return {
      ok: true,
      method: cleanMethod,
      totpSecret: secret,
      otpauthUri,
    };
  }

  public async requestAdminTelegramOtp(): Promise<{ ok: boolean; expiresInSec?: number; error?: string }> {
    const now = Date.now();
    if (this.ephemeralTelegramOtp && now - this.ephemeralTelegramOtp.sentAtMs < 25000 && this.ephemeralTelegramOtp.expiresAtMs > now) {
      return {
        ok: true,
        expiresInSec: Math.max(10, Math.round((this.ephemeralTelegramOtp.expiresAtMs - now) / 1000)),
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    this.ephemeralTelegramOtp = {
      codeHash,
      sentAtMs: now,
      expiresAtMs: now + 5 * 60 * 1000,
      attempts: 0,
    };

    if (this.deps.onNotifyAdminText) {
      const sent = await this.deps.onNotifyAdminText(
        `🔐 <b>کد ورود دو‌مرحله‌ای (2FA) پنل مدیریت</b>\n\n` +
          `کد یک‌بارمصرف شما:\n<code>${code}</code>\n\n` +
          `⏱ اعتبار کد: ۵ دقیقه\n⚠️ این کد را در اختیار دیگران قرار ندهید.`
      );
      if (sent === false) {
        return { ok: false, error: 'ارسال پیام به ربات تلگرام مدیر ناموفق بود.' };
      }
      return { ok: true, expiresInSec: 300 };
    }
    return { ok: false, error: 'سرویس اطلاع‌رسانی تلگرام متصل نیست.' };
  }

  public verifyAdminTwoFactorCode(rawCode: string, explicitMethod?: 'totp' | 'telegram' | 'both'): boolean {
    const clean = normalizeDigits(rawCode).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(clean)) return false;
    const cfg = this.snapshot.adminTwoFactor;
    const method = explicitMethod || cfg?.method || 'totp';

    if ((method === 'totp' || method === 'both') && cfg?.totpSecret) {
      if (verifyTotpCode(cfg.totpSecret, clean, 1)) {
        return true;
      }
    }

    if (method === 'telegram' || method === 'both') {
      const otp = this.ephemeralTelegramOtp;
      if (otp && Date.now() <= otp.expiresAtMs && otp.attempts < 5) {
        otp.attempts += 1;
        const candidateHash = crypto.createHash('sha256').update(clean).digest('hex');
        if (constantTimeStringEqual(candidateHash, otp.codeHash)) {
          this.ephemeralTelegramOtp = null;
          return true;
        }
      }
    }
    return false;
  }

  public enableAdminTwoFactor(params: {
    method: 'totp' | 'telegram' | 'both';
    code: string;
  }): { ok: boolean; error?: string } {
    const cleanMethod: 'totp' | 'telegram' | 'both' =
      params.method === 'telegram' || params.method === 'both' ? params.method : 'totp';
    if ((cleanMethod === 'totp' || cleanMethod === 'both') && !this.snapshot.adminTwoFactor?.totpSecret) {
      return { ok: false, error: 'ابتدا کلید راه‌اندازی TOTP را ایجاد کنید.' };
    }
    const verified = this.verifyAdminTwoFactorCode(params.code, cleanMethod);
    if (!verified) {
      return { ok: false, error: 'کد ۶ رقمی واردشده معتبر نیست یا منقضی شده است.' };
    }

    this.snapshot.adminTwoFactor = {
      enabled: true,
      method: cleanMethod,
      totpSecret: this.snapshot.adminTwoFactor?.totpSecret,
      updatedAt: new Date().toISOString(),
    };
    this.snapshot.settings = {
      ...this.snapshot.settings,
      admin2faEnabled: true,
      admin2faMethod: cleanMethod,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['settings']);
    return { ok: true };
  }

  public disableAdminTwoFactor(): { ok: boolean } {
    this.snapshot.adminTwoFactor = {
      enabled: false,
      method: this.snapshot.adminTwoFactor?.method || 'totp',
      updatedAt: new Date().toISOString(),
    };
    this.snapshot.settings = {
      ...this.snapshot.settings,
      admin2faEnabled: false,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    this.ephemeralTelegramOtp = null;
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['settings']);
    return { ok: true };
  }

  public appendAuditLog(params: {
    actorId: string;
    actorName: string;
    actorRole: 'admin' | 'operator' | 'system';
    action: string;
    entityType: AuditLogEntry['entityType'];
    entityId?: string;
    summary: string;
  }): AuditLogEntry {
    const tehranTime = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());

    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestampIso: new Date().toISOString(),
      timestampFa: tehranTime,
      actorId: String(params.actorId || 'system').slice(0, 80),
      actorName: String(params.actorName || 'سیستم').slice(0, 80),
      actorRole: params.actorRole,
      action: String(params.action || 'action').slice(0, 60),
      entityType: params.entityType,
      entityId: params.entityId ? String(params.entityId).slice(0, 80) : undefined,
      summary: String(params.summary || '').slice(0, 320),
    };
    const prev = Array.isArray(this.snapshot.auditLogs) ? this.snapshot.auditLogs : [];
    this.snapshot.auditLogs = [entry, ...prev].slice(0, 500);
    this.saveSnapshotToDisk();
    return entry;
  }

  public getAuditLogs(limit = 150): AuditLogEntry[] {
    const list = Array.isArray(this.snapshot.auditLogs) ? this.snapshot.auditLogs : [];
    return list.slice(0, Math.max(1, Math.min(500, limit)));
  }

  public getLeadsSummary(): {
    leads: ContactLeadItem[];
    stockNotifications: StockNotificationItem[];
    newsletterSubscribers: NewsletterSubscriberItem[];
  } {
    return {
      leads: Array.isArray(this.snapshot.leads) ? this.snapshot.leads : [],
      stockNotifications: Array.isArray(this.snapshot.stockNotifications)
        ? this.snapshot.stockNotifications
        : [],
      newsletterSubscribers: Array.isArray(this.snapshot.newsletterSubscribers)
        ? this.snapshot.newsletterSubscribers
        : [],
    };
  }

  public addContactLeadMutation(input: {
    fullName: string;
    phoneNumber: string;
    provinceCity?: string;
    subject?: string;
    message: string;
  }): { ok: boolean; lead?: ContactLeadItem; error?: string } {
    const fullName = String(input.fullName || '').trim().slice(0, 100);
    const phoneNumber = normalizeDigits(input.phoneNumber).slice(0, 32);
    const message = String(input.message || '').trim().slice(0, 1500);
    if (!fullName || phoneNumber.length < 7 || !message) {
      return { ok: false, error: 'لطفاً نام، شماره تماس معتبر و متن پیام را وارد نمایید.' };
    }
    const createdAt = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const item: ContactLeadItem = {
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fullName,
      phoneNumber,
      provinceCity: input.provinceCity ? String(input.provinceCity).trim().slice(0, 80) : undefined,
      subject: input.subject ? String(input.subject).trim().slice(0, 120) : 'پیام تماس با ما',
      message,
      createdAt,
      createdAtMs: Date.now(),
      status: 'new',
    };

    const prev = Array.isArray(this.snapshot.leads) ? this.snapshot.leads : [];
    this.snapshot.leads = [item, ...prev].slice(0, 300);
    this.bumpDbVersion();
    this.markPendingPublish(['leads']);
    this.saveSnapshotToDisk();

    if (this.deps.onNotifyAdminText) {
      void this.deps.onNotifyAdminText(
        `📩 <b>پیام / درخواست مشاوره جدید از سایت</b>\n\n` +
          `👤 نام: <b>${escapeHtmlTelegram(item.fullName)}</b>\n` +
          `📱 تماس: <code>${escapeHtmlTelegram(item.phoneNumber)}</code>\n` +
          `📌 موضوع: ${escapeHtmlTelegram(item.subject || 'عمومی')}\n` +
          `💬 متن پیام:\n${escapeHtmlTelegram(item.message)}\n` +
          `🕒 زمان: ${escapeHtmlTelegram(createdAt)}`
      );
    }

    return { ok: true, lead: item };
  }

  public addStockNotificationMutation(input: {
    productId: string;
    productName: string;
    packageTitle?: string;
    contact: string;
    customerName?: string;
  }): { ok: boolean; item?: StockNotificationItem; error?: string } {
    const productId = String(input.productId || '').trim().slice(0, 80);
    const productName = String(input.productName || '').trim().slice(0, 120);
    const contact = normalizeDigits(input.contact).slice(0, 64);
    if (!productId || contact.length < 5) {
      return { ok: false, error: 'شماره تماس یا آیدی معتبر وارد کنید.' };
    }
    const createdAt = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const item: StockNotificationItem = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId,
      productName: productName || productId,
      packageTitle: input.packageTitle ? String(input.packageTitle).trim().slice(0, 80) : undefined,
      phoneNumber: contact,
      customerName: input.customerName ? String(input.customerName).trim().slice(0, 80) : undefined,
      createdAt,
      createdAtMs: Date.now(),
      notified: false,
    };

    const prev = Array.isArray(this.snapshot.stockNotifications) ? this.snapshot.stockNotifications : [];
    this.snapshot.stockNotifications = [item, ...prev].slice(0, 300);
    this.bumpDbVersion();
    this.markPendingPublish(['leads']);
    this.saveSnapshotToDisk();

    if (this.deps.onNotifyAdminText) {
      void this.deps.onNotifyAdminText(
        `🔔 <b>درخواست «موجود شدن را خبرم کن»</b>\n\n` +
          `📦 محصول: <b>${escapeHtmlTelegram(item.productName)}</b>` +
          (item.packageTitle ? ` (${escapeHtmlTelegram(item.packageTitle)})` : '') +
          `\n📱 راه ارتباطی مشتری: <code>${escapeHtmlTelegram(item.phoneNumber)}</code>` +
          `\n🕒 زمان: ${escapeHtmlTelegram(createdAt)}`
      );
    }

    return { ok: true, item };
  }

  public addNewsletterMutation(input: {
    contact: string;
    source?: string;
  }): { ok: boolean; item?: NewsletterSubscriberItem; error?: string } {
    const clean = String(input.contact || '').trim().slice(0, 120);
    if (clean.length < 5) {
      return { ok: false, error: 'ایمیل یا شماره موبایل معتبر نیست.' };
    }
    const channel: 'email' | 'phone' = clean.includes('@') ? 'email' : 'phone';
    const normalizedContact = channel === 'phone' ? normalizeDigits(clean) : clean.toLowerCase();
    const prev = Array.isArray(this.snapshot.newsletterSubscribers) ? this.snapshot.newsletterSubscribers : [];
    const existing = prev.find((n) => n.contact.toLowerCase() === normalizedContact.toLowerCase());
    if (existing) {
      return { ok: true, item: existing };
    }

    const createdAt = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const item: NewsletterSubscriberItem = {
      id: `nws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      contact: normalizedContact,
      channel,
      createdAt,
      createdAtMs: Date.now(),
    };
    this.snapshot.newsletterSubscribers = [item, ...prev].slice(0, 500);
    this.bumpDbVersion();
    this.markPendingPublish(['leads']);
    this.saveSnapshotToDisk();

    if (this.deps.onNotifyAdminText) {
      void this.deps.onNotifyAdminText(
        `📰 <b>عضویت جدید در خبرنامه فروشگاه</b>\n` +
          `📬 اطلاعات تماس: <code>${escapeHtmlTelegram(item.contact)}</code>`
      );
    }

    return { ok: true, item };
  }

  public updateAdminCredentialsFromServer(params: { username?: string; password?: string }): {
    ok: boolean;
    username: string;
    error?: string;
  } {
    const settings = { ...(this.snapshot.settings || {}) };
    if (params.username && params.username.trim()) {
      settings.adminUsername = params.username.trim();
    }
    if (params.password && params.password.trim()) {
      const strength = validateAdminPasscodeStrength(params.password.trim());
      if (!strength.ok) {
        return {
          ok: false,
          username: String(settings.adminUsername || 'Vafaii'),
          error: strength.error,
        };
      }
      settings.adminPasswordHash = hashPasswordScrypt(params.password.trim());
      delete settings.adminPassword;
    }
    settings.updatedAtMs = Date.now();
    settings.updatedAt = new Date().toISOString();
    this.snapshot.settings = sanitizeSettingsUrls(settings);
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['settings']);
    return { ok: true, username: String(settings.adminUsername || 'Vafaii') };
  }

  public verifyCustomerLogin(identifier: string, password: string): { ok: boolean; user?: UserAccount } {
    const rawId = String(identifier || '').trim();
    const cleanId = normalizeDigits(rawId);
    const rawPass = String(password || '').trim();
    const cleanPass = normalizeDigits(rawPass);
    if (!rawId || !rawPass) return { ok: false };

    const deletedSet = new Set(this.snapshot.deletedUserIds || []);
    const found = (this.snapshot.users || []).find((u) => {
      if (u.role === 'admin' || u.role === 'operator') return false;
      if (u.isSuspended) return false;
      if (deletedSet.has(u.id) || deletedSet.has(normalizeDigits(u.phoneNumber))) return false;
      const uPhoneNorm = normalizeDigits(u.phoneNumber);
      const matchPhone = uPhoneNorm === cleanId || String(u.phoneNumber || '').trim() === rawId;
      const matchUser =
        u.username &&
        (u.username.toLowerCase() === rawId.toLowerCase() || u.username.toLowerCase() === cleanId.toLowerCase());
      if (!matchPhone && !matchUser) return false;
      const storedRef = String(u.passwordHash || u.password || '');
      return verifyPasswordScrypt(rawPass, storedRef) || verifyPasswordScrypt(cleanPass, storedRef);
    });

    if (!found) return { ok: false };
    const { passwordHash: _ph, password: _pw, ...safeUser } = found;
    return { ok: true, user: { ...safeUser, password: '' } };
  }

  public upsertCustomerFromTelegramOrder(params: {
    fullName?: string;
    phoneNumber?: string;
    province?: string;
    city?: string;
    deliveryAddress?: string;
    telegramUserId?: number | string;
    telegramUsername?: string;
    telegramFullName?: string;
  }): UserAccount {
    const normPhone = normalizeIranPhone(params.phoneNumber);
    const tgUid = params.telegramUserId ? String(params.telegramUserId).trim() : '';
    const existing = this.snapshot.users.find(
      (u) =>
        (normPhone && normalizeIranPhone(u.phoneNumber) === normPhone) ||
        (tgUid && u.telegramUserId && String(u.telegramUserId) === tgUid)
    );

    const todayFa = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    if (existing) {
      const updatedUser: UserAccount = {
        ...existing,
        phoneNumber: existing.phoneNumber || normPhone,
        fullName: existing.fullName || params.fullName?.trim() || params.telegramFullName?.trim() || 'مشتری تلگرام',
        province: existing.province?.trim() ? existing.province : params.province?.trim() || 'تهران',
        city: existing.city?.trim() ? existing.city : params.city?.trim() || 'تهران',
        address: existing.address?.trim() ? existing.address : params.deliveryAddress?.trim() || '',
        telegramLinked: true,
        telegramUserId: existing.telegramUserId || tgUid || undefined,
        telegramUsername: existing.telegramUsername || params.telegramUsername || undefined,
        telegramFullName: existing.telegramFullName || params.telegramFullName || undefined,
        updatedAtMs: Date.now(),
      };
      const res = this.saveUserMutation(updatedUser, { deferPush: true });
      return res.user;
    }

    const safePhone = normPhone || `tg${tgUid || Date.now()}`;
    const generatedPassword = safePhone.length >= 6 ? safePhone.slice(-6) : '123456';
    const cleanName = (params.fullName || params.telegramFullName || 'مشتری تلگرام').trim();

    const newCustomer: UserAccount = {
      id: `usr-tg-${tgUid || Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`,
      username: params.telegramUsername || (tgUid ? `tg_${tgUid}` : undefined),
      phoneNumber: safePhone,
      password: generatedPassword,
      fullName: cleanName,
      role: 'customer',
      province: (params.province || 'تهران').trim(),
      city: (params.city || 'تهران').trim(),
      address: (params.deliveryAddress || '').trim(),
      farmingType: 'orchard',
      telegramLinked: true,
      telegramUserId: tgUid || undefined,
      telegramUsername: params.telegramUsername || undefined,
      telegramFullName: params.telegramFullName || cleanName,
      createdAt: todayFa,
      updatedAtMs: Date.now(),
    };
    const res = this.saveUserMutation(newCustomer, { deferPush: true });
    return res.user;
  }

  public setWebAppUrlInSettings(webAppUrl: string): void {
    const trimmed = String(webAppUrl || '').trim().replace(/\/+$/, '');
    if (trimmed && isDeadLegacyAiStudioUrl(trimmed)) return;
    if ((this.snapshot.settings.telegramWebAppUrl || '') === trimmed) return;
    this.snapshot.settings = sanitizeSettingsUrls({
      ...this.snapshot.settings,
      telegramWebAppUrl: trimmed,
      updatedAtMs: Date.now(),
      updatedAt: new Date().toISOString(),
    });
    this.bumpDbVersion();
    this.markPendingPublish(['settings']);
    this.saveSnapshotToDisk();
    this.broadcastSseUpdate(['settings']);
  }

  private mergeOrdersArray(incoming: CustomerOrder[]): CustomerOrder[] {
    const deletedSet = new Set(this.snapshot.deletedOrderNumbers || []);
    const byNum = new Map<string, CustomerOrder>();

    for (const o of filterLegacyOrders(this.snapshot.orders || [])) {
      if (!deletedSet.has(o.orderNumber)) {
        byNum.set(o.orderNumber, o);
      }
    }
    for (const o of filterLegacyOrders(incoming || [])) {
      if (!o?.orderNumber || deletedSet.has(o.orderNumber)) continue;
      const existing = byNum.get(o.orderNumber);
      if (!existing || (o.updatedAtMs || 0) >= (existing.updatedAtMs || 0)) {
        byNum.set(o.orderNumber, o);
      }
    }

    return Array.from(byNum.values()).sort(
      (a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0)
    );
  }

  private mergeUsersArray(incoming: UserAccount[]): Array<UserAccount & { passwordHash?: string }> {
    const deletedSet = new Set(this.snapshot.deletedUserIds || []);
    const byKey = new Map<string, UserAccount & { passwordHash?: string }>();
    const keyOf = (u: UserAccount) =>
      normalizeDigits(u.phoneNumber) || u.username?.toLowerCase() || u.id;

    for (const u of this.snapshot.users || []) {
      const k = keyOf(u);
      if (k && !deletedSet.has(u.id) && !deletedSet.has(k)) byKey.set(k, u);
    }
    for (const u of incoming || []) {
      const k = keyOf(u);
      if (!k || deletedSet.has(u.id) || deletedSet.has(k)) continue;
      const prev = byKey.get(k);
      if (!prev || (u.updatedAtMs || 0) >= (prev.updatedAtMs || 0)) {
        const cleanPass = typeof u.password === 'string' ? u.password.trim() : '';
        const nextHash = cleanPass
          ? hashPasswordScrypt(cleanPass)
          : prev?.passwordHash || (prev?.password ? hashPasswordScrypt(prev.password) : undefined);
        const safeMergedRole: UserAccount['role'] =
          prev?.role === 'admin'
            ? 'admin'
            : prev?.role === 'operator'
            ? 'operator'
            : u.role === 'operator' && prev
            ? 'operator'
            : 'customer';
        byKey.set(k, {
          ...prev,
          ...u,
          role: safeMergedRole,
          phoneNumber: normalizeDigits(u.phoneNumber) || u.phoneNumber,
          password: '',
          ...(nextHash ? { passwordHash: nextHash } : {}),
          telegramLinked: u.telegramLinked || prev?.telegramLinked,
          telegramUserId: u.telegramUserId || prev?.telegramUserId,
          telegramUsername: u.telegramUsername || prev?.telegramUsername,
          telegramFullName: u.telegramFullName || prev?.telegramFullName,
        });
      }
    }
    return Array.from(byKey.values());
  }

  public async saveStateMutation(input: {
    settings?: Partial<WorkshopStoreSettings> & Record<string, any>;
    productOverrides?: Record<string, Partial<StoreProduct>>;
    orders?: CustomerOrder[];
    users?: UserAccount[];
    workshop?: Record<string, any> | null;
    pushNow?: boolean;
    clientFileStamp?: string;
    clientDateTimeLabel?: string;
  }): Promise<{
    ok: boolean;
    dbVersionMs: number;
    uploadedMediaCount: number;
    settings: Partial<WorkshopStoreSettings> & Record<string, any>;
    productOverrides: Record<string, Partial<StoreProduct>>;
    pendingPublish?: boolean;
    telegramSync?: { ok: boolean; error?: string; pinnedMessageId?: number | null; filename?: string };
  }> {
    if (input.clientFileStamp || input.clientDateTimeLabel) {
      this.lastClientClockHint = {
        clientFileStamp: input.clientFileStamp,
        clientDateTimeLabel: input.clientDateTimeLabel,
      };
    }
    this.markWriteActivity(12000);
    let uploadedMediaCount = 0;
    const changedDomains: string[] = [];

    if (input.settings || input.productOverrides) {
      if (input.settings && typeof input.settings === 'object') {
        const prevSettings = this.snapshot.settings || {};
        for (const field of [
          'appLogoDataUrl',
          'pwaAppIconDataUrl',
          'invoiceSealImageDataUrl',
          'trustBadgeImageDataUrl',
        ]) {
          const nextVal = String(input.settings[field] ?? '').trim();
          const prevVal = String(prevSettings[field] ?? '').trim();
          if (nextVal && nextVal !== prevVal && nextVal.startsWith('data:')) {
            this.dirtySettingsImageFields.add(field);
          } else if (nextVal === prevVal) {
            this.dirtySettingsImageFields.delete(field);
          }
        }
      }

      if (input.productOverrides && typeof input.productOverrides === 'object') {
        const prevOverrides = this.snapshot.productOverrides || {};
        for (const [pid, ov] of Object.entries(input.productOverrides)) {
          if (!ov || typeof ov !== 'object') continue;
          const nextImg = String(ov.imageUrl ?? '').trim();
          const prevImg = String(prevOverrides[pid]?.imageUrl ?? '').trim();
          if (nextImg && nextImg !== prevImg && nextImg.startsWith('data:')) {
            this.dirtyProductImageIds.add(pid);
          } else if (nextImg === prevImg) {
            this.dirtyProductImageIds.delete(pid);
          }
        }
      }

      const { cleanedSettings, cleanedOverrides, uploadedCount } =
        await this.offloadAllLargeMediaInSettingsAndProducts(
          input.settings || this.snapshot.settings,
          input.productOverrides || this.snapshot.productOverrides,
          undefined,
          {
            changedSettingsFields: new Set(this.dirtySettingsImageFields),
            changedProductIds: new Set(this.dirtyProductImageIds),
          }
        );
      uploadedMediaCount += uploadedCount;

      if (input.settings && typeof input.settings === 'object') {
        const prevSettings = this.snapshot.settings || {};
        const incomingAdminPass = typeof cleanedSettings.adminPassword === 'string' ? cleanedSettings.adminPassword.trim() : '';
        const mergedSettings: Record<string, any> = {
          ...prevSettings,
          ...cleanedSettings,
        };
        if (incomingAdminPass) {
          mergedSettings.adminPasswordHash = hashPasswordScrypt(incomingAdminPass);
        } else if (prevSettings.adminPasswordHash) {
          mergedSettings.adminPasswordHash = prevSettings.adminPasswordHash;
        }
        delete mergedSettings.adminPassword;
        this.snapshot.settings = sanitizeSettingsUrls(mergedSettings);
        changedDomains.push('settings');
      }
      if (input.productOverrides && typeof input.productOverrides === 'object') {
        this.snapshot.productOverrides = cleanedOverrides;
        changedDomains.push('products');
      }
    }

    if (Array.isArray(input.orders)) {
      this.snapshot.orders = this.mergeOrdersArray(input.orders);
      changedDomains.push('orders');
    }
    if (Array.isArray(input.users)) {
      this.snapshot.users = this.mergeUsersArray(input.users);
      changedDomains.push('users');
    }
    if (input.workshop && typeof input.workshop === 'object') {
      this.snapshot.workshop = input.workshop;
      changedDomains.push('workshop');
    }

    const dbVersionMs = this.bumpDbVersion();
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(changedDomains.length > 0 ? changedDomains : ['state']);

    let telegramSync:
      | {
          ok: boolean;
          error?: string;
          pinnedMessageId?: number | null;
          filename?: string;
          uploadedMediaCount?: number;
          jsonOnlyBackup?: boolean;
        }
      | undefined;
    if (input.pushNow) {
      telegramSync = await this.pushMasterSnapshotToTelegram(true, this.lastClientClockHint);
    } else {
      const publishDomains = changedDomains.length > 0 ? changedDomains : ['state'];
      this.markPendingPublish(publishDomains);
    }

    return {
      ok: true,
      dbVersionMs,
      uploadedMediaCount: uploadedMediaCount + Number(telegramSync?.uploadedMediaCount || 0),
      settings: this.snapshot.settings,
      productOverrides: this.snapshot.productOverrides,
      pendingPublish: this.pendingTelegramPublish,
      telegramSync,
    };
  }

  public async uploadImageAsset(params: {
    dataUrl: string;
    filenameHint?: string;
    caption?: string;
  }): Promise<{
    ok: boolean;
    url?: string;
    telegramFileId?: string;
    sha256?: string;
    storedIn?: 'telegram' | 'server_local';
    uploadedNew?: boolean;
    error?: string;
  }> {
    const raw = String(params.dataUrl || '').trim();
    const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([a-zA-Z0-9+/=\r\n]+)$/i);
    if (!match) {
      return {
        ok: false,
        error: 'فرمت فایل ارسالی باید تصویر استاندارد (JPG، PNG، WebP یا GIF) باشد.',
      };
    }
    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2].replace(/[\r\n\s]/g, ''), 'base64');
    if (!buffer.length || buffer.length > 3 * 1024 * 1024) {
      return {
        ok: false,
        error: 'حجم تصویر نباید بیشتر از ۳ مگابایت باشد.',
      };
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const ext = extFromMime(mimeType);
    const safeHint = String(params.filenameHint || 'product-img').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'product-img';
    const filename = `${safeHint}.${ext}`;

    const existing = this.snapshot.mediaBySha[sha256];
    if (existing && existing.telegramFileId) {
      this.writeMediaCache([sha256, existing.telegramFileId], buffer, existing.mimeType, existing.filename);
      return {
        ok: true,
        url: `/api/telegram/db/media/${encodeURIComponent(existing.telegramFileId)}`,
        telegramFileId: existing.telegramFileId,
        sha256,
        storedIn: 'telegram',
        uploadedNew: false,
      };
    }

    const stored = await this.ensureBinaryStoredOnTelegram({
      buffer,
      mimeType,
      filename,
      caption: String(params.caption || `🖼️ تصویر فروشگاه: ${safeHint}`).slice(0, 240),
    });

    if (stored.record?.telegramFileId) {
      this.markPendingPublish(['media']);
      this.saveSnapshotToDisk();
      return {
        ok: true,
        url: `/api/telegram/db/media/${encodeURIComponent(stored.record.telegramFileId)}`,
        telegramFileId: stored.record.telegramFileId,
        sha256,
        storedIn: 'telegram',
        uploadedNew: Boolean(stored.uploadedNew),
      };
    }

    // Fallback when Telegram bot/chat is not connected or unreachable: persist locally in data/telegram-media-cache keyed by SHA-256
    this.writeMediaCache([sha256], buffer, mimeType, filename);
    return {
      ok: true,
      url: `/api/telegram/db/media/${encodeURIComponent(`sha:${sha256}`)}`,
      sha256,
      storedIn: 'server_local',
      uploadedNew: false,
    };
  }

  public async saveVoiceClipMutation(params: {
    clip: VoiceClip;
    skipMasterPin?: boolean;
    productMeta?: { voiceIntroText?: string; voiceUpdatedAt?: string };
  }): Promise<{
    ok: boolean;
    telegramSynced: boolean;
    localCached: boolean;
    deduplicated?: boolean;
    telegramFileId?: string;
    retryAfterSec?: number;
    error?: string;
  }> {
    const clip = params.clip;
    if (!clip || !clip.id || !clip.audioBase64) {
      return { ok: false, telegramSynced: false, localCached: false, error: 'اطلاعات فایل صوتی ناقص است.' };
    }

    const cleanB64 = cleanBase64String(clip.audioBase64);
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0) {
      return { ok: false, telegramSynced: false, localCached: false, error: 'محتوای فایل صوتی خالی است.' };
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const detected = detectAudioFormatFromBuffer(buffer);
    const rawMime = String(clip.mimeType || '').trim().toLowerCase();
    const mimeType =
      rawMime && rawMime !== 'application/octet-stream' && rawMime !== 'audio/*'
        ? rawMime
        : detected?.mimeType || 'audio/mpeg';
    const rawExt = extFromMime(mimeType);
    const ext = rawExt !== 'bin' ? rawExt : detected?.ext || 'mp3';
    const filename = `${clip.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.${ext}`;

    const applyProductMeta = () => {
      if (clip.kind === 'product' && clip.targetId && params.productMeta) {
        const prevOv = this.snapshot.productOverrides[clip.targetId] || {};
        this.snapshot.productOverrides[clip.targetId] = {
          ...prevOv,
          voiceIntroText: params.productMeta.voiceIntroText ?? clip.scriptText ?? prevOv.voiceIntroText,
          voiceUpdatedAt: params.productMeta.voiceUpdatedAt ?? clip.updatedAt ?? prevOv.voiceUpdatedAt,
        };
      }
    };

    const existingClip = this.snapshot.voiceClips[clip.id];
    const existingMedia = this.snapshot.mediaBySha[sha256];
    const reusedTelegramFileId =
      (existingClip && existingClip.sha256 === sha256 && existingClip.telegramFileId) ||
      existingMedia?.telegramFileId ||
      '';
    const reusedTelegramMsgId = existingClip?.telegramMessageId || existingMedia?.telegramMessageId;

    if (reusedTelegramFileId) {
      this.snapshot.voiceClips[clip.id] = {
        id: clip.id,
        kind: clip.kind,
        targetId: clip.targetId,
        scriptText: clip.scriptText || existingClip?.scriptText || '',
        mimeType,
        updatedAt: clip.updatedAt || existingClip?.updatedAt || new Date().toLocaleString('fa-IR'),
        updatedAtMs: clip.updatedAtMs || Date.now(),
        telegramFileId: reusedTelegramFileId,
        telegramMessageId: reusedTelegramMsgId,
        sha256,
        sizeBytes: buffer.length,
      };
      applyProductMeta();
      this.writeMediaCache([sha256, reusedTelegramFileId], buffer, mimeType, filename);
      this.bumpDbVersion();
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(clip.kind === 'product' && params.productMeta ? ['voice', 'products'] : ['voice']);
      if (!params.skipMasterPin) {
        this.scheduleTelegramMasterPush(1800);
      }
      return {
        ok: true,
        telegramSynced: true,
        localCached: true,
        deduplicated: true,
        telegramFileId: reusedTelegramFileId,
      };
    }

    // Save local server cache immediately BEFORE awaiting Telegram network upload so audio is never lost on timeout
    const localKey = `local_voice_${sha256}`;
    this.writeMediaCache([sha256, localKey], buffer, mimeType, filename);
    this.snapshot.voiceClips[clip.id] = {
      id: clip.id,
      kind: clip.kind,
      targetId: clip.targetId,
      scriptText: clip.scriptText || '',
      mimeType,
      updatedAt: clip.updatedAt || new Date().toLocaleString('fa-IR'),
      updatedAtMs: clip.updatedAtMs || Date.now(),
      telegramFileId: '',
      sha256,
      sizeBytes: buffer.length,
    };
    applyProductMeta();
    this.saveSnapshotToDisk();

    const kindFa = clip.kind === 'product' ? 'محصول' : clip.kind === 'tip' ? 'نکته طلایی' : 'هواشناسی';
    const snippet = sanitizeTelegramCaption(clip.scriptText || '', 140);
    const uploadRes = await this.ensureBinaryStoredOnTelegram({
      buffer,
      mimeType,
      filename,
      caption: `🎙️ فایل صوتی ${kindFa} | شناسه: ${clip.targetId}${snippet ? `\n${snippet}` : ''}`,
      retries: 4,
    });

    if (!uploadRes.record || !uploadRes.record.telegramFileId) {
      this.bumpDbVersion();
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(clip.kind === 'product' && params.productMeta ? ['voice', 'products'] : ['voice']);
      const reason = uploadRes.error || 'ارسال فایل صوتی به تلگرام ناموفق بود؛ نسخه موقت روی سرور ذخیره شد.';
      this.lastSyncError = reason;
      return {
        ok: false,
        telegramSynced: false,
        localCached: true,
        retryAfterSec: uploadRes.retryAfterSec,
        error: reason,
      };
    }

    this.snapshot.voiceClips[clip.id] = {
      id: clip.id,
      kind: clip.kind,
      targetId: clip.targetId,
      scriptText: clip.scriptText || '',
      mimeType,
      updatedAt: clip.updatedAt || new Date().toLocaleString('fa-IR'),
      updatedAtMs: clip.updatedAtMs || Date.now(),
      telegramFileId: uploadRes.record.telegramFileId,
      telegramMessageId: uploadRes.record.telegramMessageId,
      sha256,
      sizeBytes: buffer.length,
    };
    applyProductMeta();

    this.bumpDbVersion();
    this.markPendingPublish(['voice']);
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(clip.kind === 'product' && params.productMeta ? ['voice', 'products'] : ['voice']);
    if (!params.skipMasterPin) {
      this.scheduleTelegramMasterPush(2200);
    }

    return {
      ok: true,
      telegramSynced: true,
      localCached: true,
      deduplicated: false,
      telegramFileId: uploadRes.record.telegramFileId,
    };
  }

  public async syncPendingVoiceClipsToTelegram(options?: { limit?: number }): Promise<{
    ok: boolean;
    totalPending: number;
    syncedCount: number;
    failedCount: number;
    missingLocalCacheCount: number;
    remainingPending: number;
    errors: Array<{ clipId: string; targetId: string; error: string; retryAfterSec?: number }>;
  }> {
    const pendingEntries = Object.entries(this.snapshot.voiceClips || {}).filter(
      ([, rec]) => rec && !String(rec.telegramFileId || '').trim()
    );
    const totalPending = pendingEntries.length;
    if (totalPending === 0) {
      return {
        ok: true,
        totalPending: 0,
        syncedCount: 0,
        failedCount: 0,
        missingLocalCacheCount: 0,
        remainingPending: 0,
        errors: [],
      };
    }

    const limit = Math.max(1, Math.min(200, Number(options?.limit) || 60));
    let syncedCount = 0;
    let failedCount = 0;
    let missingLocalCacheCount = 0;
    const errors: Array<{ clipId: string; targetId: string; error: string; retryAfterSec?: number }> = [];

    for (const [clipId, vRec] of pendingEntries.slice(0, limit)) {
      if (!vRec.sha256) {
        missingLocalCacheCount++;
        errors.push({ clipId, targetId: vRec.targetId, error: 'شناسه فایل (SHA256) برای این صوت ثبت نشده است.' });
        continue;
      }
      const existingMedia = this.snapshot.mediaBySha[vRec.sha256];
      if (existingMedia?.telegramFileId) {
        this.snapshot.voiceClips[clipId] = {
          ...vRec,
          telegramFileId: existingMedia.telegramFileId,
          telegramMessageId: existingMedia.telegramMessageId,
        };
        syncedCount++;
        continue;
      }

      const cachedAudio = this.readMediaCache(vRec.sha256) || this.readMediaCache(`local_voice_${vRec.sha256}`);
      if (!cachedAudio || cachedAudio.buffer.length === 0) {
        missingLocalCacheCount++;
        errors.push({
          clipId,
          targetId: vRec.targetId,
          error: 'فایل خام صوت در کش سرور یافت نشد (باید از استودیو مرورگر بازآپلود شود).',
        });
        continue;
      }

      const kindFa = vRec.kind === 'product' ? 'محصول' : vRec.kind === 'tip' ? 'نکته طلایی' : 'هواشناسی';
      const detected = detectAudioFormatFromBuffer(cachedAudio.buffer);
      const mimeType =
        (vRec.mimeType && vRec.mimeType !== 'application/octet-stream' ? vRec.mimeType : '') ||
        detected?.mimeType ||
        cachedAudio.mimeType ||
        'audio/mpeg';
      const ext = extFromMime(mimeType) !== 'bin' ? extFromMime(mimeType) : detected?.ext || 'mp3';
      const snippet = sanitizeTelegramCaption(vRec.scriptText || '', 140);
      const upRes = await this.ensureBinaryStoredOnTelegram({
        buffer: cachedAudio.buffer,
        mimeType,
        filename: `${clipId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}.${ext}`,
        caption: `🎙️ آرشیو صوتی ${kindFa} | شناسه: ${vRec.targetId}${snippet ? `\n${snippet}` : ''}`,
        retries: 4,
      });

      if (upRes.record?.telegramFileId) {
        this.snapshot.voiceClips[clipId] = {
          ...vRec,
          mimeType,
          telegramFileId: upRes.record.telegramFileId,
          telegramMessageId: upRes.record.telegramMessageId,
        };
        syncedCount++;
        if (syncedCount % 5 === 0) {
          this.saveSnapshotToDisk();
        }
      } else {
        failedCount++;
        errors.push({
          clipId,
          targetId: vRec.targetId,
          error: upRes.error || 'آپلود به تلگرام ناموفق بود.',
          retryAfterSec: upRes.retryAfterSec,
        });
        if (upRes.retryAfterSec && upRes.retryAfterSec > 20) {
          break;
        }
      }
    }

    if (syncedCount > 0) {
      this.bumpDbVersion();
      this.markPendingPublish(['voice']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(['voice']);
      this.scheduleTelegramMasterPush(2000);
    }

    const remainingPending = Object.values(this.snapshot.voiceClips || {}).filter(
      (r) => r && !String(r.telegramFileId || '').trim()
    ).length;

    return {
      ok: failedCount === 0 && missingLocalCacheCount === 0,
      totalPending,
      syncedCount,
      failedCount,
      missingLocalCacheCount,
      remainingPending,
      errors: errors.slice(0, 25),
    };
  }

  public async deleteVoiceClipsMutation(params: {
    clipIds?: string[];
    deleteAll?: boolean;
    kind?: 'product' | 'tip' | 'weather';
  }): Promise<{
    ok: boolean;
    deletedClipIds: string[];
    deletedCount: number;
    dbVersionMs: number;
    remainingCount: number;
    error?: string;
  }> {
    return this.withTelegramWriteLock(async () => {
      const voiceClips = this.snapshot.voiceClips || {};
      const validKinds = new Set(['product', 'tip', 'weather']);
      const filterKind =
        params.kind && validKinds.has(params.kind) ? params.kind : undefined;

      let targetIds: string[] = [];
      if (params.deleteAll) {
        targetIds = Object.keys(voiceClips).filter((cid) => {
          const rec = voiceClips[cid];
          if (!rec) return false;
          return filterKind ? rec.kind === filterKind : true;
        });
      } else if (Array.isArray(params.clipIds)) {
        const requested = new Set(
          params.clipIds.map((id) => String(id || '').trim()).filter(Boolean)
        );
        targetIds = Object.keys(voiceClips).filter((cid) => {
          const rec = voiceClips[cid];
          if (!rec) return false;
          if (requested.has(cid)) return true;
          return requested.has(rec.id);
        });
      }

      if (targetIds.length === 0) {
        return {
          ok: true,
          deletedClipIds: [],
          deletedCount: 0,
          dbVersionMs: this.snapshot.dbVersionMs,
          remainingCount: Object.keys(voiceClips).length,
        };
      }

      const deletedMeta: Array<{
        clipId: string;
        kind: 'product' | 'tip' | 'weather';
        targetId: string;
        sha256?: string;
        telegramFileId?: string;
        telegramMessageId?: number;
      }> = [];
      let touchedProduct = false;

      for (const cid of targetIds) {
        const rec = voiceClips[cid];
        if (!rec) continue;
        deletedMeta.push({
          clipId: cid,
          kind: rec.kind,
          targetId: rec.targetId,
          sha256: rec.sha256,
          telegramFileId: rec.telegramFileId,
          telegramMessageId: rec.telegramMessageId,
        });
        delete voiceClips[cid];

        if (rec.kind === 'product' && rec.targetId && this.snapshot.productOverrides?.[rec.targetId]) {
          const prevOv = { ...this.snapshot.productOverrides[rec.targetId] };
          if ('voiceUpdatedAt' in prevOv) {
            delete prevOv.voiceUpdatedAt;
            this.snapshot.productOverrides[rec.targetId] = prevOv;
            touchedProduct = true;
          }
        }
      }

      const tgMessagesToDelete: number[] = [];
      for (const item of deletedMeta) {
        const sha = String(item.sha256 || '').trim();
        const fid = String(item.telegramFileId || '').trim();
        if ((sha || fid) && !this.isMediaStillReferenced(sha, fid)) {
          if (sha && this.snapshot.mediaBySha?.[sha]) {
            delete this.snapshot.mediaBySha[sha];
          }
          if (fid && this.snapshot.mediaByFileId?.[fid]) {
            delete this.snapshot.mediaByFileId[fid];
          }
          this.deleteMediaCacheKeys([
            sha,
            fid,
            sha ? `local_voice_${sha}` : '',
          ]);
          if (typeof item.telegramMessageId === 'number' && item.telegramMessageId > 0) {
            tgMessagesToDelete.push(item.telegramMessageId);
          }
        }
      }

      const dbVersionMs = this.bumpDbVersion();
      this.markPendingPublish(touchedProduct ? ['voice', 'products'] : ['voice']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(touchedProduct ? ['voice', 'products'] : ['voice']);
      this.scheduleTelegramMasterPush(1200);

      try {
        this.deps.onVoiceClipsDeleted?.(
          deletedMeta.map(({ clipId, kind, targetId }) => ({ clipId, kind, targetId }))
        );
      } catch {
        // ignore callback errors
      }

      // Best-effort non-blocking cleanup of deleted audio messages in Telegram backup chat
      const token = (this.deps.getBotToken() || '').trim();
      const targetChatId = this.getTargetChatId();
      if (token && targetChatId && tgMessagesToDelete.length > 0) {
        const uniqueMsgIds = Array.from(new Set(tgMessagesToDelete)).slice(0, 30);
        void (async () => {
          for (const msgId of uniqueMsgIds) {
            try {
              await this.tgApiJson('deleteMessage', { chat_id: targetChatId, message_id: msgId }, 0);
            } catch {
              // ignore Telegram deleteMessage limits (e.g. >48h or already removed)
            }
          }
        })();
      }

      return {
        ok: true,
        deletedClipIds: deletedMeta.map((d) => d.clipId),
        deletedCount: deletedMeta.length,
        dbVersionMs,
        remainingCount: Object.keys(this.snapshot.voiceClips || {}).length,
      };
    });
  }

  public async exportVoiceBundleClips(): Promise<VoiceClip[]> {
    const out: VoiceClip[] = [];
    for (const clipId of Object.keys(this.snapshot.voiceClips || {})) {
      const clip = await this.resolveVoiceClip(clipId).catch(() => null);
      if (clip && clip.audioBase64) {
        out.push(clip);
      }
    }
    return out;
  }

  public async addCustomerReviewMutation(reviewInput: Partial<CustomerReviewItem>): Promise<{
    ok: boolean;
    review?: CustomerReviewItem;
    dbVersionMs?: number;
    error?: string;
  }> {
    return this.withTelegramWriteLock(async () => {
      const name = String(reviewInput.customerName || '').trim().slice(0, 80);
      const comment = String(reviewInput.comment || '').trim().slice(0, 1200);
      if (!name || !comment) {
        return { ok: false, error: 'نام مشتری و متن نظر الزامی است.' };
      }
      const ratingNum = Math.max(1, Math.min(5, Math.round(Number(reviewInput.rating) || 5)));
      const nowMs = Date.now();
      const reviewId =
        typeof reviewInput.id === 'string' && reviewInput.id.trim()
          ? reviewInput.id.trim().slice(0, 64)
          : `rev-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;

      let resolvedPhotoUrl =
        typeof reviewInput.photoDataUrl === 'string' ? reviewInput.photoDataUrl.trim() : undefined;
      if (resolvedPhotoUrl && resolvedPhotoUrl.startsWith('data:image/') && resolvedPhotoUrl.length >= 256) {
        const res = await this.offloadEmbeddedDataUrl(
          resolvedPhotoUrl,
          reviewId,
          `📸 عکس ارسالی مشتری: ${name}`,
          true
        );
        resolvedPhotoUrl = res.value;
      }

      const clubCfg = this.snapshot.settings?.loyaltyClubConfig;
      const autoApprove = clubCfg ? clubCfg.autoApproveReviews !== false : true;

      const created: CustomerReviewItem = {
        id: reviewId,
        customerName: name,
        customerPhoneMasked: reviewInput.customerPhoneMasked
          ? String(reviewInput.customerPhoneMasked).trim().slice(0, 32)
          : undefined,
        provinceCity: reviewInput.provinceCity
          ? String(reviewInput.provinceCity).trim().slice(0, 80)
          : undefined,
        productId: reviewInput.productId ? String(reviewInput.productId).trim().slice(0, 80) : undefined,
        productName: reviewInput.productName ? String(reviewInput.productName).trim().slice(0, 120) : undefined,
        rating: ratingNum,
        comment,
        cropOrPlantName: reviewInput.cropOrPlantName
          ? String(reviewInput.cropOrPlantName).trim().slice(0, 80)
          : undefined,
        photoDataUrl: resolvedPhotoUrl,
        createdAt: reviewInput.createdAt || new Date().toLocaleDateString('fa-IR'),
        createdAtMs: nowMs,
        approved: autoApprove,
        featured: false,
      };

      const existingReviews: CustomerReviewItem[] = Array.isArray(this.snapshot.settings?.customerReviews)
        ? this.snapshot.settings.customerReviews
        : [];
      this.snapshot.settings = {
        ...(this.snapshot.settings || {}),
        customerReviews: [created, ...existingReviews].slice(0, 200),
        updatedAt: new Date().toISOString(),
        updatedAtMs: Math.max(Date.now(), this.snapshot.dbVersionMs + 1000),
      };

      const dbVersionMs = this.bumpDbVersion();
      this.markPendingPublish(['settings']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(['settings']);

      return { ok: true, review: created, dbVersionMs };
    });
  }

  public async addCustomerQuestionMutation(questionInput: {
    customerName?: string;
    category?: string;
    categoryLabel?: string;
    question?: string;
    answer?: string;
    answeredBy?: string;
    showInFaq?: boolean;
    isAdminManual?: boolean;
  }): Promise<{
    ok: boolean;
    question?: CustomerQuestionItem;
    customerQuestions?: CustomerQuestionItem[];
    dbVersionMs?: number;
    error?: string;
  }> {
    return this.withTelegramWriteLock(async () => {
      const qText = String(questionInput?.question || '').trim().slice(0, 1200);
      if (!qText || qText.length < 4) {
        return { ok: false, error: 'لطفاً متن سوال را با جزئیات کامل‌تر وارد کنید.' };
      }
      const customerName = String(questionInput?.customerName || 'مشتری محترم').trim().slice(0, 80) || 'مشتری محترم';
      const allowedCategories = ['orchard', 'houseplants', 'greenhouse', 'soil', 'shipping', 'general'] as const;
      const rawCat = String(questionInput?.category || 'general').trim();
      const category = (allowedCategories as readonly string[]).includes(rawCat)
        ? (rawCat as CustomerQuestionItem['category'])
        : 'general';
      const categoryLabel = String(questionInput?.categoryLabel || 'پرسش و پاسخ تخصصی').trim().slice(0, 60);
      const nowMs = Date.now();
      const manualAnswer = questionInput?.isAdminManual ? String(questionInput?.answer || '').trim().slice(0, 2400) : '';
      const isAnswered = Boolean(questionInput?.isAdminManual && manualAnswer);

      const created: CustomerQuestionItem = {
        id: `q-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        customerName,
        category,
        categoryLabel,
        question: qText,
        answer: manualAnswer || undefined,
        answeredBy: isAnswered
          ? String(
              questionInput?.answeredBy ||
                this.snapshot.settings?.storeName ||
                this.snapshot.settings?.workshopName ||
                'مدیریت فروشگاه'
            )
              .trim()
              .slice(0, 80)
          : undefined,
        status: isAnswered ? 'answered' : 'pending',
        showInFaq: isAnswered ? questionInput?.showInFaq !== false : true,
        createdAt: new Date().toLocaleDateString('fa-IR'),
        createdAtMs: nowMs,
        answeredAt: isAnswered ? new Date().toLocaleDateString('fa-IR') : undefined,
      };

      const existing: CustomerQuestionItem[] = Array.isArray(this.snapshot.settings?.customerQuestions)
        ? this.snapshot.settings.customerQuestions
        : [];
      const nextList = [created, ...existing].slice(0, 300);

      this.snapshot.settings = {
        ...(this.snapshot.settings || {}),
        customerQuestions: nextList,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Math.max(Date.now(), this.snapshot.dbVersionMs + 1000),
      };

      const dbVersionMs = this.bumpDbVersion();
      this.markPendingPublish(['settings']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(['settings']);

      return { ok: true, question: created, customerQuestions: nextList, dbVersionMs };
    });
  }

  public async updateCustomerQuestionMutation(
    id: string,
    patch: {
      answer?: string;
      answeredBy?: string;
      showInFaq?: boolean;
      status?: 'pending' | 'answered';
      question?: string;
      category?: string;
      categoryLabel?: string;
    }
  ): Promise<{
    ok: boolean;
    question?: CustomerQuestionItem;
    customerQuestions?: CustomerQuestionItem[];
    dbVersionMs?: number;
    error?: string;
  }> {
    return this.withTelegramWriteLock(async () => {
      const existing: CustomerQuestionItem[] = Array.isArray(this.snapshot.settings?.customerQuestions)
        ? [...this.snapshot.settings.customerQuestions]
        : [];
      const idx = existing.findIndex((item) => item && item.id === id);
      if (idx === -1) {
        return { ok: false, error: 'سوال مورد نظر یافت نشد.' };
      }
      const prev = existing[idx];
      const nextAnswer = patch.answer !== undefined ? String(patch.answer).trim().slice(0, 2400) : prev.answer;
      const nextStatus: 'pending' | 'answered' =
        patch.status === 'pending' || patch.status === 'answered'
          ? patch.status
          : nextAnswer && nextAnswer.length > 0
          ? 'answered'
          : 'pending';
      const updated: CustomerQuestionItem = {
        ...prev,
        ...(patch.question !== undefined && String(patch.question).trim()
          ? { question: String(patch.question).trim().slice(0, 1200) }
          : {}),
        ...(patch.category !== undefined ? { category: patch.category as CustomerQuestionItem['category'] } : {}),
        ...(patch.categoryLabel !== undefined ? { categoryLabel: String(patch.categoryLabel).trim().slice(0, 60) } : {}),
        answer: nextAnswer || undefined,
        answeredBy:
          patch.answeredBy !== undefined
            ? String(patch.answeredBy).trim().slice(0, 80)
            : prev.answeredBy ||
              this.snapshot.settings?.storeName ||
              this.snapshot.settings?.workshopName ||
              'مدیریت فروشگاه',
        status: nextStatus,
        showInFaq: patch.showInFaq !== undefined ? Boolean(patch.showInFaq) : prev.showInFaq ?? true,
        answeredAt:
          nextStatus === 'answered'
            ? prev.answeredAt || new Date().toLocaleDateString('fa-IR')
            : undefined,
      };
      existing[idx] = updated;

      this.snapshot.settings = {
        ...(this.snapshot.settings || {}),
        customerQuestions: existing,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Math.max(Date.now(), this.snapshot.dbVersionMs + 1000),
      };

      const dbVersionMs = this.bumpDbVersion();
      this.markPendingPublish(['settings']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(['settings']);

      return { ok: true, question: updated, customerQuestions: existing, dbVersionMs };
    });
  }

  public async deleteCustomerQuestionMutation(id: string): Promise<{
    ok: boolean;
    customerQuestions?: CustomerQuestionItem[];
    dbVersionMs?: number;
    error?: string;
  }> {
    return this.withTelegramWriteLock(async () => {
      const existing: CustomerQuestionItem[] = Array.isArray(this.snapshot.settings?.customerQuestions)
        ? this.snapshot.settings.customerQuestions
        : [];
      const nextList = existing.filter((item) => item && item.id !== id);
      if (nextList.length === existing.length) {
        return { ok: false, error: 'سوال مورد نظر یافت نشد.' };
      }

      this.snapshot.settings = {
        ...(this.snapshot.settings || {}),
        customerQuestions: nextList,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Math.max(Date.now(), this.snapshot.dbVersionMs + 1000),
      };

      const dbVersionMs = this.bumpDbVersion();
      this.markPendingPublish(['settings']);
      this.saveSnapshotToDisk();
      this.notifyHostSnapshot();
      this.broadcastSseUpdate(['settings']);

      return { ok: true, customerQuestions: nextList, dbVersionMs };
    });
  }

  public async restoreFullBackupPayload(params: {
    backup: any;
    fallbackVoiceClips?: VoiceClip[];
  }): Promise<{
    ok: boolean;
    restoredVoicesCount: number;
    telegramSync?: { ok: boolean; error?: string; pinnedMessageId?: number | null; filename?: string };
    error?: string;
  }> {
    const raw = params.backup;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, restoredVoicesCount: 0, error: 'ساختار فایل پشتیبان نامعتبر است.' };
    }

    const prevAdminHash = this.snapshot.settings?.adminPasswordHash;
    const prevAdminUser = this.snapshot.settings?.adminUsername;
    const prevVoiceClips = { ...(this.snapshot.voiceClips || {}) };
    const prevGoldenTips = Array.isArray(this.snapshot.goldenTips) ? [...this.snapshot.goldenTips] : [];
    const prevMediaBySha = { ...(this.snapshot.mediaBySha || {}) };
    const prevMediaByFileId = { ...(this.snapshot.mediaByFileId || {}) };
    const prevPinnedHistory = Array.isArray(this.snapshot.pinnedBackups) ? [...this.snapshot.pinnedBackups] : [];
    const prevLeads = Array.isArray(this.snapshot.leads) ? [...this.snapshot.leads] : [];
    const prevStockNotifs = Array.isArray(this.snapshot.stockNotifications) ? [...this.snapshot.stockNotifications] : [];
    const prevNewsletter = Array.isArray(this.snapshot.newsletterSubscribers) ? [...this.snapshot.newsletterSubscribers] : [];
    const prevAuditLogs = Array.isArray(this.snapshot.auditLogs) ? [...this.snapshot.auditLogs] : [];
    const prevTwoFactor = this.snapshot.adminTwoFactor ? { ...this.snapshot.adminTwoFactor } : undefined;

    // Format A: TelegramCloudDbSnapshot (Rostar-telegram-db-*.json / safari-telegram-db-*.json)
    const isTelegramCloudFormat =
      Number(raw.version) === 1 &&
      raw.voiceClips &&
      typeof raw.voiceClips === 'object' &&
      !raw.data;

    if (isTelegramCloudFormat) {
      const normalized = this.normalizeSnapshot(raw);
      if (!normalized.settings.adminPasswordHash && prevAdminHash) {
        normalized.settings.adminPasswordHash = prevAdminHash;
        if (!normalized.settings.adminUsername && prevAdminUser) {
          normalized.settings.adminUsername = prevAdminUser;
        }
      }
      if (Object.keys(normalized.voiceClips || {}).length === 0 && Object.keys(prevVoiceClips).length > 0) {
        normalized.voiceClips = prevVoiceClips;
      }
      normalized.goldenTips = mergeGoldenTipsZeroWipe({
        existingTips: prevGoldenTips,
        incomingTips: normalized.goldenTips,
        voiceRecords: normalized.voiceClips,
      });
      normalized.mediaBySha = { ...prevMediaBySha, ...(normalized.mediaBySha || {}) };
      normalized.mediaByFileId = { ...prevMediaByFileId, ...(normalized.mediaByFileId || {}) };
      if (prevPinnedHistory.length > 0) {
        const mergedHist = new Map<string, PinnedBackupEntry>();
        for (const entry of [...(normalized.pinnedBackups || []), ...prevPinnedHistory]) {
          if (entry?.fileId && !mergedHist.has(entry.fileId)) mergedHist.set(entry.fileId, entry);
        }
        normalized.pinnedBackups = Array.from(mergedHist.values()).slice(0, 15);
      }

      const authoritativeTs = Math.max(Date.now(), this.snapshot.dbVersionMs + 1000, normalized.dbVersionMs + 1000);
      const nowIso = new Date().toISOString();
      normalized.dbVersionMs = authoritativeTs;
      normalized.lastRestoredAtMs = authoritativeTs;
      normalized.updatedAt = nowIso;
      normalized.settings = { ...normalized.settings, updatedAtMs: authoritativeTs, updatedAt: nowIso };
      this.snapshot = normalized;
      if (normalized.telegramPhones) {
        this.deps.mergeUserPhones(normalized.telegramPhones);
      }
    } else {
      // Format B: FullAppBackupSnapshot (safari-biotech-backup)
      const dataSrc = raw.data && typeof raw.data === 'object' ? raw.data : raw;
      const incomingSettings = dataSrc?.settings && typeof dataSrc.settings === 'object' ? dataSrc.settings : {};
      const incomingOverrides =
        dataSrc?.productOverrides && typeof dataSrc.productOverrides === 'object' && !Array.isArray(dataSrc.productOverrides)
          ? dataSrc.productOverrides
          : {};
      const incomingOrders = Array.isArray(dataSrc?.orders) ? filterLegacyOrders(dataSrc.orders) : [];
      const incomingUsers = Array.isArray(dataSrc?.users) ? dataSrc.users : [];
      const incomingWorkshop = dataSrc?.workshopState || dataSrc?.workshop || this.snapshot.workshop;

      const authoritativeTs = Math.max(Date.now(), this.snapshot.dbVersionMs + 1000);
      const nowIso = new Date().toISOString();

      const mergedSettings: Record<string, any> = {
        ...incomingSettings,
        updatedAtMs: authoritativeTs,
        updatedAt: nowIso,
      };
      const incomingAdminPass = typeof mergedSettings.adminPassword === 'string' ? mergedSettings.adminPassword.trim() : '';
      if (incomingAdminPass) {
        mergedSettings.adminPasswordHash = hashPasswordScrypt(incomingAdminPass);
      } else if (prevAdminHash) {
        mergedSettings.adminPasswordHash = prevAdminHash;
        if (!mergedSettings.adminUsername && prevAdminUser) {
          mergedSettings.adminUsername = prevAdminUser;
        }
      }
      delete mergedSettings.adminPassword;

      this.snapshot.settings = sanitizeSettingsUrls(mergedSettings);
      this.snapshot.productOverrides = incomingOverrides;
      this.snapshot.orders = incomingOrders;
      this.snapshot.users = this.mergeUsersArray(incomingUsers);
      this.snapshot.workshop = incomingWorkshop || null;
      this.snapshot.leads = prevLeads;
      this.snapshot.stockNotifications = prevStockNotifs;
      this.snapshot.newsletterSubscribers = prevNewsletter;
      this.snapshot.auditLogs = prevAuditLogs;
      if (prevTwoFactor) {
        this.snapshot.adminTwoFactor = prevTwoFactor;
      }
      this.snapshot.dbVersionMs = authoritativeTs;
      this.snapshot.lastRestoredAtMs = authoritativeTs;
      this.snapshot.updatedAt = nowIso;
    }

    // Restore any inline base64 voice clips included in the backup OR fallbackVoiceClips before pinning
    const candidateClips: VoiceClip[] = [];
    if (Array.isArray(raw?.data?.voiceClips)) {
      candidateClips.push(...raw.data.voiceClips);
    } else if (Array.isArray(raw?.voiceClipsList)) {
      candidateClips.push(...raw.voiceClipsList);
    }
    if (candidateClips.length === 0 && Array.isArray(params.fallbackVoiceClips)) {
      candidateClips.push(...params.fallbackVoiceClips);
    }

    if (candidateClips.length > 0) {
      for (const vc of candidateClips) {
        if (!vc || !vc.id || !vc.audioBase64) continue;
        await this.saveVoiceClipMutation({ clip: vc, skipMasterPin: true }).catch(() => null);
      }
    }

    // Final Zero-Wipe protection for voice clips & golden tips
    if (Object.keys(this.snapshot.voiceClips || {}).length === 0 && Object.keys(prevVoiceClips).length > 0) {
      this.snapshot.voiceClips = prevVoiceClips;
      this.snapshot.mediaBySha = { ...prevMediaBySha, ...(this.snapshot.mediaBySha || {}) };
      this.snapshot.mediaByFileId = { ...prevMediaByFileId, ...(this.snapshot.mediaByFileId || {}) };
    }
    this.snapshot.goldenTips = mergeGoldenTipsZeroWipe({
      existingTips: prevGoldenTips,
      incomingTips: this.snapshot.goldenTips,
      voiceRecords: this.snapshot.voiceClips,
    });

    // Restored backups already represent a saved DB snapshot — never re-upload unchanged product photos alongside JSON
    this.dirtyProductImageIds.clear();
    this.dirtySettingsImageFields.clear();

    this.markWriteActivity(12000);
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(['all', 'restored']);

    const telegramSync = await this.pushMasterSnapshotToTelegram(true).catch((e: any) => ({
      ok: false,
      error: e?.message || 'خطا در پین کردن نسخه بازیابی‌شده در تلگرام',
    }));

    return {
      ok: true,
      restoredVoicesCount: Object.keys(this.snapshot.voiceClips || {}).length,
      telegramSync,
    };
  }

  public async resolveVoiceClip(clipId: string): Promise<VoiceClip | null> {
    let rec = this.snapshot.voiceClips[clipId];
    if (!rec) {
      const targetAttempt = clipId.startsWith('tip_') ? clipId.slice(4) : `tip_${clipId}`;
      rec =
        this.snapshot.voiceClips[targetAttempt] ||
        Object.values(this.snapshot.voiceClips || {}).find(
          (v) => v && (v.id === clipId || `tip_${v.targetId}` === clipId || v.targetId === clipId)
        );
    }
    if (!rec) return null;

    let cached = rec.sha256 ? this.readMediaCache(rec.sha256) : null;
    if (!cached && rec.telegramFileId) {
      cached = await this.downloadTelegramFile(rec.telegramFileId);
    }
    if (!cached || cached.buffer.length === 0) {
      return null;
    }

    return {
      id: rec.id,
      kind: rec.kind,
      targetId: rec.targetId,
      scriptText: rec.scriptText || '',
      audioBase64: cached.buffer.toString('base64'),
      mimeType: rec.mimeType || cached.mimeType || 'audio/mpeg',
      updatedAt: rec.updatedAt || '',
      updatedAtMs: rec.updatedAtMs || Date.now(),
    };
  }

  public getGoldenTipsList(): GoldenTipItem[] {
    const merged = mergeGoldenTipsZeroWipe({
      existingTips: this.snapshot.goldenTips,
      voiceRecords: this.snapshot.voiceClips,
    });
    this.snapshot.goldenTips = merged;
    return merged;
  }

  public saveGoldenTipsMutation(tips: GoldenTipItem[]): {
    ok: boolean;
    tips: GoldenTipItem[];
    dbVersionMs: number;
  } {
    const merged = mergeGoldenTipsZeroWipe({
      existingTips: this.snapshot.goldenTips,
      incomingTips: tips,
      voiceRecords: this.snapshot.voiceClips,
    });
    this.snapshot.goldenTips = merged;
    const dbVersionMs = this.bumpDbVersion();
    this.markPendingPublish(['goldenTips']);
    this.saveSnapshotToDisk();
    this.notifyHostSnapshot();
    this.broadcastSseUpdate(['goldenTips', 'voice']);
    return { ok: true, tips: merged, dbVersionMs };
  }

  public registerRoutes(app: Express, authDeps: TelegramDbRouteAuthDeps = {}): void {
    const noopMiddleware: RequestHandler = (_req, _res, next) => next();
    const adminMw: RequestHandler[] = authDeps.requireAdminBearer ? [authDeps.requireAdminBearer] : [];
    const permMw = (perm: AdminPermissionKey): RequestHandler[] =>
      authDeps.requireAdminBearer && authDeps.requirePermission
        ? [authDeps.requireAdminBearer, authDeps.requirePermission(perm)]
        : adminMw;
    const authRateLimit = authDeps.rateLimiters?.auth || noopMiddleware;
    const publicWriteRateLimit = authDeps.rateLimiters?.publicWrite || noopMiddleware;

    app.get('/api/telegram/db/events', (req: Request, res: Response) => {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof (res as any).flushHeaders === 'function') {
        (res as any).flushHeaders();
      }
      this.sseClients.add(res);
      this.ensureSseHeartbeat();
      res.write(
        `event: connected\ndata: ${JSON.stringify({
          dbVersionMs: this.snapshot.dbVersionMs,
          restoredAtMs: this.snapshot.lastRestoredAtMs || 0,
          updatedAt: this.snapshot.updatedAt,
        })}\n\n`
      );
      req.on('close', () => {
        this.sseClients.delete(res);
      });
    });

    app.get('/api/telegram/db/status', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.json({ ok: true, status: this.getStatus() });
    });

    app.get('/api/telegram/db/version', async (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      await this.syncLatestFromTelegramPinnedIfStale(10000);
      res.json({
        ok: true,
        hasData: this.snapshot.dbVersionMs > 0,
        dbVersionMs: this.snapshot.dbVersionMs,
        updatedAt: this.snapshot.updatedAt,
        lastTelegramSyncAt: this.snapshot.lastTelegramSyncAt,
        pendingPublish: this.pendingTelegramPublish,
      });
    });

    app.get('/api/telegram/db/bootstrap', async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const since = Number(req.query.since || 0) || 0;
      if (since === 0 || req.query.fresh === '1') {
        await this.syncLatestFromTelegramPinnedIfStale(10000);
      }
      res.json(this.getPublicBootstrapPayload(since));
    });

    app.get('/api/telegram/db/golden-tips', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      const tips = this.getGoldenTipsList();
      res.json({ ok: true, count: tips.length, tips });
    });

    app.post('/api/telegram/db/golden-tips', ...permMw('products'), (req: Request, res: Response) => {
      try {
        const incoming = Array.isArray(req.body?.tips) ? req.body.tips : [];
        const result = this.saveGoldenTipsMutation(incoming);
        res.json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ذخیره نکات طلایی در پایگاه داده تلگرام' });
      }
    });

    app.get('/api/telegram/db/voice-index', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.json({ ok: true, entries: this.getVoiceIndex() });
    });

    app.get('/api/telegram/db/voice-clip/:clipId', async (req: Request, res: Response) => {
      try {
        const clipId = decodeURIComponent(String(req.params.clipId || '')).trim();
        if (!clipId) {
          res.status(400).json({ ok: false, error: 'شناسه صوت نامعتبر است.' });
          return;
        }
        const clip = await this.resolveVoiceClip(clipId);
        if (!clip) {
          res.status(404).json({ ok: false, error: 'فایل صوتی در پایگاه داده تلگرام یافت نشد.' });
          return;
        }
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json({ ok: true, clip });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در دریافت فایل صوتی از تلگرام' });
      }
    });

    const allowVoiceStaffMw: RequestHandler[] = authDeps.requireAdminBearer
      ? [
          authDeps.requireAdminBearer,
          (req: Request, res: Response, next) => {
            const session = (req as any).adminSession;
            if (!session) {
              res.status(401).json({ ok: false, error: 'احراز هویت مدیریت الزامی است.' });
              return;
            }
            const allowed: AdminPermissionKey[] = ['products', 'settings', 'production', 'backups', 'telegram'];
            if (
              session.role === 'admin' ||
              (Array.isArray(session.permissions) &&
                session.permissions.some((p: AdminPermissionKey) => allowed.includes(p)))
            ) {
              next();
              return;
            }
            res.status(403).json({ ok: false, error: 'حساب شما مجوز مدیریت صوت‌های تلگرام را ندارد.' });
          },
        ]
      : adminMw;

    app.post('/api/telegram/db/voice-clip', ...allowVoiceStaffMw, async (req: Request, res: Response) => {
      try {
        const { clip, skipMasterPin, productMeta } = req.body || {};
        const result = await this.saveVoiceClipMutation({
          clip,
          skipMasterPin: Boolean(skipMasterPin),
          productMeta: productMeta && typeof productMeta === 'object' ? productMeta : undefined,
        });
        res.status(result.localCached || result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, telegramSynced: false, localCached: false, error: 'خطا در ذخیره صوت در تلگرام' });
      }
    });

    app.post('/api/telegram/db/voice-clip/delete', ...allowVoiceStaffMw, async (req: Request, res: Response) => {
      try {
        const body = req.body || {};
        const singleClipId = typeof body.clipId === 'string' ? body.clipId.trim() : '';
        const rawClipIds: string[] = Array.isArray(body.clipIds)
          ? body.clipIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
          : singleClipId
          ? [singleClipId]
          : [];
        const deleteAll = Boolean(body.deleteAll);
        const kind =
          body.kind === 'product' || body.kind === 'tip' || body.kind === 'weather'
            ? body.kind
            : undefined;

        if (!deleteAll && rawClipIds.length === 0) {
          res.status(400).json({ ok: false, deletedClipIds: [], deletedCount: 0, error: 'شناسه فایل صوتی یا گزینه حذف کامل مشخص نشده است.' });
          return;
        }

        const result = await this.deleteVoiceClipsMutation({
          clipIds: rawClipIds,
          deleteAll,
          kind,
        });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, deletedClipIds: [], deletedCount: 0, error: 'خطا در حذف فایل صوتی از پایگاه داده' });
      }
    });

    app.delete('/api/telegram/db/voice-clip/:clipId', ...allowVoiceStaffMw, async (req: Request, res: Response) => {
      try {
        const clipId = decodeURIComponent(String(req.params.clipId || '')).trim();
        if (!clipId) {
          res.status(400).json({ ok: false, deletedClipIds: [], deletedCount: 0, error: 'شناسه فایل صوتی نامعتبر است.' });
          return;
        }
        const result = await this.deleteVoiceClipsMutation({ clipIds: [clipId] });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, deletedClipIds: [], deletedCount: 0, error: 'خطا در حذف فایل صوتی' });
      }
    });

    app.post('/api/telegram/db/sync-pending-voices', ...allowVoiceStaffMw, async (req: Request, res: Response) => {
      try {
        const limit = Number(req.body?.limit || 60);
        const result = await this.syncPendingVoiceClipsToTelegram({ limit });
        res.status(200).json(result);
      } catch (err: any) {
        res.status(500).json({
          ok: false,
          totalPending: 0,
          syncedCount: 0,
          failedCount: 0,
          missingLocalCacheCount: 0,
          remainingPending: 0,
          errors: [{ clipId: 'sync', targetId: 'all', error: err?.message || 'خطا در همگام‌سازی صوت‌ها با تلگرام' }],
        });
      }
    });

    app.post('/api/telegram/db/media-upload', ...permMw('products'), async (req: Request, res: Response) => {
      try {
        const { dataUrl, filenameHint, prefix, caption } = req.body || {};
        const up = await this.uploadImageAsset({
          dataUrl: String(dataUrl || ''),
          filenameHint: typeof filenameHint === 'string' ? filenameHint : typeof prefix === 'string' ? prefix : undefined,
          caption: typeof caption === 'string' ? caption : undefined,
        });
        res.status(up.ok ? 200 : 400).json(up);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در آپلود تصویر در پایگاه داده تلگرام' });
      }
    });

    app.get('/api/telegram/db/export-voice-bundle', ...permMw('backups'), async (_req: Request, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const clips = await this.exportVoiceBundleClips();
        res.json({ ok: true, count: clips.length, clips });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در استخراج فایل‌های صوتی پشتیبان' });
      }
    });

    app.get('/api/telegram/db/media/:fileId', async (req: Request, res: Response) => {
      try {
        const fileId = decodeURIComponent(String(req.params.fileId || '')).trim();
        if (!fileId) {
          res.status(400).send('Invalid file id');
          return;
        }
        const fileData = await this.downloadTelegramFile(fileId);
        if (!fileData) {
          const fallback = this.resolveMissingMediaFallback(fileId);
          if (fallback) {
            res.setHeader('Content-Type', fallback.mimeType);
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Content-Length', String(fallback.buffer.length));
            res.send(fallback.buffer);
            return;
          }
          res.status(404).json({ ok: false, error: 'فایل در تلگرام یافت نشد.' });
          return;
        }
        res.setHeader('Content-Type', fileData.mimeType || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Content-Length', String(fileData.buffer.length));
        res.send(fileData.buffer);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در بارگذاری فایل از تلگرام' });
      }
    });

    app.post('/api/telegram/db/order', publicWriteRateLimit, (req: Request, res: Response) => {
      try {
        const { action, order, orderNumber } = req.body || {};
        const act: 'upsert' | 'delete' = action === 'delete' ? 'delete' : 'upsert';

        let adminSession: ReturnType<NonNullable<TelegramDbRouteAuthDeps['getAdminSession']>> = null;
        if (authDeps.requireAdminBearer && authDeps.getAdminSession) {
          // Probe admin bearer synchronously if header is present without rejecting non-admin checkout
          const bearer = extractBearerHeaderToken(req);
          if (bearer && !bearer.startsWith('sc1.')) {
            let blocked = false;
            authDeps.requireAdminBearer(req, {
              status: () => ({ json: () => { blocked = true; } }),
            } as any, () => {});
            if (!blocked) {
              adminSession = authDeps.getAdminSession(req);
            }
          }
        }
        const customerClaims = verifyCustomerToken(extractBearerHeaderToken(req));

        if (act === 'delete') {
          if (!adminSession || (adminSession.role !== 'admin' && !adminSession.permissions?.includes('orders'))) {
            res.status(403).json({ ok: false, error: 'حذف سفارش فقط توسط مدیر یا اپراتور مجاز سفارشات امکان‌پذیر است.' });
            return;
          }
          const result = this.saveOrderMutation({ action: 'delete', order, orderNumber });
          res.json(result);
          return;
        }

        if (!order || typeof order !== 'object' || !order.orderNumber) {
          res.status(400).json({ ok: false, error: 'اطلاعات سفارش کامل نیست.' });
          return;
        }

        const cleanOrderNum = String(order.orderNumber).trim().slice(0, 64);
        const normPhone = normalizeIranPhone(order.phoneNumber || '');
        if (!String(order.customerName || '').trim() || normPhone.length < 10) {
          res.status(400).json({ ok: false, error: 'نام مشتری و شماره همراه معتبر (۱۰ رقم یا بیشتر) الزامی است.' });
          return;
        }
        if (!Array.isArray(order.items) || order.items.length === 0 || order.items.length > 100) {
          res.status(400).json({ ok: false, error: 'لیست اقلام سفارش نامعتبر است.' });
          return;
        }

        const existingOrder = (this.snapshot.orders || []).find((o) => o.orderNumber === cleanOrderNum);
        const isStaffOrdersAllowed =
          Boolean(adminSession) && (adminSession!.role === 'admin' || adminSession!.permissions?.includes('orders'));

        if (existingOrder && !isStaffOrdersAllowed) {
          const matchesCustomer =
            customerClaims &&
            ((existingOrder.customerId && existingOrder.customerId === customerClaims.sub) ||
              (customerClaims.phoneNumber &&
                normalizeIranPhone(existingOrder.phoneNumber).slice(-10) ===
                  customerClaims.phoneNumber.slice(-10)));
          if (!matchesCustomer) {
            res.status(403).json({ ok: false, error: 'تغییر سفارش ثبت‌شده فقط توسط مدیریت یا مالک سفارش مجاز است.' });
            return;
          }
          // Authenticated customer can only attach harmless delivery/payment notes; never tamper with status/price/paymentStatus
          const safeCustomerUpdate: CustomerOrder = {
            ...existingOrder,
            paymentReceiptNote:
              typeof order.paymentReceiptNote === 'string'
                ? order.paymentReceiptNote.slice(0, 400)
                : existingOrder.paymentReceiptNote,
            deliveryAddress:
              typeof order.deliveryAddress === 'string' && existingOrder.status === 'registered'
                ? order.deliveryAddress.slice(0, 400)
                : existingOrder.deliveryAddress,
            updatedAtMs: Math.max(Date.now(), Number(existingOrder.updatedAtMs || 0) + 1),
          };
          const result = this.saveOrderMutation({ action: 'upsert', order: safeCustomerUpdate });
          res.json(result);
          return;
        }

        const safeOrderToSave: CustomerOrder = isStaffOrdersAllowed
          ? { ...(order as CustomerOrder), orderNumber: cleanOrderNum, phoneNumber: normPhone }
          : {
              ...(order as CustomerOrder),
              orderNumber: cleanOrderNum,
              phoneNumber: normPhone,
              customerId: customerClaims?.sub || (typeof order.customerId === 'string' ? order.customerId : undefined),
              status: 'registered',
              paymentStatus:
                order.paymentMethod === 'zarinpal' || order.paymentMethod === 'idpay'
                  ? 'pending_gateway'
                  : 'unpaid',
              paymentGatewayRef: undefined,
              trackingNumber: undefined,
              adminNotes: undefined,
              statusHistory: [
                {
                  status: 'registered',
                  timestamp: new Date().toLocaleDateString('fa-IR'),
                  note: 'سفارش توسط مشتری ثبت شد.',
                },
              ],
              updatedAtMs: Date.now(),
            };

        const result = this.saveOrderMutation({ action: 'upsert', order: safeOrderToSave });
        res.json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ذخیره سفارش در پایگاه داده تلگرام' });
      }
    });

    app.post('/api/telegram/db/user', publicWriteRateLimit, (req: Request, res: Response) => {
      try {
        const { user } = req.body || {};
        if (!user || typeof user !== 'object' || !user.phoneNumber) {
          res.status(400).json({ ok: false, error: 'اطلاعات کاربر نامعتبر است.' });
          return;
        }
        const reqRole = String(user.role || '').toLowerCase();
        if (reqRole === 'admin' || reqRole === 'operator') {
          res.status(403).json({
            ok: false,
            error: 'تغییر یا ایجاد حساب مدیریت یا اپراتور فقط از طریق مسیر امن مدیریت مجاز است.',
          });
          return;
        }

        const normPhone = normalizeIranPhone(user.phoneNumber);
        if (normPhone.length < 10) {
          res.status(400).json({ ok: false, error: 'شماره همراه معتبر نیست (مثال: ۰۹۱۵۱۱۸۲۴۹۰).' });
          return;
        }

        const existingMatch = (this.snapshot.users || []).find(
          (u) =>
            (user.id && u.id === user.id) ||
            (normPhone && normalizeIranPhone(u.phoneNumber) === normPhone) ||
            (user.username && u.username && u.username.toLowerCase() === String(user.username).toLowerCase())
        );

        let isStaffUsersAllowed = false;
        const bearer = extractBearerHeaderToken(req);
        if (bearer && !bearer.startsWith('sc1.') && authDeps.requireAdminBearer && authDeps.getAdminSession) {
          let blocked = false;
          authDeps.requireAdminBearer(req, {
            status: () => ({ json: () => { blocked = true; } }),
          } as any, () => {});
          if (!blocked) {
            const sess = authDeps.getAdminSession(req);
            if (sess && (sess.role === 'admin' || sess.permissions?.includes('users'))) {
              isStaffUsersAllowed = true;
            }
          }
        }
        const customerClaims = verifyCustomerToken(bearer);

        if (existingMatch && !isStaffUsersAllowed) {
          const isSelfUpdate =
            customerClaims &&
            (customerClaims.sub === existingMatch.id ||
              (customerClaims.phoneNumber &&
                normalizeIranPhone(existingMatch.phoneNumber).slice(-10) ===
                  customerClaims.phoneNumber.slice(-10)));
          if (!isSelfUpdate) {
            res.status(409).json({
              ok: false,
              error: 'این شماره همراه یا نام کاربری قبلاً ثبت شده است؛ لطفاً وارد حساب خود شوید.',
            });
            return;
          }
        }

        if (!existingMatch && !isStaffUsersAllowed) {
          const cleanPw = String(user.password || '').trim();
          if (cleanPw.length < 4) {
            res.status(400).json({ ok: false, error: 'رمز عبور باید حداقل ۴ کاراکتر باشد.' });
            return;
          }
        }

        const result = this.saveUserMutation({
          ...(user as UserAccount),
          phoneNumber: normPhone,
          role: 'customer',
        });
        const customerToken = issueCustomerToken(result.user);
        res.json({ ...result, customerToken });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ذخیره کاربر در پایگاه داده تلگرام' });
      }
    });

    app.post('/api/telegram/db/user/delete', ...permMw('users'), (req: Request, res: Response) => {
      try {
        const target = String(req.body?.userId || req.body?.phoneNumber || '').trim();
        const result = this.deleteUserMutation(target);
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در حذف کاربر از پایگاه داده تلگرام' });
      }
    });

    app.post('/api/telegram/db/lead', publicWriteRateLimit, (req: Request, res: Response) => {
      try {
        const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
        const message = String(req.body?.message || '').trim().slice(0, 2000);
        const result = this.addContactLeadMutation({
          fullName,
          phoneNumber: String(req.body?.phoneNumber || '').slice(0, 30),
          provinceCity: typeof req.body?.provinceCity === 'string' ? req.body.provinceCity.slice(0, 80) : undefined,
          subject: typeof req.body?.subject === 'string' ? req.body.subject.slice(0, 120) : undefined,
          message,
        });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ثبت پیام در پایگاه داده تلگرام' });
      }
    });

    app.post('/api/telegram/db/stock-notify', publicWriteRateLimit, (req: Request, res: Response) => {
      try {
        const result = this.addStockNotificationMutation({
          productId: String(req.body?.productId || '').slice(0, 80),
          productName: String(req.body?.productName || '').slice(0, 120),
          packageTitle: typeof req.body?.packageTitle === 'string' ? req.body.packageTitle.slice(0, 80) : undefined,
          contact: String(req.body?.contact || req.body?.phoneNumber || '').slice(0, 120),
          customerName: typeof req.body?.customerName === 'string' ? req.body.customerName.slice(0, 100) : undefined,
        });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ثبت درخواست اطلاع‌رسانی موجودی' });
      }
    });

    app.post('/api/telegram/db/newsletter', publicWriteRateLimit, (req: Request, res: Response) => {
      try {
        const result = this.addNewsletterMutation({
          contact: String(req.body?.contact || '').slice(0, 120),
          source: typeof req.body?.source === 'string' ? req.body.source.slice(0, 80) : undefined,
        });
        res.status(result.ok ? 200 : 400).json(result);
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در عضویت خبرنامه' });
      }
    });

    app.post('/api/telegram/db/auth', authRateLimit, (req: Request, res: Response) => {
      try {
        const { identifier, password } = req.body || {};
        const customerCheck = this.verifyCustomerLogin(String(identifier || ''), String(password || ''));
        if (customerCheck.ok && customerCheck.user) {
          const customerToken = issueCustomerToken(customerCheck.user);
          res.json({ ok: true, user: customerCheck.user, customerToken });
          return;
        }
        res.status(401).json({ ok: false, error: 'اطلاعات ورود اشتباه است.' });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در بررسی اطلاعات ورود' });
      }
    });

    app.get('/api/telegram/db/pinned-backups', ...permMw('backups'), async (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const targetChatId = this.getTargetChatId();
      const recorded = Array.isArray(this.snapshot.pinnedBackups) ? [...this.snapshot.pinnedBackups] : [];
      let livePinned: PinnedBackupEntry | null = null;
      const token = (this.deps.getBotToken() || '').trim();
      if (token && targetChatId) {
        try {
          const chatRes = await this.tgApiJson<any>('getChat', { chat_id: targetChatId }, 0);
          const pinned = chatRes.ok ? chatRes.result?.pinned_message : null;
          const doc = pinned?.document;
          const fname = String(doc?.file_name || '');
          if (doc?.file_id && isTelegramDbBackupFilename(fname)) {
            livePinned = {
              fileId: String(doc.file_id),
              messageId: typeof pinned.message_id === 'number' ? pinned.message_id : undefined,
              filename: fname,
              createdAt: pinned.date ? new Date(pinned.date * 1000).toISOString() : new Date().toISOString(),
              summary: 'آخرین پیام پین‌شده فعال در کانال/چت تلگرام',
            };
          }
        } catch {
          // ignore non-fatal telegram lookup failure
        }
      }
      const mergedMap = new Map<string, PinnedBackupEntry>();
      if (livePinned) mergedMap.set(livePinned.fileId, livePinned);
      for (const item of recorded) {
        if (item?.fileId && !mergedMap.has(item.fileId)) {
          mergedMap.set(item.fileId, item);
        }
      }
      if (this.snapshot.pinnedFileId && !mergedMap.has(this.snapshot.pinnedFileId)) {
        mergedMap.set(this.snapshot.pinnedFileId, {
          fileId: this.snapshot.pinnedFileId,
          messageId: this.snapshot.pinnedMessageId ?? undefined,
          filename: 'Rostar-telegram-db-latest.json',
          createdAt: this.snapshot.lastTelegramSyncAt || this.snapshot.updatedAt,
          summary: 'نسخه پین‌شده ذخیره شده روی سرور',
        });
      }
      res.json({
        ok: true,
        targetChatId,
        livePinned,
        backups: Array.from(mergedMap.values()),
      });
    });

    app.post('/api/telegram/db/state', ...adminMw, async (req: Request, res: Response) => {
      try {
        const {
          settings,
          productOverrides,
          orders,
          users,
          workshop,
          pushNow,
          clientFileStamp,
          clientDateTimeLabel,
        } = req.body || {};

        const session = authDeps.getAdminSession ? authDeps.getAdminSession(req) : null;
        if (session && session.role !== 'admin') {
          const perms = new Set(session.permissions || []);
          const hasAnyPerm = (keys: AdminPermissionKey[]) => keys.some((k) => perms.has(k));
          if (settings && !hasAnyPerm(['settings', 'loyalty'])) {
            res.status(403).json({ ok: false, error: 'حساب شما مجوز تغییر تنظیمات را ندارد.' });
            return;
          }
          if (productOverrides && !hasAnyPerm(['products', 'inventory'])) {
            res.status(403).json({ ok: false, error: 'حساب شما مجوز ویرایش محصولات یا موجودی را ندارد.' });
            return;
          }
          if (orders && !hasAnyPerm(['orders'])) {
            res.status(403).json({ ok: false, error: 'حساب شما مجوز تغییر سفارشات را ندارد.' });
            return;
          }
          if (users && !hasAnyPerm(['users'])) {
            res.status(403).json({ ok: false, error: 'حساب شما مجوز تغییر حساب کاربران را ندارد.' });
            return;
          }
          if (workshop && !hasAnyPerm(['production', 'inventory'])) {
            res.status(403).json({ ok: false, error: 'حساب شما مجوز ذخیره داده‌های کارگاه را ندارد.' });
            return;
          }
        }

        const result = await this.saveStateMutation({
          settings,
          productOverrides,
          orders,
          users,
          workshop,
          pushNow: Boolean(pushNow),
          clientFileStamp: typeof clientFileStamp === 'string' ? clientFileStamp : undefined,
          clientDateTimeLabel: typeof clientDateTimeLabel === 'string' ? clientDateTimeLabel : undefined,
        });
        res.json({ ...result, status: this.getStatus() });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در همگام‌سازی کامل با پایگاه داده تلگرام' });
      }
    });

    app.post('/api/telegram/db/pin-master', ...permMw('backups'), async (req: Request, res: Response) => {
      try {
        const { clientFileStamp, clientDateTimeLabel } = req.body || {};
        const result = await this.pushMasterSnapshotToTelegram(true, {
          clientFileStamp: typeof clientFileStamp === 'string' ? clientFileStamp : undefined,
          clientDateTimeLabel: typeof clientDateTimeLabel === 'string' ? clientDateTimeLabel : undefined,
        });
        res.status(result.ok ? 200 : 400).json({
          ...result,
          status: this.getStatus(),
        });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در ارسال فایل جامع به تلگرام مدیر' });
      }
    });

    app.post('/api/telegram/db/restore-from-telegram', ...permMw('backups'), async (req: Request, res: Response) => {
      try {
        const explicitFileId = typeof req.body?.fileId === 'string' ? req.body.fileId : undefined;
        const result = await this.bootstrapFromTelegramPinnedMessage(explicitFileId, true);
        res.status(result.ok ? 200 : 400).json({
          ...result,
          bootstrap: result.restored ? this.getAdminBootstrapPayload(0) : undefined,
        });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در بازیابی از پیام پین‌شده تلگرام' });
      }
    });

    app.post('/api/telegram/db/restore-backup', ...permMw('backups'), async (req: Request, res: Response) => {
      try {
        const { backup, fallbackVoiceClips, gzipBase64 } = req.body || {};
        let decodedBackup = backup;
        if (!decodedBackup && typeof gzipBase64 === 'string' && gzipBase64.trim()) {
          try {
            const buf = Buffer.from(gzipBase64.trim(), 'base64');
            decodedBackup = JSON.parse(decodePossibleGzipJsonBuffer(buf));
          } catch {
            res.status(400).json({ ok: false, error: 'فایل پشتیبان فشرده (Gzip) معتبر نیست.' });
            return;
          }
        }
        const result = await this.restoreFullBackupPayload({
          backup: decodedBackup,
          fallbackVoiceClips: Array.isArray(fallbackVoiceClips) ? fallbackVoiceClips : undefined,
        });
        res.status(result.ok ? 200 : 400).json({
          ...result,
          bootstrap: result.ok ? this.getAdminBootstrapPayload(0) : undefined,
          status: this.getStatus(),
        });
      } catch {
        res.status(500).json({ ok: false, error: 'خطا در بازگردانی فایل پشتیبان' });
      }
    });
  }
}

export function createTelegramCloudDbService(deps: TelegramDbHostDeps): TelegramCloudDatabaseService {
  return new TelegramCloudDatabaseService(deps);
}
