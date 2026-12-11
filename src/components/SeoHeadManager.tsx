import React from 'react';
import { Helmet } from 'react-helmet-async';
import type { CustomerReviewItem, StoreProduct, WorkshopStoreSettings } from '../types/storefront';
import {
  CATEGORY_META_MAP,
  DEFAULT_STOREFRONT_FAQ_ITEMS,
  LEGAL_TRUST_PAGE_META,
  buildCanonicalUrl,
  getCanonicalBaseUrl,
  getMergedEncyclopediaArticles,
  getProductSlug,
  resolveProductMediaMeta,
} from '../data/seoCatalogMeta';
import type { CustomerTabId, LegalPageKey } from '../utils/hashRouter';
import { isIsiriStandardVisible } from '../utils/storeStorage';
import { isStaticHostingEnvironment, resolveAssetOrApiUrl } from '../utils/apiBase';

interface SeoHeadManagerProps {
  activeTab: CustomerTabId;
  activeCategory: string;
  selectedProduct: StoreProduct | null;
  legalPage: LegalPageKey | null;
  blogOpen: boolean;
  blogArticleSlug: string | null;
  storeSettings: WorkshopStoreSettings;
  products: StoreProduct[];
  faqItems?: { question: string; answer: string }[];
  reviews?: CustomerReviewItem[];
}

