import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface BrandingMetadata {
  workshopName: string;
  appName: string;
  shortName: string;
  appleTitle: string;
  description: string;
  iconRef: string;
  logoRef: string;
  ogImageUrl: string;
  sourceHash: string;
  shortHash: string;
}

export const BRANDING_ICON_FILES = [
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
  'apple-touch-icon.png',
  'favicon.ico',
  'icon.svg',
] as const;

const BRANDING_SYNC_VERSION = 2;

export function readStoredDbSettingsForBranding(projectRoot = process.cwd()): Record<string, any> {
  const candidates = [
    path.resolve(projectRoot, 'data', 'telegram-cloud-db.json'),
    path.resolve(projectRoot, '..', 'data', 'telegram-cloud-db.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (raw && typeof raw.settings === 'object' && raw.settings !== null) {
          return raw.settings as Record<string, any>;
        }
      }
    } catch {
      // ignore malformed local cache
    }
  }
  return {};
}

export function readBrandingSyncManifest(publicDir: string): Record<string, any> | null {
  try {
    const metaPath = path.join(publicDir, '.branding-sync.json');
    if (fs.existsSync(metaPath)) {
      const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function resolveBrandingMetadata(
  explicitSettings?: Record<string, any> | null,
  projectRoot = process.cwd()
): BrandingMetadata {
  const publicDir = path.resolve(projectRoot, 'public');
  const syncMeta = readBrandingSyncManifest(publicDir) || {};
  const dbSettings =
    explicitSettings && Object.keys(explicitSettings).length > 0
      ? explicitSettings
      : readStoredDbSettingsForBranding(projectRoot);

  const merged: Record<string, any> = {
    ...syncMeta,
    ...dbSettings,
  };

  const rawCandidate = String(merged.storeName || merged.workshopName || '').trim();
  const isLegacyBrand = /صفری|گروه\s*تولیدی.*مهندس/i.test(rawCandidate);
  const workshopName = rawCandidate && !isLegacyBrand ? rawCandidate : 'روستار';
  const rawPwaName = String(merged.pwaAppName || '').trim();
  const cleanPwaName = rawPwaName && !/صفری/.test(rawPwaName) ? rawPwaName : '';
  const appName = cleanPwaName || workshopName;
  const shortNameSource = cleanPwaName || workshopName || 'روستار';
  const shortName = shortNameSource.slice(0, 24).trim() || 'روستار';
  const appleTitle = appName.slice(0, 30).trim() || 'روستار';
  const rawSeoDesc = String(merged.seoDefaultDescription || '').trim();
  const rawTagline = String(merged.appTagline || '').trim();
  const description =
    (rawSeoDesc && !/صفری/.test(rawSeoDesc) ? rawSeoDesc : '') ||
    (rawTagline && !/صفری/.test(rawTagline) ? rawTagline : '') ||
    `فروشگاه آنلاین کود آلی و ورمیکمپوست درجه ۱ ${workshopName}`;
  const iconRef = String(merged.pwaAppIconDataUrl || merged.appLogoDataUrl || '').trim();
  const logoRef = String(merged.appLogoDataUrl || merged.pwaAppIconDataUrl || '').trim();
  const ogImageUrl = String(merged.seoOgImageUrl || '').trim();

  const sourceHash =
    String(syncMeta.sourceHash || '').trim() ||
    crypto
      .createHash('sha1')
      .update(JSON.stringify({ appName, shortName, description, iconRef, ogImageUrl }))
      .digest('hex');

  return {
    workshopName,
    appName,
    shortName,
    appleTitle,
    description,
    iconRef,
    logoRef,
    ogImageUrl,
    sourceHash,
    shortHash: sourceHash.slice(0, 10),
  };
}

export function buildWebManifestObject(params: {
  settings?: Record<string, any> | null;
  basePrefix?: string;
  isRelativeBase?: boolean;
  iconVersion?: string;
  projectRoot?: string;
}) {
  const meta = resolveBrandingMetadata(params.settings, params.projectRoot || process.cwd());
  const isRel = Boolean(params.isRelativeBase);
  const rawBase = params.basePrefix ?? (isRel ? './' : '/');
  const startScope = isRel ? './' : rawBase;
  const iconPrefix = isRel ? '' : rawBase;
  const versionSuffix = params.iconVersion ? `?v=${encodeURIComponent(params.iconVersion)}` : '';

  return {
    id: startScope,
    name: meta.appName,
    short_name: meta.shortName,
    description: meta.description,
    theme_color: '#064e3b',
    background_color: '#064e3b',
    display: 'standalone' as const,
    orientation: 'portrait' as const,
    start_url: startScope,
    scope: startScope,
    lang: 'fa',
    dir: 'rtl' as const,
    icons: [
      {
        src: `${iconPrefix}pwa-192x192.png${versionSuffix}`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${iconPrefix}pwa-512x512.png${versionSuffix}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${iconPrefix}pwa-maskable-512x512.png${versionSuffix}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

function decodeDataUrlToBuffer(dataUrl: string): { buffer: Buffer; ext: string } | null {
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s);
  if (!match) return null;
  const mimeSub = match[1].toLowerCase();
  const ext = mimeSub.includes('png')
    ? 'png'
    : mimeSub.includes('webp')
      ? 'webp'
      : mimeSub.includes('svg')
        ? 'svg'
        : 'jpg';
  return {
    buffer: Buffer.from(match[2], 'base64'),
    ext,
  };
}

function detectBufferImageExt(buf: Buffer, hint = ''): string {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return '.png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp';
  }
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00) {
    return '.ico';
  }
  const headText = buf.subarray(0, 256).toString('utf8').trimStart();
  if (headText.startsWith('<svg') || (headText.startsWith('<?xml') && headText.includes('<svg'))) {
    return '.svg';
  }
  if (/\.ico(\?|$)/i.test(hint)) return '.ico';
  if (/\.jpe?g(\?|$)/i.test(hint)) return '.jpg';
  if (/\.webp(\?|$)/i.test(hint)) return '.webp';
  if (/\.svg(\?|$)/i.test(hint)) return '.svg';
  return '.png';
}

async function resolveLogoSourceBuffer(params: {
  iconRef: string;
  publicDir: string;
  getMediaBufferByFileId?: (
    fileId: string
  ) => Promise<{ buffer: Buffer; mimeType: string; filename: string } | null>;
}): Promise<{ buffer: Buffer; label: string } | null> {
  const ref = String(params.iconRef || '').trim();

  if (ref.startsWith('data:image/')) {
    const decoded = decodeDataUrlToBuffer(ref);
    if (decoded && decoded.buffer.length > 64) {
      return { buffer: decoded.buffer, label: 'data-url' };
    }
  }

  const tgMarker = '/api/telegram/db/media/';
  const tgIdx = ref.indexOf(tgMarker);
  if (tgIdx >= 0 && params.getMediaBufferByFileId) {
    const rawId = ref.slice(tgIdx + tgMarker.length).split('?')[0];
    const fileId = decodeURIComponent(rawId).trim();
    if (fileId) {
      const media = await params.getMediaBufferByFileId(fileId).catch(() => null);
      if (media && media.buffer && media.buffer.length > 64) {
        return { buffer: media.buffer, label: `telegram:${fileId.slice(0, 16)}` };
      }
    }
  }

  if (/^https?:\/\//i.test(ref)) {
    try {
      const resp = await fetch(ref, { signal: AbortSignal.timeout(8000) });
      if (resp.ok) {
        const arr = await resp.arrayBuffer();
        const buf = Buffer.from(arr);
        if (buf.length > 64) {
          return { buffer: buf, label: 'remote-url' };
        }
      }
    } catch {
      // fall through
    }
  }

  if (ref && !ref.startsWith('data:') && !ref.startsWith('http') && !ref.startsWith('/api/')) {
    const cleanRel = ref.replace(/^\.?\//, '');
    const candidate = path.resolve(params.publicDir, cleanRel);
    if (candidate.startsWith(params.publicDir + path.sep) && fs.existsSync(candidate)) {
      const buf = fs.readFileSync(candidate);
      if (buf.length > 64) {
        return { buffer: buf, label: `public:${cleanRel}` };
      }
    }
  }

  const fallbackFavicon = path.join(params.publicDir, 'favicon.ico');
  if (fs.existsSync(fallbackFavicon)) {
    const buf = fs.readFileSync(fallbackFavicon);
    if (buf.length > 64) {
      return { buffer: buf, label: 'public:favicon.ico' };
    }
  }

  return null;
}

function allBrandingIconsExist(dir: string): boolean {
  return BRANDING_ICON_FILES.every((name) => {
    const full = path.join(dir, name);
    return fs.existsSync(full) && fs.statSync(full).size > 64;
  });
}

function copyBrandingIconsToDir(sourceDir: string, targetDir: string): void {
  if (!fs.existsSync(targetDir)) return;
  for (const name of [...BRANDING_ICON_FILES, '.branding-sync.json']) {
    const src = path.join(sourceDir, name);
    const dst = path.join(targetDir, name);
    if (fs.existsSync(src)) {
      try {
        fs.copyFileSync(src, dst);
      } catch {
        // ignore copy errors
      }
    }
  }
}

let activeSyncPromise: Promise<{ ok: boolean; updated: boolean; sourceHash?: string; error?: string }> | null =
  null;

export async function syncBrandingAssetsFromSettings(params: {
  settings?: Record<string, any> | null;
  getMediaBufferByFileId?: (
    fileId: string
  ) => Promise<{ buffer: Buffer; mimeType: string; filename: string } | null>;
  projectRoot?: string;
  distDir?: string;
  force?: boolean;
}): Promise<{ ok: boolean; updated: boolean; sourceHash?: string; error?: string }> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const projectRoot = params.projectRoot || process.cwd();
    const publicDir = path.resolve(projectRoot, 'public');
    const distDir = params.distDir || path.resolve(projectRoot, 'dist');
    const settings =
      params.settings && Object.keys(params.settings).length > 0
        ? params.settings
        : readStoredDbSettingsForBranding(projectRoot);

    const iconRef = String(settings.pwaAppIconDataUrl || settings.appLogoDataUrl || '').trim();
    const resolved = await resolveLogoSourceBuffer({
      iconRef,
      publicDir,
      getMediaBufferByFileId: params.getMediaBufferByFileId,
    });

    if (!resolved) {
      return { ok: false, updated: false, error: 'لوگوی قابل پردازش یافت نشد.' };
    }

    const imageSha256 = crypto.createHash('sha256').update(resolved.buffer).digest('hex');
    const meta = resolveBrandingMetadata(settings, projectRoot);
    const combinedHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          v: BRANDING_SYNC_VERSION,
          imageSha256,
          appName: meta.appName,
          shortName: meta.shortName,
          appleTitle: meta.appleTitle,
          description: meta.description,
          ogImageUrl: meta.ogImageUrl,
        })
      )
      .digest('hex');

    const existingSync = readBrandingSyncManifest(publicDir);
    if (
      !params.force &&
      existingSync?.sourceHash === combinedHash &&
      allBrandingIconsExist(publicDir)
    ) {
      copyBrandingIconsToDir(publicDir, distDir);
      return { ok: true, updated: false, sourceHash: combinedHash };
    }

    fs.mkdirSync(publicDir, { recursive: true });
    const tmpDir = fs.mkdtempSync(path.join(projectRoot, '.branding-tmp-'));
    const inputExt = detectBufferImageExt(resolved.buffer, resolved.label);
    const tmpInputFile = path.join(tmpDir, `source-logo${inputExt}`);
    fs.writeFileSync(tmpInputFile, resolved.buffer);
    let tmpInput = inputExt === '.ico' ? `${tmpInputFile}[0]` : tmpInputFile;
    if (inputExt === '.ico') {
      try {
        const { stdout } = await execFileAsync('identify', ['-format', '%[scene] %w\n', tmpInputFile]);
        let bestScene = 0;
        let bestWidth = -1;
        for (const line of String(stdout || '').split('\n')) {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 2) {
            const sc = Number(parts[0]);
            const w = Number(parts[1]);
            if (Number.isFinite(sc) && Number.isFinite(w) && w > bestWidth) {
              bestWidth = w;
              bestScene = sc;
            }
          }
        }
        tmpInput = `${tmpInputFile}[${bestScene}]`;
      } catch {
        tmpInput = `${tmpInputFile}[0]`;
      }
    }

    try {
      const p192 = path.join(publicDir, 'pwa-192x192.png');
      const p512 = path.join(publicDir, 'pwa-512x512.png');
      const pMask = path.join(publicDir, 'pwa-maskable-512x512.png');
      const pApple = path.join(publicDir, 'apple-touch-icon.png');
      const pFavicon = path.join(publicDir, 'favicon.ico');
      const pIconSvg = path.join(publicDir, 'icon.svg');

      await execFileAsync('convert', [
        tmpInput,
        '-auto-orient',
        '-filter',
        'Lanczos',
        '-background',
        'none',
        '-gravity',
        'center',
        '-resize',
        '192x192',
        '-extent',
        '192x192',
        '-unsharp',
        '0x0.5+0.5+0.008',
        `PNG32:${p192}`,
      ]);

      await execFileAsync('convert', [
        tmpInput,
        '-auto-orient',
        '-filter',
        'Lanczos',
        '-background',
        'none',
        '-gravity',
        'center',
        '-resize',
        '512x512',
        '-extent',
        '512x512',
        `PNG32:${p512}`,
      ]);

      // Maskable icon with 12% safe-zone padding on dark emerald brand canvas
      await execFileAsync('convert', [
        tmpInput,
        '-auto-orient',
        '-filter',
        'Lanczos',
        '-background',
        '#064e3b',
        '-gravity',
        'center',
        '-resize',
        '388x388',
        '-extent',
        '512x512',
        '-flatten',
        `PNG24:${pMask}`,
      ]);

      // iOS Safari Apple Touch Icon (180x180 opaque canvas)
      await execFileAsync('convert', [
        tmpInput,
        '-auto-orient',
        '-filter',
        'Lanczos',
        '-background',
        '#064e3b',
        '-gravity',
        'center',
        '-resize',
        '156x156',
        '-extent',
        '180x180',
        '-flatten',
        `PNG24:${pApple}`,
      ]);

      // Multi-resolution favicon.ico preserving crisp 256px PNG frame alongside 128,64,48,32,16
      await execFileAsync('convert', [
        tmpInput,
        '-auto-orient',
        '-filter',
        'Lanczos',
        '-background',
        'none',
        '-gravity',
        'center',
        '-resize',
        '256x256',
        '-extent',
        '256x256',
        '-define',
        'icon:auto-resize=256,128,64,48,32,16',
        pFavicon,
      ]);

      // Keep root favicon.ico synced if present in workspace root
      const rootFavicon = path.join(projectRoot, 'favicon.ico');
      if (fs.existsSync(rootFavicon)) {
        try {
          fs.copyFileSync(pFavicon, rootFavicon);
        } catch {
          // ignore
        }
      }

      // Sync icon.svg wrapper with the crisp 512x512 PNG data URI so SVG fallback renders at full sharpness
      const png512Base64 = fs.readFileSync(p512).toString('base64');
      const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n  <image href="data:image/png;base64,${png512Base64}" width="512" height="512" preserveAspectRatio="xMidYMid meet"/>\n</svg>\n`;
      fs.writeFileSync(pIconSvg, svgContent, 'utf8');

      // When falling back to public:favicon.ico, stabilize hash using the updated pFavicon so subsequent restarts do not regenerate needlessly
      const finalImageSha256 =
        resolved.label === 'public:favicon.ico' && fs.existsSync(pFavicon)
          ? crypto.createHash('sha256').update(fs.readFileSync(pFavicon)).digest('hex')
          : imageSha256;
      const finalCombinedHash = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            v: BRANDING_SYNC_VERSION,
            imageSha256: finalImageSha256,
            appName: meta.appName,
            shortName: meta.shortName,
            appleTitle: meta.appleTitle,
            description: meta.description,
            ogImageUrl: meta.ogImageUrl,
          })
        )
        .digest('hex');

      // Persist non-secret metadata for GitHub Actions & Vite builds
      const syncRecord = {
        version: BRANDING_SYNC_VERSION,
        sourceHash: finalCombinedHash,
        imageSha256: finalImageSha256,
        sourceLabel: resolved.label,
        workshopName: meta.workshopName,
        pwaAppName: meta.appName,
        shortName: meta.shortName,
        appleTitle: meta.appleTitle,
        appTagline: meta.description,
        seoOgImageUrl: meta.ogImageUrl,
        syncedAt: new Date().toISOString(),
      };
      fs.writeFileSync(
        path.join(publicDir, '.branding-sync.json'),
        JSON.stringify(syncRecord, null, 2),
        'utf8'
      );

      copyBrandingIconsToDir(publicDir, distDir);

      return { ok: true, updated: true, sourceHash: finalCombinedHash };
    } catch (err: any) {
      return {
        ok: false,
        updated: false,
        error: err?.message || 'خطا در تولید فایل‌های آیکون از لوگوی برنامه',
      };
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup errors
      }
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}
