import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

import {
  BLOG_ARTICLES,
  CATEGORY_META_MAP,
  DEFAULT_STOREFRONT_FAQ_ITEMS,
  LEGAL_TRUST_PAGE_META,
  PRODUCT_SLUG_TO_ID,
  resolveProductMediaMeta,
} from './src/data/seoCatalogMeta.ts';
import { buildWebManifestObject, resolveBrandingMetadata } from './server/brandingAssets.ts';

const SITE_CANONICAL_BASE = 'https://ali136640.github.io/fertilierstore';

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function prerenderSeoRoutesPlugin(isRelativeBase: boolean) {
  return {
    name: 'prerender-seo-routes',
    closeBundle() {
      const projectRoot = import.meta.dirname || '.';
      const branding = resolveBrandingMetadata(null, projectRoot);
      const brandDisplayName = branding.workshopName;
      const distDir = path.resolve(projectRoot, 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) return;

      const rootTitle = `${brandDisplayName} | فروشگاه آنلاین کود آلی و ورمیکمپوست`;
      const rawHtml = fs.readFileSync(indexFile, 'utf-8');
      const templateHtml = rawHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(rootTitle)}</title>`)
        .replace(
          /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="apple-mobile-web-app-title" content="${escapeHtmlAttr(branding.appleTitle)}" />`
        )
        .replace(
          /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:site_name" content="${escapeHtmlAttr(brandDisplayName)}" />`
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${escapeHtmlAttr(rootTitle)}" />`
        );

      fs.writeFileSync(indexFile, templateHtml, 'utf-8');
      fs.writeFileSync(path.join(distDir, '404.html'), templateHtml, 'utf-8');

      interface PrerenderRouteMeta {
        routePath: string;
        title: string;
        description: string;
        ogType: string;
        ogImage: string;
        jsonLd: Record<string, unknown>[];
      }

      const orgJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: brandDisplayName,
        url: `${SITE_CANONICAL_BASE}/`,
        logo: `${SITE_CANONICAL_BASE}/pwa-512x512.png`,
        telephone: '09151182490',
        sameAs: ['https://t.me/fertilierstorebot', 'https://www.instagram.com/fertilier.store'],
      };

      const routes: PrerenderRouteMeta[] = [
        {
          routePath: 'products',
          title: `کاتالوگ محصولات ارگانیک | ${brandDisplayName}`,
          description:
            `خرید مستقیم ورمیکمپوست درجه ۱ صادراتی، کمپوست حرارتی چالکود، ورمی‌تی مایع و زئولیت کشاورزی از کارگاه ${brandDisplayName}.`,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'calculator',
          title: `محاسبه‌گر هوشمند میزان کود باغات، زراعت و گلدان | ${brandDisplayName}`,
          description:
            'محاسبه دقیق میزان مصرف ورمیکمپوست، کمپوست چالکود، زئولیت شکری و ورمی‌تی متناسب با نوع محصول و مساحت زمین.',
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'tips',
          title: `بانک نکات طلایی کشاورزی و مشاور هوشمند | ${brandDisplayName}`,
          description:
            `بانک نکات طلایی کاربردی کشاورزی و پرسش و پاسخ متداول باغات، گلخانه و گیاهان آپارتمانی ${brandDisplayName}.`,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [
            orgJsonLd,
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: DEFAULT_STOREFRONT_FAQ_ITEMS.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: { '@type': 'Answer', text: item.answer },
              })),
            },
          ],
        },
        {
          routePath: 'weather',
          title: `هواشناسی کشاورزی و زمان مناسب چالکود | ${brandDisplayName}`,
          description: 'پایش وضعیت جوی، دما و توصیه زمان آبیاری، کوددهی و محلول‌پاشی در مناطق مختلف ایران.',
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'cart',
          title: `سبد خرید و برآورد کرایه ارسال | ${brandDisplayName}`,
          description: 'مشاهده سبد خرید، محاسبه آنلاین کرایه حمل و ثبت سفارش خرده یا تناژ کارگاهی.',
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'orders',
          title: `پیگیری سفارش‌ها و پیش‌فاکتورها | ${brandDisplayName}`,
          description: `پیگیری وضعیت پردازش، بارگیری و شماره رهگیری سفارش‌های کارگاه ${brandDisplayName}.`,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'club',
          title: `باشگاه مشتریان و نظرات باغداران | ${brandDisplayName}`,
          description: 'کسب امتیاز وفاداری، کدهای تخفیف کارگاهی و نظرات باغداران سراسر ایران.',
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'profile',
          title: `حساب کاربری مشتری | ${brandDisplayName}`,
          description: `مدیریت اطلاعات تماس و نشانی تحویل سفارش در فروشگاه ${brandDisplayName}.`,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
        {
          routePath: 'blog',
          title: `دانشنامه علمی تغذیه باغات، چالکود و کشت ارگانیک | ${brandDisplayName}`,
          description:
            `مقالات علمی ${brandDisplayName} درباره چالکود پاییزه، ورمیکمپوست و کمپوست حرارتی، اصلاح خاک شور با زئولیت و مصرف ورمی‌تی.`,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        },
      ];

      for (const [slug, id] of Object.entries(PRODUCT_SLUG_TO_ID)) {
        const media = resolveProductMediaMeta({ id, slug });
        const primaryAlt = media.galleryImages[0]?.alt || slug;
        routes.push({
          routePath: `product/${slug}`,
          title: `${primaryAlt} | خرید مستقیم از ${brandDisplayName}`,
          description: `${media.galleryImages[0]?.caption || primaryAlt} — ${media.coaStandard}`,
          ogType: 'product',
          ogImage: `${SITE_CANONICAL_BASE}/${media.primaryImage}`,
          jsonLd: [
            orgJsonLd,
            {
              '@context': 'https://schema.org',
              '@type': 'Product',
              name: primaryAlt,
              sku: slug,
              image: media.galleryImages.map((g) => `${SITE_CANONICAL_BASE}/${g.src}`),
              brand: { '@type': 'Brand', name: brandDisplayName },
            },
          ],
        });
      }

      for (const cat of Object.values(CATEGORY_META_MAP)) {
        routes.push({
          routePath: `category/${cat.slug}`,
          title: `${cat.title} | ${brandDisplayName}`,
          description: cat.description,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [orgJsonLd],
        });
      }

      for (const [pageKey, legalMeta] of Object.entries(LEGAL_TRUST_PAGE_META)) {
        routes.push({
          routePath: pageKey,
          title: `${legalMeta.title} | ${brandDisplayName}`,
          description: legalMeta.description,
          ogType: 'website',
          ogImage: `${SITE_CANONICAL_BASE}/img/og-default.jpg`,
          jsonLd: [
            orgJsonLd,
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: legalMeta.title,
              description: legalMeta.description,
              url: `${SITE_CANONICAL_BASE}/${pageKey}`,
            },
          ],
        });
      }

      for (const article of BLOG_ARTICLES) {
        routes.push({
          routePath: `blog/${article.slug}`,
          title: `${article.title} | مجله علمی ${brandDisplayName}`,
          description: article.excerpt,
          ogType: 'article',
          ogImage: `${SITE_CANONICAL_BASE}/${article.coverImage}`,
          jsonLd: [
            orgJsonLd,
            {
              '@context': 'https://schema.org',
              '@type': 'Article',
              headline: article.title,
              description: article.excerpt,
              image: `${SITE_CANONICAL_BASE}/${article.coverImage}`,
              datePublished: article.publishedDateIso,
              dateModified: article.modifiedDateIso,
              author: { '@type': 'Person', name: article.authorName },
              publisher: { '@type': 'Organization', name: brandDisplayName },
            },
          ],
        });
      }

      for (const route of routes) {
        const canonical = `${SITE_CANONICAL_BASE}/${route.routePath}`;
        const depth = route.routePath.split('/').filter(Boolean).length;
        let html = templateHtml;

        if (isRelativeBase && depth > 0) {
          const relPrefix = '../'.repeat(depth);
          html = html.replace(/(href|src)="\.\/([^"]+)"/g, `$1="${relPrefix}$2"`);
        }

        html = html
          .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(route.title)}</title>`)
          .replace(
            /<meta\s+name="description"[\s\S]*?content="[^"]*"\s*\/?>/i,
            `<meta name="description" content="${escapeHtmlAttr(route.description)}" />`
          )
          .replace(
            /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
            `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`
          )
          .replace(
            /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:type" content="${escapeHtmlAttr(route.ogType)}" />`
          )
          .replace(
            /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:title" content="${escapeHtmlAttr(route.title)}" />`
          )
          .replace(
            /<meta\s+property="og:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
            `<meta property="og:description" content="${escapeHtmlAttr(route.description)}" />`
          )
          .replace(
            /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:url" content="${escapeHtmlAttr(canonical)}" />`
          )
          .replace(
            /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:image" content="${escapeHtmlAttr(route.ogImage)}" />`
          )
          .replace(
            /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:title" content="${escapeHtmlAttr(route.title)}" />`
          )
          .replace(
            /<meta\s+name="twitter:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:description" content="${escapeHtmlAttr(route.description)}" />`
          )
          .replace(
            /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:image" content="${escapeHtmlAttr(route.ogImage)}" />`
          );

        const ldScript = route.jsonLd
          .map((item) => `<script type="application/ld+json">${JSON.stringify(item)}</script>`)
          .join('\n    ');
        html = html.replace('</head>', `    ${ldScript}\n  </head>`);

        const outDir = path.join(distDir, route.routePath);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf-8');
      }
    },
  };
}

