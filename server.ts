import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import express from 'express';
import type { Request, RequestHandler, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  CORE_APP_VERSION,
  CORE_APP_SECTIONS,
  CORE_UPDATE_NOTES,
} from './src/config/coreAppManifest';
import type { AdminPermissionKey, AuditLogEntry, BotReplyLogItem } from './src/types/storefront';
import { createTelegramStoreBotService } from './server/telegramBot';
import {
  createTelegramCloudDbService,
  verifyCustomerToken,
} from './server/telegramDb';
import { registerGithubPagesRoutes, scheduleGithubLiveDbSync } from './server/githubPages';
import {
  buildWebManifestObject,
  resolveBrandingMetadata,
  syncBrandingAssetsFromSettings,
} from './server/brandingAssets';
import { registerIranWeatherRoutes } from './server/iranWeather';
import {
  attachGeminiLiveWebSocketServer,
  listGeminiVoices,
  LIVE_TRANSLATE_LANGUAGES,
  resetGeminiLiveClients,
  synthesizeSpeechToMp3WithGemini4,
  translateSpeechWithGemini4Live,
} from './server/geminiLive';
import { searchPlantProfiles } from './src/data/plantProfiles';

dotenv.config();

const SERVER_SECRETS_FILE = path.resolve(process.cwd(), 'data', 'server-secrets.json');
const SERVER_SECRETS_META_FILE = path.resolve(process.cwd(), 'data', 'server-secrets-meta.json');
const ALLOWLISTED_SECRET_KEYS = [
  'GEMINI_API_KEY',
  'OPENROUTER_API_KEY',
  'OPENROUTER_MODEL',
  'AI_TEXT_PROVIDER',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_ADMIN_CHAT_ID',
  'TELEGRAM_STORAGE_CHAT_ID',
  'GITHUB_TOKEN',
  'GITHUB_OWNER',
  'GITHUB_REPO',
  'PUBLIC_APP_URL',
  'ADMIN_PASSCODE',
  'IG_BUSINESS_ACCOUNT_ID',
  'IG_ACCESS_TOKEN',
  'IG_GRAPH_ACCESS_TOKEN',
  'IG_APP_SECRET',
  'IG_WEBHOOK_VERIFY_TOKEN',
  'ZARINPAL_MERCHANT_ID',
  'ZARINPAL_SANDBOX',
  'IDPAY_API_KEY',
  'IDPAY_SANDBOX',
] as const;
type AllowlistedSecretKey = (typeof ALLOWLISTED_SECRET_KEYS)[number];
const ALLOWLISTED_SECRET_SET = new Set<string>(ALLOWLISTED_SECRET_KEYS);
const FORBIDDEN_SYSTEM_ENV_KEYS = new Set<string>([
  'PATH',
  'NODE_OPTIONS',
  'NODE_ENV',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'PORT',
  'HOST',
  'HOME',
  'SHELL',
  'PWD',
  'USER',
  'TMPDIR',
  'TEMP',
  'TMP',
]);

interface CustomSecretMetaItem {
  key: string;
  label: string;
  description: string;
  isSecret: boolean;
}

function isValidCustomSecretKey(key: string): boolean {
  if (!key || ALLOWLISTED_SECRET_SET.has(key) || FORBIDDEN_SYSTEM_ENV_KEYS.has(key)) return false;
  return /^[A-Z][A-Z0-9_]{2,48}$/.test(key);
}

const initialProcessEnvKeys = new Set<string>(
  ALLOWLISTED_SECRET_KEYS.filter((k) => Boolean(String(process.env[k] || '').trim()))
);
const fileOverriddenKeys = new Set<string>();

function readCustomSecretsMeta(): CustomSecretMetaItem[] {
  try {
    if (!fs.existsSync(SERVER_SECRETS_META_FILE)) return [];
    const raw = fs.readFileSync(SERVER_SECRETS_META_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.key === 'string' && isValidCustomSecretKey(x.key))
      .map((x) => ({
        key: x.key,
        label: String(x.label || x.key).slice(0, 80),
        description: String(x.description || 'کلید اختصاصی تعریف‌شده توسط مدیریت').slice(0, 220),
        isSecret: x.isSecret !== false,
      }));
  } catch {
    return [];
  }
}