export const SeoHeadManager: React.FC<SeoHeadManagerProps> = ({
  activeTab,
  activeCategory,
  selectedProduct,
  legalPage,
  blogOpen,
  blogArticleSlug,
  storeSettings,
  faqItems,
  reviews = [],
}) => {
  const brandName = (storeSettings.storeName || storeSettings.workshopName || 'روستار').trim();
  const baseUrl = getCanonicalBaseUrl();
  const customOg = (storeSettings.seoOgImageUrl || '').trim();
  const ogDefaultImage =
    customOg && (/^https?:\/\//i.test(customOg) || customOg.startsWith('/'))
      ? customOg.startsWith('/')
        ? `${baseUrl}${customOg}`
        : customOg
      : `${baseUrl}/img/og-default.jpg`;
  const configuredLogo = resolveAssetOrApiUrl(
    storeSettings.pwaAppIconDataUrl || storeSettings.appLogoDataUrl,
    'pwa-512x512.png'
  );
  const organizationLogoUrl = /^https?:\/\//i.test(configuredLogo)
    ? configuredLogo
    : configuredLogo.startsWith('/api/') && !isStaticHostingEnvironment()
      ? `${baseUrl}${configuredLogo}`
      : `${baseUrl}/pwa-512x512.png`;
  const supportPhone = (storeSettings.supportPhone || '09151182490').trim();
  const customKeywords = (storeSettings.seoKeywords || '').trim();
  const defaultMetaDescription =
    (storeSettings.seoDefaultDescription || '').trim() ||
    (isIsiriStandardVisible(storeSettings)
      ? `خرید مستقیم ورمیکمپوست درجه ۱ صادراتی، کمپوست حرارتی چالکود، ورمی‌تی مایع و زئولیت کشاورزی با آنالیز آزمایشگاهی ISIRI 13724 و ارسال سراسری از ${brandName}.`
      : `خرید مستقیم ورمیکمپوست درجه ۱ صادراتی، کمپوست حرارتی چالکود، ورمی‌تی مایع و زئولیت کشاورزی با ارسال سراسری از ${brandName}.`);

  let title = `${brandName} | خرید مستقیم ورمیکمپوست درجه ۱، کمپوست و ورمی‌تی`;
  let description = defaultMetaDescription;
  let canonical = buildCanonicalUrl('/');
  let ogType = 'website';
  let ogImage = ogDefaultImage;

  const mergedArticles = getMergedEncyclopediaArticles(storeSettings);
  const activeArticle = blogOpen && blogArticleSlug
    ? mergedArticles.find((a) => a.slug === blogArticleSlug) || null
    : null;

  if (legalPage && LEGAL_TRUST_PAGE_META[legalPage]) {
    const meta = LEGAL_TRUST_PAGE_META[legalPage];
    title = `${meta.title} | ${brandName}`;
    description = meta.description;
    canonical = buildCanonicalUrl(`#/${legalPage}`);
  } else if (blogOpen) {
    if (activeArticle) {
      title = `${activeArticle.title} | مجله علمی ${brandName}`;
      description = activeArticle.excerpt;
      canonical = buildCanonicalUrl(`#/blog/${activeArticle.slug}`);
      ogType = 'article';
      ogImage = `${baseUrl}/${activeArticle.coverImage}`;
    } else {
      title = `مقالات علمی تغذیه باغات، چالکود و کشت ارگانیک | ${brandName}`;
      description =
        `راهنماهای علمی ${brandName} در زمینه چالکود پاییزه باغات، مقایسه ورمیکمپوست و کمپوست حرارتی، اصلاح خاک شور با زئولیت و مصرف ورمی‌تی.`;
      canonical = buildCanonicalUrl('#/blog');
    }
  } else if (selectedProduct) {
    const slug = getProductSlug(selectedProduct);
    const mediaMeta = resolveProductMediaMeta(selectedProduct);
    title = `${selectedProduct.name} | خرید مستقیم از ${brandName}`;
    description = selectedProduct.tagline || selectedProduct.description;
    canonical = buildCanonicalUrl(`#/product/${slug}`);
    ogType = 'product';
    ogImage = `${baseUrl}/${mediaMeta.primaryImage}`;
  } else if (activeTab === 'catalog' && activeCategory !== 'all' && CATEGORY_META_MAP[activeCategory]) {
    const cat = CATEGORY_META_MAP[activeCategory];
    title = `${cat.title} | ${brandName}`;
    description = cat.description;
    canonical = buildCanonicalUrl(`#/category/${cat.slug}`);
  } else if (activeTab === 'calculator') {
    title = `محاسبه‌گر هوشمند میزان کود باغات، زراعت و گلدان | ${brandName}`;
    description =
      'محاسبه دقیق میزان مصرف ورمیکمپوست، کمپوست چالکود، زئولیت شکری و ورمی‌تی متناسب با نوع محصول، سن درخت و مساحت زمین.';
    canonical = buildCanonicalUrl('#/calculator');
  } else if (activeTab === 'tips') {
    title = `سوالات پرتکرار و بانک نکات طلایی کشاورزی | ${brandName}`;
    description =
      `بیش از ۱۵۰ نکته طلایی کاربردی کشاورزی، سوالات پرتکرار باغات، گلخانه و گیاهان آپارتمانی و ثبت پرسش مستقیم در ${brandName}.`;
    canonical = buildCanonicalUrl('#/tips');
  } else if (activeTab === 'weather') {
    title = `هواشناسی کشاورزی و زمان مناسب چالکود و محلول‌پاشی | ${brandName}`;
    description =
      'پایش وضعیت جوی، دما، رطوبت و توصیه زمان دقیق آبیاری، کوددهی و محلول‌پاشی برای شهرها و مناطق مختلف ایران.';
    canonical = buildCanonicalUrl('#/weather');
  } else if (activeTab === 'cart') {
    title = `سبد خرید و برآورد کرایه ارسال | ${brandName}`;
    description =
      'مشاهده سبد خرید، محاسبه آنلاین هزینه حمل و ثبت سفارش خرده یا تناژ با پیش‌فاکتور فوری کارگاهی.';
    canonical = buildCanonicalUrl('#/cart');
  } else if (activeTab === 'orders') {
    title = `پیگیری سفارش‌ها و پیش‌فاکتورها | ${brandName}`;
    description = `مشاهده وضعیت پردازش، بارگیری و شماره رهگیری سفارش‌های ثبت‌شده در ${brandName}.`;
    canonical = buildCanonicalUrl('#/orders');
  } else if (activeTab === 'club') {
    title = `باشگاه مشتریان، کدهای تخفیف و گالری مزارع | ${brandName}`;
    description =
      `کسب امتیاز وفاداری، دریافت کدهای تخفیف و مشاهده گالری نتایج واقعی مشتریان در ${brandName}.`;
    canonical = buildCanonicalUrl('#/club');
  } else if (activeTab === 'profile') {
    title = `حساب کاربری و پروفایل مشتری | ${brandName}`;
    description = `مدیریت اطلاعات تماس، نشانی تحویل سفارش و اتصال حساب تلگرام در ${brandName}.`;
    canonical = buildCanonicalUrl('#/profile');
  } else {
    canonical = buildCanonicalUrl('#/products');
  }

  // Build Schema.org JSON-LD blocks cleanly
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: brandName,
    url: `${baseUrl}/`,
    logo: organizationLogoUrl,
    image: ogDefaultImage,
    description:
      `${brandName} — تولید و عرضه تخصصی ورمیکمپوست، کمپوست حرارتی، ورمی‌تی و زئولیت کشاورزی.`,
    telephone: supportPhone,
    sameAs: [
      'https://t.me/fertilierstorebot',
      'https://www.instagram.com/fertilier.store',
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: supportPhone,
      contactType: 'customer service',
      areaServed: 'IR',
      availableLanguage: 'Persian',
    },
  };

  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: brandName,
    url: `${baseUrl}/`,
    inLanguage: 'fa-IR',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}/#/products?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  let productJsonLd: Record<string, unknown> | null = null;
  if (selectedProduct) {
    const slug = getProductSlug(selectedProduct);
    const mediaMeta = resolveProductMediaMeta(selectedProduct);
    const pricesIRR = (selectedProduct.packagingOptions || [])
      .map((p) => Number(p.priceToman || 0) * 10)
      .filter((n) => n > 0);
    const lowPrice = pricesIRR.length > 0 ? Math.min(...pricesIRR) : Number(selectedProduct.baseUnitPriceToman || 24000) * 10;
    const highPrice = pricesIRR.length > 0 ? Math.max(...pricesIRR) : lowPrice;

    const approvedReviews = reviews.filter(
      (r) => r.approved && (!r.productId || r.productId === selectedProduct.id)
    );
    const reviewCount = Math.max(selectedProduct.reviewCount || 1, approvedReviews.length || 1);
    const avgRating =
      approvedReviews.length > 0
        ? Number(
            (
              approvedReviews.reduce((s, r) => s + Number(r.rating || 5), 0) / approvedReviews.length
            ).toFixed(1)
          )
        : Number(selectedProduct.rating || 4.8);

    productJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: selectedProduct.name,
      description: selectedProduct.description || selectedProduct.tagline,
      sku: slug,
      image: mediaMeta.galleryImages.map((img) => `${baseUrl}/${img.src}`),
      brand: {
        '@type': 'Brand',
        name: brandName,
      },
      offers: {
        '@type': 'AggregateOffer',
        url: buildCanonicalUrl(`#/product/${slug}`),
        priceCurrency: 'IRR',
        lowPrice,
        highPrice,
        offerCount: Math.max(1, selectedProduct.packagingOptions?.length || 1),
        availability:
          selectedProduct.inStock && Number(selectedProduct.stockQuantity || 0) > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        seller: {
          '@type': 'Organization',
          name: brandName,
        },
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount,
      },
      review: approvedReviews.slice(0, 5).map((rev) => ({
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: rev.customerName || 'مشتری تاییدشده',
        },
        datePublished: new Date(rev.createdAtMs || Date.now()).toISOString().split('T')[0],
        reviewBody: rev.comment,
        reviewRating: {
          '@type': 'Rating',
          ratingValue: Number(rev.rating || 5),
          bestRating: 5,
          worstRating: 1,
        },
      })),
    };
  }

  const effectiveFaq = faqItems && faqItems.length > 0 ? faqItems : DEFAULT_STOREFRONT_FAQ_ITEMS;
  const faqJsonLd =
    activeTab === 'tips' || activeTab === 'catalog'
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: effectiveFaq.slice(0, 8).map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.answer,
            },
          })),
        }
      : null;

  const articleJsonLd = activeArticle
    ? {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: activeArticle.title,
        description: activeArticle.excerpt,
        image: `${baseUrl}/${activeArticle.coverImage}`,
        datePublished: activeArticle.publishedDateIso,
        dateModified: activeArticle.modifiedDateIso,
        author: {
          '@type': 'Person',
          name: activeArticle.authorName,
        },
        publisher: {
          '@type': 'Organization',
          name: brandName,
          logo: {
            '@type': 'ImageObject',
            url: organizationLogoUrl,
          },
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': buildCanonicalUrl(`#/blog/${activeArticle.slug}`),
        },
      }
    : null;

  const titleTpl = (storeSettings.seoTitleTemplate || '').trim();
  const finalTitle =
    titleTpl && titleTpl.includes('{title}')
      ? titleTpl.replace('{title}', title)
      : title;

  return (
    <Helmet>
      <title>{finalTitle}</title>
      <meta name="description" content={description} />
      {customKeywords && <meta name="keywords" content={customKeywords} />}
      <link rel="canonical" href={canonical} />

      <meta property="og:locale" content="fa_IR" />
      <meta property="og:site_name" content={brandName} />
      <meta property="og:type" content={ogType} />
      <meta property="og:title" content={finalTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={finalTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />

      <script type="application/ld+json">{JSON.stringify(organizationJsonLd)}</script>
      <script type="application/ld+json">{JSON.stringify(websiteJsonLd)}</script>
      {productJsonLd && <script type="application/ld+json">{JSON.stringify(productJsonLd)}</script>}
      {faqJsonLd && <script type="application/ld+json">{JSON.stringify(faqJsonLd)}</script>}
      {articleJsonLd && <script type="application/ld+json">{JSON.stringify(articleJsonLd)}</script>}
    </Helmet>
  );
};