export default defineConfig(({ command }) => {
  const allowCustomBase =
    process.env.VITE_FORCE_BASE_PATH === 'true' || process.env.GITHUB_ACTIONS === 'true';
  const rawBase =
    command === 'build' && allowCustomBase ? (process.env.VITE_BASE_PATH || '/').trim() : '/';
  const isRelativeBase = rawBase === '.' || rawBase === './';
  const basePath = isRelativeBase
    ? './'
    : rawBase === '/'
      ? '/'
      : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`;

  const projectRoot = import.meta.dirname || '.';
  const branding = resolveBrandingMetadata(null, projectRoot);

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      prerenderSeoRoutesPlugin(isRelativeBase),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'icon.svg',
        ],
        manifest: buildWebManifestObject({
          basePrefix: basePath,
          isRelativeBase,
          iconVersion: branding.shortHash,
          projectRoot,
        }),
        devOptions: {
          enabled: false,
          type: 'module',
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,webp,woff,woff2,json}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallback: isRelativeBase ? 'index.html' : `${basePath}index.html`,
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url, request }) =>
                request.method !== 'GET' ||
                url.pathname.startsWith('/api/telegram/db/events') ||
                url.pathname.startsWith('/api/telegram/configure') ||
                url.pathname.startsWith('/api/telegram/claim-polling') ||
                url.pathname.startsWith('/api/telegram/stop') ||
                url.pathname.startsWith('/api/telegram/test-admin-message') ||
                url.pathname.startsWith('/api/github/') ||
                url.pathname.startsWith('/api/ai/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'safari-visited-pages-v1',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url, request }) =>
                request.method === 'GET' &&
                (url.pathname === '/api/telegram/db/bootstrap' ||
                  url.pathname === '/api/telegram/db/version' ||
                  url.pathname === '/api/telegram/db/voice-index' ||
                  url.pathname === '/api/app-version' ||
                  url.pathname.endsWith('/live-db.json')),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'safari-catalog-api-v1',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url, request }) =>
                request.method === 'GET' &&
                (url.pathname.startsWith('/api/telegram/db/media/') ||
                  url.pathname.startsWith('/api/telegram/db/voice-clip/')),
              handler: 'CacheFirst',
              options: {
                cacheName: 'safari-media-voice-v1',
                expiration: {
                  maxEntries: 350,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ url, request }) =>
                request.method === 'GET' && url.pathname.startsWith('/api/weather'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'safari-weather-api-v1',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'safari-product-images-v1',
                expiration: {
                  maxEntries: 300,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'safari-fonts-cache-v1',
                expiration: {
                  maxEntries: 25,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