function writeCustomSecretsMeta(items: CustomSecretMetaItem[]): void {
  const dir = path.dirname(SERVER_SECRETS_META_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(SERVER_SECRETS_META_FILE, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(SERVER_SECRETS_META_FILE, 0o600);
  } catch {
    // ignore chmod failure
  }
}

function readPersistedSecretsMap(): Record<string, string> {
  try {
    if (!fs.existsSync(SERVER_SECRETS_FILE)) return {};
    const raw = fs.readFileSync(SERVER_SECRETS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const customMetaKeys = new Set(readCustomSecretsMeta().map((m) => m.key));
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if ((ALLOWLISTED_SECRET_SET.has(key) || customMetaKeys.has(key) || isValidCustomSecretKey(key)) && typeof val === 'string' && val.trim()) {
        out[key] = val.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

function loadPersistedServerSecretsIntoEnv(): void {
  const saved = readPersistedSecretsMap();
  for (const [key, val] of Object.entries(saved)) {
    if (val && !FORBIDDEN_SYSTEM_ENV_KEYS.has(key)) {
      process.env[key] = val;
      fileOverriddenKeys.add(key);
    }
  }
}

loadPersistedServerSecretsIntoEnv();

function writePersistedSecretsMap(map: Record<string, string>): void {
  const dir = path.dirname(SERVER_SECRETS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const clean: Record<string, string> = {};
  for (const [key, v] of Object.entries(map)) {
    if ((ALLOWLISTED_SECRET_SET.has(key) || isValidCustomSecretKey(key)) && typeof v === 'string' && v.trim()) {
      clean[key] = v.trim();
    }
  }
  fs.writeFileSync(SERVER_SECRETS_FILE, JSON.stringify(clean, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(SERVER_SECRETS_FILE, 0o600);
  } catch {
    // ignore chmod failures on filesystems that ignore POSIX modes
  }
}

function maskSecretValue(val: string): string {
  const clean = String(val || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-4)}`;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isDist = path.basename(__dirname) === 'dist';
const distDir = isDist ? __dirname : path.resolve(__dirname, 'dist');

function computeDeterministicAppVersion(): string {
  if (process.env.APP_VERSION?.trim()) {
    return process.env.APP_VERSION.trim();
  }
  let bundleFingerprint = '';
  try {
    const distIndex = path.join(distDir, 'index.html');
    if (fs.existsSync(distIndex)) {
      const html = fs.readFileSync(distIndex, 'utf8');
      const assetRefs = html.match(/\/assets\/[a-zA-Z0-9._-]+/g) || [];
      bundleFingerprint = assetRefs.sort().join(',');
    }
  } catch {
    // ignore fs read errors in dev mode
  }
  const digest = crypto
    .createHash('sha1')
    .update(`${CORE_APP_VERSION}|${CORE_APP_SECTIONS.join('|')}|${bundleFingerprint}`)
    .digest('hex')
    .slice(0, 6);
  return `${CORE_APP_VERSION}-${digest}`;
}

function resolveServerPort(): number {
  const portFlagIdx = process.argv.findIndex((a) => a === '--port' || a.startsWith('--port='));
  if (portFlagIdx !== -1) {
    const arg = process.argv[portFlagIdx];
    const raw = arg.includes('=') ? arg.split('=')[1] : process.argv[portFlagIdx + 1];
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

const app = express();
const PORT = resolveServerPort();
const APP_BUILD_VERSION = computeDeterministicAppVersion();

app.use(
  express.json({
    limit: '45mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

function resolveAllowedAdminOrigin(originHeader?: string): string | null {
  const raw = String(originHeader || '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    const configuredUrls = [process.env.PUBLIC_APP_URL, process.env.APP_URL]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    for (const cfg of configuredUrls) {
      try {
        if (new URL(cfg).origin === u.origin) return u.origin;
      } catch {
        // ignore invalid configured URL
      }
    }
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'rostar.ai.studio' ||
      host.endsWith('.github.io') ||
      host.endsWith('.ai.studio') ||
      host.endsWith('.run.app')
    ) {
      return u.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || req.socket?.remoteAddress || 'unknown';
}

function createIpRateLimiter(opts: {
  name: string;
  windowMs: number;
  max: number;
  message: string;
}): RequestHandler {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: any) => {
    const now = Date.now();
    const key = `${opts.name}:${resolveClientIp(req)}`;
    const prev = buckets.get(key) || [];
    const active = prev.filter((t) => now - t < opts.windowMs);
    if (active.length >= opts.max) {
      res.status(429).json({ ok: false, error: opts.message });
      return;
    }
    active.push(now);
    buckets.set(key, active);
    if (buckets.size > 4000) {
      for (const [k, list] of buckets.entries()) {
        if (!list.some((t) => now - t < opts.windowMs)) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

const authRateLimiter = createIpRateLimiter({
  name: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز بود؛ لطفاً ۱۵ دقیقه دیگر دوباره امتحان کنید.',
});

const publicWriteRateLimiter = createIpRateLimiter({
  name: 'public_write',
  windowMs: 5 * 60 * 1000,
  max: 45,
  message: 'تعداد درخواست‌های ثبت‌شده در چند دقیقه اخیر زیاد است؛ لطفاً لحظاتی صبر کنید.',
});

const aiChatRateLimiter = createIpRateLimiter({
  name: 'ai_chat',
  windowMs: 2 * 60 * 1000,
  max: 35,
  message: 'محدودیت موقت ارسال پیام به مشاور؛ لطفاً چند لحظه بعد دوباره ارسال کنید.',
});

const PROTECTED_CORS_PREFIXES = [
  '/admin',
  '/github/',
  '/content-studio/',
  '/workshop/product-files',
  '/bot/review-reply',
  '/bot/instagram/simulate',
  '/bot/instagram/reply-logs',
  '/bot/instagram/connection-status',
  '/bot/instagram/test-connection',
  '/bot/instagram/publish-queued',
  '/social/transcode-mp4',
  '/social/publish',
  '/ai/ask',
  '/ai/consultant-chat',
  '/ai/instagram-content',
  '/ai/social-image',
  '/ai/product-visual',
  '/ai/product-voice',
  '/ai/voice-translate',
  '/ai/test-openrouter',
  '/payments/',
  '/store/',
  '/telegram/db/state',
  '/telegram/db/pin-master',
  '/telegram/db/restore',
  '/telegram/db/pinned-backups',
  '/telegram/db/export-voice-bundle',
  '/telegram/db/golden-tips',
  '/telegram/db/voice-clip',
  '/telegram/db/user',
  '/telegram/db/order',
  '/telegram/db/media-upload',
  '/telegram/configure',
  '/telegram/stop',
  '/telegram/claim-polling',
  '/telegram/test-admin-message',
  '/telegram/refresh-metadata',
  '/telegram/sync-state',
  '/telegram/notify-order',
  '/telegram/notify-order-status',
  '/telegram/verified-phones',
  '/telegram/publish-content',
];

// Enable CORS for public storefront /api/*; restrict protected/staff/mutation endpoints to allowlisted origins
app.use('/api', (req: Request, res: Response, next: any) => {
  const isProtectedCorsRoute = PROTECTED_CORS_PREFIXES.some((prefix) =>
    req.path.startsWith(prefix)
  );
  if (isProtectedCorsRoute) {
    const allowedOrigin = resolveAllowedAdminOrigin(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined
    );
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Cache-Control, Pragma, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const ADMIN_SESSIONS_FILE = path.resolve(process.cwd(), 'data', 'admin-sessions.json');

interface AdminSessionMeta {
  username: string;
  userId: string;
  fullName: string;
  role: 'admin' | 'operator';
  permissions: AdminPermissionKey[];
  expiresAt: number;
}

const ALL_SERVER_PERMISSIONS: AdminPermissionKey[] = [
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

const adminSessions = new Map<string, AdminSessionMeta>();

function loadPersistedAdminSessions(): void {
  try {
    if (!fs.existsSync(ADMIN_SESSIONS_FILE)) return;
    const raw = fs.readFileSync(ADMIN_SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    const now = Date.now();
    for (const [tok, meta] of Object.entries(parsed)) {
      const m = meta as any;
      if (tok && m && typeof m.username === 'string' && typeof m.expiresAt === 'number' && m.expiresAt > now) {
        const role: 'admin' | 'operator' = m.role === 'operator' ? 'operator' : 'admin';
        const permissions: AdminPermissionKey[] = Array.isArray(m.permissions)
          ? m.permissions
          : role === 'admin'
          ? [...ALL_SERVER_PERMISSIONS]
          : ['orders'];
        adminSessions.set(tok, {
          username: m.username,
          userId: String(m.userId || 'usr-admin-vafaii'),
          fullName: String(m.fullName || m.username),
          role,
          permissions,
          expiresAt: m.expiresAt,
        });
      }
    }
  } catch {
    // ignore corrupt session cache
  }
}

function savePersistedAdminSessions(): void {
  try {
    const dir = path.dirname(ADMIN_SESSIONS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const now = Date.now();
    const out: Record<string, AdminSessionMeta> = {};
    for (const [tok, meta] of adminSessions.entries()) {
      if (meta.expiresAt > now) {
        out[tok] = meta;
      }
    }
    fs.writeFileSync(ADMIN_SESSIONS_FILE, JSON.stringify(out, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // ignore non-fatal write failure
  }
}

loadPersistedAdminSessions();

function issueAdminSessionToken(params: {
  username: string;
  userId?: string;
  fullName?: string;
  role?: 'admin' | 'operator';
  permissions?: AdminPermissionKey[];
}): { token: string; expiresAt: number } {
  const now = Date.now();
  for (const [tok, meta] of adminSessions.entries()) {
    if (meta.expiresAt <= now) {
      adminSessions.delete(tok);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = now + ADMIN_SESSION_TTL_MS;
  const role: 'admin' | 'operator' = params.role === 'operator' ? 'operator' : 'admin';
  const permissions: AdminPermissionKey[] =
    role === 'admin'
      ? [...ALL_SERVER_PERMISSIONS]
      : Array.isArray(params.permissions) && params.permissions.length > 0
      ? params.permissions
      : ['orders'];

  adminSessions.set(token, {
    username: params.username,
    userId: params.userId || 'usr-admin-vafaii',
    fullName: params.fullName || params.username,
    role,
    permissions,
    expiresAt,
  });
  savePersistedAdminSessions();
  return { token, expiresAt };
}

function extractBearerToken(req: Request): string {
  const raw = String(req.headers.authorization || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) return '';
  return raw.slice(7).trim();
}

function getRequestAdminSession(req: Request): AdminSessionMeta | null {
  return ((req as any).adminSession as AdminSessionMeta | undefined) || null;
}

function requireAdminBearer(req: Request, res: Response, next: any): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'برای انجام این عملیات احراز هویت مدیریت الزامی است.' });
    return;
  }
  const session = adminSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (session) {
      adminSessions.delete(token);
      savePersistedAdminSessions();
    }
    res.status(401).json({ ok: false, error: 'نشست مدیریت منقضی شده است؛ لطفاً مجدداً رمز مدیریت را وارد کنید.' });
    return;
  }
  (req as any).adminSession = session;
  next();
}

function requirePrimaryAdmin(req: Request, res: Response, next: any): void {
  const session = getRequestAdminSession(req);
  if (!session || session.role !== 'admin') {
    res.status(403).json({ ok: false, error: 'این عملیات فقط توسط مدیر کل مجموعه مجاز است.' });
    return;
  }
  next();
}

function requirePermission(perm: AdminPermissionKey) {
  return (req: Request, res: Response, next: any): void => {
    const session = getRequestAdminSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'احراز هویت مدیریت الزامی است.' });
      return;
    }
    if (session.role === 'admin' || session.permissions.includes(perm)) {
      next();
      return;
    }
    res.status(403).json({ ok: false, error: 'حساب اپراتور شما مجوز دسترسی به این بخش را ندارد.' });
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ ok: true, status: 'ok', version: APP_BUILD_VERSION });
});

function getLiveStoreName(): string {
  try {
    const boot = telegramCloudDb.getPublicBootstrapPayload(0) as Record<string, any>;
    const raw = String(boot?.settings?.storeName || boot?.settings?.workshopName || '').trim();
    if (!raw || /صفری|گروه\s*تولیدی.*مهندس/i.test(raw)) return 'روستار';
    return raw;
  } catch {
    return 'روستار';
  }
}

// Deterministic App Version endpoint based on core sections & core build manifest
app.get('/api/app-version', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    version: APP_BUILD_VERSION,
    coreVersion: CORE_APP_VERSION,
    sections: CORE_APP_SECTIONS,
    releaseNotes: CORE_UPDATE_NOTES,
    appName: getLiveStoreName(),
  });
});

registerIranWeatherRoutes(app, { getStoreName: getLiveStoreName });

// Lazy Google GenAI client initializer so server boots cleanly in any environment
let _aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return _aiClient;
}

const DEFAULT_FREE_OPENROUTER_MODEL = 'openrouter/free';
const FREE_OPENROUTER_CASCADE_MODELS = [
  'openrouter/free',
  'google/gemma-3-27b-it:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'deepseek/deepseek-chat-v3-0324:free',
  'qwen/qwen3-32b:free',
];

const APP_AI_MODEL_CATALOG = [
  {
    id: 'auto',
    provider: 'auto',
    modelId: 'auto',
    label: 'انتخاب هوشمند خودکار بر اساس هر مرحله (پیشنهادی)',
    role: 'انتخاب خودکار بهترین موتور فعال در هر مرحله از تولید محتوا',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا', 'NotebookLM', 'مشاور هوشمند'],
  },
  {
    id: 'gemini:gemini-4-hydrogen',
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    label: 'Google AI Studio · Gemini 4 Hydrogen',
    role: 'موتور اصلی نگارش کپشن، پست تلگرام، چت مشاور و طراحی بصری فروشگاه',
    isFree: false,
    capability: 'text',
    usageAreas: ['استودیو محتوا', 'مشاور باغبانی روستار', 'طراح تصویر', 'اسکریپت صوتی'],
  },
  {
    id: 'gemini:gemini-4-live',
    provider: 'gemini',
    modelId: 'gemini-4-live',
    label: 'Google AI Studio · Gemini 4 Live (صوت زنده و گویندگی هوشمند)',
    role: 'موتور جدید تولید گویندگی استودیویی فارسی و مکالمه صوتی زنده',
    isFree: false,
    capability: 'live_audio',
    usageAreas: ['استودیو جامع ویس صوتی', 'پخش صوتی محصولات و هواشناسی', 'ربات تلگرام'],
  },
  {
    id: 'gemini:gemini-4-neon',
    provider: 'gemini',
    modelId: 'gemini-4-neon',
    label: 'Google AI Studio · Gemini 4 Neon (تحلیل عمیق علمی)',
    role: 'موتور استدلال پیشرفته گوگل برای تدوین اسناد علمی NotebookLM و تحلیل‌های تخصصی',
    isFree: false,
    capability: 'text',
    usageAreas: ['استودیو محتوا (مرحله NotebookLM)', 'تحلیل علمی'],
  },
  {
    id: 'openrouter:openrouter/free',
    provider: 'openrouter',
    modelId: 'openrouter/free',
    label: 'OpenRouter · مسیریاب خودکار رایگان (openrouter/free)',
    role: 'انتخاب خودکار مدل‌های رایگان OpenRouter',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا', 'مشاور هوشمند', 'همه بخش‌های متنی'],
  },
  {
    id: 'openrouter:google/gemma-3-27b-it:free',
    provider: 'openrouter',
    modelId: 'google/gemma-3-27b-it:free',
    label: 'OpenRouter · Google Gemma 3 27B (رایگان)',
    role: 'مناسب تولید هوک، ریلز و پاسخ‌های سریع فارسی',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا (هوک و ریلز)', 'مشاور باغبانی'],
  },
  {
    id: 'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    provider: 'openrouter',
    modelId: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'OpenRouter · Meta Llama 3.3 70B (رایگان)',
    role: 'مناسب نگارش کپشن اینستاگرام، اسلاید کاروسل و پست تلگرام',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا (کپشن و تلگرام)'],
  },
  {
    id: 'openrouter:deepseek/deepseek-chat-v3-0324:free',
    provider: 'openrouter',
    modelId: 'deepseek/deepseek-chat-v3-0324:free',
    label: 'OpenRouter · DeepSeek Chat V3 (رایگان)',
    role: 'مناسب ساختاردهی دقیق Markdown برای Google NotebookLM',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا (NotebookLM)', 'تحلیل فنی'],
  },
  {
    id: 'openrouter:qwen/qwen3-32b:free',
    provider: 'openrouter',
    modelId: 'qwen/qwen3-32b:free',
    label: 'OpenRouter · Qwen 3 32B (رایگان)',
    role: 'مسلط به متون فارسی، تولید محتوای علمی و فنی',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا', 'مشاور هوشمند'],
  },
  {
    id: 'pollinations:openai-fast',
    provider: 'pollinations',
    modelId: 'openai-fast',
    label: 'هوش مصنوعی ابری رایگان بدون نیاز به کلید (Pollinations Fast)',
    role: 'اجرای فوری و کاملاً رایگان در همه مراحل بدون نیاز به API Key',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا', 'پشتیبان همیشه فعال همه بخش‌ها'],
  },
  {
    id: 'pollinations:openai',
    provider: 'pollinations',
    modelId: 'openai',
    label: 'هوش مصنوعی ابری رایگان بدون نیاز به کلید (Pollinations Standard)',
    role: 'مدل متعادل رایگان ابری برای تحلیل، کپشن و اسناد NotebookLM',
    isFree: true,
    capability: 'text',
    usageAreas: ['استودیو محتوا (NotebookLM و کپشن)'],
  },
];

function parseJsonFromAiText(raw: string): any {
  const cleaned = String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const tryParse = (candidate: string) => {
    try {
      return JSON.parse(candidate);
    } catch {
      const noTrailingCommas = candidate.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(noTrailingCommas);
    }
  };
  try {
    return tryParse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return tryParse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('پاسخ مدل ساختار JSON معتبر نداشت.');
  }
}

async function callPollinationsCompletion(params: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  timeoutMs?: number;
}): Promise<{ text: string; modelUsed: string }> {
  const candidateModels = Array.from(
    new Set([String(params.model || '').trim(), 'openai-fast', 'openai'].filter(Boolean))
  );
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: params.prompt });

  let lastErr: any = null;
  for (const modelName of candidateModels) {
    try {
      const resp = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelName,
          messages,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(params.timeoutMs || 22000),
      });
      const rawText = await resp.text();
      if (!resp.ok) {
        throw new Error(`Pollinations HTTP ${resp.status}`);
      }
      let contentText = '';
      try {
        const parsedJson: any = JSON.parse(rawText);
        const msgContent = parsedJson?.choices?.[0]?.message?.content;
        contentText =
          typeof msgContent === 'string'
            ? msgContent.trim()
            : Array.isArray(msgContent)
              ? msgContent.map((p: any) => String(p?.text || '')).join('').trim()
              : '';
        if (!contentText && typeof parsedJson?.text === 'string') {
          contentText = parsedJson.text.trim();
        }
      } catch {
        contentText = rawText.trim();
      }
      if (!contentText) {
        throw new Error('پاسخ خالی از سرویس رایگان ابری');
      }
      return {
        text: contentText,
        modelUsed: `pollinations/${modelName}`,
      };
    } catch (err: any) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('خطا در سرویس رایگان ابری');
}

async function callOpenRouterCompletion(params: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  expectJson?: boolean;
  timeoutMs?: number;
}): Promise<{ text: string; modelUsed: string }> {
  const apiKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('کلید OpenRouter روی سرور تنظیم نشده است.');
  }
  const primaryModel =
    String(params.model || process.env.OPENROUTER_MODEL || DEFAULT_FREE_OPENROUTER_MODEL).trim() ||
    DEFAULT_FREE_OPENROUTER_MODEL;
  const candidateModels = Array.from(
    new Set([primaryModel, ...FREE_OPENROUTER_CASCADE_MODELS])
  ).slice(0, 4);
  const refererUrl =
    String(process.env.PUBLIC_APP_URL || process.env.APP_URL || 'https://rostar.store').trim();

  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: params.prompt });

  const executeSingleModel = async (targetModel: string, useJsonFormat: boolean) => {
    const bodyPayload: Record<string, any> = {
      model: targetModel,
      messages,
    };
    if (useJsonFormat) {
      bodyPayload.response_format = { type: 'json_object' };
    }
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': refererUrl,
        'X-Title': 'Safari Biotechnology Workshop Storefront',
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(params.timeoutMs || 18000),
    });
    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      const errMsg = data?.error?.message || data?.message || `OpenRouter HTTP ${resp.status}`;
      throw new Error(errMsg);
    }
    const rawContent = data?.choices?.[0]?.message?.content;
    const text =
      typeof rawContent === 'string'
        ? rawContent.trim()
        : Array.isArray(rawContent)
          ? rawContent.map((part: any) => String(part?.text || '')).join('').trim()
          : '';
    if (!text) {
      throw new Error('پاسخی از مدل OpenRouter دریافت نشد.');
    }
    return {
      text,
      modelUsed: String(data?.model || targetModel),
    };
  };

  let lastErr: any = null;
  for (const targetModel of candidateModels) {
    try {
      if (params.expectJson) {
        try {
          return await executeSingleModel(targetModel, true);
        } catch (err: any) {
          const msg = String(err?.message || '').toLowerCase();
          if (msg.includes('response_format') || msg.includes('json') || msg.includes('400')) {
            return await executeSingleModel(targetModel, false);
          }
          throw err;
        }
      }
      return await executeSingleModel(targetModel, false);
    } catch (err: any) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('مدل‌های رایگان OpenRouter موقتاً شلوغ هستند.');
}

type UnifiedAiProvider = 'gemini' | 'openrouter' | 'pollinations';

function getConfiguredTextProviderOrder(preferredOverride?: string): UnifiedAiProvider[] {
  const hasGemini = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  const hasOpenRouter = Boolean(String(process.env.OPENROUTER_API_KEY || '').trim());
  const mode = String(preferredOverride || process.env.AI_TEXT_PROVIDER || 'auto')
    .trim()
    .toLowerCase();

  const order: UnifiedAiProvider[] = [];
  if (mode === 'pollinations') {
    order.push('pollinations');
    if (hasOpenRouter) order.push('openrouter');
    if (hasGemini) order.push('gemini');
  } else if (mode === 'openrouter') {
    if (hasOpenRouter) order.push('openrouter');
    if (hasGemini) order.push('gemini');
    order.push('pollinations');
  } else if (mode === 'gemini') {
    if (hasGemini) order.push('gemini');
    if (hasOpenRouter) order.push('openrouter');
    order.push('pollinations');
  } else {
    if (hasGemini) order.push('gemini');
    if (hasOpenRouter) order.push('openrouter');
    order.push('pollinations');
  }
  return order;
}

async function generateTextUnified(params: {
  prompt: string;
  systemInstruction?: string;
  geminiSchema?: any;
  expectJson?: boolean;
  preferredProvider?: string;
  geminiModel?: string;
  openrouterModel?: string;
  pollinationsModel?: string;
  timeoutMs?: number;
  lowThinking?: boolean;
}): Promise<{ text: string; providerUsed: UnifiedAiProvider; modelUsed: string }> {
  const order = getConfiguredTextProviderOrder(params.preferredProvider);
  let lastErr: any = null;

  for (const prov of order) {
    try {
      if (prov === 'pollinations') {
        const resPoll = await callPollinationsCompletion({
          prompt: params.prompt,
          systemInstruction: params.systemInstruction,
          model: params.pollinationsModel,
          timeoutMs: params.timeoutMs || 22000,
        });
        return {
          text: resPoll.text,
          providerUsed: 'pollinations',
          modelUsed: resPoll.modelUsed,
        };
      }

      if (prov === 'openrouter') {
        const resOr = await callOpenRouterCompletion({
          prompt: params.prompt,
          systemInstruction: params.systemInstruction,
          model: params.openrouterModel,
          expectJson: params.expectJson,
          timeoutMs: params.timeoutMs || 20000,
        });
        return {
          text: resOr.text,
          providerUsed: 'openrouter',
          modelUsed: resOr.modelUsed,
        };
      }

      const geminiModelsToTry = Array.from(
        new Set([params.geminiModel || 'gemini-4-hydrogen', 'gemini-4-hydrogen'])
      );

      let geminiLastErr: any = null;
      for (const gm of geminiModelsToTry) {
        try {
          const geminiConfig: Record<string, any> = {};
          if (params.systemInstruction) {
            geminiConfig.systemInstruction = params.systemInstruction;
          }
          if (params.expectJson) {
            geminiConfig.responseMimeType = 'application/json';
          }
          if (params.geminiSchema) {
            geminiConfig.responseSchema = params.geminiSchema;
          }
          if (params.lowThinking && !gm.includes('pro')) {
            geminiConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          const resp = await Promise.race([
            getAiClient().models.generateContent({
              model: gm,
              contents: params.prompt,
              config: Object.keys(geminiConfig).length > 0 ? geminiConfig : undefined,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), params.timeoutMs || 20000)
            ),
          ]);
          const text = (resp.text || '').trim();
          if (!text) throw new Error('EMPTY_GEMINI_RESPONSE');
          return {
            text,
            providerUsed: 'gemini',
            modelUsed: gm,
          };
        } catch (gErr: any) {
          geminiLastErr = gErr;
        }
      }
      throw geminiLastErr || new Error('GEMINI_UNAVAILABLE');
    } catch (err: any) {
      lastErr = err;
      console.warn(`AI provider ${prov} failed, trying fallback if available:`, err?.message || err);
    }
  }
  throw lastErr || new Error('ALL_AI_PROVIDERS_FAILED');
}

// Expert Agronomist & Fertilizer Specialist Persona System Instruction
function buildVermiHorticultureExpertInstruction(brandName: string): string {
  const brand = String(brandName || '').trim() || 'روستار';
  return `
شما «متخصص ارشد خاک‌شناسی، باغبانی، تغذیه گیاهی و فرمولاسیون کودهای زیستی مجموعه ${brand}» هستید.
شما بالاترین سطح تخصص علمی و تجربیات میدانی را در موارد زیر دارا می‌باشید:

۱. اصل اساسی تطابق کامل با سوال کاربر:
- شما باید دقیقاً و منحصراً به محصول، گیاه یا سوالی که کاربر مطرح کرده پاسخ دهید.
- هرگز نباید پاسخ یک محصول (مانند پسته) را برای محصول دیگری (مانند گردو، مرکبات، سیب، انگور، گیاهان آپارتمانی مانند زاموفیلیا و سانسوریا، یا صیفی‌جات گلخانه‌ای) ارائه دهید.

۲. محصولات اختصاصی کارگاه زیست‌فناوری ${brand}:
- «ورمیکمپوست درجه ۱ صادراتی و گلخانه‌ای»: فرآوری بیولوژیک با کرم ایزینیا فوتیدا (Eisenia foetida)، اسید هیومیک بالای ۶٪، C/N ۱۲ تا ۱۵، pH خنثی ۷.۱۵، استاندارد ISIRI 13724.
- «کود کمپوست سنتی غنی‌شده (ترموکود)»: تخمیر هوازی گرمادوست کود گاوی دامی و تفاله قهوه.
- «ورمی‌تی مایع بیولوژیک (Worm Tea)»: عصاره هوادهی‌شده و غلیظ برای محلول‌پاشی برگی و آبیاری قطره‌ای.
- «بستر تخصصی تفاله قهوه و زئولیت»: مناسب گلدان‌های آپارتمانی و گیاهان زینتی.

۳. لحن و هویت:
- فارسی سلیس، احترام‌آمیز، علمی و کاملاً کاربردی برای کشاورزان و باغداران محترم.
- هویت سازمانی: مشاور ارشد تغذیه خاک «${brand}».
`;
}

// AI Assistant endpoint (Admin / Authenticated helper)
app.post('/api/ai/ask', requireAdminBearer, aiChatRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { question, context } = req.body;
    const activeBrand = getLiveStoreName();

    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: 'سوال الزامی است.' });
      return;
    }

    if (getConfiguredTextProviderOrder().length === 0) {
      res.json({
        answer: `کلید هوش مصنوعی (Gemini یا OpenRouter) فعال نیست؛ اما مشاور باغبانی آفلاین کارگاه ${activeBrand} آماده است.`,
        isFallback: true,
      });
      return;
    }

    let prompt = `سوال یا درخواست مشاوره کاربر:\n${question}\n`;
    if (context) {
      prompt += `\nاطلاعات کارگاه، تولیدات و ظرفیت فعلی:\n${JSON.stringify(context, null, 2)}\n`;
    }

    const aiRes = await generateTextUnified({
      prompt,
      systemInstruction: buildVermiHorticultureExpertInstruction(activeBrand),
      timeoutMs: 24000,
    });

    res.json({
      answer: aiRes.text || 'پاسخی از مدل دریافت نشد.',
      isFallback: false,
      providerUsed: aiRes.providerUsed,
      modelUsed: aiRes.modelUsed,
    });
  } catch (error: any) {
    console.error('Error generating AI answer:', error?.message || error);
    res.status(500).json({
      error: 'خطا در ارتباط با سرور هوش مصنوعی',
    });
  }
});

// Virtual Agronomist Text Chat grounded in workshop catalog, plant profiles, & customer weather
app.post('/api/ai/consultant-chat', aiChatRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      message,
      history,
      customerProfile,
      weatherSummary,
      catalogSummary,
      plantKnowledgeSummary,
    } = req.body || {};
    const activeBrand = getLiveStoreName();

    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    if (!cleanMessage) {
      res.status(400).json({ error: 'متن سوال الزامی است.' });
      return;
    }

    const buildGroundedFallbackAnswer = (): string => {
      const loc =
        customerProfile?.city && customerProfile?.province
          ? `${customerProfile.province} (${customerProfile.city})`
          : 'منطقه شما';
      const catalogItems = Array.isArray(catalogSummary) ? catalogSummary : [];
      const plantMatches = Array.isArray(plantKnowledgeSummary) ? plantKnowledgeSummary : [];

      const lines: string[] = [
        `سلام و درود خدمت شما همراه گرامی در ${loc}.`,
      ];

      if (plantMatches.length > 0) {
        const topPlant = plantMatches[0];
        lines.push(
          `برای «${topPlant.name}» (${topPlant.categoryLabel || 'تغذیه تخصصی'}): ${topPlant.instructions || ''} (بهترین زمان: ${topPlant.bestMonthsFa || 'در طول فصل رشد'}).`
        );
      }

      if (/سم|سمپاش|آفت|کنه|شته|سفیدک|قارچ/.test(cleanMessage)) {
        lines.push(
          'اصول طلایی سمپاشی: پیش از سمپاشی، اسیدیته آب را روی ۵.۵ تا ۶.۵ تنظیم کنید، از مویان استاندارد استفاده نمایید، در باد زیر ۱۵ کیلومتر بر ساعت و ساعات خنک صبح یا غروب سمپاشی کنید و هنگام گل‌دهی برای حفظ زنبور عسل احتیاط نمایید.'
        );
      } else if (/کود|ورم|زئولیت|خاک|چالکود|آبیاری/.test(cleanMessage)) {
        lines.push(
          'برای تغذیه اصولی خاک، ترکیب ۷۰ درصد خاک یا کود پایه + ۲۰ تا ۳۰ درصد ورمیکمپوست درجه ۱ + ۵ تا ۱۰ درصد زئولیت شکری (جهت کنترل شوری و حفظ رطوبت) بهترین بازدهی ریشه‌زایی را دارد. پس از مصرف حتماً آبیاری سبک انجام دهید.'
        );
      }

      if (weatherSummary?.temperature !== undefined) {
        lines.push(
          `وضعیت هوای فعلی ${weatherSummary.city || loc}: دما ${Math.round(Number(weatherSummary.temperature))} درجه، رطوبت ${Math.round(Number(weatherSummary.humidity || 0))}٪ و باد ${Math.round(Number(weatherSummary.windSpeed || 0))} کیلومتر بر ساعت است که برای برنامه‌ریزی آبیاری و محلول‌پاشی باید لحاظ شود.`
        );
      }

      if (catalogItems.length > 0) {
        const names = catalogItems.slice(0, 3).map((p: any) => p.name).join('، ');
        lines.push(`محصولات موجود قابل پیشنهاد از کارگاه ${activeBrand}: ${names}.`);
      }

      return lines.join('\n\n');
    };

    if (getConfiguredTextProviderOrder().length === 0) {
      res.json({ reply: buildGroundedFallbackAnswer(), isFallback: true });
      return;
    }

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .map((m: any) => `${m?.role === 'user' ? 'کاربر' : `کارشناس ${activeBrand}`}: ${String(m?.text || '').slice(0, 500)}`)
          .join('\n')
      : '';

    const systemPrompt = `${buildVermiHorticultureExpertInstruction(activeBrand)}
۴. نقش در گفتگوی متنی فروشگاه:
- شما کارشناس ارشد و مشاور مجازی تخصصی و صمیمی مجموعه «${activeBrand}» هستید.
- بر اساس موقعیت جغرافیایی ثبت‌شده مشتری، داده‌های آب‌وهوای زنده شهر او، پروفیل‌های علمی گیاهان موجود در پایگاه دانش برنامه و کاتالوگ واقعی محصولات کارگاه پاسخ بدهید.
- پاسخ‌ها باید دقیق، شماره‌گذاری‌شده یا با نکات کاربردی روشن، کوتاه تا متوسط (حداکثر ۴ پاراگراف خوانا)، بدون زیاده‌گویی و کاملاً عملی باشد.
- در صورت مرتبط بودن، نام دقیق محصول موجود در کارگاه و دوز مصرف واقعی آن را پیشنهاد دهید و همیشه نکات ایمنی (مثل ساعت مناسب سمپاشی یا محلول‌پاشی، pH آب و رطوبت خاک) را گوشزد کنید.`;

    const contextBlock = [
      customerProfile
        ? `پروفایل مشتری: نام=${customerProfile.name || 'کاربر'} | استان و شهر ثبت‌شده=${customerProfile.province || 'نامشخص'} / ${customerProfile.city || 'نامشخص'} | نوع کشت=${customerProfile.farmingType || 'عمومی'}`
        : '',
      weatherSummary
        ? `آب‌وهوای زنده شهر مشتری (${weatherSummary.city || ''}): دما ${weatherSummary.temperature}°C، وضعیت «${weatherSummary.conditionLabel || ''}»، رطوبت ${weatherSummary.humidity}%، باد ${weatherSummary.windSpeed} km/h، احتمال بارش ${weatherSummary.precipitationProbability}%`
        : '',
      Array.isArray(catalogSummary) && catalogSummary.length > 0
        ? `کاتالوگ محصولات موجود کارگاه:\n${catalogSummary
            .slice(0, 10)
            .map((p: any) => `- ${p.name} (${p.categoryLabel}) | ${p.inStock ? 'موجود' : 'ناموجود'} | ${p.priceNote || ''} | ${p.tagline || ''}`)
            .join('\n')}`
        : '',
      Array.isArray(plantKnowledgeSummary) && plantKnowledgeSummary.length > 0
        ? `اطلاعات علمی گیاهان مرتبط از دیتای داخلی سامانه:\n${plantKnowledgeSummary
            .slice(0, 6)
            .map((pl: any) => `- ${pl.name}: ورمیکمپوست ${pl.vermiKgPerUnit || 0} / کمپوست ${pl.compostKgPerUnit || 0} / زئولیت ${pl.zeoliteKgPerUnit || 0} / ورمی‌تی ${pl.liquidTeaLiterPerUnit || 0} در هر ${pl.unitLabel} | زمان: ${pl.bestMonthsFa} | دستورالعمل: ${pl.instructions}`)
            .join('\n')}`
        : '',
      recentHistory ? `تاریخچه گفتگوی اخیر:\n${recentHistory}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const prompt = `${contextBlock}\n\nسوال جدید مشتری:\n${cleanMessage}`;

    try {
      const aiRes = await generateTextUnified({
        prompt,
        systemInstruction: systemPrompt,
        timeoutMs: 16000,
        lowThinking: true,
      });
      const reply = (aiRes.text || '').trim();
      if (reply.length >= 15) {
        res.json({
          reply,
          isFallback: false,
          providerUsed: aiRes.providerUsed,
          modelUsed: aiRes.modelUsed,
        });
        return;
      }
    } catch (aiErr) {
      console.warn('Consultant chat AI fallback used:', aiErr);
    }

    res.json({ reply: buildGroundedFallbackAnswer(), isFallback: true });
  } catch (error: any) {
    console.error('Error in /api/ai/consultant-chat:', error?.message || error);
    res.status(500).json({
      error: 'خطا در پاسخگویی مشاور مجازی',
    });
  }
});

// AI Product Visual Designer & Smart Studio Editor endpoint
app.post('/api/ai/product-visual', requireAdminBearer, requirePermission('products'), async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      productName,
      categoryLabel,
      tagline,
      prompt,
      mode, // 'enhance' | 'generate_svg'
      imageBase64,
      imageMimeType,
    } = req.body || {};

    if (!productName || typeof productName !== 'string') {
      res.status(400).json({ error: 'نام محصول الزامی است.' });
      return;
    }

    const activeBrand = getLiveStoreName();
    const fallbackResponse = () => {
      if (mode === 'generate_svg') {
        const safeTitle = String(productName).slice(0, 36);
        const safeCat = String(categoryLabel || `محصولات زیست‌فناوری ${activeBrand}`).slice(0, 28);
        const safeTag = String(tagline || 'کیفیت تضمینی کارگاه').slice(0, 44);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#064e3b"/>
      <stop offset="55%" stop-color="#047857"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="bag" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fafaf9"/>
      <stop offset="100%" stop-color="#e7e5e4"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#bg)"/>
  <circle cx="670" cy="120" r="140" fill="#10b981" opacity="0.16"/>
  <circle cx="130" cy="500" r="170" fill="#f59e0b" opacity="0.14"/>
  <rect x="230" y="95" width="340" height="410" rx="34" fill="url(#bag)" stroke="#d6d3d1" stroke-width="4"/>
  <rect x="260" y="130" width="280" height="82" rx="18" fill="#065f46"/>
  <text x="400" y="178" font-family="sans-serif" font-size="22" font-weight="bold" fill="#fde68a" text-anchor="middle">${safeCat}</text>
  <circle cx="400" cy="305" r="76" fill="#ecfdf5" stroke="#10b981" stroke-width="5"/>
  <path d="M400 250 C432 276 436 320 400 352 C364 320 368 276 400 250 Z" fill="#059669"/>
  <text x="400" y="425" font-family="sans-serif" font-size="24" font-weight="bold" fill="#1c1917" text-anchor="middle">${safeTitle}</text>
  <text x="400" y="462" font-family="sans-serif" font-size="16" fill="#57534e" text-anchor="middle">${safeTag}</text>
  <rect x="280" y="520" width="240" height="40" rx="20" fill="#f59e0b"/>
  <text x="400" y="546" font-family="sans-serif" font-size="17" font-weight="bold" fill="#1c1917" text-anchor="middle">کارگاه زیست‌فناوری ${activeBrand}</text>
</svg>`;
        res.json({ mode: 'generate_svg', svg, isFallback: true });
        return;
      }
      res.json({
        mode: 'enhance',
        brightness: 1.06,
        contrast: 1.12,
        saturate: 1.16,
        warmth: 0.06,
        badgeText: String(prompt || `تضمین کیفیت ${activeBrand}`).slice(0, 26),
        accentHex: '#059669',
        isFallback: true,
      });
    };

    if (getConfiguredTextProviderOrder().length === 0) {
      fallbackResponse();
      return;
    }

    const withTimeout = <T>(promise: Promise<T>, ms = 10000): Promise<T> =>
      Promise.race([
        promise,
        new Promise<T>((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), ms)),
      ]);

    if (mode === 'generate_svg') {
      const textPrompt = `You are a commercial packaging & agricultural studio vector designer.
Design a clean, vibrant, high-contrast 4:3 commercial product illustration in pure SVG (width="800" height="600" viewBox="0 0 800 600") for an Iranian organic bio-fertilizer workshop store.
Product Name (Persian): ${productName}
Category: ${categoryLabel || ''}
Tagline: ${tagline || ''}
Manager Creative Instruction: ${prompt || 'طراحی بسته‌بندی حرفه‌ای کشاورزی با تم سبز زمردی و طلایی'}

Rules:
- Output ONLY raw valid <svg ...>...</svg> markup. Do NOT wrap in markdown code fences.
- Use clean Persian-friendly typography (sans-serif/Tahoma) or crisp geometric agricultural visuals (fertilizer bag/jug, organic granules, leaves, golden quality ribbon) avoiding garbled characters.
- No external URLs or <image> tags. Use rich SVG gradients, shapes, and lighting highlights.`;

      try {
        const aiRes = await generateTextUnified({
          prompt: textPrompt,
          timeoutMs: 14000,
        });
        const svgMatch = (aiRes.text || '').match(/<svg[\s\S]*<\/svg>/i);
        if (svgMatch) {
          res.json({ mode: 'generate_svg', svg: svgMatch[0], isFallback: false, providerUsed: aiRes.providerUsed });
          return;
        }
      } catch (err) {
        console.warn('AI generate_svg timeout/error, using crisp SVG fallback:', err);
      }
      fallbackResponse();
      return;
    }

    // Enhance / Edit existing product image studio style using Gemini multimodal understanding
    const parts: any[] = [];
    if (imageBase64 && typeof imageBase64 === 'string') {
      parts.push({
        inlineData: {
          data: imageBase64,
          mimeType: imageMimeType || 'image/jpeg',
        },
      });
    }
    parts.push({
      text: `Analyze this product "${productName}" (${categoryLabel || ''}) and the manager's photo editing instruction: "${prompt || 'بهبود نور و کیفیت استودیویی و افزودن برچسب کیفیت'}".
Return strictly a JSON object with studio enhancement parameters:
{
  "brightness": number between 0.9 and 1.25,
  "contrast": number between 0.95 and 1.3,
  "saturate": number between 0.9 and 1.35,
  "warmth": number between -0.15 and 0.2,
  "accentHex": hex color like "#059669" or "#d97706",
  "badgeText": short Persian ribbon badge label max 24 chars (e.g. "درجه ۱ صادراتی"),
  "bottomCaption": short Persian studio caption max 36 chars
}`,
    });

    try {
      let parsed: any = null;
      if (imageBase64 && typeof imageBase64 === 'string' && process.env.GEMINI_API_KEY) {
        const response = await withTimeout(
          getAiClient().models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: { parts },
            config: {
              responseMimeType: 'application/json',
            },
          }),
          8000
        );
        parsed = parseJsonFromAiText(response.text || '{}');
      } else {
        const aiRes = await generateTextUnified({
          prompt: parts[parts.length - 1].text,
          expectJson: true,
          timeoutMs: 12000,
        });
        parsed = parseJsonFromAiText(aiRes.text || '{}');
      }

      res.json({
        mode: 'enhance',
        brightness: Number(parsed.brightness) || 1.06,
        contrast: Number(parsed.contrast) || 1.12,
        saturate: Number(parsed.saturate) || 1.15,
        warmth: Number(parsed.warmth) || 0.04,
        accentHex: typeof parsed.accentHex === 'string' ? parsed.accentHex : '#059669',
        badgeText: typeof parsed.badgeText === 'string' ? parsed.badgeText : `تضمین کیفیت ${activeBrand}`,
        bottomCaption: typeof parsed.bottomCaption === 'string' ? parsed.bottomCaption : '',
        isFallback: false,
      });
      return;
    } catch (err) {
      console.warn('AI enhance timeout/error, using crisp studio fallback:', err);
      fallbackResponse();
      return;
    }
  } catch (error: any) {
    console.error('Error in /api/ai/product-visual:', error?.message || error);
    res.status(500).json({
      error: 'خطا در پردازش هوش مصنوعی تصویر',
    });
  }
});

const productVoiceCache = new Map<
  string,
  { audioBase64: string; mimeType: string; scriptText: string; modelUsed?: string; voiceName?: string; createdAt: number }
>();

async function synthesizeSpeechToMp3Buffer(params: {
  scriptText: string;
  mode?: string;
  voiceName?: string;
  storeName?: string;
  voiceEngine?: 'gemini-4-live';
}) {
  return synthesizeSpeechToMp3WithGemini4({
    ...params,
    voiceEngine: 'gemini-4-live',
  });
}

// Public Gemini 4 Live preset voices & supported Live Translate languages
app.get('/api/ai/voices', async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { voices, fromApi } = await listGeminiVoices();
    res.json({
      ok: true,
      fromApi,
      liveModel: 'gemini-4-live',
      ttsModels: ['gemini-4-live'],
      voices,
      translateLanguages: LIVE_TRANSLATE_LANGUAGES,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در دریافت لیست صداهای Gemini 4 Live' });
  }
});

// Speech-to-Speech Translation & Dubbing via Gemini 4 Live Translate
app.post('/api/ai/voice-translate', aiChatRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const { audioBase64, mimeType, sourceText, targetLanguageCode, voiceName } = req.body || {};
    if (!targetLanguageCode || typeof targetLanguageCode !== 'string') {
      res.status(400).json({ ok: false, error: 'کد زبان مقصد الزامی است.' });
      return;
    }
    const result = await translateSpeechWithGemini4Live({
      audioBase64: typeof audioBase64 === 'string' ? audioBase64 : undefined,
      mimeType: typeof mimeType === 'string' ? mimeType : undefined,
      sourceText: typeof sourceText === 'string' ? sourceText : undefined,
      targetLanguageCode,
      voiceName: typeof voiceName === 'string' ? voiceName : undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json(result);
  } catch (error: any) {
    console.error('Error in /api/ai/voice-translate:', error?.message || error);
    res.status(500).json({ ok: false, error: 'خطا در ترجمه صوتی با Gemini 4 Live Translate' });
  }
});

const requireAdminOrPublicWeatherVoice: RequestHandler = (req, res, next) => {
  if (req.body?.mode === 'weather') {
    aiChatRateLimiter(req, res, next);
    return;
  }
  requireAdminBearer(req, res, next);
};

// AI Natural Persian Voice Introduction, Golden Tip Narration & Agricultural Weather Report endpoint (Gemini 4 Live + TTS)
app.post('/api/ai/product-voice', requireAdminOrPublicWeatherVoice, async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      productId,
      productName,
      categoryLabel,
      tagline,
      description,
      highlights,
      specs,
      priceSummary,
      customScriptText,
      mode = 'product',
      voiceName,
      storeName: bodyStoreName,
    } = req.body || {};

    const activeBrand =
      typeof bodyStoreName === 'string' &&
      bodyStoreName.trim() &&
      !/صفری|گروه\s*تولیدی.*مهندس/i.test(bodyStoreName.trim())
        ? bodyStoreName.trim()
        : getLiveStoreName();

    const cleanCustomScript = typeof customScriptText === 'string' ? customScriptText.trim() : '';

    if ((!productName || typeof productName !== 'string') && cleanCustomScript.length < 10) {
      res.status(400).json({ error: 'نام محصول یا متن معرفی صوتی الزامی است.' });
      return;
    }

    const safeHighlights = Array.isArray(highlights) ? highlights.slice(0, 4) : [];
    const safeSpecs = Array.isArray(specs)
      ? specs.slice(0, 4).map((s: any) => `${s?.label || ''}: ${s?.value || ''}`)
      : [];

    const buildProductSpecificFallback = () => {
      if (cleanCustomScript.length >= 10) {
        return cleanCustomScript;
      }
      if (mode === 'weather') {
        const cleanWeatherDesc = String(description || tagline || '')
          .replace(/°C/gi, ' درجه سانتی‌گراد')
          .replace(/km\/h/gi, ' کیلومتر در ساعت')
          .replace(/%/g, ' درصد')
          .trim();
        const advText = safeHighlights
          .slice(0, 2)
          .map((h) => String(h).replace(/km\/h/gi, 'کیلومتر در ساعت').replace(/%/g, ' درصد'))
          .join(' و ');
        return `سلام و درود خدمت همراهان گرامی ${activeBrand}. گزارش هواشناسی و توصیه باغبانی امروز برای منطقه ${productName} آماده است. ${cleanWeatherDesc ? cleanWeatherDesc + '.' : ''} ${advText ? 'مهم‌ترین اقدام‌های امروز شامل ' + advText + ' می‌باشد.' : ''}`;
      }
      const cleanDesc = String(description || tagline || '')
        .replace(/pH/gi, 'میزان اسیدیته')
        .replace(/EC/gi, 'شوری')
        .replace(/dS\/m/gi, 'دسی‌زیمنس بر متر')
        .replace(/%/g, ' درصد')
        .trim();
      const hText = safeHighlights
        .slice(0, 2)
        .map((h) => String(h).replace(/pH/gi, 'میزان اسیدیته').replace(/EC/gi, 'شوری').replace(/%/g, ' درصد'))
        .join(' و ');
      return `سلام و درود خدمت شما همراه عزیز ${activeBrand}. محصول «${productName}» از دسته ${categoryLabel || 'محصولات تخصصی کشاورزی'} آماده عرضه است. ${cleanDesc ? cleanDesc.slice(0, 180) + '.' : ''} ${hText ? 'از مهم‌ترین ویژگی‌های این محصول می‌توان به ' + hText + ' اشاره کرد.' : ''} ${priceSummary ? 'بسته‌بندی‌های قابل سفارش شامل ' + priceSummary + ' می‌باشد.' : ''}`;
    };

    const hasAnyTextProvider = getConfiguredTextProviderOrder().length > 0;

    if (!process.env.GEMINI_API_KEY && mode !== 'script_only') {
      const fallbackScript = buildProductSpecificFallback();
      res.status(503).json({
        error: 'سرویس تولید صدای هوش مصنوعی (Gemini TTS) در سرور پیکربندی نشده است.',
        scriptText: fallbackScript,
      });
      return;
    }

    const generateProductScriptWithAi = async (): Promise<{ scriptText: string; isFallback: boolean }> => {
      if (!hasAnyTextProvider) {
        return { scriptText: buildProductSpecificFallback(), isFallback: true };
      }
      const scriptPrompt =
        mode === 'weather'
          ? `شما کارشناس هواشناسی کشاورزی و مشاور باغبانی آقا در مجموعه «${activeBrand}» هستید.
بر اساس اطلاعات زنده هواشناسی زیر، یک گزارش صوتی کوتاه، گرم، دقیق و کاربردی به فارسی معیار (حدود ۶۵ تا ۹۰ کلمه) بنویسید تا کشاورز و باغدار بداند امروز دقیقاً چه اقدام باغبانی یا کوددهی باید انجام دهد:
اطلاعات هواشناسی شهر و منطقه: ${productName} (${categoryLabel || ''})
خلاصه وضعیت فعلی و پیش‌بینی: ${String(description || tagline || '').slice(0, 500)}
توصیه‌های فنی امروز: ${safeHighlights.join(' | ')}

قواعد:
۱. فقط متن گفتاری آماده خواندن بنویسید؛ بدون بولت، ایموجی و مارک‌داون.
۲. به دمای هوا، رطوبت یا باد و وضعیت خاک اشاره کنید و دقیقاً راهنمایی کنید امروز برای آبیاری، محلول‌پاشی ورمی‌تی یا چالکود ورمیکمپوست مناسب است یا نه.
۳. از کلمات یا نمادهای انگلیسی مثل °C یا km/h یا % یا ET0 استفاده نکنید؛ مثلاً بنویسید «درجه سانتی‌گراد»، «کیلومتر در ساعت» و «درصد».`
          : mode === 'tip'
          ? `شما مشاور ارشد کشاورزی و باغبانی آقا در مجموعه «${activeBrand}» هستید.
متن زیر را به صورت یک گفتار صوتی کوتاه، گرم، طبیعی و روان به فارسی معیار برای شنونده بازنویسی کنید (فقط متن گفتاری بدون بولت، ایموجی و علائم انگلیسی):
عنوان: ${productName}
دسته‌بندی: ${categoryLabel || ''}
توضیحات: ${String(description || tagline || '').slice(0, 400)}`
          : `شما یک مشاور و فروشنده حرفه‌ای آقا در فروشگاه محصولات کشاورزی و کودهای زیستی «${activeBrand}» هستید.
یک متن معرفی صوتی کوتاه، اختصاصی، صمیمی و کاملاً متناسب با همین محصول بنویسید (حدود ۶۰ تا ۸۵ کلمه، فقط متن گفتاری آماده خواندن).

اطلاعات اختصاصی همین محصول:
- نام محصول: ${productName}
- دسته‌بندی: ${categoryLabel || ''}
- شعار کوتاه: ${tagline || ''}
- توضیحات: ${String(description || '').slice(0, 350)}
- مزایای کلیدی: ${safeHighlights.join(' | ')}
- مشخصات آزمایشگاهی: ${safeSpecs.join(' | ')}
- بسته‌بندی و قیمت: ${priceSummary || ''}

قواعد بسیار مهم:
۱. متن باید ۱۰۰ درصد اختصاصی برای «${productName}» باشد و از جملات تکراری و کلیشه‌ای عمومی استفاده نکنید.
۲. فقط متن گفتاری خالص بنویسید؛ بدون بولت، بدون ایموجی، بدون ستاره یا علامت مارک‌داون.
۳. از کلمات انگلیسی و علائم فنی مثل pH، EC، dS/m یا اسلش استفاده نکنید؛ مثلاً به جای pH بنویسید «میزان اسیدیته»، به جای EC بنویسید «شوری و هدایت الکتریکی» و به جای % بنویسید «درصد».
۴. با سلام گرم شروع کنید، کاربرد دقیق و ۲ مزیت منحصربه‌فرد همین محصول را بگویید و شنونده را به ثبت سفارش راهنمایی کنید.`;

      try {
        const aiRes = await generateTextUnified({
          prompt: scriptPrompt,
          timeoutMs: 9000,
          lowThinking: true,
        });
        const generated = (aiRes.text || '')
          .replace(/^[ \t]*(?:دستور(?:ات)?\s*(?:لحن|صوت|صدا|گوینده|اجرا)?|لحن\s*(?:صدا|گوینده|اجرا|بیان)?|سبک\s*(?:بیان|اجرا)?|tone|style|voice|delivery)[ \t]*[:：\-][^\n]*$/gim, '')
          .replace(/^[ \t]*(?:گوینده|راوی|اسکریپت|speaker|narrator|script)[ \t]*[:：\-][ \t]*/gim, '')
          .replace(/\[[^\]]{1,120}\]/g, ' ')
          .replace(/[*#_`•]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (generated.length >= 35) {
          return { scriptText: generated, isFallback: false };
        }
      } catch (scriptErr) {
        console.warn('Voice script generation fallback used:', scriptErr);
      }
      return { scriptText: buildProductSpecificFallback(), isFallback: true };
    };

    if (mode === 'script_only') {
      const scriptOut = await generateProductScriptWithAi();
      res.json({ scriptText: scriptOut.scriptText, isFallback: scriptOut.isFallback });
      return;
    }

    const safeVoiceName = typeof voiceName === 'string' && voiceName.trim() ? voiceName.trim() : 'Charon';
    const safeVoiceEngine = 'gemini-4-live' as const;

    const cacheKey = JSON.stringify({
      v: 'v3-gemini4-live-verbatim',
      mode,
      storeName: activeBrand,
      productId: productId || productName,
      productName,
      categoryLabel,
      cleanCustomScript,
      priceSummary: cleanCustomScript ? '' : priceSummary,
      voiceName: safeVoiceName,
      voiceEngine: safeVoiceEngine,
    });

    const cached = productVoiceCache.get(cacheKey);
    if (cached && Date.now() - cached.createdAt < 1000 * 60 * 60 * 6) {
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        scriptText: cached.scriptText,
        modelUsed: cached.modelUsed || 'gemini-4-live',
        voiceName: cached.voiceName || safeVoiceName,
        cached: true,
      });
      return;
    }

    const rawVoiceText =
      cleanCustomScript.length >= 10
        ? cleanCustomScript.replace(/[*#_`•]/g, '').trim()
        : buildProductSpecificFallback();
    const scriptText = rawVoiceText.replace(/[*#_`•]/g, '').trim();

    const ttsResult = await synthesizeSpeechToMp3Buffer({
      scriptText,
      mode,
      voiceName: safeVoiceName,
      storeName: activeBrand,
      voiceEngine: 'gemini-4-live',
    });
    if (!ttsResult.ok) {
      res.status(ttsResult.status).json({
        error: ttsResult.error,
        code: ttsResult.code,
        retryable: ttsResult.retryable,
        retryAfterSec: ttsResult.retryAfterSec,
        scriptText,
      });
      return;
    }

    if (productVoiceCache.size > 60) {
      const oldestKey = productVoiceCache.keys().next().value;
      if (oldestKey) productVoiceCache.delete(oldestKey);
    }
    productVoiceCache.set(cacheKey, {
      audioBase64: ttsResult.audioBase64,
      mimeType: ttsResult.mimeType,
      scriptText,
      modelUsed: ttsResult.modelUsed,
      voiceName: ttsResult.voiceName,
      createdAt: Date.now(),
    });

    res.json({
      audioBase64: ttsResult.audioBase64,
      mimeType: ttsResult.mimeType,
      scriptText,
      modelUsed: ttsResult.modelUsed,
      voiceName: ttsResult.voiceName,
      cached: false,
    });
  } catch (error: any) {
    console.error('Error in /api/ai/product-voice:', error?.message || error);
    res.status(500).json({
      error: 'خطا در تولید معرفی صوتی',
    });
  }
});

// Telegram Store Bot & Mini App Backend Service
const telegramStoreBot = createTelegramStoreBotService({
  getAgriculturalWeather: async (province: string, city: string) => {
    const resp = await fetch(
      `http://127.0.0.1:${PORT}/api/weather?province=${encodeURIComponent(province || 'خراسان رضوی')}&city=${encodeURIComponent(city || 'گلبهار')}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!resp.ok) {
      throw new Error('Weather lookup failed');
    }
    return resp.json();
  },
  getConsultantReply: async (question: string, ctx?: { city?: string; province?: string }) => {
    const matches = searchPlantProfiles(question).slice(0, 4).map((pl) => ({
      name: pl.name,
      categoryLabel: pl.categoryLabel,
      instructions: pl.scientificDose.instructions,
      bestMonthsFa: pl.scientificDose.bestMonthsFa,
      vermiKgPerUnit: pl.scientificDose.vermiKgPerUnit,
      compostKgPerUnit: pl.scientificDose.compostKgPerUnit,
      zeoliteKgPerUnit: pl.scientificDose.zeoliteKgPerUnit,
      liquidTeaLiterPerUnit: pl.scientificDose.liquidTeaLiterPerUnit,
      unitLabel: pl.scientificDose.unitLabel,
    }));
    const resp = await fetch(`http://127.0.0.1:${PORT}/api/ai/consultant-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: question,
        customerProfile: {
          province: ctx?.province || 'خراسان رضوی',
          city: ctx?.city || 'گلبهار',
        },
        plantKnowledgeSummary: matches,
      }),
      signal: AbortSignal.timeout(16000),
    });
    const data: any = await resp.json().catch(() => null);
    return data?.reply || 'پاسخ مشاور دریافت نشد؛ لطفاً سوال خود را با نام گیاه یا درخت مطرح فرمایید.';
  },
  getMediaBufferByFileId: (fileId: string) => telegramCloudDb.getMediaBufferByFileId(fileId),
  getProductVoiceClip: async (product) => {
    const clipId = `prod_${product.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const storedClip = await telegramCloudDb.resolveVoiceClip(clipId).catch(() => null);
    if (storedClip?.audioBase64) {
      return {
        buffer: Buffer.from(storedClip.audioBase64, 'base64'),
        mimeType: storedClip.mimeType || 'audio/mpeg',
        scriptText: (storedClip.scriptText || product.voiceIntroText || '').trim(),
      };
    }

    const customScript = (product.voiceIntroText || '').replace(/[*#_`•]/g, '').trim();
    const cleanDesc = (product.description || product.tagline || '')
      .replace(/pH/gi, 'میزان اسیدیته')
      .replace(/EC/gi, 'شوری')
      .replace(/dS\/m/gi, 'دسی‌زیمنس بر متر')
      .replace(/%/g, ' درصد')
      .trim();
    const hText = (product.highlights || [])
      .slice(0, 2)
      .map((h) => String(h).replace(/pH/gi, 'میزان اسیدیته').replace(/EC/gi, 'شوری').replace(/%/g, ' درصد'))
      .join(' و ');
    const priceSummary = (product.packagingOptions || [])
      .slice(0, 2)
      .map((pk) => `${pk.title || pk.weightOrVolume} با قیمت ${pk.priceToman.toLocaleString('fa-IR')} تومان`)
      .join(' و ');

    const scriptText =
      customScript.length >= 10
        ? customScript
        : `سلام و درود خدمت شما همراه عزیز ${getLiveStoreName()}. محصول «${product.name}» از دسته ${product.categoryLabel || 'محصولات تخصصی کشاورزی'} آماده عرضه است. ${cleanDesc ? cleanDesc.slice(0, 180) + '.' : ''} ${hText ? 'از مهم‌ترین ویژگی‌های این محصول می‌توان به ' + hText + ' اشاره کرد.' : ''} ${priceSummary ? 'بسته‌بندی‌های قابل سفارش شامل ' + priceSummary + ' می‌باشد.' : ''}`;

    const cacheKey = JSON.stringify({
      mode: 'product',
      productId: product.id,
      productName: product.name,
      categoryLabel: product.categoryLabel,
      cleanCustomScript: customScript,
      priceSummary: customScript ? '' : priceSummary,
    });
    const memCached = productVoiceCache.get(cacheKey);
    if (memCached && Date.now() - memCached.createdAt < 1000 * 60 * 60 * 6) {
      return {
        buffer: Buffer.from(memCached.audioBase64, 'base64'),
        mimeType: memCached.mimeType,
        scriptText: memCached.scriptText || scriptText,
      };
    }

    if (process.env.GEMINI_API_KEY) {
      const ttsRes = await synthesizeSpeechToMp3Buffer({ scriptText, mode: 'product' }).catch(() => null);
      if (ttsRes && ttsRes.ok) {
        productVoiceCache.set(cacheKey, {
          audioBase64: ttsRes.audioBase64,
          mimeType: ttsRes.mimeType,
          scriptText,
          createdAt: Date.now(),
        });
        return {
          buffer: ttsRes.buffer,
          mimeType: ttsRes.mimeType,
          scriptText,
        };
      }
    }

    return { scriptText };
  },
  onBotOrderCreated: (order, telegramUserId) => {
    const phoneMeta =
      telegramUserId !== undefined ? telegramStoreBot.getUserPhonesCopy()[String(telegramUserId)] : undefined;
    const customer = telegramCloudDb.upsertCustomerFromTelegramOrder({
      fullName: order.customerName,
      phoneNumber: order.phoneNumber,
      province: order.province,
      city: order.city,
      deliveryAddress: order.deliveryAddress,
      telegramUserId,
      telegramUsername: phoneMeta?.username,
      telegramFullName: phoneMeta?.fullName,
    });
    telegramCloudDb.saveOrderMutation({
      action: 'upsert',
      immediateBackupPush: true,
      order: {
        ...order,
        customerId: customer.id,
      },
    });
  },
  onWebAppUrlConfigured: (webAppUrl) => {
    telegramCloudDb.setWebAppUrlInSettings(webAppUrl);
  },
  onPaymentReceiptReceived: (receipt) => {
    return telegramCloudDb.attachPaymentReceiptToLatestOrder({
      phoneNumber: receipt.phoneNumber,
      customerName: receipt.fullName,
      receiptSummary: receipt.contentSummary,
    });
  },
  onClientSyncState: async (input) => {
    const cur = telegramCloudDb.getStoreBotSnapshot();
    const hasCloudData =
      Object.keys(cur.productOverrides || {}).length > 0 ||
      Object.keys(cur.settings || {}).length > 0 ||
      (cur.orders || []).length > 0;
    if (!hasCloudData && (input.settings || input.productOverrides || input.orders)) {
      await telegramCloudDb.saveStateMutation({
        settings: input.settings,
        productOverrides: input.productOverrides,
        orders: input.orders,
        pushNow: false,
      });
    } else {
      telegramStoreBot.syncStoreSnapshot(cur);
    }
  },
});

const buildPublicLiveDbPayload = (): Record<string, unknown> | null => {
  const boot = telegramCloudDb.getPublicBootstrapPayload(0) as Record<string, any>;
  const botSnap = telegramCloudDb.getStoreBotSnapshot();
  return {
    dbVersionMs: boot.dbVersionMs,
    updatedAt: boot.updatedAt,
    settings: boot.settings,
    productOverrides: boot.productOverrides,
    goldenTips: boot.goldenTips,
    voiceIndex: boot.voiceIndex,
    vermiPricePerKg: botSnap.vermiPricePerKg,
  };
};

let brandingSyncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleBrandingAssetSync(delayMs = 600, force = false): void {
  if (brandingSyncDebounceTimer) {
    clearTimeout(brandingSyncDebounceTimer);
  }
  brandingSyncDebounceTimer = setTimeout(() => {
    brandingSyncDebounceTimer = null;
    const botSnap = telegramCloudDb.getStoreBotSnapshot();
    const bootSettings = (telegramCloudDb.getPublicBootstrapPayload(0) as any)?.settings;
    void syncBrandingAssetsFromSettings({
      settings: (botSnap?.settings && Object.keys(botSnap.settings).length > 0
        ? botSnap.settings
        : bootSettings) as Record<string, any>,
      getMediaBufferByFileId: (fileId) => telegramCloudDb.getMediaBufferByFileId(fileId),
      distDir,
      force,
    }).catch(() => {});
  }, delayMs);
}

const telegramCloudDb = createTelegramCloudDbService({
  getBotToken: () => telegramStoreBot.getBotToken(),
  getAdminChatId: () => telegramStoreBot.getAdminChatId(),
  getStorageChatId: () => telegramStoreBot.getStorageChatId(),
  getUserPhones: () => telegramStoreBot.getUserPhonesCopy(),
  mergeUserPhones: (phones) => telegramStoreBot.mergeUserPhones(phones),
  onNotifyAdminText: (htmlText) => telegramStoreBot.sendAdminNotificationHtml(htmlText),
  onSnapshotChanged: (snap) => {
    telegramStoreBot.syncStoreSnapshot(snap);
    scheduleGithubLiveDbSync(buildPublicLiveDbPayload);
    scheduleBrandingAssetSync(500);
  },
  onVoiceClipsDeleted: (deleted) => {
    if (!deleted || deleted.length === 0) return;
    if (deleted.length > 5) {
      productVoiceCache.clear();
      return;
    }
    for (const item of deleted) {
      for (const cacheKey of Array.from(productVoiceCache.keys())) {
        if (
          (item.targetId && cacheKey.includes(`"productId":"${item.targetId}"`)) ||
          (item.kind === 'weather' && cacheKey.includes('"mode":"weather"'))
        ) {
          productVoiceCache.delete(cacheKey);
        }
      }
    }
  },
});

// Ensure Telegram bot always starts with the exact latest Cloud DB snapshot (card/IBAN, catalog, orders)
telegramStoreBot.syncStoreSnapshot(telegramCloudDb.getStoreBotSnapshot());

// Gate admin routes on Telegram Cloud DB & Bot before registering routes
app.use('/api/telegram/db/user/delete', requireAdminBearer, requirePermission('users'));
app.use(
  [
    '/api/telegram/configure',
    '/api/telegram/claim-polling',
    '/api/telegram/sync-state',
    '/api/telegram/notify-order-status',
    '/api/telegram/test-admin-message',
    '/api/telegram/refresh-metadata',
    '/api/telegram/stop',
    '/api/telegram/verified-phones',
  ],
  requireAdminBearer,
  requirePermission('telegram')
);

// Admin Security, User Management & Server Secrets Endpoints
const SECRET_FIELD_DESCRIPTORS: Array<{
  key: AllowlistedSecretKey;
  label: string;
  description: string;
  isSecret: boolean;
  placeholder: string;
  guideSteps: string[];
}> = [
  {
    key: 'GEMINI_API_KEY',
    label: 'کلید هوش مصنوعی Google Gemini',
    description: 'برای تولید متن و فایل صوتی معرفی محصولات، مشاور هوشمند و پیش‌بینی صوتی هواشناسی استفاده می‌شود.',
    isSecret: true,
    placeholder: 'AIzaSy...',
    guideSteps: [
      'وارد سایت Google AI Studio به آدرس aistudio.google.com شوید و با حساب گوگل خود وارد شوید.',
      'از منوی سمت چپ گزینه Get API key را بزنید و روی Create API key کلیک کنید.',
      'کلید ساخته‌شده (شروع با AIza...) را کپی کرده و در این کادر جای‌گذاری و ذخیره کنید.',
    ],
  },
  {
    key: 'OPENROUTER_API_KEY',
    label: 'کلید رایگان هوش مصنوعی OpenRouter (در همه بخش‌ها)',
    description: 'برای استفاده رایگان یا کم‌هزینه از مدل‌های OpenRouter در استودیو تولید محتوای اینستاگرام، NotebookLM، مشاور باغبانی و اسکریپت محصولات.',
    isSecret: true,
    placeholder: 'sk-or-v1-...',
    guideSteps: [
      'وارد سایت openrouter.ai شوید و در بخش Keys یک کلید API رایگان بسازید.',
      'کلید شروع‌شده با sk-or-v1-... را اینجا یا در تب «استودیو تولید محتوا» ذخیره کنید (روی سرور با امنیت نگهداری می‌شود).',
    ],
  },
  {
    key: 'OPENROUTER_MODEL',
    label: 'مدل رایگان پیش‌فرض OpenRouter',
    description: 'شناسه مدل OpenRouter (پیشنهادی رایگان: openrouter/free یا google/gemma-3-27b-it:free).',
    isSecret: false,
    placeholder: 'openrouter/free',
    guideSteps: [
      'مقدار openrouter/free به صورت خودکار بین مدل‌های رایگان فعال OpenRouter مسیریابی می‌کند.',
    ],
  },
  {
    key: 'AI_TEXT_PROVIDER',
    label: 'موتور اولویت‌دار هوش مصنوعی متنی بخش‌ها',
    description: 'مقدار auto (خودکار)، openrouter (اولویت OpenRouter رایگان در همه بخش‌ها) یا gemini (اولویت جمینای با پشتیبانی پشتیبان).',
    isSecret: false,
    placeholder: 'auto',
    guideSteps: [
      'در صورت تنظیم openrouter، استودیو محتوا، چت مشاور باغبانی و طراحی متن محصولات ابتدا با OpenRouter اجرا می‌شوند.',
    ],
  },
  {
    key: 'TELEGRAM_BOT_TOKEN',
    label: 'توکن ربات تلگرام (BotFather)',
    description: 'ربات فروشگاه، مینی‌اپ، ذخیره و بازیابی دیتابیس پین‌شده تلگرام و ارسال رسید سفارش‌ها به این توکن متصل است.',
    isSecret: true,
    placeholder: '123456789:AAH...',
    guideSteps: [
      'در تلگرام وارد ربات @BotFather شوید.',
      'دستور /newbot را ارسال کنید، یک نام فارسی و سپس یک نام کاربری انگلیسی با پسوند bot وارد کنید.',
      'کد HTTP API Token دریافت‌شده را کپی کرده و در این فیلد وارد نمایید.',
    ],
  },
  {
    key: 'TELEGRAM_ADMIN_CHAT_ID',
    label: 'شناسه عددی تلگرام مدیر (Admin Chat ID)',
    description: 'تمامی هشدارهای سفارش جدید، فیش‌های واریزی و نسخه‌های پشتیبان دیتابیس به این چت ارسال می‌شوند.',
    isSecret: false,
    placeholder: '123456789',
    guideSteps: [
      'ربات فروشگاه خود را در تلگرام باز کنید و دکمه Start را بزنید.',
      'دستور /myid را ارسال کنید (یا از ربات @userinfobot استفاده کنید) تا شناسه عددی شما نمایش داده شود.',
      'عدد نمایش‌داده‌شده (مثلاً 123456789) را در این قسمت ثبت کنید.',
    ],
  },
  {
    key: 'TELEGRAM_STORAGE_CHAT_ID',
    label: 'شناسه کانال/چت آرشیو دیتابیس تلگرام (اختیاری)',
    description: 'در صورت تمایل به نگهداری بک‌آپ جامع و فایل‌های صوتی در یک کانال خصوصی مجزا به‌جای چت شخصی مدیر.',
    isSecret: false,
    placeholder: '-1001234567890',
    guideSteps: [
      'یک کانال خصوصی جدید در تلگرام بسازید و ربات خود را به عنوان Admin (با دسترسی ارسال و پین پیام) اضافه کنید.',
      'یک پیام در کانال ارسال کرده و آن را به @userinfobot یا @RawDataBot فوروارد کنید تا شناسه منفی (-100...) را ببینید.',
      'شناسه -100... را وارد کنید (اگر خالی بماند، از چت شخصی مدیر استفاده می‌شود).',
    ],
  },
  {
    key: 'GITHUB_TOKEN',
    label: 'توکن دسترسی شخصی گیت‌هاب (Personal Access Token)',
    description: 'برای انتشار یک‌کلیک GitHub Pages و همگام‌سازی خودکار live-db.json در مخزن گیت‌هاب.',
    isSecret: true,
    placeholder: 'ghp_... یا github_pat_...',
    guideSteps: [
      'وارد حساب GitHub خود شده و به مسیر Settings > Developer settings > Personal access tokens > Tokens (classic) بروید.',
      'دکمه Generate new token (classic) را بزنید و تیک دسترسی‌های repo و workflow را فعال کنید.',
      'توکن تولیدشده را کپی کرده و اینجا ذخیره کنید.',
    ],
  },
  {
    key: 'GITHUB_OWNER',
    label: 'نام کاربری یا سازمان گیت‌هاب (GitHub Owner)',
    description: 'نام اکانت مالک مخزن گیت‌هاب (بخش اول آدرس github.com/owner/repo).',
    isSecret: false,
    placeholder: 'ali136640',
    guideSteps: [
      'به صفحه مخزن پروژه در GitHub بروید و آدرس مرورگر را ببینید.',
      'بخش بلافاصله بعد از github.com/ (مثلاً ali136640) همان Owner است.',
    ],
  },
  {
    key: 'GITHUB_REPO',
    label: 'نام مخزن گیت‌هاب (Repository Name)',
    description: 'نام مخزن کد برنامه در گیت‌هاب برای استقرار GitHub Pages و فایل داده زنده.',
    isSecret: false,
    placeholder: 'rostar',
    guideSteps: [
      'به صفحه مخزن پروژه در GitHub بروید و آدرس مرورگر را ببینید (مثلاً github.com/owner/rostar).',
    ],
  },
  {
    key: 'PUBLIC_APP_URL',
    label: 'آدرس سرور بک‌اند و API (Backend Server URL)',
    description: 'منحصراً نشانی HTTPS سرور بک‌اند برای ارتباط API، تولید خروجی live-db.json و اتصال سایت استاتیک GitHub Pages (آدرس عمومی فروشگاه، دکمه Open و لینک‌های مینی‌اپ به‌طور مستقل در بخش «ربات تلگرام» تنظیم می‌شوند).',
    isSecret: false,
    placeholder: 'https://your-backend-server.run.app',
    guideSteps: [
      'آدرس HTTPS سرور بک‌اند (میزبان API و ربات تلگرام) را بدون اسلش پایانی وارد کنید.',
      'این فیلد فقط برای آدرس سرور بک‌اند و همگام‌سازی API گیت‌هاب کاربرد دارد و تداخلی با لینک‌های فروشگاه در بخش ربات تلگرام ایجاد نمی‌کند.',
    ],
  },
  {
    key: 'ADMIN_PASSCODE',
    label: 'رمز عبور جایگزین سرور مدیریت (اختیاری)',
    description: 'در صورت تنظیم، ورود مدیریت همیشه با این رمز عبور سطح سرور نیز معتبر خواهد بود.',
    isSecret: true,
    placeholder: 'رمز عبور قوی مدیریت',
    guideSteps: [
      'یک رمز عبور ترکیبی امن انتخاب کرده و وارد کنید تا به صورت امن روی سرور ذخیره شود.',
      'در صورت خالی بودن، رمز تنظیم‌شده در پروفایل مدیریت (هش‌شده با scrypt) ملاک ورود است.',
    ],
  },
  {
    key: 'IG_BUSINESS_ACCOUNT_ID',
    label: 'شناسه اکانت تجاری اینستاگرام (Instagram Business Account ID)',
    description: 'برای انتشار خودکار پست، کاروسل و ریلز اینستاگرام از طریق Meta Graph API پس از تایید مدیر.',
    isSecret: false,
    placeholder: '178414...',
    guideSteps: [
      'در پنل Meta for Developers یا Meta Business Suite، حساب اینستاگرام متصل به فیسبوک پیج خود را باز کنید.',
      'شناسه عددی Instagram Business Account ID را کپی و اینجا ذخیره کنید.',
    ],
  },
  {
    key: 'IG_ACCESS_TOKEN',
    label: 'توکن دسترسی انتشار اینستاگرام (Instagram Graph Access Token)',
    description: 'توکن دسترسی دارای مجوز instagram_basic و instagram_content_publish و instagram_manage_comments برای انتشار پست/ریلز و پاسخگویی خودکار.',
    isSecret: true,
    placeholder: 'EAAG...',
    guideSteps: [
      'در Meta Graph API Explorer یا System User توکن دائمی با مجوزهای instagram_basic، instagram_content_publish، instagram_manage_comments و instagram_manage_messages بسازید.',
      'توکن را اینجا یا در بخش پاسخگوی هوشمند / استودیو محتوا ذخیره کنید.',
    ],
  },
  {
    key: 'IG_GRAPH_ACCESS_TOKEN',
    label: 'توکن اختصاصی پاسخگوی دایرکت و کامنت (اختیاری — جایگزین IG_ACCESS_TOKEN)',
    description: 'در صورت تمایل به تفکیک توکن پاسخگویی خودکار از توکن انتشار استودیو محتوا، اینجا وارد کنید.',
    isSecret: true,
    placeholder: 'EAAG...',
    guideSteps: [
      'اگر خالی باشد، سیستم به‌طور خودکار از توکن IG_ACCESS_TOKEN استفاده می‌کند.',
      'برای تفکیک دسترسی‌ها می‌توانید توکن دارای مجوز instagram_manage_comments و instagram_manage_messages را وارد کنید.',
    ],
  },
  {
    key: 'IG_APP_SECRET',
    label: 'کلید محرمانه اپلیکیشن متا (Meta App Secret)',
    description: 'برای راستی‌آزمایی امضای رمزنگاری‌شده وب‌هوک‌های دریافتی از اینستاگرام (X-Hub-Signature-256).',
    isSecret: true,
    placeholder: '32-char hex app secret',
    guideSteps: [
      'در پنل developers.facebook.com وارد اپلیکیشن خود شوید و به مسیر App Settings > Basic بروید.',
      'روی دکمه Show کنار App Secret کلیک کرده و مقدار را کپی و اینجا ذخیره کنید.',
    ],
  },
  {
    key: 'IG_WEBHOOK_VERIFY_TOKEN',
    label: 'توکن تایید وب‌هوک اینستاگرام (Webhook Verify Token)',
    description: 'رشته دلخواه و یکتا جهت تایید مالکیت آدرس Callback هنگام ثبت وب‌هوک در پنل Meta Developers.',
    isSecret: true,
    placeholder: 'rostar-ig-verify-2026',
    guideSteps: [
      'یک عبارت امن و تصادفی انتخاب و اینجا ذخیره کنید (یا در بخش پاسخگوی هوشمند دکمه ساخت خودکار را بزنید).',
      'همین عبارت دقیق را در بخش Webhooks > Edit Subscription پنل Meta وارد کنید.',
    ],
  },
  {
    key: 'ZARINPAL_MERCHANT_ID',
    label: 'کد مرچنت درگاه پرداخت زرین‌پال (Zarinpal Merchant ID)',
    description: 'برای فعال‌سازی پرداخت آنلاین خرده با کارت‌های عضو شتاب از طریق زرین‌پال و تایید خودکار تراکنش.',
    isSecret: true,
    placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    guideSteps: [
      'در پنل پذیرندگان زرین‌پال وارد بخش درگاه‌های پرداخت شوید و کد ۳۶ کاراکتری Merchant ID را کپی کنید.',
      'پس از ذخیره، سفارش‌های خرده بدون نیاز به پیش‌فاکتور مستقیم به صفحه پرداخت زرین‌پال هدایت می‌شوند.',
    ],
  },
  {
    key: 'ZARINPAL_SANDBOX',
    label: 'حالت آزمایشی زرین‌پال (Sandbox: true / false)',
    description: 'در صورت تنظیم مقدار true، پرداخت‌ها به محیط تستی Sandbox زرین‌پال هدایت می‌شوند.',
    isSecret: false,
    placeholder: 'false',
    guideSteps: ['برای محیط واقعی پرداخت، مقدار را خالی بگذارید یا false بنویسید.'],
  },
  {
    key: 'IDPAY_API_KEY',
    label: 'کلید API درگاه پرداخت آیدی‌پی (IDPay X-API-KEY)',
    description: 'برای پرداخت آنلاین ریالی از طریق درگاه آیدی‌پی با تایید سرور به سرور و ثبت کد پیگیری.',
    isSecret: true,
    placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    guideSteps: [
      'از پیشخوان آیدی‌پی بخش وب‌سرویس‌های من، کلید X-API-KEY وب‌سرویس تاییدشده را کپی و ذخیره کنید.',
    ],
  },
  {
    key: 'IDPAY_SANDBOX',
    label: 'حالت آزمایشی آیدی‌پی (Sandbox: true / false)',
    description: 'برای آزمایش تراکنش در سندباکس آیدی‌پی مقدار true قرار دهید.',
    isSecret: false,
    placeholder: 'false',
    guideSteps: ['در محیط عملیاتی واقعی مقدار را خالی بگذارید یا false بنویسید.'],
  },
];

function buildMaskedSecretsReport() {
  const persisted = readPersistedSecretsMap();
  const customMeta = readCustomSecretsMeta();
  const builtin = SECRET_FIELD_DESCRIPTORS.map((desc) => {
    const rawVal = String(process.env[desc.key] || '').trim();
    const configured = Boolean(rawVal);
    const source: 'file' | 'env' | 'unset' = !configured
      ? 'unset'
      : fileOverriddenKeys.has(desc.key) || Boolean(persisted[desc.key])
        ? 'file'
        : initialProcessEnvKeys.has(desc.key)
          ? 'env'
          : 'env';
    return {
      key: desc.key,
      label: desc.label,
      description: desc.description,
      isSecret: desc.isSecret,
      isCustom: false,
      configured,
      maskedValue: desc.isSecret ? maskSecretValue(rawVal) : rawVal,
      displayValue: desc.isSecret ? '' : rawVal,
      source,
      placeholder: desc.placeholder,
      guideSteps: desc.guideSteps,
    };
  });

  const customList = customMeta.map((meta) => {
    const rawVal = String(persisted[meta.key] || process.env[meta.key] || '').trim();
    const configured = Boolean(rawVal);
    return {
      key: meta.key,
      label: meta.label,
      description: meta.description,
      isSecret: meta.isSecret,
      isCustom: true,
      configured,
      maskedValue: meta.isSecret ? maskSecretValue(rawVal) : rawVal,
      displayValue: meta.isSecret ? '' : rawVal,
      source: (configured ? 'file' : 'unset') as 'file' | 'env' | 'unset',
      placeholder: meta.isSecret ? 'مقدار محرمانه کلید اختصاصی...' : 'مقدار کلید اختصاصی...',
      guideSteps: ['این کلید توسط مدیریت به عنوان کلید اختصاصی سرور تعریف شده است.'],
    };
  });

  return [...builtin, ...customList];
}

app.get('/api/admin/bootstrap', requireAdminBearer, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const since = Number(req.query.since || 0) || 0;
  res.json(telegramCloudDb.getAdminBootstrapPayload(since));
});

app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...telegramCloudDb.getAdminAuthStatus() });
});

app.post('/api/admin/claim', authRateLimiter, (req: Request, res: Response) => {
  try {
    const { username, password } = req.body || {};
    const claim = telegramCloudDb.claimInitialAdminCredentials({
      username: typeof username === 'string' ? username : undefined,
      password: String(password || ''),
    });
    if (!claim.ok) {
      res.status(400).json(claim);
      return;
    }
    const loginRes = telegramCloudDb.verifyStaffLogin(claim.username || 'Vafaii', String(password || ''));
    if (!loginRes.ok || !loginRes.user) {
      res.status(500).json({ ok: false, error: 'راه‌اندازی اولیه تکمیل شد اما ایجاد نشست ناموفق بود.' });
      return;
    }
    const session = issueAdminSessionToken({
      username: loginRes.user.username || 'Vafaii',
      userId: loginRes.user.id,
      fullName: loginRes.user.fullName,
      role: 'admin',
      permissions: loginRes.permissions,
    });
    telegramCloudDb.appendAuditLog({
      actorId: loginRes.user.id,
      actorName: loginRes.user.fullName,
      actorRole: 'admin',
      action: 'admin_claim',
      entityType: 'auth',
      summary: `راه‌اندازی اولیه حساب مدیریت (${loginRes.user.username})`,
    });
    res.json({ ok: true, token: session.token, expiresAt: session.expiresAt, user: loginRes.user });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در راه‌اندازی حساب مدیریت' });
  }
});

app.post('/api/admin/login', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { identifier, password, otpCode } = req.body || {};
    const check = telegramCloudDb.verifyStaffLogin(String(identifier || ''), String(password || ''));
    if (!check.ok || !check.user) {
      res.status(401).json({ ok: false, error: check.error || 'نام کاربری یا رمز عبور مدیریت اشتباه است.' });
      return;
    }

    const authStatus = telegramCloudDb.getAdminAuthStatus();
    if (authStatus.twoFactorEnabled && check.isPrimaryAdmin) {
      const cleanOtp = String(otpCode || '').trim();
      if (!cleanOtp) {
        let otpDispatched = false;
        if (authStatus.twoFactorMethod === 'telegram' || authStatus.twoFactorMethod === 'both') {
          const sendRes = await telegramCloudDb.requestAdminTelegramOtp();
          otpDispatched = Boolean(sendRes.ok);
        }
        res.json({
          ok: false,
          requires2fa: true,
          method: authStatus.twoFactorMethod,
          otpDispatched,
          message:
            authStatus.twoFactorMethod === 'telegram'
              ? 'کد تایید ۶ رقمی به ربات تلگرام مدیر ارسال شد.'
              : authStatus.twoFactorMethod === 'both'
              ? 'کد ۶ رقمی Authenticator یا کد ارسال‌شده در تلگرام مدیر را وارد کنید.'
              : 'کد ۶ رقمی برنامه Authenticator را وارد نمایید.',
        });
        return;
      }
      const otpValid = telegramCloudDb.verifyAdminTwoFactorCode(cleanOtp, authStatus.twoFactorMethod);
      if (!otpValid) {
        res.status(401).json({
          ok: false,
          requires2fa: true,
          method: authStatus.twoFactorMethod,
          error: 'کد تایید دو‌مرحله‌ای اشتباه یا منقضی شده است.',
        });
        return;
      }
    }

    const staffRole: 'admin' | 'operator' = check.user.role === 'operator' ? 'operator' : 'admin';
    const session = issueAdminSessionToken({
      username: check.user.username || check.user.phoneNumber || 'staff',
      userId: check.user.id,
      fullName: check.user.fullName,
      role: staffRole,
      permissions: check.permissions,
    });
    telegramCloudDb.appendAuditLog({
      actorId: check.user.id,
      actorName: check.user.fullName,
      actorRole: staffRole,
      action: 'staff_login',
      entityType: 'auth',
      summary: `ورود موفق به پنل مدیریت (${staffRole === 'admin' ? 'مدیر کل' : 'اپراتور'})`,
    });
    res.json({ ok: true, token: session.token, expiresAt: session.expiresAt, user: check.user });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ورود مدیریت' });
  }
});

app.post('/api/admin/2fa/send-otp', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { identifier, password } = req.body || {};
    const check = telegramCloudDb.verifyStaffLogin(String(identifier || ''), String(password || ''));
    if (!check.ok || !check.isPrimaryAdmin) {
      res.status(401).json({ ok: false, error: 'اعتبارسنجی رمز عبور ناموفق بود.' });
      return;
    }
    const otpRes = await telegramCloudDb.requestAdminTelegramOtp();
    res.status(otpRes.ok ? 200 : 400).json(otpRes);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ارسال کد تلگرام' });
  }
});

app.get('/api/admin/2fa/status', requireAdminBearer, requirePrimaryAdmin, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...telegramCloudDb.getAdminTwoFactorStatus() });
});

app.post('/api/admin/2fa/setup', requireAdminBearer, requirePrimaryAdmin, async (req: Request, res: Response) => {
  try {
    const method = req.body?.method === 'telegram' || req.body?.method === 'both' ? req.body.method : 'totp';
    const setupRes = telegramCloudDb.setupAdminTwoFactor(method);
    if (!setupRes.ok) {
      res.status(400).json(setupRes);
      return;
    }
    if (method === 'telegram' || method === 'both') {
      await telegramCloudDb.requestAdminTelegramOtp();
    }
    res.json(setupRes);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در آماده‌سازی ورود دو‌مرحله‌ای' });
  }
});

app.post('/api/admin/2fa/enable', requireAdminBearer, requirePrimaryAdmin, (req: Request, res: Response) => {
  try {
    const method = req.body?.method === 'telegram' || req.body?.method === 'both' ? req.body.method : 'totp';
    const code = String(req.body?.code || '');
    const result = telegramCloudDb.enableAdminTwoFactor({ method, code });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const session = getRequestAdminSession(req);
    telegramCloudDb.appendAuditLog({
      actorId: session?.userId || 'admin',
      actorName: session?.fullName || 'مدیر',
      actorRole: 'admin',
      action: '2fa_enable',
      entityType: 'security',
      summary: `فعال‌سازی احراز هویت دو‌مرحله‌ای (${method})`,
    });
    res.json({ ok: true, ...telegramCloudDb.getAdminTwoFactorStatus() });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در فعال‌سازی ورود دو‌مرحله‌ای' });
  }
});

app.post('/api/admin/2fa/disable', requireAdminBearer, requirePrimaryAdmin, (req: Request, res: Response) => {
  try {
    const session = getRequestAdminSession(req);
    telegramCloudDb.disableAdminTwoFactor();
    telegramCloudDb.appendAuditLog({
      actorId: session?.userId || 'admin',
      actorName: session?.fullName || 'مدیر',
      actorRole: 'admin',
      action: '2fa_disable',
      entityType: 'security',
      summary: 'غیرفعال‌سازی احراز هویت دو‌مرحله‌ای',
    });
    res.json({ ok: true, ...telegramCloudDb.getAdminTwoFactorStatus() });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در غیرفعال‌سازی ورود دو‌مرحله‌ای' });
  }
});

app.post('/api/admin/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    adminSessions.delete(token);
    savePersistedAdminSessions();
  }
  res.json({ ok: true });
});

app.post('/api/admin/credentials', requireAdminBearer, requirePrimaryAdmin, (req: Request, res: Response) => {
  try {
    const { username, password } = req.body || {};
    const result = telegramCloudDb.updateAdminCredentialsFromServer({
      username: typeof username === 'string' ? username : undefined,
      password: typeof password === 'string' ? password : undefined,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const session = getRequestAdminSession(req);
    telegramCloudDb.appendAuditLog({
      actorId: session?.userId || 'admin',
      actorName: session?.fullName || 'مدیر',
      actorRole: 'admin',
      action: 'admin_credentials_update',
      entityType: 'security',
      summary: `به‌روزرسانی نام کاربری/رمز مدیریت (${result.username})`,
    });
    res.json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در به‌روزرسانی اطلاعات مدیریت' });
  }
});

app.post('/api/admin/users', requireAdminBearer, requirePermission('users'), (req: Request, res: Response) => {
  try {
    const { user } = req.body || {};
    if (!user || !user.phoneNumber) {
      res.status(400).json({ ok: false, error: 'شماره همراه کاربر الزامی است.' });
      return;
    }
    const session = getRequestAdminSession(req);
    const requestedRole = String(user.role || '').toLowerCase();
    // Only primary admin can grant or edit operator accounts and permissions
    const allowOperator = session?.role === 'admin';
    const safeRole = requestedRole === 'operator' && allowOperator ? 'operator' : 'customer';
    const result = telegramCloudDb.saveUserMutation(
      {
        ...(user as any),
        role: safeRole,
        updatedAtMs: Date.now(),
      },
      { allowOperatorRole: allowOperator }
    );
    telegramCloudDb.appendAuditLog({
      actorId: session?.userId || 'admin',
      actorName: session?.fullName || 'مدیر',
      actorRole: session?.role || 'admin',
      action: 'user_save',
      entityType: 'user',
      entityId: result.user.id,
      summary: `ثبت/ویرایش حساب ${result.user.fullName} (${safeRole === 'operator' ? 'اپراتور' : 'مشتری'})`,
    });
    res.json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ویرایش یا ثبت کاربر' });
  }
});

app.post('/api/admin/users/delete', requireAdminBearer, requirePermission('users'), (req: Request, res: Response) => {
  try {
    const target = String(req.body?.userId || req.body?.phoneNumber || '').trim();
    const result = telegramCloudDb.deleteUserMutation(target);
    if (result.ok) {
      const session = getRequestAdminSession(req);
      telegramCloudDb.appendAuditLog({
        actorId: session?.userId || 'admin',
        actorName: session?.fullName || 'مدیر',
        actorRole: session?.role || 'admin',
        action: 'user_delete',
        entityType: 'user',
        entityId: target,
        summary: `حذف حساب کاربری (${target})`,
      });
    }
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در حذف کاربر' });
  }
});

app.get('/api/admin/audit-logs', requireAdminBearer, requirePermission('audit'), (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const limit = Number(req.query.limit || 150) || 150;
  res.json({ ok: true, logs: telegramCloudDb.getAuditLogs(limit) });
});

app.post('/api/admin/audit-logs', requireAdminBearer, (req: Request, res: Response) => {
  try {
    const session = getRequestAdminSession(req);
    const { action, entityType, entityId, summary } = req.body || {};
    const allowedEntityTypes = new Set<AuditLogEntry['entityType']>([
      'auth',
      'user',
      'order',
      'product',
      'settings',
      'backup',
      'security',
      'payment',
      'telegram',
    ]);
    const safeType: AuditLogEntry['entityType'] = allowedEntityTypes.has(entityType) ? entityType : 'settings';
    const entry = telegramCloudDb.appendAuditLog({
      actorId: session?.userId || 'staff',
      actorName: session?.fullName || 'مدیر',
      actorRole: session?.role || 'admin',
      action: String(action || 'update'),
      entityType: safeType,
      entityId: typeof entityId === 'string' ? entityId : undefined,
      summary: String(summary || 'تغییر در پنل مدیریت'),
    });
    res.json({ ok: true, entry });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ثبت لاگ تغییرات' });
  }
});

app.get('/api/admin/leads', requireAdminBearer, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...telegramCloudDb.getLeadsSummary() });
});

app.get('/api/admin/secrets', requireAdminBearer, requirePrimaryAdmin, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, secrets: buildMaskedSecretsReport() });
});

app.post('/api/admin/secrets', requireAdminBearer, requirePrimaryAdmin, async (req: Request, res: Response) => {
  try {
    const updates = req.body?.updates;
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      res.status(400).json({ ok: false, error: 'ساختار داده‌های کلیدها نامعتبر است.' });
      return;
    }

    const currentFileMap = readPersistedSecretsMap();
    const nextFileMap: Record<string, string> = { ...currentFileMap };
    let customMetaList = readCustomSecretsMeta();
    let customMetaChanged = false;

    const addCustom = req.body?.addCustom;
    if (addCustom && typeof addCustom === 'object') {
      const customKey = String(addCustom.key || '').trim().toUpperCase();
      if (!isValidCustomSecretKey(customKey)) {
        res.status(400).json({
          ok: false,
          error: 'نام کلید اختصاصی باید فقط شامل حروف بزرگ انگلیسی، عدد و زیرخط (_) باشد (مثل MY_SERVICE_API_KEY) و نباید تکراری یا جزو متغیرهای سیستمی باشد.',
        });
        return;
      }
      if (!customMetaList.some((m) => m.key === customKey)) {
        customMetaList.push({
          key: customKey,
          label: String(addCustom.label || customKey).trim().slice(0, 80) || customKey,
          description: String(addCustom.description || 'کلید اختصاصی تعریف‌شده توسط مدیریت').trim().slice(0, 220),
          isSecret: addCustom.isSecret !== false,
        });
        customMetaChanged = true;
      }
      if (typeof addCustom.value === 'string' && addCustom.value.trim()) {
        const val = addCustom.value.trim();
        nextFileMap[customKey] = val;
        process.env[customKey] = val;
        fileOverriddenKeys.add(customKey);
      }
    }

    const customMetaKeySet = new Set(customMetaList.map((m) => m.key));
    let geminiChanged = false;
    let telegramRelatedChanged = false;
    let publicUrlChanged = false;

    for (const [rawKey, rawVal] of Object.entries(updates)) {
      const cleanKey = rawKey.trim();
      const isAllowed = ALLOWLISTED_SECRET_SET.has(cleanKey) || customMetaKeySet.has(cleanKey);
      if (!isAllowed) {
        res.status(400).json({ ok: false, error: `کلید «${rawKey}» در لیست کلیدهای تعریف‌شده سرور نیست.` });
        return;
      }
      if (typeof rawVal !== 'string') {
        res.status(400).json({ ok: false, error: `مقدار کلید «${rawKey}» باید متنی باشد.` });
        return;
      }
      const trimmed = rawVal.trim();
      if (!trimmed) {
        continue; // Blank means keep current secret untouched; explicit clear uses clearKeys
      }
      nextFileMap[cleanKey] = trimmed;
      process.env[cleanKey] = trimmed;
      fileOverriddenKeys.add(cleanKey);
      if (cleanKey === 'GEMINI_API_KEY') geminiChanged = true;
      if (
        cleanKey === 'TELEGRAM_BOT_TOKEN' ||
        cleanKey === 'TELEGRAM_ADMIN_CHAT_ID' ||
        cleanKey === 'TELEGRAM_STORAGE_CHAT_ID' ||
        cleanKey === 'PUBLIC_APP_URL'
      ) {
        telegramRelatedChanged = true;
      }
      if (cleanKey === 'PUBLIC_APP_URL') publicUrlChanged = true;
    }

    const clearKeys = Array.isArray(req.body?.clearKeys) ? req.body.clearKeys : [];
    for (const ck of clearKeys) {
      if (typeof ck === 'string' && (ALLOWLISTED_SECRET_SET.has(ck) || customMetaKeySet.has(ck))) {
        delete nextFileMap[ck];
        delete process.env[ck];
        fileOverriddenKeys.delete(ck);
        if (ck === 'GEMINI_API_KEY') geminiChanged = true;
        if (
          ck === 'TELEGRAM_BOT_TOKEN' ||
          ck === 'TELEGRAM_ADMIN_CHAT_ID' ||
          ck === 'TELEGRAM_STORAGE_CHAT_ID' ||
          ck === 'PUBLIC_APP_URL'
        ) {
          telegramRelatedChanged = true;
        }
      }
    }

    const removeCustomKeys = Array.isArray(req.body?.removeCustomKeys) ? req.body.removeCustomKeys : [];
    for (const rk of removeCustomKeys) {
      if (typeof rk === 'string' && isValidCustomSecretKey(rk)) {
        delete nextFileMap[rk];
        delete process.env[rk];
        fileOverriddenKeys.delete(rk);
        customMetaList = customMetaList.filter((m) => m.key !== rk);
        customMetaChanged = true;
      }
    }

    if (customMetaChanged) {
      writeCustomSecretsMeta(customMetaList);
    }
    writePersistedSecretsMap(nextFileMap);

    if (geminiChanged) {
      _aiClient = null;
      resetGeminiLiveClients();
    }
    if (telegramRelatedChanged) {
      telegramStoreBot.reloadRuntimeConfigFromEnv();
    }
    if (publicUrlChanged || telegramRelatedChanged) {
      scheduleGithubLiveDbSync(buildPublicLiveDbPayload);
    }

    res.json({
      ok: true,
      message: 'کلیدها و تنظیمات امن سرور ذخیره و بلافاصله اعمال شدند ✓',
      secrets: buildMaskedSecretsReport(),
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ذخیره کلیدهای سرور' });
  }
});

// Scoped Authenticated Customer Order List & Verified Guest Order Tracking
app.get('/api/store/my-orders', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'برای مشاهده سوابق سفارش، ورود به حساب کاربری الزامی است.' });
    return;
  }

  const adminSess = adminSessions.get(token);
  if (adminSess && adminSess.expiresAt > Date.now()) {
    const snap = telegramCloudDb.getAdminBootstrapPayload(0) as any;
    res.json({ ok: true, orders: Array.isArray(snap?.orders) ? snap.orders : [] });
    return;
  }

  const claims = verifyCustomerToken(token);
  if (!claims) {
    res.status(401).json({ ok: false, error: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
    return;
  }
  const orders = telegramCloudDb.getOrdersForCustomer({
    customerId: claims.sub,
    phoneNumber: claims.phoneNumber,
  });
  res.json({ ok: true, orders });
});

app.post('/api/store/orders/track', publicWriteRateLimiter, (req: Request, res: Response) => {
  try {
    const { orderNumber, phoneNumber } = req.body || {};
    const result = telegramCloudDb.trackOrderSecure({
      orderNumber: String(orderNumber || ''),
      phoneNumber: String(phoneNumber || ''),
    });
    res.status(result.ok ? 200 : 404).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در پیگیری سفارش' });
  }
});

// Public Customer Review & Compressed Crop/Garden Photo Submission
app.post('/api/store/reviews', publicWriteRateLimiter, async (req: Request, res: Response) => {
  try {
    const result = await telegramCloudDb.addCustomerReviewMutation(req.body || {});
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ثبت نظر مشتری' });
  }
});

// Public Customer Question Submission (for Golden Tips Q&A & Admin Smart Reply Panel)
app.post('/api/store/questions', publicWriteRateLimiter, async (req: Request, res: Response) => {
  try {
    const result = await telegramCloudDb.addCustomerQuestionMutation({
      ...(req.body || {}),
      isAdminManual: false,
    });
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ثبت سوال مشتری' });
  }
});

// Admin Questions & FAQ Answer Management
app.get('/api/admin/questions', requireAdminBearer, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const snap = telegramCloudDb.getAdminBootstrapPayload(0) as any;
  const list = Array.isArray(snap?.settings?.customerQuestions) ? snap.settings.customerQuestions : [];
  res.json({ ok: true, customerQuestions: list });
});

app.post('/api/admin/questions', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const result = await telegramCloudDb.addCustomerQuestionMutation({
      ...(req.body || {}),
      isAdminManual: true,
    });
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ثبت پرسش و پاسخ' });
  }
});

app.patch('/api/admin/questions/:id', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const result = await telegramCloudDb.updateCustomerQuestionMutation(id, req.body || {});
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ذخیره پاسخ مدیریت' });
  }
});

app.delete('/api/admin/questions/:id', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '').trim();
    const result = await telegramCloudDb.deleteCustomerQuestionMutation(id);
    res.status(result.ok ? 200 : 404).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در حذف سوال' });
  }
});

// Test OpenRouter API connection securely from Admin Content Studio
app.post('/api/ai/test-openrouter', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const requestedModel = String(req.body?.model || process.env.OPENROUTER_MODEL || DEFAULT_FREE_OPENROUTER_MODEL).trim();
    if (!String(process.env.OPENROUTER_API_KEY || '').trim()) {
      res.status(400).json({ ok: false, error: 'ابتدا کلید OpenRouter API را در سرور ذخیره کنید.' });
      return;
    }
    const result = await callOpenRouterCompletion({
      prompt: `به فارسی در یک جمله کوتاه تایید کن که اتصال OpenRouter به کارگاه ${getLiveStoreName()} برقرار است.`,
      model: requestedModel,
      timeoutMs: 18000,
    });
    res.json({
      ok: true,
      modelUsed: result.modelUsed,
      reply: result.text.slice(0, 220),
    });
  } catch (err: any) {
    res.status(502).json({
      ok: false,
      error: err?.message || 'اتصال به OpenRouter برقرار نشد. کلید یا مدل انتخابی را بررسی کنید.',
    });
  }
});

// Public non-secret AI capability & complete model catalog endpoint
app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const geminiConfigured = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  const openrouterConfigured = Boolean(String(process.env.OPENROUTER_API_KEY || '').trim());
  const activeProvider = String(process.env.AI_TEXT_PROVIDER || 'auto').trim().toLowerCase() || 'auto';
  const activeOpenrouterModel =
    String(process.env.OPENROUTER_MODEL || DEFAULT_FREE_OPENROUTER_MODEL).trim() ||
    DEFAULT_FREE_OPENROUTER_MODEL;
  res.json({
    ok: true,
    providers: {
      geminiConfigured,
      openrouterConfigured,
      pollinationsConfigured: true,
    },
    activeProvider,
    activeOpenrouterModel,
    liveModel: 'gemini-4-live',
    ttsModels: ['gemini-4-live'],
    models: APP_AI_MODEL_CATALOG,
  });
});

// Unified Stage-by-Stage Free/Gemini AI + Google NotebookLM Studio for Instagram Reels/Carousel/Caption + Telegram Channel Post
app.post('/api/ai/instagram-content', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const {
      topicTitle,
      topicDetails,
      format = 'reels',
      tone = 'آموزشی و علمی-کاربردی',
      instagramHandle = 'rostar.store',
      workshopName = getLiveStoreName(),
      botUsername = 'rostarbot',
      productPriceNote = '',
      preferredProvider,
      selectedEngine,
      geminiModel,
      openrouterModel,
    } = req.body || {};

    const cleanTopic = String(topicTitle || '').trim();
    if (!cleanTopic) {
      res.status(400).json({ ok: false, error: 'لطفاً موضوع یا نام محصول را وارد کنید.' });
      return;
    }

    const cleanHandle = String(instagramHandle || 'rostar.store').replace(/^@+/, '');
    const cleanBot = String(botUsername || 'rostarbot').replace(/^@+/, '');
    const cleanWorkshop = String(workshopName || getLiveStoreName())
      .replace(/کارخانه/g, 'کارگاه')
      .replace(/رسمی/g, 'معتبر');
    const brandTag = `#${cleanWorkshop.replace(/\s+/g, '_')}`;
    const cleanDetails = String(topicDetails || cleanTopic)
      .slice(0, 1800)
      .replace(/کارخانه/g, 'کارگاه');

    const sanitizeText = (val: unknown, fallback = ''): string => {
      const str = String(val ?? '').trim();
      if (!str) return fallback;
      return str.replace(/کارخانه/g, 'کارگاه').replace(/رسمی/g, 'اصلی');
    };

    const templateFallback = {
      postTitle: `${cleanTopic} — راهنمای عملی تغذیه گیاه`,
      hook3Sec: `اگر می‌خواهید در مورد ${cleanTopic} اشتباه رایج باغداران را تکرار نکنید، این ۳ نکته کاربردی را تا انتها ببینید!`,
      reelVideoScript:
        `[۰ تا ۳ ثانیه - قلاب تصویری]: نمایش نزدیک خاک زنده و ریشه فعال گیاه همراه با تیتر بزرگ: «راز واقعی ${cleanTopic}»\n` +
        `[۳ تا ۱۵ ثانیه - توضیح علمی]: ${cleanDetails.slice(0, 240)}\n` +
        `[۱۵ تا ۳۰ ثانیه - اقدام عملی]: استفاده از دوز استاندارد کارگاه و کنترل شوری و اسیدیته آب آبیاری.\n` +
        `[۳۰ تا ۴۰ ثانیه - دعوت به اقدام]: برای استعلام قیمت روز و ثبت سفارش مستقیم پیام دهید یا ربات @${cleanBot} را باز کنید.`,
      carouselSlides: [
        `اسلاید ۱ (کاور): ${cleanTopic} به زبان ساده و علمی`,
        `اسلاید ۲: چرا کیفیت بستر و اسید هیومیک تفاوت چشمگیر ایجاد می‌کند؟`,
        `اسلاید ۳: نکات کلیدی اجرا و دوز پیشنهادی ${cleanWorkshop}`,
        `اسلاید ۴: نحوه خرید مستقیم و ارسال سراسری (${productPriceNote || 'تضمین آنالیز آزمایشگاهی'})`,
      ],
      instagramCaption:
        `🌱 ${cleanTopic}\n\n` +
        `${cleanDetails.slice(0, 420)}\n\n` +
        `✅ تضمین آنالیز آزمایشگاهی و ارسال مستقیم از کارگاه ${cleanWorkshop}\n` +
        `${productPriceNote ? `💰 ${productPriceNote}\n` : ''}` +
        `📲 برای سفارش فوری وارد پیج @${cleanHandle} یا ربات تلگرام @${cleanBot} شوید.`,
      hashtags: ['#کود_آلی', '#ورمیکمپوست', '#کشاورزی_نوین', '#تغذیه_گیاه', brandTag, '#باغبانی'],
      telegramPostText:
        `🌿 <b>${cleanTopic}</b>\n\n` +
        `${cleanDetails.slice(0, 500)}\n\n` +
        `${productPriceNote ? `💰 ${productPriceNote}\n\n` : ''}` +
        `🤖 سفارش آنلاین و آنی در ربات: @${cleanBot}\n` +
        `📸 اینستاگرام ما: https://www.instagram.com/${cleanHandle}/`,
      notebookLmSourceMarkdown:
        `# منبع ساختاریافته NotebookLM: ${cleanTopic}\n\n` +
        `- **مجموعه تولیدی:** ${cleanWorkshop}\n` +
        `- **اینستاگرام:** @${cleanHandle}\n` +
        `- **ربات فروش تلگرام:** @${cleanBot}\n\n` +
        `## خلاصه فنی و کاربردی\n${cleanDetails}\n\n` +
        `## نکات کلیدی و دستورالعمل مصرف\n` +
        `- رعایت دوز استاندارد کارگاه و بررسی رطوبت خاک پیش از مصرف\n` +
        `- پرهیز از اختلاط همزمان با ترکیبات قلیایی شدید در محلول‌پاشی\n\n` +
        `## سرفصل‌های پیشنهادی پادکست / Audio Overview در NotebookLM\n` +
        `1. اهمیت علمی و اقتصادی ${cleanTopic} برای باغداران و گلخانه‌داران\n` +
        `2. اشتباهات رایج در مصرف و کنترل رطوبت / اسیدیته خاک\n` +
        `3. استاندارد کیفیت ISIRI 13724 و نتایج میدانی باغداران\n`,
    };

    // Parse engine selection (either 'auto', 'provider:modelId', or legacy preferredProvider)
    const rawEngine = String(selectedEngine || '').trim();
    let forcedProvider: string | undefined = preferredProvider ? String(preferredProvider).trim() : undefined;
    let forcedGeminiModel: string | undefined = geminiModel ? String(geminiModel).trim() : undefined;
    let forcedOpenrouterModel: string | undefined = openrouterModel ? String(openrouterModel).trim() : undefined;
    let forcedPollinationsModel: string | undefined;

    if (rawEngine && rawEngine !== 'auto') {
      const colonIdx = rawEngine.indexOf(':');
      if (colonIdx > 0) {
        const engProv = rawEngine.slice(0, colonIdx).trim();
        const engModel = rawEngine.slice(colonIdx + 1).trim();
        forcedProvider = engProv;
        if (engProv === 'gemini') forcedGeminiModel = engModel;
        if (engProv === 'openrouter') forcedOpenrouterModel = engModel;
        if (engProv === 'pollinations') forcedPollinationsModel = engModel;
      } else {
        forcedProvider = rawEngine;
      }
    }

    const baseContextLines = [
      `موضوع یا محصول انتخابی: ${cleanTopic}`,
      cleanDetails ? `جزئیات و نکات فنی/کاتالوگ:\n${cleanDetails}` : '',
      productPriceNote ? `اطلاعات قیمت/بسته‌بندی: ${productPriceNote}` : '',
      `قالب محتوای درخواستی: ${format}`,
      `لحن نگارش: ${tone}`,
      `کارگاه تولیدی: ${cleanWorkshop} | اینستاگرام: @${cleanHandle} | ربات تلگرام: @${cleanBot}`,
    ]
      .filter(Boolean)
      .join('\n');

    const baseSystemInst = `${buildVermiHorticultureExpertInstruction(cleanWorkshop)}\nشما همزمان استراتژیست ارشد محتوای اینستاگرام کشاورزی، سناریونویس ریلز ویدیویی و تدوین‌گر اسناد پایه برای Google NotebookLM هستید. هرگز از کلمات «کارخانه» یا «رسمی» استفاده نکنید (همیشه «کارگاه» و «فروش / اصلی» به کار ببرید).`;

    const isAutoStageMode = !rawEngine || rawEngine === 'auto';
    const hasGemini = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
    const hasOpenRouter = Boolean(String(process.env.OPENROUTER_API_KEY || '').trim());

    const pickStageRouting = (stage: 'hook_reels' | 'caption_telegram' | 'notebooklm') => {
      if (!isAutoStageMode) {
        return {
          preferredProvider: forcedProvider,
          geminiModel: forcedGeminiModel,
          openrouterModel: forcedOpenrouterModel,
          pollinationsModel: forcedPollinationsModel,
        };
      }
      if (stage === 'hook_reels') {
        return {
          preferredProvider: forcedProvider || 'auto',
          geminiModel: 'gemini-4-hydrogen',
          openrouterModel: hasOpenRouter ? 'google/gemma-3-27b-it:free' : undefined,
          pollinationsModel: 'openai-fast',
        };
      }
      if (stage === 'caption_telegram') {
        return {
          preferredProvider: forcedProvider || 'auto',
          geminiModel: 'gemini-4-hydrogen',
          openrouterModel: hasOpenRouter ? 'meta-llama/llama-3.3-70b-instruct:free' : undefined,
          pollinationsModel: 'openai',
        };
      }
      // notebooklm deep structuring
      return {
        preferredProvider: forcedProvider || 'auto',
        geminiModel: hasGemini ? 'gemini-4-neon' : 'gemini-4-hydrogen',
        openrouterModel: hasOpenRouter ? 'deepseek/deepseek-chat-v3-0324:free' : undefined,
        pollinationsModel: 'openai',
      };
    };

    const runStageJson = async (
      stageName: string,
      stageKey: 'hook_reels' | 'caption_telegram' | 'notebooklm',
      promptSuffix: string,
      geminiProps: Record<string, any>
    ): Promise<{ ok: boolean; data: any; providerUsed: string; modelUsed: string; stageName: string }> => {
      const route = pickStageRouting(stageKey);
      try {
        const aiRes = await generateTextUnified({
          prompt: `${baseContextLines}\n\n${promptSuffix}`,
          systemInstruction: baseSystemInst,
          expectJson: true,
          preferredProvider: route.preferredProvider,
          geminiModel: route.geminiModel,
          openrouterModel: route.openrouterModel,
          pollinationsModel: route.pollinationsModel,
          geminiSchema: {
            type: Type.OBJECT,
            properties: geminiProps,
          },
          timeoutMs: 22000,
        });
        const parsed = parseJsonFromAiText(aiRes.text || '{}');
        return {
          ok: true,
          data: parsed && typeof parsed === 'object' ? parsed : {},
          providerUsed: aiRes.providerUsed,
          modelUsed: aiRes.modelUsed,
          stageName,
        };
      } catch (err: any) {
        console.warn(`Stage [${stageKey}] fell back cleanly:`, err?.message || err);
        return {
          ok: false,
          data: {},
          providerUsed: 'template',
          modelUsed: 'workshop-fallback',
          stageName,
        };
      }
    };

    const [stage1, stage2, stage3] = await Promise.all([
      runStageJson(
        'مرحله ۱ · قلاب ۳ ثانیه و سناریوی ریلز',
        'hook_reels',
        `فقط یک JSON معتبر (بدون متن اضافه) با این ۳ کلید به فارسی بنویس:
{
  "postTitle": "عنوان جذاب و کوتاه پست",
  "hook3Sec": "جمله قلاب ۳ ثانیه اول برای جذب باغدار",
  "reelVideoScript": "اسکریپت کامل صحنه به صحنه ریلز ۳۰ تا ۶۰ ثانیه‌ای با زمان‌بندی [۰-۳ ثانیه] تا [۳۰-۴۵ ثانیه]"
}`,
        {
          postTitle: { type: Type.STRING },
          hook3Sec: { type: Type.STRING },
          reelVideoScript: { type: Type.STRING },
        }
      ),
      runStageJson(
        'مرحله ۲ · کاروسل، کپشن و پست کانال تلگرام',
        'caption_telegram',
        `فقط یک JSON معتبر (بدون متن اضافه) با این ۴ کلید به فارسی بنویس:
{
  "carouselSlides": ["اسلاید ۱ ...", "اسلاید ۲ ...", "اسلاید ۳ ...", "اسلاید ۴ ..."],
  "instagramCaption": "کپشن کامل و حرفه‌ای اینستاگرام با ایموجی و دعوت به اقدام به @${cleanHandle} و @${cleanBot}",
  "hashtags": ["#کود_آلی", "#ورمیکمپوست", "#کشاورزی_نوین", "#باغبانی", "${brandTag}", "#تغذیه_گیاه"],
  "telegramPostText": "پست آماده کانال تلگرام با تگ‌های HTML مجاز <b> و <i> و لینک ربات @${cleanBot} و پیج @${cleanHandle}"
}`,
        {
          carouselSlides: { type: Type.ARRAY, items: { type: Type.STRING } },
          instagramCaption: { type: Type.STRING },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          telegramPostText: { type: Type.STRING },
        }
      ),
      runStageJson(
        'مرحله ۳ · سند ساختاریافته و پادکست NotebookLM',
        'notebooklm',
        `فقط یک JSON معتبر (بدون متن اضافه) با این ۱ کلید به فارسی بنویس:
{
  "notebookLmSourceMarkdown": "سند ساختاریافته و جامع با فرمت Markdown (# تیتر، نکات علمی، جدول یا بولت‌های اجرایی و سرفصل‌های پادکست Audio Overview) برای بارگذاری در Google NotebookLM"
}`,
        {
          notebookLmSourceMarkdown: { type: Type.STRING },
        }
      ),
    ]);

    const s1 = stage1.data || {};
    const s2 = stage2.data || {};
    const s3 = stage3.data || {};

    const normalizedSlides = Array.isArray(s2.carouselSlides) && s2.carouselSlides.length > 0
      ? s2.carouselSlides.map((item: unknown) => sanitizeText(item)).filter(Boolean)
      : templateFallback.carouselSlides;

    const normalizedTags = Array.isArray(s2.hashtags) && s2.hashtags.length > 0
      ? s2.hashtags
          .map((t: unknown) => sanitizeText(t))
          .filter(Boolean)
          .map((t: string) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '_')}`))
      : templateFallback.hashtags;

    const finalContent = {
      postTitle: sanitizeText(s1.postTitle, templateFallback.postTitle),
      hook3Sec: sanitizeText(s1.hook3Sec, templateFallback.hook3Sec),
      reelVideoScript: sanitizeText(s1.reelVideoScript, templateFallback.reelVideoScript),
      carouselSlides: normalizedSlides,
      instagramCaption: sanitizeText(s2.instagramCaption, templateFallback.instagramCaption),
      hashtags: normalizedTags,
      telegramPostText: sanitizeText(s2.telegramPostText, templateFallback.telegramPostText),
      notebookLmSourceMarkdown: sanitizeText(
        s3.notebookLmSourceMarkdown,
        templateFallback.notebookLmSourceMarkdown
      ),
    };

    const succeededStages = [stage1, stage2, stage3].filter((st) => st.ok);
    const primaryStage = succeededStages[0] || stage1;

    res.json({
      ok: true,
      isFallback: succeededStages.length === 0,
      providerUsed: succeededStages.length > 0 ? primaryStage.providerUsed : 'template',
      modelUsed: succeededStages.length > 0 ? primaryStage.modelUsed : 'workshop-fallback',
      stageModels: [stage1, stage2, stage3].map((st) => ({
        stage: st.stageName,
        providerUsed: st.providerUsed,
        modelUsed: st.modelUsed,
        ok: st.ok,
      })),
      content: finalContent,
    });
  } catch (err: any) {
    console.error('Unexpected error in /api/ai/instagram-content:', err);
    const cleanTopic = String(req.body?.topicTitle || 'تغذیه تخصصی گیاهان').trim();
    const cleanHandle = String(req.body?.instagramHandle || 'rostar.store').replace(/^@+/, '');
    const cleanBot = String(req.body?.botUsername || 'rostarbot').replace(/^@+/, '');
    const fallbackBrand = getLiveStoreName();
    const fallbackBrandTag = `#${fallbackBrand.replace(/\s+/g, '_')}`;
    res.json({
      ok: true,
      isFallback: true,
      providerUsed: 'template',
      modelUsed: 'workshop-fallback',
      stageModels: [],
      content: {
        postTitle: `${cleanTopic} — راهنمای کارگاه ${fallbackBrand}`,
        hook3Sec: `نکته طلایی درباره ${cleanTopic} که هر باغداری باید بداند!`,
        reelVideoScript: `[۰-۵ ثانیه]: معرفی ${cleanTopic}\n[۵-۲۵ ثانیه]: توضیح کاربرد عملی و دوز مصرف\n[۲۵-۴۰ ثانیه]: سفارش از @${cleanBot}`,
        carouselSlides: [
          `اسلاید ۱: ${cleanTopic}`,
          `اسلاید ۲: مزایا و ترکیب استاندارد`,
          `اسلاید ۳: سفارش سریع در @${cleanBot}`,
        ],
        instagramCaption: `🌱 ${cleanTopic}\n\nتضمین کیفیت کارگاه ${fallbackBrand}.\n📲 @${cleanHandle} | @${cleanBot}`,
        hashtags: ['#کود_آلی', '#ورمیکمپوست', fallbackBrandTag],
        telegramPostText: `🌿 <b>${cleanTopic}</b>\n\n🤖 سفارش در ربات: @${cleanBot}`,
        notebookLmSourceMarkdown: `# ${cleanTopic}\n\nمنبع آموزشی کارگاه ${fallbackBrand}`,
      },
    });
  }
});

// Publish formatted social post directly to configured Telegram Channel / Admin chat
app.post('/api/telegram/publish-content', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const { chatId, text, photoDataUrlOrPath, mediaDataUrls, videoDataUrl, mode } = req.body || {};
    const result = await telegramStoreBot.publishSocialPost({
      chatId: typeof chatId === 'string' ? chatId : undefined,
      text: String(text || ''),
      photoDataUrlOrPath: typeof photoDataUrlOrPath === 'string' ? photoDataUrlOrPath : undefined,
      mediaDataUrls: Array.isArray(mediaDataUrls) ? mediaDataUrls : undefined,
      videoDataUrlOrBuffer: typeof videoDataUrl === 'string' ? videoDataUrl : undefined,
      mode: typeof mode === 'string' ? (mode as any) : undefined,
    });
    res.status(result.ok ? 200 : 400).json(result);
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در انتشار محتوا در کانال تلگرام' });
  }
});

// =========================================================================
// Social Visual/Reels Staging, FFmpeg MP4 Transcoder & Approved Multi-Platform Publisher
// =========================================================================
const SOCIAL_MEDIA_STAGING_DIR = path.resolve(process.cwd(), 'data', 'social-media-staging');

const ALLOWED_MEDIA_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

function saveDataUrlToSocialStaging(dataUrl: string, prefix: string): {
  filename: string;
  fullPath: string;
  mimeType: string;
  sizeBytes: number;
} | null {
  const m = String(dataUrl || '').trim().match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/i);
  if (!m) return null;
  const mimeType = m[1].toLowerCase();
  if (!ALLOWED_MEDIA_UPLOAD_MIMES.has(mimeType)) return null;
  const buffer = Buffer.from(m[2], 'base64');
  if (!buffer.length) return null;
  const maxBytes = mimeType.startsWith('video/') ? 28 * 1024 * 1024 : 3 * 1024 * 1024;
  if (buffer.length > maxBytes) return null;
  fs.mkdirSync(SOCIAL_MEDIA_STAGING_DIR, { recursive: true });
  const ext = mimeType.includes('mp4')
    ? 'mp4'
    : mimeType.includes('webm')
      ? 'webm'
      : mimeType.includes('quicktime')
        ? 'mov'
        : mimeType.includes('png')
          ? 'png'
          : mimeType.includes('webp')
            ? 'webp'
            : mimeType.includes('gif')
              ? 'gif'
              : 'jpg';
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
  const fullPath = path.join(SOCIAL_MEDIA_STAGING_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return { filename, fullPath, mimeType, sizeBytes: buffer.length };
}

app.post('/api/store/media-upload', requireAdminBearer, (req: Request, res: Response) => {
  try {
    const { dataUrl, prefix } = req.body || {};
    const raw = String(dataUrl || '').trim();
    if (!/^data:(image\/(jpeg|jpg|png|webp|gif)|video\/(mp4|webm|quicktime));base64,/i.test(raw)) {
      res.status(400).json({
        ok: false,
        error: 'فقط فرمت‌های مجاز تصویری (JPG/PNG/WebP/GIF تا ۳ مگابایت) یا ویدیویی (MP4/WebM/MOV تا ۲۸ مگابایت) مجاز است.',
      });
      return;
    }
    const safePrefix = String(prefix || 'store-media').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'store-media';
    const saved = saveDataUrlToSocialStaging(raw, safePrefix);
    if (!saved) {
      res.status(400).json({ ok: false, error: 'فرمت یا حجم فایل رسانه خارج از محدوده مجاز است.' });
      return;
    }
    res.json({
      ok: true,
      url: `/api/social/media/${saved.filename}`,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ذخیره فایل رسانه در سرور' });
  }
});

app.get('/api/social/media/:filename', (req: Request, res: Response) => {
  try {
    const safeName = path.basename(String(req.params.filename || '').trim());
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).send('Invalid filename');
      return;
    }
    const fullPath = path.join(SOCIAL_MEDIA_STAGING_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).send('Not found');
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mimeType =
      ext === '.mp4'
        ? 'video/mp4'
        : ext === '.webm'
          ? 'video/webm'
          : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : 'image/jpeg';
    const stat = fs.statSync(fullPath);
    const range = req.headers.range;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isFinite(start) && start < stat.size) {
        const safeEnd = Math.min(Number.isFinite(end) ? end : stat.size - 1, stat.size - 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${safeEnd}/${stat.size}`);
        res.setHeader('Content-Length', String(safeEnd - start + 1));
        fs.createReadStream(fullPath, { start, end: safeEnd }).pipe(res);
        return;
      }
    }
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(fullPath).pipe(res);
  } catch {
    res.status(500).json({ ok: false, error: 'Media read failed' });
  }
});

// Free background artwork proxy for Instagram posts & Reels cover (Pollinations, graceful fallback)
app.post('/api/ai/social-image', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const { prompt, aspect = '1:1' } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      res.status(400).json({ ok: false, error: 'توضیح تصویر خالی است.' });
      return;
    }
    const width = aspect === '9:16' ? 720 : 1080;
    const height = aspect === '9:16' ? 1280 : 1080;
    const seed = Math.floor(Math.random() * 999999);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=${width}&height=${height}&nologo=true&seed=${seed}&model=flux`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'RostarStudio/1.0' },
      signal: AbortSignal.timeout(22000),
    });
    if (!resp.ok) {
      res.status(502).json({ ok: false, error: 'سرویس تولید تصویر موقتاً شلوغ است؛ طرح گرافیکی کارگاهی جایگزین فعال است.' });
      return;
    }
    const arrBuf = await resp.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (buf.length < 1024) {
      res.status(502).json({ ok: false, error: 'تصویر معتبری دریافت نشد.' });
      return;
    }
    const mimeType = (resp.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    res.json({
      ok: true,
      imageDataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
      provider: 'pollinations-flux',
    });
  } catch (err: any) {
    res.status(502).json({
      ok: false,
      error: err?.message || 'تولید تصویر پس‌زمینه ممکن نشد؛ طرح گرافیکی اختصاصی کارگاهی بدون مشکل قابل استفاده است.',
    });
  }
});

// Transcode recorded WebM Reels video to universal H.264/AAC MP4 using server ffmpeg
app.post('/api/social/transcode-mp4', requireAdminBearer, async (req: Request, res: Response) => {
  const rawVideoDataUrl = String(req.body?.videoDataUrl || '').trim();
  const match = rawVideoDataUrl.match(/^data:(video\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
  if (!match) {
    res.status(400).json({ ok: false, error: 'فرمت ویدیو نامعتبر است.' });
    return;
  }

  fs.mkdirSync(SOCIAL_MEDIA_STAGING_DIR, { recursive: true });
  const id = `reel-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const inExt = match[1].includes('mp4') ? 'mp4' : 'webm';
  const inPath = path.join(SOCIAL_MEDIA_STAGING_DIR, `${id}-in.${inExt}`);
  const outFilename = `${id}.mp4`;
  const outPath = path.join(SOCIAL_MEDIA_STAGING_DIR, outFilename);

  try {
    fs.writeFileSync(inPath, Buffer.from(match[2], 'base64'));
    await new Promise<void>((resolve, reject) => {
      const ff = spawn('/usr/bin/ffmpeg', [
        '-y',
        '-i',
        inPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        outPath,
      ]);
      const timer = setTimeout(() => {
        try {
          ff.kill('SIGKILL');
        } catch {
          // ignore
        }
        reject(new Error('ffmpeg transcode timeout'));
      }, 45000);
      ff.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ff.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(outPath)) {
          resolve();
        } else {
          reject(new Error(`ffmpeg exited with code ${code}`));
        }
      });
    });

    const mp4Buf = fs.readFileSync(outPath);
    try {
      fs.unlinkSync(inPath);
    } catch {
      // ignore cleanup error
    }
    res.json({
      ok: true,
      mimeType: 'video/mp4',
      filename: outFilename,
      mediaUrl: `/api/social/media/${outFilename}`,
      videoDataUrl: `data:video/mp4;base64,${mp4Buf.toString('base64')}`,
      sizeBytes: mp4Buf.length,
    });
  } catch (err: any) {
    try {
      if (fs.existsSync(inPath)) fs.unlinkSync(inPath);
    } catch {
      // ignore
    }
    res.status(500).json({
      ok: false,
      error: err?.message || 'تبدیل ویدیو به MP4 انجام نشد.',
    });
  }
});

// Admin-Approved Multi-Platform Social Publisher (Telegram Channel + Instagram)
app.post('/api/social/publish', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const {
      adminApproved,
      platforms = [],
      mode = 'post',
      mediaImagesBase64 = [],
      reelVideoBase64 = '',
      telegramText = '',
      instagramCaption = '',
      telegramChatId,
    } = req.body || {};

    if (adminApproved !== true) {
      res.status(400).json({
        ok: false,
        error: 'تایید نهایی پیش‌نمایش توسط مدیر پیش از انتشار الزامی است.',
      });
      return;
    }

    const platformList: Array<'telegram' | 'instagram'> = Array.isArray(platforms)
      ? platforms.filter((p): p is 'telegram' | 'instagram' => p === 'telegram' || p === 'instagram')
      : [];

    if (platformList.length === 0) {
      res.status(400).json({ ok: false, error: 'لطفاً حداقل یک پلتفرم مقصد (تلگرام یا اینستاگرام) را انتخاب کنید.' });
      return;
    }

    const cleanImages = Array.isArray(mediaImagesBase64)
      ? mediaImagesBase64.filter((x: unknown): x is string => typeof x === 'string' && x.startsWith('data:image/'))
      : [];
    const cleanVideo = typeof reelVideoBase64 === 'string' && reelVideoBase64.startsWith('data:video/')
      ? reelVideoBase64
      : '';

    const reqOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const publicBaseUrl = (String(process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '')) || reqOrigin;

    const results: {
      telegram?: { ok: boolean; mediaType?: string; messageId?: number; error?: string };
      instagram?: {
        ok: boolean;
        published?: boolean;
        needsConfig?: boolean;
        mediaId?: string;
        stagedUrls?: string[];
        error?: string;
        note?: string;
      };
    } = {};

    // 1. Publish to Telegram Channel / Admin Chat
    if (platformList.includes('telegram')) {
      const tgCaption = String(telegramText || instagramCaption || '').trim();
      const tgMode =
        mode === 'reels' && cleanVideo
          ? 'video'
          : cleanImages.length >= 2
            ? 'carousel'
            : cleanImages.length === 1
              ? 'photo'
              : 'text';
      const tgRes = await telegramStoreBot.publishSocialPost({
        chatId: typeof telegramChatId === 'string' ? telegramChatId : undefined,
        text: tgCaption,
        mode: tgMode,
        mediaDataUrls: cleanImages,
        photoDataUrlOrPath: cleanImages[0],
        videoDataUrlOrBuffer: cleanVideo || undefined,
      });
      results.telegram = tgRes;
    }

    // 2. Publish / Stage for Instagram
    if (platformList.includes('instagram')) {
      const stagedUrls: string[] = [];
      for (let i = 0; i < cleanImages.length; i++) {
        const saved = saveDataUrlToSocialStaging(cleanImages[i], `ig-slide-${i + 1}`);
        if (saved) stagedUrls.push(`${publicBaseUrl}/api/social/media/${saved.filename}`);
      }
      let stagedVideoUrl = '';
      if (cleanVideo) {
        const savedVid = saveDataUrlToSocialStaging(cleanVideo, 'ig-reel');
        if (savedVid) {
          stagedVideoUrl = `${publicBaseUrl}/api/social/media/${savedVid.filename}`;
          stagedUrls.unshift(stagedVideoUrl);
        }
      }

      const igUserId = String(process.env.IG_BUSINESS_ACCOUNT_ID || '').trim();
      const igToken = String(process.env.IG_ACCESS_TOKEN || process.env.IG_GRAPH_ACCESS_TOKEN || '').trim();
      const isPublicReachable =
        /^https:\/\//i.test(publicBaseUrl) &&
        !publicBaseUrl.includes('localhost') &&
        !publicBaseUrl.includes('127.0.0.1');

      if (!igUserId || !igToken) {
        results.instagram = {
          ok: true,
          published: false,
          needsConfig: true,
          stagedUrls,
          note: 'فایل‌های نهایی پست/ریلز اینستاگرام با تایید شما آماده و ذخیره شدند. برای انتشار مستقیم بدون خروج از پنل، شناسه و توکن Instagram Graph API را ثبت کنید؛ هم‌اکنون می‌توانید با یک کلیک دانلود و در اینستاگرام بارگذاری نمایید.',
        };
      } else if (!isPublicReachable) {
        results.instagram = {
          ok: true,
          published: false,
          needsConfig: true,
          stagedUrls,
          note: 'توکن اینستاگرام ثبت شده اما آدرس سرور عمومی HTTPS (PUBLIC_APP_URL) برای دریافت فایل توسط سرورهای متا هنوز تنظیم نشده است؛ فایل‌ها برای دانلود و آپلود مستقیم آماده‌اند.',
        };
      } else {
        try {
          const igGraph = 'https://graph.facebook.com/v21.0';
          const caption = String(instagramCaption || telegramText || '').slice(0, 2200);
          let creationId = '';

          if (mode === 'reels' && stagedVideoUrl) {
            const createResp = await fetch(`${igGraph}/${encodeURIComponent(igUserId)}/media`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                media_type: 'REELS',
                video_url: stagedVideoUrl,
                caption,
                share_to_feed: true,
                access_token: igToken,
              }),
            });
            const createJson = (await createResp.json().catch(() => null)) as any;
            if (!createResp.ok || !createJson?.id) {
              throw new Error(createJson?.error?.message || 'خطا در ساخت کانتینر ریلز اینستاگرام');
            }
            creationId = String(createJson.id);
          } else if (stagedUrls.length >= 2) {
            const childIds: string[] = [];
            for (const imgUrl of stagedUrls.slice(0, 10)) {
              const childResp = await fetch(`${igGraph}/${encodeURIComponent(igUserId)}/media`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  image_url: imgUrl,
                  is_carousel_item: true,
                  access_token: igToken,
                }),
              });
              const childJson = (await childResp.json().catch(() => null)) as any;
              if (childJson?.id) childIds.push(String(childJson.id));
            }
            if (childIds.length < 2) {
              throw new Error('ساخت اسلایدهای کاروسل اینستاگرام ناموفق بود.');
            }
            const carResp = await fetch(`${igGraph}/${encodeURIComponent(igUserId)}/media`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                media_type: 'CAROUSEL',
                children: childIds.join(','),
                caption,
                access_token: igToken,
              }),
            });
            const carJson = (await carResp.json().catch(() => null)) as any;
            if (!carResp.ok || !carJson?.id) {
              throw new Error(carJson?.error?.message || 'خطا در ساخت کاروسل اینستاگرام');
            }
            creationId = String(carJson.id);
          } else if (stagedUrls[0]) {
            const imgResp = await fetch(`${igGraph}/${encodeURIComponent(igUserId)}/media`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                image_url: stagedUrls[0],
                caption,
                access_token: igToken,
              }),
            });
            const imgJson = (await imgResp.json().catch(() => null)) as any;
            if (!imgResp.ok || !imgJson?.id) {
              throw new Error(imgJson?.error?.message || 'خطا در ارسال تصویر به اینستاگرام');
            }
            creationId = String(imgJson.id);
          } else {
            throw new Error('هیچ تصویر یا ویدیوی آماده‌ای برای انتشار در اینستاگرام وجود ندارد.');
          }

          // Poll container readiness (especially required for Reels processing)
          for (let attempt = 0; attempt < 15; attempt++) {
            await new Promise((r) => setTimeout(r, 2000));
            const stResp = await fetch(
              `${igGraph}/${encodeURIComponent(creationId)}?fields=status_code&access_token=${encodeURIComponent(igToken)}`
            );
            const stJson = (await stResp.json().catch(() => null)) as any;
            const code = String(stJson?.status_code || '');
            if (code === 'FINISHED' || !code) break;
            if (code === 'ERROR' || code === 'EXPIRED') {
              throw new Error('پردازش رسانه توسط سرور اینستاگرام با خطا مواجه شد.');
            }
          }

          const pubResp = await fetch(`${igGraph}/${encodeURIComponent(igUserId)}/media_publish`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              creation_id: creationId,
              access_token: igToken,
            }),
          });
          const pubJson = (await pubResp.json().catch(() => null)) as any;
          if (!pubResp.ok || !pubJson?.id) {
            throw new Error(pubJson?.error?.message || 'انتشار نهایی در اینستاگرام ناموفق بود.');
          }

          results.instagram = {
            ok: true,
            published: true,
            mediaId: String(pubJson.id),
            stagedUrls,
            note: `پست/ریلز با شناسه ${pubJson.id} با موفقیت در اینستاگرام منتشر شد ✓`,
          };
        } catch (igErr: any) {
          results.instagram = {
            ok: false,
            published: false,
            stagedUrls,
            error: igErr?.message || 'خطا در اتصال به API اینستاگرام',
          };
        }
      }
    }

    const overallOk =
      (!results.telegram || results.telegram.ok) &&
      (!results.instagram || results.instagram.ok);
    res.status(overallOk ? 200 : 400).json({
      ok: overallOk,
      approvedAt: new Date().toISOString(),
      results,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در انتشار تاییدشده محتوا' });
  }
});

// =========================================================================
// Content Studio Local Filesystem Categorized Storage (Admin Configurable)
// =========================================================================
const DEFAULT_STUDIO_LOCAL_DIR = path.resolve(process.cwd(), 'data', 'content-studio');
const CONTENT_STUDIO_CONFIG_FILE = path.resolve(process.cwd(), 'data', 'content-studio-config.json');

function sanitizeFsSegment(raw: string, fallback = 'general'): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!clean || clean === '.' || clean === '..') return fallback;
  return clean;
}

const ALLOWED_STUDIO_ROOTS = [
  path.resolve(process.cwd(), 'data'),
  path.resolve(os.homedir(), 'RostarStudio'),
  path.resolve(os.homedir(), 'SafariBiotechStudio'),
];

function isPathInsideAllowedStudioRoots(candidate: string): boolean {
  const normalized = path.resolve(candidate);
  return ALLOWED_STUDIO_ROOTS.some(
    (root) => normalized === root || normalized.startsWith(root + path.sep)
  );
}

function resolveStudioBaseDir(overrideDir?: string): string {
  let targetRaw = String(overrideDir || '').trim();
  if (!targetRaw) {
    try {
      if (fs.existsSync(CONTENT_STUDIO_CONFIG_FILE)) {
        const cfg = JSON.parse(fs.readFileSync(CONTENT_STUDIO_CONFIG_FILE, 'utf8'));
        if (cfg && typeof cfg.baseDir === 'string' && cfg.baseDir.trim()) {
          targetRaw = cfg.baseDir.trim();
        }
      }
    } catch {
      // ignore invalid config
    }
  }
  if (!targetRaw) return DEFAULT_STUDIO_LOCAL_DIR;
  const resolved = path.isAbsolute(targetRaw)
    ? path.resolve(targetRaw)
    : path.resolve(process.cwd(), targetRaw);
  if (!isPathInsideAllowedStudioRoots(resolved)) {
    throw new Error('مسیر ذخیره‌سازی فقط در پوشه مجاز داده‌های استودیو (data/ یا RostarStudio) قابل تنظیم است.');
  }
  return resolved;
}

function readAllStudioLocalArchive(baseDirInput?: string) {
  const baseDir = resolveStudioBaseDir(baseDirInput);
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }
  const categoriesMap = new Map<
    string,
    { categoryKey: string; categoryLabel: string; folderPath: string; items: any[] }
  >();

  const dirEntries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const catEnt of dirEntries) {
    if (!catEnt.isDirectory()) continue;
    const categoryKey = catEnt.name;
    const catFolderPath = path.join(baseDir, categoryKey);
    const items: any[] = [];
    let categoryLabel = categoryKey.replace(/-/g, ' ');

    const subEntries = fs.readdirSync(catFolderPath, { withFileTypes: true });
    for (const sub of subEntries) {
      if (sub.isDirectory()) {
        const itemFolder = path.join(catFolderPath, sub.name);
        const jsonPath = path.join(itemFolder, 'content.json');
        if (fs.existsSync(jsonPath)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
            if (parsed && parsed.content) {
              if (parsed.categoryLabel) categoryLabel = String(parsed.categoryLabel);
              items.push({
                id: parsed.id || sub.name,
                folderName: sub.name,
                categoryKey,
                categoryLabel: parsed.categoryLabel || categoryLabel,
                sourceKind: parsed.sourceKind || 'custom',
                sourceName: parsed.sourceName || '',
                format: parsed.format || 'reels',
                providerUsed: parsed.providerUsed || '',
                modelUsed: parsed.modelUsed || '',
                createdAt: parsed.createdAt || new Date().toISOString(),
                createdAtMs: Number(parsed.createdAtMs) || Date.now(),
                localFolderPath: itemFolder,
                content: parsed.content,
              });
            }
          } catch {
            // skip malformed file
          }
        }
      } else if (sub.isFile() && sub.name.endsWith('.json')) {
        const jsonPath = path.join(catFolderPath, sub.name);
        try {
          const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
          if (parsed && parsed.content) {
            if (parsed.categoryLabel) categoryLabel = String(parsed.categoryLabel);
            items.push({
              id: parsed.id || sub.name.replace(/\.json$/, ''),
              folderName: sub.name,
              categoryKey,
              categoryLabel: parsed.categoryLabel || categoryLabel,
              sourceKind: parsed.sourceKind || 'custom',
              sourceName: parsed.sourceName || '',
              format: parsed.format || 'reels',
              providerUsed: parsed.providerUsed || '',
              modelUsed: parsed.modelUsed || '',
              createdAt: parsed.createdAt || new Date().toISOString(),
              createdAtMs: Number(parsed.createdAtMs) || Date.now(),
              localFolderPath: jsonPath,
              content: parsed.content,
            });
          }
        } catch {
          // ignore
        }
      }
    }

    items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    categoriesMap.set(categoryKey, {
      categoryKey,
      categoryLabel,
      folderPath: catFolderPath,
      items,
    });
  }

  const categories = Array.from(categoriesMap.values()).map((c) => ({
    categoryKey: c.categoryKey,
    categoryLabel: c.categoryLabel,
    folderPath: c.folderPath,
    count: c.items.length,
    items: c.items,
  }));

  categories.sort((a, b) => b.count - a.count || a.categoryLabel.localeCompare(b.categoryLabel, 'fa'));
  return { baseDir, categories };
}

app.get('/api/content-studio/local/list', requireAdminBearer, (req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const qBase = typeof req.query.baseDir === 'string' ? req.query.baseDir : undefined;
    const data = readAllStudioLocalArchive(qBase);
    res.json({ ok: true, ...data });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'خطا در خواندن آرشیو لوکال استودیو محتوا' });
  }
});

app.post('/api/content-studio/local/config', requireAdminBearer, (req: Request, res: Response) => {
  try {
    const rawDir = String(req.body?.baseDir || '').trim() || './data/content-studio';
    const resolved = resolveStudioBaseDir(rawDir);
    fs.mkdirSync(resolved, { recursive: true });
    fs.mkdirSync(path.dirname(CONTENT_STUDIO_CONFIG_FILE), { recursive: true });
    fs.writeFileSync(
      CONTENT_STUDIO_CONFIG_FILE,
      JSON.stringify({ baseDir: rawDir, resolvedDir: resolved, updatedAt: new Date().toISOString() }, null, 2),
      'utf8'
    );
    const archive = readAllStudioLocalArchive(resolved);
    res.json({ ok: true, rawDir, ...archive });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || 'آدرس پوشه لوکال معتبر نیست یا قابل دسترسی نمی‌باشد.' });
  }
});

app.post('/api/content-studio/local/save', requireAdminBearer, (req: Request, res: Response) => {
  try {
    const {
      baseDir: reqBaseDir,
      categoryLabel = 'عمومی کارگاه',
      sourceKind = 'custom',
      sourceName = '',
      format = 'reels',
      providerUsed = '',
      modelUsed = '',
      content: rawContent,
      mediaImagesBase64 = [],
      reelVideoBase64 = '',
      publishedPlatforms = [],
    } = req.body || {};

    const hasMedia =
      (Array.isArray(mediaImagesBase64) && mediaImagesBase64.length > 0) ||
      (typeof reelVideoBase64 === 'string' && reelVideoBase64.startsWith('data:video/'));
    const content =
      rawContent && typeof rawContent === 'object' && String(rawContent.postTitle || '').trim()
        ? rawContent
        : hasMedia
          ? {
              postTitle: String(sourceName || rawContent?.postTitle || 'تصویر و فایل گرافیکی کارگاه').trim(),
              hook3Sec: String(rawContent?.hook3Sec || ''),
              reelVideoScript: String(rawContent?.reelVideoScript || ''),
              carouselSlides: Array.isArray(rawContent?.carouselSlides) ? rawContent.carouselSlides : [],
              instagramCaption: String(rawContent?.instagramCaption || ''),
              hashtags: Array.isArray(rawContent?.hashtags) ? rawContent.hashtags : [],
              telegramPostText: String(rawContent?.telegramPostText || ''),
              notebookLmSourceMarkdown: String(rawContent?.notebookLmSourceMarkdown || ''),
            }
          : null;

    if (!content || !content.postTitle) {
      res.status(400).json({ ok: false, error: 'اطلاعات محتوای تولیدشده برای ذخیره کامل نیست.' });
      return;
    }

    const baseDir = resolveStudioBaseDir(typeof reqBaseDir === 'string' ? reqBaseDir : undefined);
    const categoryKey = sanitizeFsSegment(String(categoryLabel || 'عمومی'), 'general');
    const catDir = path.join(baseDir, categoryKey);
    fs.mkdirSync(catDir, { recursive: true });

    const nowMs = Date.now();
    const stamp = new Date(nowMs).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const titleSlug = sanitizeFsSegment(String(content.postTitle || 'post'), 'post').slice(0, 38);
    const id = `cs-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
    const folderName = `${stamp}_${titleSlug}`;
    const itemDir = path.join(catDir, folderName);
    fs.mkdirSync(itemDir, { recursive: true });

    const savedFiles: string[] = [];
    if (Array.isArray(mediaImagesBase64)) {
      mediaImagesBase64.forEach((imgUrl: unknown, idx: number) => {
        if (typeof imgUrl !== 'string') return;
        const m = imgUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
        if (!m) return;
        const ext = m[1].includes('png') ? 'png' : 'jpg';
        const fname = `slide-${idx + 1}.${ext}`;
        fs.writeFileSync(path.join(itemDir, fname), Buffer.from(m[2], 'base64'));
        savedFiles.push(fname);
      });
    }
    if (typeof reelVideoBase64 === 'string') {
      const vm = reelVideoBase64.match(/^data:(video\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
      if (vm) {
        const ext = vm[1].includes('mp4') ? 'mp4' : 'webm';
        const fname = `reel-video.${ext}`;
        fs.writeFileSync(path.join(itemDir, fname), Buffer.from(vm[2], 'base64'));
        savedFiles.push(fname);
      }
    }

    const record = {
      id,
      categoryKey,
      categoryLabel: String(categoryLabel || categoryKey).trim(),
      sourceKind,
      sourceName,
      format,
      providerUsed,
      modelUsed,
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
      savedFiles,
      publishedPlatforms: Array.isArray(publishedPlatforms) ? publishedPlatforms : [],
      content,
    };

    fs.writeFileSync(path.join(itemDir, 'content.json'), JSON.stringify(record, null, 2), 'utf8');
    fs.writeFileSync(
      path.join(itemDir, 'instagram.txt'),
      [
        `عنوان: ${content.postTitle || ''}`,
        `\nقلاب ۳ ثانیه:\n${content.hook3Sec || ''}`,
        `\nاسکریپت ویدیو / ریلز:\n${content.reelVideoScript || ''}`,
        Array.isArray(content.carouselSlides) && content.carouselSlides.length > 0
          ? `\nاسلایدهای کاروسل:\n${content.carouselSlides.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}`
          : '',
        `\nکپشن اینستاگرام:\n${content.instagramCaption || ''}`,
        Array.isArray(content.hashtags) ? `\nهشتگ‌ها:\n${content.hashtags.join(' ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      'utf8'
    );
    fs.writeFileSync(path.join(itemDir, 'telegram.txt'), String(content.telegramPostText || ''), 'utf8');
    fs.writeFileSync(
      path.join(itemDir, 'notebooklm.md'),
      String(content.notebookLmSourceMarkdown || `# ${content.postTitle}\n\n${content.instagramCaption || ''}`),
      'utf8'
    );

    const archive = readAllStudioLocalArchive(baseDir);
    res.json({ ok: true, savedId: id, itemDir, savedFiles, ...archive });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ذخیره فایل در مسیر لوکال' });
  }
});

app.post('/api/content-studio/local/delete', requireAdminBearer, (req: Request, res: Response) => {
  try {
    const { baseDir: reqBaseDir, categoryKey, folderName } = req.body || {};
    const baseDir = resolveStudioBaseDir(typeof reqBaseDir === 'string' ? reqBaseDir : undefined);
    const safeCat = sanitizeFsSegment(String(categoryKey || ''), '');
    const safeFolder = sanitizeFsSegment(String(folderName || ''), '');
    if (!safeCat || !safeFolder) {
      res.status(400).json({ ok: false, error: 'شناسه دسته یا فایل معتبر نیست.' });
      return;
    }
    const targetPath = path.resolve(baseDir, safeCat, safeFolder);
    if (!targetPath.startsWith(path.resolve(baseDir) + path.sep)) {
      res.status(400).json({ ok: false, error: 'مسیر خارج از پوشه مجاز است.' });
      return;
    }
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
    const archive = readAllStudioLocalArchive(baseDir);
    res.json({ ok: true, ...archive });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در حذف فایل لوکال' });
  }
});

// =========================================================================
// Per-Product Separate Dossier JSON Files & Period Costing Snapshot
// =========================================================================
const WORKSHOP_PRODUCT_FILES_DIR = path.resolve(process.cwd(), 'data', 'production-products');

app.get('/api/workshop/product-files', requireAdminBearer, requirePermission('production'), (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (!fs.existsSync(WORKSHOP_PRODUCT_FILES_DIR)) {
      fs.mkdirSync(WORKSHOP_PRODUCT_FILES_DIR, { recursive: true });
    }
    const entries = fs.readdirSync(WORKSHOP_PRODUCT_FILES_DIR, { withFileTypes: true });
    const dossiers: Record<string, any> = {};
    const filesMeta: Array<{ fileName: string; productId: string; productName: string; batchCount: number; updatedAt: string }> = [];

    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.endsWith('.json') || ent.name.startsWith('_')) continue;
      try {
        const full = path.join(WORKSHOP_PRODUCT_FILES_DIR, ent.name);
        const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (parsed && parsed.productId) {
          dossiers[parsed.productId] = parsed;
          filesMeta.push({
            fileName: ent.name,
            productId: parsed.productId,
            productName: parsed.productName || parsed.productId,
            batchCount: Array.isArray(parsed.batches) ? parsed.batches.length : 0,
            updatedAt: parsed.updatedAt || '',
          });
        }
      } catch {
        // ignore invalid json
      }
    }

    res.json({
      ok: true,
      directory: WORKSHOP_PRODUCT_FILES_DIR,
      dossiers,
      files: filesMeta,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در خواندن فایل‌های مجزای محصولات' });
  }
});

app.post('/api/workshop/product-files/save', requireAdminBearer, requirePermission('production'), (req: Request, res: Response) => {
  try {
    const { dossiers, periodSummary } = req.body || {};
    if (!dossiers || typeof dossiers !== 'object') {
      res.status(400).json({ ok: false, error: 'فایل‌های محصولات ارسال نشده است.' });
      return;
    }
    if (!fs.existsSync(WORKSHOP_PRODUCT_FILES_DIR)) {
      fs.mkdirSync(WORKSHOP_PRODUCT_FILES_DIR, { recursive: true });
    }

    const writtenFiles: string[] = [];
    for (const [productId, dossier] of Object.entries(dossiers)) {
      if (!dossier || typeof dossier !== 'object') continue;
      const safeId = sanitizeFsSegment(productId, 'product');
      const fileName = `product-${safeId}.json`;
      const fullPath = path.join(WORKSHOP_PRODUCT_FILES_DIR, fileName);
      fs.writeFileSync(
        fullPath,
        JSON.stringify(
          {
            ...(dossier as any),
            productId,
            fileName,
            updatedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        'utf8'
      );
      writtenFiles.push(fileName);
    }

    if (periodSummary && typeof periodSummary === 'object') {
      fs.writeFileSync(
        path.join(WORKSHOP_PRODUCT_FILES_DIR, '_workshop-period-summary.json'),
        JSON.stringify({ ...periodSummary, updatedAt: new Date().toISOString() }, null, 2),
        'utf8'
      );
    }

    res.json({
      ok: true,
      directory: WORKSHOP_PRODUCT_FILES_DIR,
      writtenFiles,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ذخیره فایل‌های مجزای محصولات' });
  }
});

const pendingGatewayTransactions = new Map<
  string,
  {
    gateway: 'zarinpal' | 'idpay';
    orderNumber: string;
    amountRial: number;
    amountToman: number;
    createdAtMs: number;
  }
>();

function resolvePublicServerOrigin(req: Request): string {
  const configured = String(process.env.PUBLIC_APP_URL || process.env.APP_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
  return `${protoHeader}://${hostHeader}`;
}

app.post('/api/payments/initiate', publicWriteRateLimiter, async (req: Request, res: Response) => {
  try {
    const { gateway, orderNumber, mobile, description } = req.body || {};
    const selectedGateway: 'zarinpal' | 'idpay' = gateway === 'idpay' ? 'idpay' : 'zarinpal';
    const cleanOrderNumber = String(orderNumber || '').trim();
    if (!cleanOrderNumber) {
      res.status(400).json({ ok: false, error: 'شماره سفارش برای پرداخت آنلاین الزامی است.' });
      return;
    }
    const storedOrder = telegramCloudDb.getOrderByNumber(cleanOrderNumber);
    if (!storedOrder) {
      res.status(404).json({ ok: false, error: 'سفارش ثبت‌شده با این شماره در سامانه یافت نشد.' });
      return;
    }
    if (storedOrder.paymentStatus === 'paid') {
      res.status(400).json({ ok: false, error: 'این سفارش قبلاً تسویه و تایید شده است.' });
      return;
    }
    // Authoritative server-side payable amount from persisted order (ignores client-supplied amountToman)
    const numericAmountToman = Math.max(0, Math.round(Number(storedOrder.finalPayableToman || 0)));
    const amountRial = numericAmountToman * 10;

    if (numericAmountToman <= 0) {
      res.status(400).json({ ok: false, error: 'مبلغ قابل پرداخت سفارش معتبر نیست.' });
      return;
    }

    // Expire stale pending tx records older than 2 hours
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [key, item] of pendingGatewayTransactions.entries()) {
      if (item.createdAtMs < cutoff) pendingGatewayTransactions.delete(key);
    }

    const origin = resolvePublicServerOrigin(req);
    const callbackUrl = `${origin}/api/payments/callback?gateway=${selectedGateway}&order=${encodeURIComponent(String(orderNumber))}`;

    if (selectedGateway === 'zarinpal') {
      const merchantId = String(process.env.ZARINPAL_MERCHANT_ID || '').trim();
      if (!merchantId) {
        res.json({
          ok: true,
          configured: false,
          mode: 'proforma_fallback',
          gateway: 'zarinpal',
          message: 'مرچنت زرین‌پال در سرور پیکربندی نشده است؛ سفارش با درخواست پرداخت آنلاین و صدور پیش‌فاکتور ثبت شد.',
        });
        return;
      }
      const isSandbox = String(process.env.ZARINPAL_SANDBOX || '').trim().toLowerCase() === 'true';
      const zpBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
      const zpRes = await fetch(`${zpBase}/pg/v4/payment/request.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchant_id: merchantId,
          amount: amountRial,
          callback_url: callbackUrl,
          description: String(description || `پرداخت سفارش ${orderNumber} - ${getLiveStoreName()}`).slice(0, 240),
          metadata: mobile ? { mobile: String(mobile) } : undefined,
        }),
      });
      const zpData: any = await zpRes.json().catch(() => ({}));
      const authority = zpData?.data?.authority;
      if (zpRes.ok && authority) {
        pendingGatewayTransactions.set(String(authority), {
          gateway: 'zarinpal',
          orderNumber: String(orderNumber),
          amountRial,
          amountToman: numericAmountToman,
          createdAtMs: Date.now(),
        });
        res.json({
          ok: true,
          configured: true,
          gateway: 'zarinpal',
          authority,
          paymentUrl: `${zpBase}/pg/StartPay/${authority}`,
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error: zpData?.errors?.message || 'خطا در اتصال به درگاه زرین‌پال',
      });
      return;
    }

    const idpayKey = String(process.env.IDPAY_API_KEY || '').trim();
    if (!idpayKey) {
      res.json({
        ok: true,
        configured: false,
        mode: 'proforma_fallback',
        gateway: 'idpay',
        message: 'کلید آیدی‌پی در سرور پیکربندی نشده است؛ سفارش با درخواست پرداخت آنلاین و صدور پیش‌فاکتور ثبت شد.',
      });
      return;
    }

    const idpaySandbox = String(process.env.IDPAY_SANDBOX || '').trim().toLowerCase() === 'true';
    const idpRes = await fetch('https://api.idpay.ir/v1.1/payment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': idpayKey,
        ...(idpaySandbox ? { 'X-SANDBOX': '1' } : {}),
      },
      body: JSON.stringify({
        order_id: String(orderNumber),
        amount: amountRial,
        phone: String(mobile || ''),
        desc: String(description || `پرداخت سفارش ${orderNumber}`).slice(0, 240),
        callback: callbackUrl,
      }),
    });
    const idpData: any = await idpRes.json().catch(() => ({}));
    if (idpRes.ok && idpData?.link && idpData?.id) {
      pendingGatewayTransactions.set(String(idpData.id), {
        gateway: 'idpay',
        orderNumber: String(orderNumber),
        amountRial,
        amountToman: numericAmountToman,
        createdAtMs: Date.now(),
      });
      res.json({
        ok: true,
        configured: true,
        gateway: 'idpay',
        authority: idpData.id,
        paymentUrl: idpData.link,
      });
      return;
    }
    res.status(502).json({
      ok: false,
      error: idpData?.error_message || 'خطا در اتصال به درگاه آیدی‌پی',
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در راه‌اندازی درگاه پرداخت' });
  }
});

async function handlePaymentGatewayCallback(req: Request, res: Response): Promise<void> {
  const gatewayParam = String(req.query.gateway || req.body?.gateway || 'zarinpal').trim().toLowerCase();
  const orderParam = String(req.query.order || req.body?.order_id || '').trim();
  const authority = String(req.query.Authority || req.body?.id || '').trim();
  const zpStatus = String(req.query.Status || '').trim();
  const idpStatus = Number(req.query.status || req.body?.status || 0);

  const origin = resolvePublicServerOrigin(req);
  const failRedirect = (reason = 'cancelled') =>
    `${origin}/#/orders?payment=failed&order=${encodeURIComponent(orderParam)}&reason=${encodeURIComponent(reason)}`;

  try {
    const pending = authority ? pendingGatewayTransactions.get(authority) : undefined;
    const resolvedOrderNumber = pending?.orderNumber || orderParam;

    if (gatewayParam === 'idpay') {
      const idpayKey = String(process.env.IDPAY_API_KEY || '').trim();
      const idpTxId = authority || String(req.query.id || req.body?.id || '').trim();
      if (!idpayKey || !idpTxId || !resolvedOrderNumber || idpStatus !== 10) {
        res.redirect(302, failRedirect('idpay_cancelled'));
        return;
      }
      const idpaySandbox = String(process.env.IDPAY_SANDBOX || '').trim().toLowerCase() === 'true';
      const verifyRes = await fetch('https://api.idpay.ir/v1.1/payment/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': idpayKey,
          ...(idpaySandbox ? { 'X-SANDBOX': '1' } : {}),
        },
        body: JSON.stringify({
          id: idpTxId,
          order_id: resolvedOrderNumber,
        }),
      });
      const verifyData: any = await verifyRes.json().catch(() => ({}));
      const code = Number(verifyData?.status || 0);
      if (verifyRes.ok && (code === 100 || code === 101 || code === 200)) {
        const refId = String(verifyData?.track_id || verifyData?.payment?.track_id || idpTxId);
        telegramCloudDb.markOrderPaidMutation({
          orderNumber: resolvedOrderNumber,
          gateway: 'idpay',
          refId,
          amountToman: pending?.amountToman,
        });
        pendingGatewayTransactions.delete(idpTxId);
        telegramCloudDb.appendAuditLog({
          actorId: 'gateway-idpay',
          actorName: 'درگاه آیدی‌پی',
          actorRole: 'system',
          action: 'payment_verified',
          entityType: 'payment',
          entityId: resolvedOrderNumber,
          summary: `تایید پرداخت آنلاین سفارش ${resolvedOrderNumber} (کد پیگیری: ${refId})`,
        });
        void telegramStoreBot.sendAdminNotificationHtml(
          `💳 <b>پرداخت آنلاین سفارش ${resolvedOrderNumber} تایید شد!</b>\n\n` +
            `🏦 درگاه: <b>آیدی‌پی</b>\n` +
            `🔖 کد پیگیری: <code>${refId}</code>`
        );
        res.redirect(
          302,
          `${origin}/#/orders?payment=paid&order=${encodeURIComponent(resolvedOrderNumber)}&ref=${encodeURIComponent(refId)}`
        );
        return;
      }
      res.redirect(302, failRedirect('idpay_verify_failed'));
      return;
    }

    // Zarinpal verification
    const merchantId = String(process.env.ZARINPAL_MERCHANT_ID || '').trim();
    if (!merchantId || !authority || zpStatus !== 'OK' || !pending) {
      res.redirect(302, failRedirect('zarinpal_cancelled'));
      return;
    }
    const isSandbox = String(process.env.ZARINPAL_SANDBOX || '').trim().toLowerCase() === 'true';
    const zpBase = isSandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';
    const verifyRes = await fetch(`${zpBase}/pg/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: pending.amountRial,
        authority,
      }),
    });
    const verifyData: any = await verifyRes.json().catch(() => ({}));
    const zpCode = Number(verifyData?.data?.code || 0);
    if (verifyRes.ok && (zpCode === 100 || zpCode === 101)) {
      const refId = String(verifyData?.data?.ref_id || authority);
      telegramCloudDb.markOrderPaidMutation({
        orderNumber: resolvedOrderNumber,
        gateway: 'zarinpal',
        refId,
        amountToman: pending.amountToman,
      });
      pendingGatewayTransactions.delete(authority);
      telegramCloudDb.appendAuditLog({
        actorId: 'gateway-zarinpal',
        actorName: 'درگاه زرین‌پال',
        actorRole: 'system',
        action: 'payment_verified',
        entityType: 'payment',
        entityId: resolvedOrderNumber,
        summary: `تایید پرداخت آنلاین سفارش ${resolvedOrderNumber} (کد پیگیری: ${refId})`,
      });
      void telegramStoreBot.sendAdminNotificationHtml(
        `💳 <b>پرداخت آنلاین سفارش ${resolvedOrderNumber} تایید شد!</b>\n\n` +
          `🏦 درگاه: <b>زرین‌پال</b>\n` +
          `🔖 کد پیگیری: <code>${refId}</code>`
      );
      res.redirect(
        302,
        `${origin}/#/orders?payment=paid&order=${encodeURIComponent(resolvedOrderNumber)}&ref=${encodeURIComponent(refId)}`
      );
      return;
    }

    res.redirect(302, failRedirect('zarinpal_verify_failed'));
  } catch {
    res.redirect(302, failRedirect('gateway_error'));
  }
}

app.get('/api/payments/callback', handlePaymentGatewayCallback);
app.post('/api/payments/callback', handlePaymentGatewayCallback);

// =========================================================================
// Smart Auto-Responder (Customer Reviews & Optional Instagram Comment/DM Bot)
// =========================================================================
async function generateSmartAgronomistBotReply(params: {
  messageText: string;
  senderName?: string;
  productName?: string;
  rating?: number;
  channel: 'review' | 'instagram_comment' | 'instagram_dm';
}): Promise<{
  reply: string;
  dmText?: string;
  matchedRule: string | null;
  providerUsed: string;
  sourceEngine: 'ai' | 'rule_based';
}> {
  const adminSnap = telegramCloudDb.getAdminBootstrapPayload(0) as any;
  const smartCfg = adminSnap?.settings?.smartAutoResponder || {};
  const workshopName = getLiveStoreName();
  const supportPhone = String(adminSnap?.settings?.supportPhone || '۰۹۱۵۱۱۸۲۴۹۰');
  const msgLower = String(params.messageText || '').trim().toLowerCase();

  const rules: Array<{
    id?: string;
    keywords?: string[];
    keyword?: string;
    replyTemplate?: string;
    sendDm?: boolean;
    dmTemplate?: string;
    enabled?: boolean;
  }> = Array.isArray(smartCfg.keywordRules) ? smartCfg.keywordRules : [];
  for (const r of rules) {
    if (r?.enabled === false || !r?.replyTemplate) continue;
    const rawKeywords = Array.isArray(r.keywords)
      ? r.keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
      : String(r?.keyword || '')
          .trim()
          .toLowerCase()
          .split(/[،,|]/)
          .map((s) => s.trim())
          .filter(Boolean);
    if (rawKeywords.length === 0) continue;
    if (rawKeywords.some((p) => msgLower.includes(p))) {
      const who = params.senderName || 'دوست عزیز';
      return {
        reply: String(r.replyTemplate).replace(/\{name\}/g, who),
        dmText: r.sendDm && r.dmTemplate ? String(r.dmTemplate).replace(/\{name\}/g, who) : undefined,
        matchedRule: rawKeywords.join('، '),
        providerUsed: 'keyword_rule',
        sourceEngine: 'rule_based',
      };
    }
  }

  const defaultTemplateReply = (() => {
    const who = params.senderName ? `${params.senderName} عزیز` : 'همراه گرامی';
    if (params.channel === 'review') {
      const ratingNote = (params.rating || 5) >= 4 ? 'بسیار خرسندیم که نتیجه مطلوبی گرفته‌اید.' : 'بازخورد شما با دقت توسط تیم کنترل کیفیت کارگاه گلبهار بررسی می‌شود.';
      return `سلام و درود خدمت ${who} 🌿 سپاسگزاریم از ثبت دیدگاه ارزشمند شما${params.productName ? ` درباره «${params.productName}»` : ''}. ${ratingNote} در صورت نیاز به برنامه کودی متناسب با خاک و آب منطقه‌تان، تیم فنی ${workshopName} با شماره ${supportPhone} پاسخگوی شما هستند.`;
    }
    if (/قیمت|چنده|هزینه|تومان/.test(msgLower)) {
      return `سلام ${who} 🌱 قیمت به‌روز محصولات کارگاه زیست‌فناوری ${workshopName} (مستقیم از گلبهار خراسان رضوی بدون واسطه) هم‌اکنون در فروشگاه آنلاین و ربات @rostarbot قابل مشاهده است. برای خرید عمده یا تناژ با ${supportPhone} تماس بگیرید.`;
    }
    if (/ارسال|باربری|تحویل|مشهد|خراسان|تهران/.test(msgLower)) {
      return `سلام ${who} 🚚 ارسال مستقیم از کارگاه گلبهار (خراسان رضوی) با وانت اختصاصی برای مشهد و حومه و با باربری معتبر برای سراسر کشور انجام می‌شود. پشتیبانی: ${supportPhone}`;
    }
    if (/مصرف|نحوه|دوز|چقدر/.test(msgLower)) {
      return `سلام ${who} 🌾 میزان مصرف دقیق ورمیکمپوست و ورمی‌تی بر اساس نوع گیاه و سن درخت در «ماشین‌حساب هوشمند کود» سایت و اپلیکیشن مشخص می‌شود؛ همچنین می‌توانید نوع گیاه خود را همینجا بنویسید تا راهنماییتان کنیم.`;
    }
    return `سلام و احترام ${who} 🌿 پیام شما در ${workshopName} دریافت شد. برای استعلام قیمت، محاسبه دقیق مصرف کود و ثبت سفارش مستقیم از کارگاه با تضمین آنالیز ISIRI 13724، با شماره ${supportPhone} یا ربات @rostarbot در ارتباط باشید.`;
  })();

  const useAi = smartCfg.aiEnhanced !== false && getConfiguredTextProviderOrder().length > 0;
  if (!useAi) {
    return {
      reply: defaultTemplateReply,
      dmText: smartCfg.welcomeDmTemplate ? String(smartCfg.welcomeDmTemplate) : undefined,
      matchedRule: null,
      providerUsed: 'template',
      sourceEngine: 'rule_based',
    };
  }

  try {
    const customTone = String(smartCfg.agronomistPersona || smartCfg.defaultTone || 'محترمانه، علمی، صمیمی و کاربردی').trim();
    const aiPrompt = `به عنوان پاسخگوی ${workshopName} (کارگاه گلبهار خراسان رضوی، شماره ${supportPhone}، ربات @rostarbot) یک پاسخ کوتاه (۲ تا ۳ جمله فارسی، شخصیت: ${customTone}) بنویس.
کانال: ${params.channel === 'review' ? 'نظر مشتری در فروشگاه' : params.channel === 'instagram_dm' ? 'دایرکت اینستاگرام' : 'کامنت اینستاگرام'}
نام فرستنده: ${params.senderName || 'کاربر'}
${params.productName ? `محصول: ${params.productName}` : ''}
متن پیام مشتری:
${params.messageText.slice(0, 600)}`;

    const aiRes = await generateTextUnified({
      prompt: aiPrompt,
      systemInstruction: buildVermiHorticultureExpertInstruction(workshopName),
      timeoutMs: 10000,
      lowThinking: true,
    });
    const cleanReply = String(aiRes.text || '').trim().slice(0, 900);
    if (cleanReply.length >= 15) {
      return {
        reply: cleanReply,
        matchedRule: null,
        providerUsed: aiRes.providerUsed || 'ai',
        sourceEngine: 'ai',
      };
    }
  } catch {
    // Graceful offline / fallback
  }

  return {
    reply: defaultTemplateReply,
    matchedRule: null,
    providerUsed: 'template',
    sourceEngine: 'rule_based',
  };
}

app.post('/api/bot/review-reply', requireAdminBearer, requirePermission('loyalty'), async (req: Request, res: Response) => {
  try {
    const { reviewId, customerName, comment, productName, rating, customReply, publishReply } = req.body || {};
    const messageText = String(comment || '').trim();
    if (!messageText && !customReply) {
      res.status(400).json({ ok: false, error: 'متن نظر یا پاسخ الزامی است.' });
      return;
    }

    let finalReply = typeof customReply === 'string' && customReply.trim() ? customReply.trim() : '';
    let providerUsed = 'manual';
    let sourceEngine: 'ai' | 'rule_based' = 'rule_based';
    let matchedRule: string | null = null;

    if (!finalReply) {
      const gen = await generateSmartAgronomistBotReply({
        messageText,
        senderName: typeof customerName === 'string' ? customerName : undefined,
        productName: typeof productName === 'string' ? productName : undefined,
        rating: typeof rating === 'number' ? rating : undefined,
        channel: 'review',
      });
      finalReply = gen.reply;
      providerUsed = gen.providerUsed;
      sourceEngine = gen.sourceEngine;
      matchedRule = gen.matchedRule;
    }

    let savedReview: any = undefined;
    if (publishReply && typeof reviewId === 'string' && reviewId.trim()) {
      const mut = telegramCloudDb.saveReviewReplyMutation({
        reviewId: reviewId.trim(),
        replyText: finalReply,
        publishReply: true,
      });
      if (!mut.ok) {
        res.status(404).json({ ok: false, error: mut.error });
        return;
      }
      savedReview = mut.review;
    }

    const logEntry: BotReplyLogItem = {
      id: `botlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      platform: 'store_review',
      senderHandle: typeof customerName === 'string' && customerName.trim() ? customerName.trim() : 'مشتری',
      incomingText: messageText.slice(0, 400),
      generatedReply: finalReply,
      matchedRule: matchedRule || undefined,
      status: publishReply ? 'published' : 'simulated',
      sourceEngine,
      createdAt: new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date()),
      createdAtMs: Date.now(),
    };
    telegramCloudDb.appendBotReplyLog(logEntry);

    res.json({
      ok: true,
      reply: finalReply,
      generatedReply: finalReply,
      matchedRule,
      providerUsed,
      sourceEngine,
      review: savedReview,
      log: logEntry,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در تولید پاسخ هوشمند دیدگاه' });
  }
});

app.post('/api/bot/instagram/simulate', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const { messageText, senderName, senderHandle, channel } = req.body || {};
    const cleanText = String(messageText || '').trim();
    if (!cleanText) {
      res.status(400).json({ ok: false, error: 'متن پیام یا کامنت آزمایشی را وارد کنید.' });
      return;
    }
    const resolvedChannel: 'instagram_comment' | 'instagram_dm' =
      channel === 'instagram_dm' ? 'instagram_dm' : 'instagram_comment';
    const resolvedSender =
      (typeof senderHandle === 'string' && senderHandle.trim()) ||
      (typeof senderName === 'string' && senderName.trim()) ||
      '@farmer_user';
    const gen = await generateSmartAgronomistBotReply({
      messageText: cleanText,
      senderName: resolvedSender,
      channel: resolvedChannel,
    });

    const logEntry: BotReplyLogItem = {
      id: `botlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      platform: resolvedChannel,
      senderHandle: resolvedSender,
      incomingText: cleanText.slice(0, 400),
      generatedReply: gen.reply,
      dmText: gen.dmText,
      matchedRule: gen.matchedRule || undefined,
      status: 'simulated',
      sourceEngine: gen.sourceEngine,
      createdAt: new Intl.DateTimeFormat('fa-IR', {
        timeZone: 'Asia/Tehran',
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date()),
      createdAtMs: Date.now(),
    };
    telegramCloudDb.appendBotReplyLog(logEntry);

    res.json({
      ok: true,
      reply: gen.reply,
      generatedReply: gen.reply,
      dmText: gen.dmText,
      matchedRule: gen.matchedRule,
      providerUsed: gen.providerUsed,
      sourceEngine: gen.sourceEngine,
      status: 'simulated',
      log: logEntry,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در شبیه‌سازی پاسخگوی هوشمند اینستاگرام' });
  }
});

function resolveInstagramCredentials() {
  const businessAccountId = String(
    process.env.IG_BUSINESS_ACCOUNT_ID || process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || ''
  ).trim();
  const accessToken = String(
    process.env.IG_GRAPH_ACCESS_TOKEN ||
      process.env.IG_ACCESS_TOKEN ||
      process.env.INSTAGRAM_ACCESS_TOKEN ||
      ''
  ).trim();
  const appSecret = String(process.env.IG_APP_SECRET || process.env.INSTAGRAM_APP_SECRET || '').trim();
  const adminSnap = telegramCloudDb.getAdminBootstrapPayload(0) as any;
  const verifyToken = String(
    process.env.IG_WEBHOOK_VERIFY_TOKEN ||
      process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN ||
      adminSnap?.settings?.smartAutoResponder?.instagramWebhookVerifyToken ||
      ''
  ).trim();
  return {
    businessAccountId,
    accessToken,
    appSecret,
    verifyToken,
    smartCfg: (adminSnap?.settings?.smartAutoResponder || {}) as Record<string, any>,
  };
}

function resolveInstagramWebhookUrl(req: Request): string {
  const configured = String(process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured.startsWith('https://') || configured.startsWith('http://')) {
    return `${configured}/api/bot/instagram/webhook`;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  if (host) {
    return `${proto}://${host}/api/bot/instagram/webhook`;
  }
  return '/api/bot/instagram/webhook';
}

async function dispatchInstagramGraphReply(params: {
  channel: 'instagram_comment' | 'instagram_dm';
  replyText: string;
  commentId?: string;
  recipientId?: string;
  igBusinessAccountId?: string;
  accessToken: string;
}): Promise<{ ok: boolean; mediaOrMsgId?: string; error?: string }> {
  const igGraph = 'https://graph.facebook.com/v21.0';
  const cleanReply = String(params.replyText || '').trim().slice(0, 1000);
  if (!cleanReply) {
    return { ok: false, error: 'متن پاسخ خالی است.' };
  }
  if (!params.accessToken) {
    return { ok: false, error: 'توکن دسترسی Meta Graph API ثبت نشده است.' };
  }
  try {
    if (params.channel === 'instagram_comment') {
      const cleanCommentId = String(params.commentId || '').trim();
      if (!cleanCommentId) {
        return { ok: false, error: 'شناسه کامنت (commentId) برای پاسخگویی موجود نیست.' };
      }
      const resp = await fetch(`${igGraph}/${encodeURIComponent(cleanCommentId)}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: cleanReply, access_token: params.accessToken }),
      });
      const json = (await resp.json().catch(() => null)) as any;
      if (!resp.ok || !json?.id) {
        return {
          ok: false,
          error: String(json?.error?.message || `خطا در ارسال پاسخ کامنت (HTTP ${resp.status})`),
        };
      }
      return { ok: true, mediaOrMsgId: String(json.id) };
    }

    const cleanRecipientId = String(params.recipientId || '').trim();
    if (!cleanRecipientId) {
      return { ok: false, error: 'شناسه فرستنده دایرکت (IGSID) موجود نیست.' };
    }
    const endpointNode = params.igBusinessAccountId
      ? `${encodeURIComponent(params.igBusinessAccountId)}/messages`
      : 'me/messages';
    const resp = await fetch(`${igGraph}/${endpointNode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: cleanRecipientId },
        message: { text: cleanReply },
        access_token: params.accessToken,
      }),
    });
    const json = (await resp.json().catch(() => null)) as any;
    if (!resp.ok || (!json?.message_id && !json?.id)) {
      return {
        ok: false,
        error: String(json?.error?.message || `خطا در ارسال پاسخ دایرکت (HTTP ${resp.status})`),
      };
    }
    return { ok: true, mediaOrMsgId: String(json.message_id || json.id || '') };
  } catch {
    return { ok: false, error: 'خطا در برقراری ارتباط با سرور Meta Graph API' };
  }
}

app.get('/api/bot/instagram/connection-status', requireAdminBearer, (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const creds = resolveInstagramCredentials();
  const idPreview = creds.businessAccountId
    ? creds.businessAccountId.length > 6
      ? `${creds.businessAccountId.slice(0, 4)}...${creds.businessAccountId.slice(-3)}`
      : '***'
    : '';
  res.json({
    ok: true,
    hasBusinessAccountId: Boolean(creds.businessAccountId),
    businessAccountIdPreview: idPreview,
    hasAccessToken: Boolean(creds.accessToken),
    accessTokenMasked: creds.accessToken ? maskSecretValue(creds.accessToken) : '',
    hasAppSecret: Boolean(creds.appSecret),
    hasVerifyToken: Boolean(creds.verifyToken),
    verifyTokenMasked: creds.verifyToken ? maskSecretValue(creds.verifyToken) : '',
    webhookUrl: resolveInstagramWebhookUrl(req),
    readyForAutoReply: Boolean(creds.accessToken && creds.appSecret && creds.verifyToken),
    readyForGraphApi: Boolean(creds.businessAccountId && creds.accessToken),
  });
});

app.post('/api/bot/instagram/test-connection', requireAdminBearer, async (_req: Request, res: Response) => {
  const creds = resolveInstagramCredentials();
  if (!creds.businessAccountId || !creds.accessToken) {
    res.status(400).json({
      ok: false,
      error: 'ابتدا شناسه اکانت تجاری اینستاگرام (IG_BUSINESS_ACCOUNT_ID) و توکن دسترسی (IG_ACCESS_TOKEN) را ذخیره کنید.',
    });
    return;
  }
  try {
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(
      creds.businessAccountId
    )}?fields=id,username,name,followers_count,media_count&access_token=${encodeURIComponent(creds.accessToken)}`;
    const resp = await fetch(url);
    const json = (await resp.json().catch(() => null)) as any;
    if (!resp.ok || !json?.id) {
      res.status(400).json({
        ok: false,
        error: String(
          json?.error?.message || `اتصال به Meta Graph API ناموفق بود (کد ${resp.status}). صحت شناسه و توکن را بررسی کنید.`
        ),
      });
      return;
    }
    res.json({
      ok: true,
      account: {
        id: String(json.id),
        username: String(json.username || ''),
        name: String(json.name || ''),
        followersCount: typeof json.followers_count === 'number' ? json.followers_count : undefined,
        mediaCount: typeof json.media_count === 'number' ? json.media_count : undefined,
      },
    });
  } catch {
    res.status(502).json({ ok: false, error: 'عدم دسترسی به سرورهای Meta Graph API؛ وضعیت شبکه را بررسی کنید.' });
  }
});

app.post('/api/bot/instagram/publish-queued', requireAdminBearer, async (req: Request, res: Response) => {
  try {
    const { logId, customReply } = req.body || {};
    const cleanLogId = String(logId || '').trim();
    if (!cleanLogId) {
      res.status(400).json({ ok: false, error: 'شناسه لاگ پاسخ الزامی است.' });
      return;
    }
    const existing = telegramCloudDb.getBotReplyLogs(250).find((item) => item.id === cleanLogId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'آیتم مورد نظر در صف پاسخ‌های اینستاگرام یافت نشد.' });
      return;
    }
    if (existing.platform !== 'instagram_comment' && existing.platform !== 'instagram_dm') {
      res.status(400).json({ ok: false, error: 'این آیتم مربوط به کانال اینستاگرام نیست.' });
      return;
    }
    const creds = resolveInstagramCredentials();
    const replyToSend =
      typeof customReply === 'string' && customReply.trim() ? customReply.trim() : existing.generatedReply;
    const dispatchRes = await dispatchInstagramGraphReply({
      channel: existing.platform,
      replyText: replyToSend,
      commentId: existing.commentId,
      recipientId: existing.recipientId,
      igBusinessAccountId: creds.businessAccountId,
      accessToken: creds.accessToken,
    });
    if (!dispatchRes.ok) {
      const failedLog = telegramCloudDb.updateBotReplyLog(cleanLogId, {
        status: 'failed',
        errorMessage: dispatchRes.error,
        generatedReply: replyToSend,
      });
      res.status(400).json({ ok: false, error: dispatchRes.error, log: failedLog });
      return;
    }
    const updatedLog = telegramCloudDb.updateBotReplyLog(cleanLogId, {
      status: 'published',
      generatedReply: replyToSend,
      errorMessage: undefined,
    });
    res.json({ ok: true, mediaOrMsgId: dispatchRes.mediaOrMsgId, log: updatedLog });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در ارسال پاسخ اینستاگرام از صف' });
  }
});

app.get('/api/bot/instagram/reply-logs', requireAdminBearer, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, logs: telegramCloudDb.getBotReplyLogs(120) });
});

app.get('/api/bot/instagram/webhook', (req: Request, res: Response) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '').trim();
  const challenge = String(req.query['hub.challenge'] || '');
  const { verifyToken } = resolveInstagramCredentials();
  if (mode === 'subscribe' && verifyToken && token) {
    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(verifyToken, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
  }
  res.status(403).send('Forbidden');
});

app.post('/api/bot/instagram/webhook', async (req: Request, res: Response) => {
  const creds = resolveInstagramCredentials();
  if (!creds.appSecret) {
    res.status(403).json({ ok: false, error: 'Instagram webhook app secret is not configured' });
    return;
  }
  const sigHeader = String(req.headers['x-hub-signature-256'] || '').trim();
  const rawBodyBuf: Buffer = Buffer.isBuffer((req as any).rawBody)
    ? (req as any).rawBody
    : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
  const expectedBuf = Buffer.from(
    'sha256=' + crypto.createHmac('sha256', creds.appSecret).update(rawBodyBuf).digest('hex'),
    'utf8'
  );
  const sigBuf = Buffer.from(sigHeader, 'utf8');
  if (!sigHeader || sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    res.status(403).json({ ok: false, error: 'Invalid Meta signature' });
    return;
  }
  res.status(200).json({ ok: true });

  try {
    const smartCfg = creds.smartCfg;
    if (smartCfg.enabled === false) {
      return;
    }
    const cooldownMs = Math.max(1, Number(smartCfg.cooldownMinutes) || 15) * 60 * 1000;
    const maxPerHour = Math.max(1, Number(smartCfg.maxRepliesPerHour) || 25);
    const shouldAutoPublish = smartCfg.instagramAutoPublishMode === 'auto_publish';

    const checkRateAndCooldown = (senderHandle: string): boolean => {
      const now = Date.now();
      const recentLogs = telegramCloudDb.getBotReplyLogs(250);
      const publishedLastHour = recentLogs.filter(
        (l) =>
          (l.platform === 'instagram_comment' || l.platform === 'instagram_dm') &&
          l.status === 'published' &&
          now - Number(l.createdAtMs || 0) < 60 * 60 * 1000
      );
      if (publishedLastHour.length >= maxPerHour) return false;
      const normalizedSender = senderHandle.toLowerCase();
      const recentForSender = recentLogs.find(
        (l) =>
          (l.platform === 'instagram_comment' || l.platform === 'instagram_dm') &&
          l.senderHandle.toLowerCase() === normalizedSender &&
          l.status !== 'simulated' &&
          now - Number(l.createdAtMs || 0) < cooldownMs
      );
      return !recentForSender;
    };

    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      // 1) Comments webhook (entry[].changes[])
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const ch of changes) {
        if (smartCfg.instagramCommentAutoReply === false) continue;
        const val = ch?.value;
        const text = String(val?.text || val?.message?.text || '').trim();
        if (!text) continue;
        // Skip self-replies from the workshop IG Business account
        if (creds.businessAccountId && String(val?.from?.id || '') === creds.businessAccountId) {
          continue;
        }
        const rawSender = String(val?.from?.username || val?.from?.id || 'کاربر اینستاگرام');
        const senderHandle = rawSender.startsWith('@') ? rawSender : `@${rawSender}`;
        const gen = await generateSmartAgronomistBotReply({
          messageText: text,
          senderName: rawSender,
          channel: 'instagram_comment',
        });

        const commentId = val?.id ? String(val.id) : undefined;
        const mediaId = val?.media?.id ? String(val.media.id) : undefined;
        const recipientId = val?.from?.id ? String(val.from.id) : undefined;
        let status: BotReplyLogItem['status'] = 'queued';
        let errorMessage: string | undefined;

        if (shouldAutoPublish && creds.accessToken && commentId && checkRateAndCooldown(senderHandle)) {
          const disp = await dispatchInstagramGraphReply({
            channel: 'instagram_comment',
            replyText: gen.reply,
            commentId,
            igBusinessAccountId: creds.businessAccountId,
            accessToken: creds.accessToken,
          });
          status = disp.ok ? 'published' : 'failed';
          errorMessage = disp.error;

          // Also send complementary DM if matched rule requests DM & user ID exists
          if (disp.ok && gen.dmText && smartCfg.instagramDmAutoReply !== false && recipientId) {
            await dispatchInstagramGraphReply({
              channel: 'instagram_dm',
              replyText: gen.dmText,
              recipientId,
              igBusinessAccountId: creds.businessAccountId,
              accessToken: creds.accessToken,
            }).catch(() => null);
          }
        }

        telegramCloudDb.appendBotReplyLog({
          id: `botlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          platform: 'instagram_comment',
          senderHandle,
          incomingText: text.slice(0, 400),
          generatedReply: gen.reply,
          dmText: gen.dmText,
          matchedRule: gen.matchedRule || undefined,
          commentId,
          recipientId,
          mediaId,
          errorMessage,
          status,
          sourceEngine: gen.sourceEngine,
          createdAt: new Intl.DateTimeFormat('fa-IR', {
            timeZone: 'Asia/Tehran',
            dateStyle: 'short',
            timeStyle: 'short',
          }).format(new Date()),
          createdAtMs: Date.now(),
        });
      }

      // 2) Direct Messages webhook (entry[].messaging[])
      const messaging = Array.isArray(entry?.messaging) ? entry.messaging : [];
      for (const msgEvent of messaging) {
        if (smartCfg.instagramDmAutoReply === false) continue;
        if (msgEvent?.message?.is_echo) continue;
        const text = String(msgEvent?.message?.text || '').trim();
        const senderId = String(msgEvent?.sender?.id || '').trim();
        if (!text || !senderId) continue;
        if (creds.businessAccountId && senderId === creds.businessAccountId) continue;

        const senderHandle = `@ig_${senderId.slice(-6)}`;
        const gen = await generateSmartAgronomistBotReply({
          messageText: text,
          senderName: 'همراه گرامی',
          channel: 'instagram_dm',
        });
        const dmReply = gen.dmText || gen.reply;

        let status: BotReplyLogItem['status'] = 'queued';
        let errorMessage: string | undefined;

        if (shouldAutoPublish && creds.accessToken && checkRateAndCooldown(senderHandle)) {
          const disp = await dispatchInstagramGraphReply({
            channel: 'instagram_dm',
            replyText: dmReply,
            recipientId: senderId,
            igBusinessAccountId: creds.businessAccountId,
            accessToken: creds.accessToken,
          });
          status = disp.ok ? 'published' : 'failed';
          errorMessage = disp.error;
        }

        telegramCloudDb.appendBotReplyLog({
          id: `botlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          platform: 'instagram_dm',
          senderHandle,
          incomingText: text.slice(0, 400),
          generatedReply: dmReply,
          matchedRule: gen.matchedRule || undefined,
          recipientId: senderId,
          errorMessage,
          status,
          sourceEngine: gen.sourceEngine,
          createdAt: new Intl.DateTimeFormat('fa-IR', {
            timeZone: 'Asia/Tehran',
            dateStyle: 'short',
            timeStyle: 'short',
          }).format(new Date()),
          createdAtMs: Date.now(),
        });
      }
    }
  } catch {
    // non-fatal webhook processing error
  }
});

telegramStoreBot.registerRoutes(app, {
  requireAdminBearer,
  requirePermission,
  publicWriteRateLimit: publicWriteRateLimiter,
  verifyOrderExists: (orderNumber: string) => Boolean(telegramCloudDb.getOrderByNumber(orderNumber)),
});
telegramCloudDb.registerRoutes(app, {
  requireAdminBearer,
  requirePermission,
  getAdminSession: getRequestAdminSession,
  rateLimiters: {
    auth: authRateLimiter,
    publicWrite: publicWriteRateLimiter,
  },
});
app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const boot = telegramCloudDb.getPublicBootstrapPayload(0) as Record<string, any>;
  const settings = (boot?.settings || {}) as Record<string, any>;
  const branding = resolveBrandingMetadata(settings);
  const manifestObj = buildWebManifestObject({
    settings,
    basePrefix: '/',
    isRelativeBase: false,
    iconVersion: branding.shortHash,
  });
  res.json(manifestObj);
});

registerGithubPagesRoutes(
  app,
  buildPublicLiveDbPayload,
  [requireAdminBearer, requirePermission('settings')],
  (fileId) => telegramCloudDb.getMediaBufferByFileId(fileId)
);

// Ensure any unmatched /api/* path or body-parser/express error always returns JSON (never HTML <!doctype>)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'مسیر وب‌سرویس درخواستی یافت نشد.' });
});

app.use((err: any, req: Request, res: Response, next: any) => {
  if (req.path.startsWith('/api')) {
    res.status(err?.status || 500).json({
      error: 'خطا در پردازش درخواست سرور',
    });
    return;
  }
  next(err);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || isDist;
  const httpServer = http.createServer(app);
  const cleanupLiveWs = attachGeminiLiveWebSocketServer(httpServer, {
    resolveAllowedOrigin: resolveAllowedAdminOrigin,
    getStoreName: getLiveStoreName,
    getLiveConsultationContext: () => {
      try {
        const boot = telegramCloudDb.getPublicBootstrapPayload(0) as Record<string, any>;
        const prods = Array.isArray(boot?.products) ? boot.products : [];
        const activeProds = prods
          .filter((p: any) => !p?.isDisabled)
          .slice(0, 12)
          .map((p: any) => `- ${p.name} (${p.categoryLabel || ''}): ${p.tagline || ''}`)
          .join('\n');
        return activeProds ? `محصولات فعال کارگاه ${getLiveStoreName()}:\n${activeProds}` : '';
      } catch {
        return '';
      }
    },
  });
  let viteMiddlewareHandler: RequestHandler | null = null;
  let viteInitError: Error | null = null;
  let viteInitPromise: Promise<void> | null = null;

  app.use((req, _res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && /^\/rostar(\/.*)?$/i.test(req.path)) {
      const stripped = req.url.replace(/^\/rostar(?=\/|\?|$)/i, '') || '/';
      req.url = stripped.startsWith('/') ? stripped : `/${stripped}`;
    }
    next();
  });

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    viteInitPromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      });
      viteMiddlewareHandler = vite.middlewares as unknown as RequestHandler;
    })().catch((err) => {
      viteInitError = err instanceof Error ? err : new Error(String(err));
      console.error('Vite middleware initialization failed:', viteInitError);
    });

    app.use((req, res, next) => {
      if (req.path !== '/@vite/client' && !req.path.endsWith('/@vite/client')) {
        next();
        return;
      }
      delete req.headers['accept-encoding'];
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      const chunks: Buffer[] = [];
      const origEnd = res.end.bind(res);
      res.write = ((chunk: unknown) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      }) as typeof res.write;
      res.end = ((chunk?: unknown, ...args: unknown[]) => {
        if (chunk && typeof chunk !== 'function') {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        if (chunks.length === 0) {
          return origEnd(chunk as any, ...(args as any));
        }
        const body = Buffer.concat(chunks)
          .toString('utf8')
          .replace('transport.connect(createHMRHandler(handleMessage))', 'void 0')
          .replace('setupForwardConsoleHandler(transport, forwardConsole)', 'void 0')
          .replace('throw new SendBeforeConnectError("send was called before connect")', 'return')
          .replace('throw new SendBeforeConnectError("invoke was called before connect")', 'return');
        res.removeHeader('Content-Length');
        res.removeHeader('ETag');
        return origEnd(body);
      }) as typeof res.end;
      next();
    });

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (!viteMiddlewareHandler && viteInitPromise) {
        await viteInitPromise;
      }
      if (viteInitError) {
        res.status(503).send('Development bundler initialization error');
        return;
      }
      if (viteMiddlewareHandler) {
        viteMiddlewareHandler(req, res, next);
        return;
      }
      next();
    });
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const cleanRel = String(req.path || '/').replace(/^\/+|\/+$/g, '');
      if (cleanRel && !cleanRel.includes('..')) {
        const prerenderedPath = path.resolve(distDir, cleanRel, 'index.html');
        if (prerenderedPath.startsWith(distDir + path.sep) && fs.existsSync(prerenderedPath)) {
          res.sendFile(prerenderedPath);
          return;
        }
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Safari Biotech Workshop OS running on http://0.0.0.0:${PORT} (mode: ${isProd ? 'production' : 'development'})`);
    scheduleBrandingAssetSync(100);
    void telegramStoreBot
      .autoStartIfConfigured()
      .then(() => telegramCloudDb.bootstrapFromTelegramPinnedMessage(undefined, false))
      .then((res) => {
        if (res?.restored) {
          console.log('Restored store database from Admin Telegram pinned message ✓');
        }
        scheduleBrandingAssetSync(0);
      })
      .finally(() => {
        telegramCloudDb.startPinnedWatcher();
      })
      .catch(() => {});
  });

  let shuttingDown = false;
  const gracefulShutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    cleanupLiveWs();
    telegramCloudDb.closeSseClients();
    void telegramStoreBot.stopBot(false).finally(() => {
      httpServer.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1200).unref();
    });
  };
  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection (kept alive):', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
