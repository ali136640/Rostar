import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomerReviewItem,
  EncyclopediaArticleItem,
  PackageOption,
  StoreProduct,
  WorkshopConsultantItem,
  WorkshopStoreSettings,
} from '../../types/storefront';
import {
  ADMIN_SECTION_REGISTRY,
  type AdminAutoFieldDef,
  type AdminEditTargetContext,
} from './AdminSectionEditButton';
import {
  buildEditableGalleryForProduct,
  getMergedEncyclopediaArticles,
  LEGAL_TRUST_PAGE_META,
  getPublicProductImageUrl,
  resolveStorefrontGalleryItems,
} from '../../data/seoCatalogMeta';
import { getProductImageAlt, getProductImageSrc, resolveFallbackProductImagePath } from '../../data/productDefaultImages';
import { uploadProductPhotoViaUnifiedPipeline } from '../../utils/productMediaUpload';
import { FieldHelpTooltip } from '../FieldHelpTooltip';
import {
  loadProductOverrides,
  saveProductOverrides,
  saveStoreSettings,
  uploadMediaUnifiedToTelegram,
  DB_SYNC_EVENT,
} from '../../utils/storeStorage';
import { inferProductDefaultsFromName } from '../../utils/productSmartDefaults';
import { getAdminAuthHeaders } from '../../utils/sessionTokenStore';
import { resolveApiUrl, resolveAssetOrApiUrl, applyImageFallback } from '../../utils/apiBase';
import { IRAN_PROVINCES } from '../../data/iranCities';
import { resolveCoords } from '../../data/iranCityCoords';
import { toFa } from '../../utils/formatFa';
import { InteractiveMapCoordPicker } from './InteractiveMapCoordPicker';

interface AdminStorefrontLiveEditorModalProps {
  target: AdminEditTargetContext | null;
  storeSettings: WorkshopStoreSettings;
  products: StoreProduct[];
  onClose: () => void;
  onApplied?: (notice: string) => void;
}

export const DEFAULT_FOOTER_TRUST_STRIP: { id: string; title: string; subtitle: string }[] = [
  { id: 'ship', title: 'ارسال به ۳۱ استان', subtitle: 'باربری، تیپاکس و تحویل حضوری' },
  { id: 'advisor', title: 'مشاوره تخصصی رُستار', subtitle: 'گفتگوی آنلاین و تلفنی رایگان' },
  { id: 'lab', title: 'ضمانت آنالیز آزمایشگاهی', subtitle: 'تضمین خلوص، PH و عاری از علف هرز' },
  { id: 'invoice', title: 'پیش‌فاکتور فروش آنلاین', subtitle: 'صدور آنی فاکتور با مهر معتبر کارگاه' },
  { id: 'bulk', title: 'خرده تا تناژ صنعتی', subtitle: 'از بسته‌بندی خانگی تا سفارش عمده باغ' },
];

const DEFAULT_LEGAL_CONTENT: Record<
  'about' | 'contact' | 'shipping' | 'returns' | 'terms' | 'privacy',
  { title: string; heading: string; body: string; bullets: string[] }
> = {
  about: {
    title: LEGAL_TRUST_PAGE_META.about.title,
    heading: 'داستان تولید علمی و بی‌واسطه در کارگاه رُستار',
    body: 'رُستار فعالیت تخصصی خود را بیش از ۱۵ سال پیش با هدف تولید کودهای آلی و اصلاح‌کننده‌های زیستی خاک منطبق بر اقلیم خشک و نیمه‌خشک ایران آغاز کرد. تمامی تولیدات ما پیش از بسته‌بندی تحت فاز حرارتی استاندارد، فرآوری بیولوژیک با کرم Eisenia fetida و سرند دو مرحله‌ای قرار می‌گیرند.',
    bullets: [],
  },
  contact: {
    title: LEGAL_TRUST_PAGE_META.contact.title,
    heading: 'ارسال پیام مستقیم و درخواست مشاوره یا پیش‌فاکتور',
    body: 'کارشناسان فروش و مشاوره فنی کارگاه در گلبهار خراسان رضوی آماده پاسخگویی و برآورد دقیق کود و کرایه حمل هستند.',
    bullets: [],
  },
  shipping: {
    title: LEGAL_TRUST_PAGE_META.shipping.title,
    heading: 'شرایط ارسال و بارگیری سفارش‌های خرده و عمده (تناژ)',
    body: '',
    bullets: [
      'سفارش‌های خرد (۱۰ تا ۱۵۰ کیلوگرم یا گالن‌های ۵ و ۲۰ لیتری) طی ۱ تا ۳ روز کاری از طریق پیک شهری یا باربری ترمینال به سراسر کشور ارسال می‌گردند.',
      'سفارش‌های باغی و گلخانه‌ای از ۲۰۰ کیلوگرم به بالا با وانت نیسان، خاور مسقف، کامیون تک یا تریلی مستقیم از کارگاه مبدأ (گلبهار / خراسان رضوی) بارگیری می‌شوند.',
      'امکان تحویل حضوری درب کارگاه با هماهنگی قبلی و کسر کامل هزینه کرایه نیز برای مشتریان عزیز فراهم است.',
      'جهت اطلاع دقیق از کرایه شهر مقصد می‌توانید از ابزار «برآورد هوشمند کرایه» در صفحه محصول و سبد خرید استفاده کنید.',
    ],
  },
  returns: {
    title: LEGAL_TRUST_PAGE_META.returns.title,
    heading: 'ضمانت کیفیت آزمایشگاهی و رویه بازگشت یا تعویض کالا',
    body: '',
    bullets: [
      'تمامی محموله‌های ورمیکمپوست و کمپوست حرارتی دارای ضمانت مطابقت با برگه آنالیز آزمایشگاهی (COA / استاندارد ISIRI 13724) از نظر pH، شوری و خلوص هستند.',
      'در صورت بروز هرگونه آسیب فیزیکی به بسته‌بندی حین حمل‌ونقل یا عدم انطباق با مشخصات درج‌شده، مشتری تا ۷ روز پس از تحویل می‌تواند درخواست تعویض یا جبران کسری نماید.',
      'برای کرم زنده ایزینیا فتیدا، سلامت و زنده بودن توده در لحظه تحویل با بسته‌بندی تهویه‌دار کارگاهی تضمین می‌شود.',
    ],
  },
  terms: {
    title: LEGAL_TRUST_PAGE_META.terms.title,
    heading: 'شرایط و ضوابط ثبت سفارش در فروشگاه رُستار',
    body: '',
    bullets: [
      'قیمت‌های درج‌شده در وب‌سایت مطابق نرخ مصوب روز کارگاه محاسبه می‌گردند و در سفارش‌های پلکانی و تناژ تخفیف حجمی به صورت خودکار اعمال می‌شود.',
      'ثبت سفارش به منزله صدور پیش‌فاکتور است؛ کارشناس فروش پیش از بارگیری نهایی جزئیات حمل و زمان تحویل را با خریدار هماهنگ می‌کند.',
      'کدهای تخفیف کارگاهی و امتیاز باشگاه مشتریان مطابق سقف مجاز هر کد روی جمع سبد خرید محاسبه می‌گردند.',
    ],
  },
  privacy: {
    title: LEGAL_TRUST_PAGE_META.privacy.title,
    heading: 'سیاست حفظ حریم خصوصی کاربران',
    body: '',
    bullets: [
      'اطلاعات هویتی، شماره تماس و نشانی تحویل مشتریان صرفاً برای هماهنگی ارسال کالا، صدور پیش‌فاکتور و ارائه مشاوره فنی باغبانی استفاده می‌شود.',
      'اطلاعات تماس ثبت‌شده در فرم‌ها و خبرنامه محفوظ بوده و تحت هیچ شرایطی در اختیار اشخاص ثالث یا تبلیغ‌کنندگان قرار نمی‌گیرد.',
      'در صورت تمایل به حذف یا ویرایش اطلاعات حساب کاربری خود می‌توانید از تب پروفایل یا شماره تماس پشتیبانی اقدام نمایید.',
    ],
  },
};

function compressImageFileToDataUrl(file: File, maxW = 960, maxH = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر معتبر نیست.'));
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

async function uploadMediaViaServerOrFallback(
  dataUrl: string,
  prefix: string,
  allowDataUrlFallback: boolean
): Promise<{ url: string; warning?: string }> {
  if (allowDataUrlFallback && dataUrl.startsWith('data:image/')) {
    const unified = await uploadMediaUnifiedToTelegram({
      dataUrl,
      prefix,
    });
    if (unified.ok && unified.url) {
      return {
        url: unified.url,
        warning: unified.warning,
      };
    }
    throw new Error(unified.error || 'آپلود تصویر انجام نشد.');
  }

  try {
    const resp = await fetch(resolveApiUrl('/api/store/media-upload'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({ dataUrl, prefix }),
    });
    const json = await resp.json().catch(() => null);
    if (resp.ok && json?.ok && typeof json.url === 'string') {
      return { url: json.url };
    }
  } catch {
    // Offline or static hosting
  }
  if (allowDataUrlFallback) {
    return {
      url: dataUrl,
      warning: 'سرور در دسترس نیست؛ تصویر به‌صورت فشرده در حافظه ذخیره شد.',
    };
  }
  throw new Error('آپلود ویدیو نیازمند اتصال به سرور Express در حال اجرا است (یا لینک مستقیم MP4/آپارات وارد کنید).');
}

export const AdminStorefrontLiveEditorModal: React.FC<AdminStorefrontLiveEditorModalProps> = ({
  target,
  storeSettings,
  products,
  onClose,
  onApplied,
}) => {
  const [settingsDraft, setSettingsDraft] = useState<WorkshopStoreSettings>(storeSettings);
  const [productDraft, setProductDraft] = useState<StoreProduct | null>(null);
  const [articleDraft, setArticleDraft] = useState<EncyclopediaArticleItem | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [footerTab, setFooterTab] = useState<'all' | 'trust' | 'contact' | 'links' | 'social' | 'badges' | 'copyright'>('all');
  const [uploadingState, setUploadingState] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddConsultant, setShowAddConsultant] = useState(false);
  const [showWeatherMapPicker, setShowWeatherMapPicker] = useState(true);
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
  const initializedTargetKeyRef = useRef<string | null>(null);

  // Merged articles for blog_section / blog_article
  const mergedArticles = useMemo(
    () => getMergedEncyclopediaArticles(settingsDraft),
    [settingsDraft]
  );

  // Sync draft state ONLY when target opens or changes (never wipe unsaved edits during background 5s polls)
  useEffect(() => {
    if (!target) {
      initializedTargetKeyRef.current = null;
      return;
    }
    const targetKey = `${target.section}:${target.productId || ''}:${target.articleSlug || ''}:${target.legalPageKey || ''}`;
    if (initializedTargetKeyRef.current === targetKey) {
      return;
    }
    initializedTargetKeyRef.current = targetKey;

    setErrorMsg('');
    setUploadingState('');
    setIsCreatingProduct(false);
    setShowAddConsultant(false);
    setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });

    const nextSettings: WorkshopStoreSettings = {
      ...storeSettings,
      footerTrustStripItems:
        storeSettings.footerTrustStripItems && storeSettings.footerTrustStripItems.length > 0
          ? storeSettings.footerTrustStripItems.map((x) => ({ ...x }))
          : DEFAULT_FOOTER_TRUST_STRIP.map((x) => ({ ...x })),
      legalPagesContent: {
        ...(storeSettings.legalPagesContent || {}),
      },
      customFeatureSettings: {
        ...(storeSettings.customFeatureSettings || {}),
      },
    };
    setSettingsDraft(nextSettings);

    if (target.section === 'footer_trust_strip') setFooterTab('trust');
    else if (target.section === 'footer_contact') setFooterTab('contact');
    else if (target.section === 'footer_links') setFooterTab('links');
    else if (target.section === 'footer_social_card') setFooterTab('social');
    else if (target.section === 'footer_badges') setFooterTab('badges');
    else if (target.section === 'footer_copyright') setFooterTab('copyright');
    else setFooterTab('all');

    if (target.section === 'product_item') {
      const found = products.find((p) => p.id === target.productId) || products[0] || null;
      if (found) {
        const cloned: StoreProduct = JSON.parse(JSON.stringify(found));
        cloned.galleryImages = buildEditableGalleryForProduct(found, getProductImageSrc(found));
        setProductDraft(cloned);
      } else {
        setProductDraft(null);
      }
    } else {
      setProductDraft(null);
    }

    if (target.section === 'blog_article') {
      const all = getMergedEncyclopediaArticles(storeSettings);
      const foundArt = all.find((a) => a.slug === target.articleSlug) || all[0] || null;
      setArticleDraft(foundArt ? JSON.parse(JSON.stringify(foundArt)) : null);
    } else {
      setArticleDraft(null);
    }
  }, [target, storeSettings, products]);

  if (!target) return null;

  const descriptor = ADMIN_SECTION_REGISTRY[target.section] || ADMIN_SECTION_REGISTRY.custom_feature;

  const isFooterSection =
    target.section === 'footer_full' ||
    target.section === 'footer_trust_strip' ||
    target.section === 'footer_contact' ||
    target.section === 'footer_links' ||
    target.section === 'footer_social_card' ||
    target.section === 'footer_badges' ||
    target.section === 'footer_copyright';

  const handleUploadImageForSetting = async (
    file: File,
    fieldKey: keyof WorkshopStoreSettings,
    prefix: string
  ) => {
    setUploadingState(`در حال فشرده‌سازی و آپلود تصویر...`);
    setErrorMsg('');
    try {
      const compressed = await compressImageFileToDataUrl(file, 720, 720);
      const up = await uploadMediaViaServerOrFallback(compressed, prefix, true);
      setSettingsDraft((prev) => ({ ...prev, [fieldKey]: up.url }));
      if (up.warning) setErrorMsg(up.warning);
    } catch (err: any) {
      setErrorMsg(err?.message || 'آپلود تصویر ناموفق بود.');
    } finally {
      setUploadingState('');
    }
  };

  const handleUploadProductPrimaryImage = async (file: File) => {
    if (!productDraft) return;
    setUploadingState('در حال فشرده‌سازی و آپلود تصویر اصلی محصول...');
    setErrorMsg('');
    try {
      const up = await uploadProductPhotoViaUnifiedPipeline({
        file,
        productId: productDraft.id,
        productName: productDraft.name,
        kind: 'primary',
      });
      if (!up.ok || !up.url) {
        throw new Error(up.error || 'آپلود تصویر اصلی انجام نشد.');
      }
      setProductDraft((prev) => (prev ? { ...prev, imageUrl: up.url } : prev));
      if (up.warning) setErrorMsg(up.warning);
    } catch (err: any) {
      setErrorMsg(err?.message || 'آپلود تصویر اصلی انجام نشد.');
    } finally {
      setUploadingState('');
    }
  };

  const handleUploadProductGalleryImages = async (files: FileList | null) => {
    if (!files || !productDraft) return;
    setUploadingState('در حال پردازش و آپلود تصاویر گالری (با همان فرمول تصویر اصلی)...');
    setErrorMsg('');
    try {
      const added: { src: string; alt: string; caption?: string }[] = [];
      let lastWarn = '';
      for (const file of Array.from(files)) {
        const up = await uploadProductPhotoViaUnifiedPipeline({
          file,
          productId: productDraft.id,
          productName: productDraft.name,
          kind: 'gallery',
        });
        if (!up.ok || !up.url) {
          throw new Error(up.error || 'آپلود یکی از تصاویر گالری انجام نشد.');
        }
        if (up.warning) lastWarn = up.warning;
        added.push({
          src: up.url,
          alt: productDraft.name,
          caption: '',
        });
      }
      setProductDraft((prev) =>
        prev
          ? {
              ...prev,
              galleryImages: [...(prev.galleryImages || []), ...added],
            }
          : prev
      );
      if (lastWarn) setErrorMsg(lastWarn);
    } catch (err: any) {
      setErrorMsg(err?.message || 'آپلود تصاویر گالری ناموفق بود.');
    } finally {
      setUploadingState('');
    }
  };

  const handleUploadProductVideo = async (file: File) => {
    if (!productDraft) return;
    if (file.size > 30 * 1024 * 1024) {
      setErrorMsg('حجم ویدیو نباید بیشتر از ۳۰ مگابایت باشد. می‌توانید لینک مستقیم MP4 یا آپارات وارد کنید.');
      return;
    }
    setUploadingState('در حال آپلود ویدیو محصول...');
    setErrorMsg('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const up = await uploadMediaViaServerOrFallback(dataUrl, `vid-${productDraft.id}`, file.size <= 2 * 1024 * 1024);
      setProductDraft((prev) =>
        prev
          ? {
              ...prev,
              videoUrl: up.url,
              videoTitle: prev.videoTitle || `ویدیو معرفی ${prev.name}`,
            }
          : prev
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'آپلود ویدیو انجام نشد.');
    } finally {
      setUploadingState('');
    }
  };

  const handleUploadArticleCover = async (file: File) => {
    if (!articleDraft) return;
    setUploadingState('در حال آپلود تصویر مقاله...');
    setErrorMsg('');
    try {
      const compressed = await compressImageFileToDataUrl(file, 960, 640);
      const up = await uploadMediaViaServerOrFallback(compressed, `art-${articleDraft.slug}`, true);
      setArticleDraft((prev) => (prev ? { ...prev, coverImage: up.url } : prev));
    } catch (err: any) {
      setErrorMsg(err?.message || 'آپلود کاور مقاله ناموفق بود.');
    } finally {
      setUploadingState('');
    }
  };

  const handleStartNewProduct = () => {
    const newId = `prod-custom-${Date.now()}`;
    const newSlug = `product-${Date.now().toString(36)}`;
    const blank: StoreProduct = {
      id: newId,
      slug: newSlug,
      name: 'محصول جدید کارگاهی',
      category: 'vermicompost',
      categoryLabel: 'ورمیکمپوست و کود آلی',
      tagline: 'تولید مستقیم کارگاه رُستار — کیفیت تضمین‌شده',
      description: 'توضیحات فنی و کاربردی محصول...',
      highlights: ['۱۰۰٪ طبیعی و عاری از علف هرز', 'تضمین آنالیز آزمایشگاهی'],
      specs: [
        { label: 'بافت', value: 'سرند استاندارد' },
        { label: 'pH', value: '۶.۸ تا ۷.۴' },
      ],
      packagingOptions: [
        {
          id: `${newId}-25kg`,
          title: 'کیسه ۲۵ کیلویی',
          weightOrVolume: '۲۵ کیلوگرم',
          nominalWeightKg: 25,
          priceToman: 250000,
          isPopular: true,
        },
      ],
      deliveryTimeDays: '۱ تا ۳ روز کاری',
      colorScheme: 'emerald',
      rating: 5,
      reviewCount: 1,
      inStock: true,
      stockQuantity: 100,
      stockUnit: 'کیسه',
      isCustomProduct: true,
      showLabCertificate: true,
      coaStandard: 'استاندارد ملی ISIRI 13724',
      coaBatchCode: 'SAF-NEW',
    };
    setIsCreatingProduct(true);
    setProductDraft(blank);
  };

  const handleSaveAndApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      // 1) Save Product changes if editing a product
      if (target.section === 'product_item' && productDraft) {
        if (!productDraft.name.trim()) {
          setErrorMsg('نام محصول نمی‌تواند خالی باشد.');
          setSaving(false);
          return;
        }
        const currentOverrides = loadProductOverrides();
        const nextOverrides = {
          ...currentOverrides,
          [productDraft.id]: {
            ...(currentOverrides[productDraft.id] || {}),
            ...productDraft,
            galleryImages: (productDraft.galleryImages || []).filter((g) => g && g.src && g.src.trim()),
            galleryCustomInitialized: true,
            updatedAtMs: Date.now(),
          },
        };
        const res = await saveProductOverrides(nextOverrides);
        window.dispatchEvent(new CustomEvent(DB_SYNC_EVENT));
        onApplied?.(
          res.ok
            ? `تغییرات «${productDraft.name}» ذخیره و روی فروشگاه اعمال شد ✓`
            : `تغییرات «${productDraft.name}» به‌صورت محلی ذخیره و اعمال شد (همگام‌سازی ابری در صف ماند)`
        );
        onClose();
        return;
      }

      // 2) Save Blog Article override if editing a single article
      let settingsToSave: WorkshopStoreSettings = { ...settingsDraft };
      if (target.section === 'blog_article' && articleDraft) {
        const prevCustom = Array.isArray(settingsToSave.encyclopediaArticles)
          ? settingsToSave.encyclopediaArticles
          : [];
        const updatedArt: EncyclopediaArticleItem = {
          ...articleDraft,
          modifiedDateIso: new Date().toISOString().slice(0, 10),
        };
        const idx = prevCustom.findIndex((a) => a.slug === updatedArt.slug);
        if (idx >= 0) {
          prevCustom[idx] = updatedArt;
        } else {
          prevCustom.unshift(updatedArt);
        }
        settingsToSave.encyclopediaArticles = prevCustom;
      }

      const saveRes = await saveStoreSettings(settingsToSave);
      window.dispatchEvent(new CustomEvent(DB_SYNC_EVENT));
      onApplied?.(
        saveRes.ok
          ? 'تغییرات بلافاصله ذخیره و روی کل فروشگاه مشتریان اعمال شد ✓'
          : 'تغییرات روی فروشگاه اعمال و در حافظه محلی ذخیره شد ✓'
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در ذخیره‌سازی تغییرات');
    } finally {
      setSaving(false);
    }
  };

  // Generic renderer for dynamic custom feature fields (auto-extensibility!)
  const renderAutoField = (field: AdminAutoFieldDef) => {
    const val = field.inCustomMap
      ? settingsDraft.customFeatureSettings?.[field.key] ?? field.defaultValue ?? ''
      : (settingsDraft as any)[field.key] ?? field.defaultValue ?? '';

    const setFieldValue = (nextVal: any) => {
      if (field.inCustomMap) {
        setSettingsDraft((prev) => ({
          ...prev,
          customFeatureSettings: {
            ...(prev.customFeatureSettings || {}),
            [field.key]: nextVal,
          },
        }));
      } else {
        setSettingsDraft((prev) => ({
          ...prev,
          [field.key]: nextVal,
        }));
      }
    };

    if (field.type === 'toggle') {
      return (
        <label
          key={field.key}
          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 cursor-pointer"
        >
          <div>
            <div className="font-bold text-stone-900 dark:text-white">{field.label}</div>
            {field.helpText && <div className="text-[11px] text-stone-500 mt-0.5">{field.helpText}</div>}
          </div>
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => setFieldValue(e.target.checked)}
            className="w-4 h-4 accent-emerald-600"
          />
        </label>
      );
    }

    if (field.type === 'textarea') {
      return (
        <div key={field.key} className="space-y-1">
          <label className="block font-bold text-stone-800 dark:text-stone-200">{field.label}</label>
          <textarea
            rows={3}
            value={String(val || '')}
            placeholder={field.placeholder}
            onChange={(e) => setFieldValue(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white"
          />
          {field.helpText && <p className="text-[10.5px] text-stone-500">{field.helpText}</p>}
        </div>
      );
    }

    if (field.type === 'number') {
      return (
        <div key={field.key} className="space-y-1">
          <label className="block font-bold text-stone-800 dark:text-stone-200">{field.label}</label>
          <input
            type="number"
            dir="ltr"
            value={Number(val || 0)}
            onChange={(e) => setFieldValue(Number(e.target.value) || 0)}
            className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white font-mono"
          />
        </div>
      );
    }

    return (
      <div key={field.key} className="space-y-1">
        <label className="block font-bold text-stone-800 dark:text-stone-200">{field.label}</label>
        <input
          type="text"
          value={String(val || '')}
          placeholder={field.placeholder}
          onChange={(e) => setFieldValue(e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-white"
        />
        {field.helpText && <p className="text-[10.5px] text-stone-500">{field.helpText}</p>}
      </div>
    );
  };

  const activeLegalKey = target.legalPageKey || 'about';
  const activeLegalDraft = {
    ...DEFAULT_LEGAL_CONTENT[activeLegalKey],
    ...(settingsDraft.legalPagesContent?.[activeLegalKey] || {}),
  };
  const updateLegalDraft = (patch: Partial<{ title: string; heading: string; body: string; bullets: string[] }>) => {
    setSettingsDraft((prev) => ({
      ...prev,
      legalPagesContent: {
        ...(prev.legalPagesContent || {}),
        [activeLegalKey]: {
          ...activeLegalDraft,
          ...patch,
        },
      },
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/75 backdrop-blur-xs text-right no-print animate-fade-in"
      dir="rtl"
      onClick={onClose}
    >
      <form
        onSubmit={handleSaveAndApply}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[94dvh] sm:max-h-[90vh] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-l from-emerald-950 via-emerald-900 to-stone-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold text-amber-300">
              ✏️ ویرایش زنده مستقیم مدیر (اعمال آنی روی فروشگاه)
            </div>
            <h3 className="text-sm sm:text-base font-black truncate">
              {target.title || descriptor.title}
            </h3>
            <p className="text-[11px] text-emerald-100/80 truncate">{descriptor.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره ویرایش"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
          {uploadingState && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 font-bold flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{uploadingState}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-bold">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* 1. HEADER & BRANDING */}
          {target.section === 'header_brand' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">نام فروشگاه / نام کارگاه (نمایش در کل برنامه) *</label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.storeName ?? settingsDraft.workshopName}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        storeName: e.target.value,
                        workshopName: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">شعار زیرعنوان هدر</label>
                  <input
                    type="text"
                    value={settingsDraft.appTagline || ''}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, appTagline: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">نام اپلیکیشن PWA (موقع نصب)</label>
                  <input
                    type="text"
                    value={settingsDraft.pwaAppName || ''}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, pwaAppName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">لینک مستقیم لوگوی هدر (یا آپلود از فایل)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={settingsDraft.appLogoDataUrl || ''}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, appLogoDataUrl: e.target.value }))}
                      className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-left font-mono"
                    />
                    <label className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>آپلود لوگو</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadImageForSetting(f, 'appLogoDataUrl', 'logo');
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
              {settingsDraft.appLogoDataUrl && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                  <img
                    src={resolveAssetOrApiUrl(settingsDraft.appLogoDataUrl, 'pwa-192x192.png')}
                    alt="پیش‌نمایش لوگو"
                    onError={(e) => applyImageFallback(e, 'pwa-192x192.png')}
                    className="w-12 h-12 rounded-xl object-cover border border-stone-200"
                  />
                  <span className="text-[11px] text-stone-600 dark:text-stone-300">پیش‌نمایش لوگوی فعلی هدر و فوتر</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                  <span>نمایش تب «محاسبه کود» به مشتریان</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.enableCalculator !== false}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, enableCalculator: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                  <span>نمایش تعداد دقیق موجودی انبار</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.showStockCountToCustomers)}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, showStockCountToCustomers: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>
          )}

          {/* 2. HERO BANNER & QUALITY BADGES */}
          {target.section === 'hero_banner' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">نشان خطی بالای بنر هیرو</label>
                <input
                  type="text"
                  value={settingsDraft.storeHeroBadgeText || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, storeHeroBadgeText: e.target.value }))}
                  placeholder="تولید استاندارد ISIRI · ارسال مستقیم از کارگاه"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">کد استاندارد روی بنر (ISIRI)</label>
                  <input
                    type="text"
                    value={settingsDraft.isiriStandardCode || 'ISIRI 13724'}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, isiriStandardCode: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold self-end gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span>نمایش «تضمین کیفیت کارگاهی + ISIRI 13724» در کل برنامه</span>
                    <FieldHelpTooltip text="با غیرفعال کردن این گزینه، عبارت‌های تضمین کیفیت کارگاهی و استاندارد ISIRI 13724 در کل فروشگاه، فوتر، برگه محصول و فاکتور مخفی می‌شوند." />
                  </span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.showWorkshopQualityAssurance !== false && settingsDraft.isiriBadgeEnabled !== false}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      setSettingsDraft((p) => ({
                        ...p,
                        showWorkshopQualityAssurance: enabled,
                        isiriBadgeEnabled: enabled,
                        isiriStandardCode:
                          enabled && (!p.isiriStandardCode || p.isiriStandardCode === '0')
                            ? 'ISIRI 13724'
                            : p.isiriStandardCode,
                      }));
                    }}
                    className="w-4 h-4 accent-emerald-600 shrink-0"
                  />
                </label>
              </div>
              <div>
                <label className="block font-bold mb-1">تیتر اصلی بنر هیرو</label>
                <input
                  type="text"
                  value={settingsDraft.qualityGuaranteeTitle || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, qualityGuaranteeTitle: e.target.value }))}
                  placeholder="ورمیکمپوست غنی‌شده، کمپوست سنتی و بیوکودها"
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">توضیح زیرتیتر بنر و تضمین کیفیت</label>
                <textarea
                  rows={3}
                  value={settingsDraft.qualityGuaranteeSubtitle || ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, qualityGuaranteeSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">پیام حداقل سفارش و ارسال (ذخیره‌شده)</label>
                <input
                  type="text"
                  value={settingsDraft.minOrderNotice || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, minOrderNotice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          )}

          {/* 3. CATALOG CONTROLS */}
          {target.section === 'catalog_controls' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                  <span>نمایش تعداد دقیق موجودی به مشتریان</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.showStockCountToCustomers)}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, showStockCountToCustomers: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                  <span>فعال بودن تب ماشین‌حساب کود</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.enableCalculator !== false}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, enableCalculator: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="font-black text-emerald-950 dark:text-emerald-200">
                  ساخت محصول جدید یا ویرایش سریع کالاها
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                  می‌توانید همین الان روی آیکون «✏️ ویرایش» هر کارت محصول کلیک کنید یا یک محصول جدید اضافه نمایید.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    target.section = 'product_item';
                    handleStartNewProduct();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>افزودن محصول جدید به فروشگاه</span>
                </button>
              </div>
            </div>
          )}

          {/* 4. FULL PRODUCT EDITOR (WITH PHOTOS, GALLERY & VIDEO UPLOAD + PACKAGES + SPECS + COA) */}
          {target.section === 'product_item' && productDraft && (
            <div className="space-y-4">
              {isCreatingProduct && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 text-emerald-800 dark:text-emerald-200 font-bold">
                  در حال ایجاد محصول جدید در فروشگاه...
                </div>
              )}

              {/* Basic info */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                <div className="font-black text-stone-900 dark:text-white">۱. اطلاعات اصلی و موجودی</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-bold">نام محصول *</label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!productDraft?.name.trim()) return;
                          const inferred = inferProductDefaultsFromName(productDraft.name, productDraft.id);
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  category: inferred.category,
                                  categoryLabel: inferred.categoryLabel,
                                  tagline: inferred.tagline,
                                  description: inferred.description,
                                  baseUnitLabel: inferred.baseUnitLabel,
                                  baseUnitPriceToman: inferred.baseUnitPriceToman,
                                  stockUnit: inferred.stockUnit,
                                  highlights: inferred.highlights,
                                  specs: inferred.specs,
                                  packagingOptions: inferred.packagingOptions,
                                  coaStandard: inferred.coaStandard,
                                }
                              : p
                          );
                        }}
                        className="px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 text-[10px] font-bold cursor-pointer"
                      >
                        ✨ تکمیل هوشمند مشخصات
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={productDraft.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProductDraft((p) => {
                          if (!p) return p;
                          if (
                            isCreatingProduct &&
                            (!p.description || p.description === 'توضیحات فنی و کاربردی محصول...') &&
                            val.trim().length >= 3
                          ) {
                            const inferred = inferProductDefaultsFromName(val, p.id);
                            return {
                              ...p,
                              name: val,
                              category: inferred.category,
                              categoryLabel: inferred.categoryLabel,
                              tagline: inferred.tagline,
                              baseUnitLabel: inferred.baseUnitLabel,
                              stockUnit: inferred.stockUnit,
                              coaStandard: inferred.coaStandard,
                            };
                          }
                          return { ...p, name: val };
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">دسته‌بندی (برچسب فارسی)</label>
                    <input
                      type="text"
                      value={productDraft.categoryLabel}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, categoryLabel: e.target.value } : p))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">نشان کوتاه روی کارت (مثلاً: پرفروش)</label>
                    <input
                      type="text"
                      value={productDraft.badge || ''}
                      onChange={(e) => setProductDraft((p) => (p ? { ...p, badge: e.target.value } : p))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">زمان ارسال</label>
                    <input
                      type="text"
                      value={productDraft.deliveryTimeDays || ''}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, deliveryTimeDays: e.target.value } : p))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold mb-1">شعار کوتاه محصول</label>
                  <input
                    type="text"
                    value={productDraft.tagline}
                    onChange={(e) => setProductDraft((p) => (p ? { ...p, tagline: e.target.value } : p))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">توضیحات کامل محصول</label>
                  <textarea
                    rows={3}
                    value={productDraft.description}
                    onChange={(e) => setProductDraft((p) => (p ? { ...p, description: e.target.value } : p))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block font-bold mb-1">موجودی انبار</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={productDraft.stockQuantity}
                      onChange={(e) =>
                        setProductDraft((p) =>
                          p ? { ...p, stockQuantity: Math.max(0, Number(e.target.value) || 0) } : p
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">واحد موجودی</label>
                    <input
                      type="text"
                      value={productDraft.stockUnit}
                      onChange={(e) => setProductDraft((p) => (p ? { ...p, stockUnit: e.target.value } : p))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold self-end">
                    <input
                      type="checkbox"
                      checked={productDraft.inStock}
                      onChange={(e) => setProductDraft((p) => (p ? { ...p, inStock: e.target.checked } : p))}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>موجود در انبار</span>
                  </label>
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold self-end">
                    <input
                      type="checkbox"
                      checked={Boolean(productDraft.isDisabled)}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, isDisabled: e.target.checked } : p))
                      }
                      className="w-4 h-4 accent-rose-600"
                    />
                    <span>مخفی در فروشگاه</span>
                  </label>
                </div>
              </div>

              {/* Media Upload: Primary Photo + Multi-Image Gallery + Video Upload */}
              <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800 space-y-3">
                <div className="font-black text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-sky-600" />
                  <span>۲. آپلود عکس اصلی، گالری تصاویر و فیلم معرفی محصول</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <img
                    src={
                      productDraft.imageUrl
                        ? resolveAssetOrApiUrl(productDraft.imageUrl, 'img/products/vermicompost-grade-a.webp')
                        : getProductImageSrc(productDraft)
                    }
                    alt={productDraft.name}
                    onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(productDraft))}
                    className="w-full h-32 object-cover rounded-xl border border-stone-200 dark:border-stone-700 bg-white"
                  />
                  <div className="sm:col-span-2 space-y-2">
                    <label className="block font-bold">آپلود یا لینک تصویر اصلی محصول</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>انتخاب و آپلود عکس اصلی</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadProductPrimaryImage(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {productDraft.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setProductDraft((p) => (p ? { ...p, imageUrl: '' } : p))}
                          className="px-2.5 py-2 rounded-xl bg-rose-100 text-rose-700 font-bold cursor-pointer"
                        >
                          بازگردانی تصویر پیش‌فرض
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={productDraft.imageUrl || ''}
                      onChange={(e) => setProductDraft((p) => (p ? { ...p, imageUrl: e.target.value } : p))}
                      placeholder="آدرس تصویر یا /api/social/media/..."
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left text-[11px]"
                    />
                  </div>
                </div>

                {/* Gallery images */}
                {(() => {
                  const previewAllPhotos = resolveStorefrontGalleryItems(
                    { ...productDraft, galleryCustomInitialized: true },
                    getProductImageSrc({
                      id: productDraft.id,
                      slug: productDraft.slug,
                      category: productDraft.category,
                      imageUrl: '',
                    }),
                    getProductImageAlt(productDraft)
                  );
                  return (
                <div className="pt-2 border-t border-sky-200/70 dark:border-sky-800/60 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold inline-flex items-center gap-1.5 flex-wrap">
                      <span>
                        گالری تصاویر اضافی ({toFa((productDraft.galleryImages || []).length)} عکس گالری + ۱ عکس اصلی ={' '}
                        {toFa(previewAllPhotos.length)} عکس فروشگاه)
                      </span>
                      <FieldHelpTooltip
                        title="مدیریت کامل تصاویر محصول"
                        text="تمامی عکس‌های نمایش‌داده‌شده در فروشگاه در اینجا لیست شده‌اند. آپلود عکس‌های گالری دقیقاً از همان فرمول برش و آرشیو یکتای تلگرام عکس اصلی پیروی می‌کند."
                      />
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer inline-flex items-center gap-1.5">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>+ آپلود چند عکس به گالری</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadProductGalleryImages(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  galleryImages: [
                                    ...(p.galleryImages || []),
                                    { src: '', alt: p.name, caption: '' },
                                  ],
                                }
                              : p
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 font-bold cursor-pointer"
                      >
                        + افزودن با لینک
                      </button>
                    </div>
                  </div>
                  {previewAllPhotos.length > 0 && (
                    <div className="p-2 rounded-xl bg-white/85 dark:bg-stone-900/75 border border-sky-200 dark:border-sky-800/60">
                      <div className="text-[10px] font-bold text-sky-900 dark:text-sky-300 mb-1.5">
                        پیش‌نمایش یکپارچه عکس‌های فروشگاه ({toFa(previewAllPhotos.length)} عکس):
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {previewAllPhotos.map((cp, cpIdx) => (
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
                              onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(productDraft))}
                              className="w-full h-full object-cover"
                            />
                            <span
                              className={`absolute bottom-0 right-0 px-1 text-[8px] font-bold text-white ${
                                cpIdx === 0 ? 'bg-emerald-700/90' : 'bg-stone-900/75'
                              }`}
                            >
                              {cpIdx === 0 ? 'اصلی' : toFa(cpIdx + 1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(productDraft.galleryImages || []).map((g, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex flex-wrap sm:flex-nowrap items-center gap-2"
                    >
                      {g.src && (
                        <img
                          src={resolveAssetOrApiUrl(g.src, 'img/products/vermicompost-grade-a.webp')}
                          alt={g.alt || productDraft.name}
                          onError={(e) => applyImageFallback(e, resolveFallbackProductImagePath(productDraft))}
                          className="w-14 h-12 rounded-lg object-cover border border-stone-200 shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-[160px] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          value={g.src}
                          onChange={(e) =>
                            setProductDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    galleryImages: (p.galleryImages || []).map((item, i) =>
                                      i === idx ? { ...item, src: e.target.value } : item
                                    ),
                                  }
                                : p
                            )
                          }
                          placeholder="آدرس تصویر..."
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-[10.5px] text-left"
                        />
                        <input
                          type="text"
                          value={g.caption || ''}
                          onChange={(e) =>
                            setProductDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    galleryImages: (p.galleryImages || []).map((item, i) =>
                                      i === idx ? { ...item, caption: e.target.value } : item
                                    ),
                                  }
                                : p
                            )
                          }
                          placeholder="توضیح زیر عکس (اختیاری)..."
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setProductDraft((p) => {
                              if (!p || idx === 0) return p;
                              const arr = [...(p.galleryImages || [])];
                              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              return { ...p, galleryImages: arr };
                            })
                          }
                          className="px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer text-[11px] font-bold"
                          title="انتقال به جلو"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          disabled={idx >= (productDraft.galleryImages || []).length - 1}
                          onClick={() =>
                            setProductDraft((p) => {
                              if (!p) return p;
                              const arr = [...(p.galleryImages || [])];
                              if (idx >= arr.length - 1) return p;
                              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                              return { ...p, galleryImages: arr };
                            })
                          }
                          className="px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer text-[11px] font-bold"
                          title="انتقال به عقب"
                        >
                          ▼
                        </button>
                        {g.src && (
                          <button
                            type="button"
                            onClick={() =>
                              setProductDraft((p) => {
                                if (!p) return p;
                                const oldActivePrimary =
                                  (p.imageUrl || '').trim() ||
                                  getProductImageSrc({
                                    id: p.id,
                                    slug: p.slug,
                                    category: p.category,
                                    imageUrl: '',
                                  });
                                const arr = [...(p.galleryImages || [])];
                                const chosenSrc = g.src;
                                if (oldActivePrimary && oldActivePrimary !== chosenSrc) {
                                  arr[idx] = { ...arr[idx], src: oldActivePrimary };
                                } else {
                                  arr.splice(idx, 1);
                                }
                                return { ...p, imageUrl: chosenSrc, galleryImages: arr };
                              })
                            }
                            className="px-2 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 cursor-pointer text-[10.5px] font-bold"
                            title="تنظیم به‌عنوان عکس اصلی محصول"
                          >
                            ★ اصلی
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setProductDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    galleryImages: (p.galleryImages || []).filter((_, i) => i !== idx),
                                  }
                                : p
                            )
                          }
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                          title="حذف تصویر"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                  );
                })()}

                {/* Video upload + preview */}
                <div className="pt-2 border-t border-sky-200/70 dark:border-sky-800/60 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5">
                      <Film className="w-4 h-4 text-rose-600" />
                      <span>فیلم معرفی محصول (MP4 / WebM یا لینک ویدیو)</span>
                    </span>
                    <label className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>آپلود فیلم از سیستم</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadProductVideo(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={productDraft.videoTitle || ''}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, videoTitle: e.target.value } : p))
                      }
                      placeholder="عنوان ویدیو (مثلاً: نمایش سرند ورمیکمپوست)"
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        dir="ltr"
                        value={productDraft.videoUrl || ''}
                        onChange={(e) =>
                          setProductDraft((p) => (p ? { ...p, videoUrl: e.target.value } : p))
                        }
                        placeholder="لینک MP4 یا /api/social/media/..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left text-[11px]"
                      />
                      {productDraft.videoUrl && (
                        <button
                          type="button"
                          onClick={() => setProductDraft((p) => (p ? { ...p, videoUrl: '' } : p))}
                          className="p-2 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                          title="حذف فیلم"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  {productDraft.videoUrl && (
                    <video
                      controls
                      src={resolveAssetOrApiUrl(productDraft.videoUrl, '')}
                      className="w-full max-h-48 rounded-xl border border-stone-200 dark:border-stone-700 bg-black"
                    />
                  )}
                </div>
              </div>

              {/* Packaging & Pricing */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-stone-900 dark:text-white">۳. قیمت پایه و بسته‌بندی‌ها</span>
                  <button
                    type="button"
                    onClick={() => {
                      const newPkg: PackageOption = {
                        id: `${productDraft.id}-pkg-${Date.now()}`,
                        title: 'بسته جدید',
                        weightOrVolume: '۱۰ کیلوگرم',
                        nominalWeightKg: 10,
                        priceToman: 120000,
                      };
                      setProductDraft((p) =>
                        p ? { ...p, packagingOptions: [...(p.packagingOptions || []), newPkg] } : p
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    + افزودن بسته‌بندی
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">نرخ پایه هر واحد (تومان)</label>
                    <input
                      type="number"
                      dir="ltr"
                      value={productDraft.baseUnitPriceToman || 0}
                      onChange={(e) =>
                        setProductDraft((p) =>
                          p ? { ...p, baseUnitPriceToman: Math.max(0, Number(e.target.value) || 0) } : p
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">برچسب واحد (کیلوگرم / لیتر / عدد)</label>
                    <input
                      type="text"
                      value={productDraft.baseUnitLabel || 'کیلوگرم'}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, baseUnitLabel: e.target.value } : p))
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  {(productDraft.packagingOptions || []).map((pkg, pIdx) => (
                    <div
                      key={pkg.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 grid grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={pkg.title}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  packagingOptions: p.packagingOptions.map((item, i) =>
                                    i === pIdx ? { ...item, title: e.target.value } : item
                                  ),
                                }
                              : p
                          )
                        }
                        placeholder="عنوان بسته"
                        className="col-span-12 sm:col-span-3 px-2 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                      <input
                        type="text"
                        value={pkg.weightOrVolume}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  packagingOptions: p.packagingOptions.map((item, i) =>
                                    i === pIdx ? { ...item, weightOrVolume: e.target.value } : item
                                  ),
                                }
                              : p
                          )
                        }
                        placeholder="وزن/حجم"
                        className="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                      <input
                        type="number"
                        dir="ltr"
                        value={pkg.nominalWeightKg}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  packagingOptions: p.packagingOptions.map((item, i) =>
                                    i === pIdx
                                      ? { ...item, nominalWeightKg: Math.max(0.1, Number(e.target.value) || 1) }
                                      : item
                                  ),
                                }
                              : p
                          )
                        }
                        title="وزن اسمی (کیلوگرم)"
                        className="col-span-3 sm:col-span-2 px-2 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-center"
                      />
                      <input
                        type="number"
                        dir="ltr"
                        value={pkg.priceToman}
                        onChange={(e) =>
                          setProductDraft((p) =>
                            p
                              ? {
                                  ...p,
                                  packagingOptions: p.packagingOptions.map((item, i) =>
                                    i === pIdx
                                      ? { ...item, priceToman: Math.max(0, Number(e.target.value) || 0) }
                                      : item
                                  ),
                                }
                              : p
                          )
                        }
                        title="قیمت (تومان)"
                        className="col-span-5 sm:col-span-3 px-2 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700 font-mono font-bold text-center"
                      />
                      <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1.5">
                        <label className="text-[10px] flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(pkg.isOutOfStock)}
                            onChange={(e) =>
                              setProductDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      packagingOptions: p.packagingOptions.map((item, i) =>
                                        i === pIdx ? { ...item, isOutOfStock: e.target.checked } : item
                                      ),
                                    }
                                  : p
                              )
                            }
                          />
                          <span>ناموجود</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setProductDraft((p) =>
                              p
                                ? {
                                    ...p,
                                    packagingOptions: p.packagingOptions.filter((_, i) => i !== pIdx),
                                  }
                                : p
                            )
                          }
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                          title="حذف بسته"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Highlights, Specs, COA & Voice */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                <div className="font-black text-stone-900 dark:text-white">۴. نکات برجسته، آنالیز و معرفی صوتی</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">ویژگی‌های کلیدی (هر خط یک مورد)</label>
                    <textarea
                      rows={4}
                      value={(productDraft.highlights || []).join('\n')}
                      onChange={(e) =>
                        setProductDraft((p) =>
                          p ? { ...p, highlights: e.target.value.split('\n') } : p
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">مشخصات فنی و آنالیز (فرمت: عنوان: مقدار در هر خط)</label>
                    <textarea
                      rows={4}
                      value={(productDraft.specs || []).map((s) => `${s.label}: ${s.value}`).join('\n')}
                      onChange={(e) =>
                        setProductDraft((p) => {
                          if (!p) return p;
                          const parsed = e.target.value
                            .split('\n')
                            .map((line) => {
                              const idx = line.indexOf(':');
                              if (idx < 0) return { label: line.trim(), value: '-' };
                              return {
                                label: line.slice(0, idx).trim(),
                                value: line.slice(idx + 1).trim(),
                              };
                            })
                            .filter((x) => x.label);
                          return { ...p, specs: parsed };
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={productDraft.showLabCertificate !== false}
                      onChange={(e) =>
                        setProductDraft((p) => (p ? { ...p, showLabCertificate: e.target.checked } : p))
                      }
                    />
                    <span>نمایش برگه آنالیز COA</span>
                  </label>
                  <input
                    type="text"
                    value={productDraft.coaStandard || ''}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, coaStandard: e.target.value } : p))
                    }
                    placeholder="نام استاندارد (ISIRI 13724)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                  />
                  <input
                    type="text"
                    value={productDraft.coaBatchCode || ''}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, coaBatchCode: e.target.value } : p))
                    }
                    placeholder="کد بچ آزمایشگاه"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">متن معرفی صوتی اختصاصی محصول</label>
                  <textarea
                    rows={2}
                    value={productDraft.voiceIntroText || ''}
                    onChange={(e) =>
                      setProductDraft((p) => (p ? { ...p, voiceIntroText: e.target.value } : p))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. COMPREHENSIVE FOOTER EDITOR (ALL FOOTER SECTIONS & TEXTS) */}
          {isFooterSection && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-stone-800 pb-2">
                {(
                  [
                    { id: 'all', label: 'همه بخش‌های فوتر' },
                    { id: 'trust', label: '۵ باکس مزیت اعتماد' },
                    { id: 'contact', label: 'تماس و آدرس' },
                    { id: 'links', label: 'خدمات و شرایط تسویه' },
                    { id: 'social', label: 'کارت ویزیت و شبکه‌ها' },
                    { id: 'badges', label: 'نشان اعتبار و خبرنامه' },
                    { id: 'copyright', label: 'معرفی و کپی‌رایت' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFooterTab(t.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer ${
                      footerTab === t.id
                        ? 'bg-emerald-700 text-white'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {(footerTab === 'all' || footerTab === 'trust') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-2.5">
                  <div className="font-black text-stone-900 dark:text-white">
                    باکس‌های مزیت اعتماد نوار میانی فوتر
                  </div>
                  {(settingsDraft.footerTrustStripItems || DEFAULT_FOOTER_TRUST_STRIP).map((box, idx) => (
                    <div
                      key={box.id || idx}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    >
                      <input
                        type="text"
                        value={box.title}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({
                            ...p,
                            footerTrustStripItems: (p.footerTrustStripItems || DEFAULT_FOOTER_TRUST_STRIP).map(
                              (item, i) => (i === idx ? { ...item, title: e.target.value } : item)
                            ),
                          }))
                        }
                        placeholder="عنوان باکس"
                        className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-bold"
                      />
                      <input
                        type="text"
                        value={box.subtitle}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({
                            ...p,
                            footerTrustStripItems: (p.footerTrustStripItems || DEFAULT_FOOTER_TRUST_STRIP).map(
                              (item, i) => (i === idx ? { ...item, subtitle: e.target.value } : item)
                            ),
                          }))
                        }
                        placeholder="توضیح زیرعنوان"
                        className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                  ))}
                </div>
              )}

              {(footerTab === 'all' || footerTab === 'contact') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="font-black text-stone-900 dark:text-white">
                    ستون ارتباط مستقیم و نشانی کارگاه
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1">تیتر ستون اول فوتر</label>
                      <input
                        type="text"
                        value={settingsDraft.footerContactHeading || 'ارتباط مستقیم و نشانی کارگاه'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerContactHeading: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">ساعات کاری و پاسخگویی</label>
                      <input
                        type="text"
                        value={settingsDraft.workingHours || ''}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, workingHours: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">نام مشاور فروش</label>
                      <input
                        type="text"
                        value={settingsDraft.salesAdvisorName || ''}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, salesAdvisorName: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">شماره تلفن پشتیبانی و فروش</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.supportPhone}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, supportPhone: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">نام کارشناس تغذیه / مدیر فنی</label>
                      <input
                        type="text"
                        value={settingsDraft.agronomistName}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, agronomistName: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">شماره تماس کارشناس</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.agronomistPhone}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, agronomistPhone: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">نشانی کامل کارگاه در فوتر و تماس</label>
                    <input
                      type="text"
                      value={settingsDraft.workshopAddress || settingsDraft.managerAddress || ''}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          workshopAddress: e.target.value,
                          managerAddress: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div className="pt-2 border-t border-stone-200 dark:border-stone-700 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-emerald-900 dark:text-emerald-300">
                        تیم مشاوران کارگاه ({(settingsDraft.workshopConsultants || []).length.toLocaleString('fa-IR')})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddConsultant((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showAddConsultant ? 'انصراف' : 'افزودن مشاور جدید'}</span>
                      </button>
                    </div>
                    {showAddConsultant && (
                      <div className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newConsultantDraft.name}
                          onChange={(e) => setNewConsultantDraft((p) => ({ ...p, name: e.target.value }))}
                          placeholder="نام مشاور *"
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                        />
                        <input
                          type="text"
                          value={newConsultantDraft.roleTitle}
                          onChange={(e) => setNewConsultantDraft((p) => ({ ...p, roleTitle: e.target.value }))}
                          placeholder="سمت / عنوان مشاور"
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={newConsultantDraft.phone}
                          onChange={(e) => setNewConsultantDraft((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="شماره تماس مستقیم *"
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                        />
                        <input
                          type="text"
                          value={newConsultantDraft.specialty}
                          onChange={(e) => setNewConsultantDraft((p) => ({ ...p, specialty: e.target.value }))}
                          placeholder="تخصص (اختیاری)"
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                        />
                        <div className="sm:col-span-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              const cleanName = newConsultantDraft.name.trim();
                              const cleanPhone = newConsultantDraft.phone.trim();
                              if (!cleanName || !cleanPhone) return;
                              const created: WorkshopConsultantItem = {
                                id: `cons-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                name: cleanName,
                                roleTitle: newConsultantDraft.roleTitle.trim() || 'مشاور تخصصی کارگاه',
                                specialty: newConsultantDraft.specialty.trim(),
                                phone: cleanPhone,
                                workingHours: newConsultantDraft.workingHours.trim(),
                                isActive: true,
                              };
                              setSettingsDraft((p) => ({
                                ...p,
                                workshopConsultants: [...(p.workshopConsultants || []), created],
                              }));
                              setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });
                              setShowAddConsultant(false);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer"
                          >
                            ثبت مشاور جدید
                          </button>
                        </div>
                      </div>
                    )}
                    {(settingsDraft.workshopConsultants || []).map((cons) => (
                      <div key={cons.id} className="p-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-stone-800 dark:text-stone-100">{cons.name} — {cons.roleTitle}</div>
                          <div className="text-[10.5px] font-mono text-stone-500" dir="ltr">{cons.phone}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSettingsDraft((p) => ({
                              ...p,
                              workshopConsultants: (p.workshopConsultants || []).filter((item) => item.id !== cons.id),
                            }))
                          }
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          title="حذف مشاور"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="block font-bold mb-1">ایمیل ارتباطی (اختیاری)</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={settingsDraft.managerEmail || ''}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, managerEmail: e.target.value }))}
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-left font-mono"
                    />
                  </div>
                </div>
              )}

              {(footerTab === 'all' || footerTab === 'links') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="font-black text-stone-900 dark:text-white">
                    ستون خدمات مشتریان، امکانات و شرایط تسویه
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-bold mb-1">تیتر خدمات مشتریان</label>
                      <input
                        type="text"
                        value={settingsDraft.footerServicesHeading || 'خدمات مشتریان و خرید'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerServicesHeading: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">تیتر امکانات هوشمند</label>
                      <input
                        type="text"
                        value={settingsDraft.footerToolsHeading || 'امکانات هوشمند فروشگاه'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerToolsHeading: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">تیتر اعتماد و قوانین</label>
                      <input
                        type="text"
                        value={settingsDraft.footerLegalHeading || 'اعتماد، راهنمای خرید و قوانین'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerLegalHeading: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">متن باکس شرایط ارسال و تسویه</label>
                    <textarea
                      rows={2}
                      value={settingsDraft.paymentTermsNotice || ''}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, paymentTermsNotice: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>
              )}

              {(footerTab === 'all' || footerTab === 'social') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="font-black text-stone-900 dark:text-white">
                    کارت ویزیت شبکه‌های اجتماعی فوتر
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1">تیتر ستون شبکه‌ها</label>
                      <input
                        type="text"
                        value={settingsDraft.footerSocialHeading || 'شبکه‌های اجتماعی و ارتباط آنلاین'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerSocialHeading: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">زیرعنوان کارت ویزیت</label>
                      <input
                        type="text"
                        value={
                          settingsDraft.footerSocialCardSubtitle ||
                          'بیش از ۱۵ سال تجربه · ورمی‌کمپوست و کود آلی · ارسال سراسری'
                        }
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerSocialCardSubtitle: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">نام کاربری ربات تلگرام</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.telegramBotUsername || 'rostarbot'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, telegramBotUsername: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">آیدی پیج اینستاگرام</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.instagramUsername || 'rostar.store'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, instagramUsername: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">لینک مستقیم پیج اینستاگرام</label>
                      <input
                        type="url"
                        dir="ltr"
                        value={settingsDraft.instagramUrl || 'https://www.instagram.com/rostar.store/'}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, instagramUrl: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 font-bold mb-1">
                        <span>لینک دانلود اپلیکیشن اندروید</span>
                        <FieldHelpTooltip text="نشانی صفحه یا فایل مستقیم دانلود اپلیکیشن اندروید که در کارت ویزیت شبکه‌های اجتماعی فوتر نمایش داده می‌شود. اگر خالی بگذارید دکمه مخفی می‌شود." />
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        placeholder="https://958qdeqf.qwenwork.page/"
                        value={
                          settingsDraft.androidAppDownloadUrl !== undefined
                            ? settingsDraft.androidAppDownloadUrl
                            : 'https://958qdeqf.qwenwork.page/'
                        }
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, androidAppDownloadUrl: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 font-bold mb-1">
                        <span>متن دکمه دانلود اپ اندروید</span>
                        <FieldHelpTooltip text="عنوان نمایشی دکمه دانلود اپلیکیشن اندروید روی کارت ویزیت شبکه‌های اجتماعی." />
                      </label>
                      <input
                        type="text"
                        placeholder="دانلود اپلیکیشن اندروید"
                        value={settingsDraft.androidAppButtonLabel ?? 'دانلود اپلیکیشن اندروید'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, androidAppButtonLabel: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">متن پایین کارت ویزیت شبکه‌های اجتماعی</label>
                      <input
                        type="text"
                        value={settingsDraft.footerCopyrightText || '© رُستار — تضمین کیفیت 2011-2026'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerCopyrightText: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(footerTab === 'all' || footerTab === 'badges') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="font-black text-stone-900 dark:text-white">
                    ستون نشان اعتبار، اینماد و خبرنامه
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1">تیتر ستون نشان و اپ</label>
                      <input
                        type="text"
                        value={settingsDraft.footerBadgeHeading || 'نشان اعتبار و نصب اپلیکیشن'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerBadgeHeading: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">عنوان زیر تصویر نشان اعتبار</label>
                      <input
                        type="text"
                        value={settingsDraft.trustBadgeTitle || 'نشان اعتبار و اصالت فروشگاه'}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, trustBadgeTitle: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 font-bold mb-1">
                        <span>شناسه اینماد (Enamad ID)</span>
                        <FieldHelpTooltip
                          title="شناسه اینماد"
                          text="شناسه عددی تاییدشده از پنل enamad.ir (اختیاری). در صورت خالی بودن لینک، نشان بدون لینک و فقط با کد نمایشی کار می‌کند."
                        />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.enamadId || ''}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, enamadId: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="flex items-center justify-between gap-1 font-bold mb-1">
                        <span>لینک تایید نماد (امکان خالی بودن)</span>
                        {settingsDraft.enamadLinkUrl && (
                          <button
                            type="button"
                            onClick={() => setSettingsDraft((p) => ({ ...p, enamadLinkUrl: '' }))}
                            className="text-[10px] text-rose-600 hover:underline font-bold"
                          >
                            خالی کردن لینک
                          </button>
                        )}
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        value={settingsDraft.enamadLinkUrl ?? ''}
                        onChange={(e) => setSettingsDraft((p) => ({ ...p, enamadLinkUrl: e.target.value }))}
                        placeholder="خالی = بدون لینک کلیک‌پذیر"
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1 font-bold mb-1">
                        <span>کد نمایشی زیر نماد اعتماد</span>
                        <FieldHelpTooltip text="کد سفارشی که در صورت فعال بودن گزینه نمایش کد زیر نماد اعتماد چاپ می‌شود." />
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={settingsDraft.enamadDisplayCode ?? ''}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, enamadDisplayCode: e.target.value }))
                        }
                        placeholder={settingsDraft.enamadId || 'مثال: ISIRI / کد اینماد'}
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row sm:col-span-2 gap-2">
                      <label className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.enamadShowCode !== false}
                          onChange={(e) =>
                            setSettingsDraft((p) => ({ ...p, enamadShowCode: e.target.checked }))
                          }
                          className="accent-emerald-600"
                        />
                        <span>نمایش کد تایید زیر نشان اعتماد</span>
                      </label>
                      <label className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            settingsDraft.showWorkshopQualityAssurance !== false &&
                            settingsDraft.isiriBadgeEnabled !== false
                          }
                          onChange={(e) => {
                            const enabled = e.target.checked;
                            setSettingsDraft((p) => ({
                              ...p,
                              showWorkshopQualityAssurance: enabled,
                              isiriBadgeEnabled: enabled,
                            }));
                          }}
                          className="accent-emerald-600"
                        />
                        <span>نمایش «تضمین کیفیت کارگاهی + ISIRI 13724» در کل برنامه</span>
                        <FieldHelpTooltip text="غیرفعال‌کردن این گزینه باعث حذف کامل عبارت‌ها و باکس‌های تضمین کیفیت کارگاهی و ISIRI 13724 در کل برنامه و فوتر می‌شود." />
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="flex items-center gap-1 font-bold mb-1">
                        <span>کد رسمی اینماد (اختیاری — استخراج امن تصویر و کد)</span>
                        <FieldHelpTooltip text="کد دریافتی از سایت اینماد را اینجا قرار دهید؛ تصویر و لینک امن آن استخراج و بدون ریسک امنیتی رندر می‌شود." />
                      </label>
                      <textarea
                        rows={2}
                        dir="ltr"
                        value={settingsDraft.enamadEmbedHtml ?? ''}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, enamadEmbedHtml: e.target.value }))
                        }
                        placeholder='<a target="_blank" href="https://trustseal.enamad.ir/..."><img ...></a>'
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left text-[10.5px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">تیتر کادر خبرنامه</label>
                      <input
                        type="text"
                        value={
                          settingsDraft.footerNewsletterTitle ||
                          'عضویت در خبرنامه کشاورزی و تخفیف‌های دوره‌ای'
                        }
                        onChange={(e) =>
                          setSettingsDraft((p) => ({ ...p, footerNewsletterTitle: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(footerTab === 'all' || footerTab === 'copyright') && (
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                  <div className="font-black text-stone-900 dark:text-white">
                    متن معرفی پایانی و کپی‌رایت فوتر
                  </div>
                  <div>
                    <label className="block font-bold mb-1">متن معرفی پایانی کارگاه در انتهای فوتر</label>
                    <textarea
                      rows={3}
                      value={
                        settingsDraft.footerAboutText ??
                        settingsDraft.managerBioNote ??
                        settingsDraft.invoiceFooterNote ??
                        'مرجع تخصصی تولید و عرضه مستقیم انواع ورمیکمپوست خالص، زئولیت معدنی، کود مایع ورمی‌تی و بستر کشت استاندارد با پشتیبانی فنی کارشناسان رُستار و ارسال تضمینی به سراسر ایران.'
                      }
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, footerAboutText: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">متن خط کپی‌رایت انتهای فوتر</label>
                    <input
                      type="text"
                      value={
                        settingsDraft.footerBottomCopyrightText ||
                        `تمامی حقوق مادی و معنوی این فروشگاه متعلق به ${settingsDraft.storeName || settingsDraft.workshopName} است.`
                      }
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, footerBottomCopyrightText: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. CALCULATOR SECTION */}
          {target.section === 'calculator_section' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                <span>فعال بودن تب محاسبه‌گر تخصصی کود در فروشگاه</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.enableCalculator !== false}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, enableCalculator: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
              <div>
                <label className="block font-bold mb-1">تیتر هدر محاسبه‌گر</label>
                <input
                  type="text"
                  value={
                    settingsDraft.calculatorSectionTitle ||
                    'محاسبه‌گر تخصصی فرمول دوز و طریقه مصرف (متصل به انبار)'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, calculatorSectionTitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">زیرعنوان و راهنمای محاسبه‌گر</label>
                <textarea
                  rows={2}
                  value={
                    settingsDraft.calculatorSectionSubtitle ||
                    'پیشنهاد علمی رُستار هماهنگ با موجودی لحظه‌ای فروشگاه'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, calculatorSectionSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          )}

          {/* 7. GOLDEN TIPS SECTION */}
          {target.section === 'tips_section' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">تیتر بنر نکات طلایی</label>
                <input
                  type="text"
                  value={
                    settingsDraft.tipsSectionTitle ||
                    'مشاور هوشمند تخصصی و نکات طلایی باغبانی، سمپاشی و تغذیه زیستی'
                  }
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, tipsSectionTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">توضیح زیرتیتر نکات طلایی</label>
                <textarea
                  rows={2}
                  value={
                    settingsDraft.tipsSectionSubtitle ||
                    'دسترسی سریع به پرسش‌وپاسخ تخصصی، بانک سوالات پرتکرار، تقویم چهارفصل تغذیه و ۱۵۰ تکنیک اثبات‌شده برای افزایش باردهی و اصلاح خاک.'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, tipsSectionSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">نام کارشناس تغذیه</label>
                  <input
                    type="text"
                    value={settingsDraft.agronomistName}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, agronomistName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">تلفن مشاوره فنی</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.agronomistPhone}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, agronomistPhone: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 8. WEATHER & ORIGIN COORDS SECTION */}
          {target.section === 'weather_section' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">تیتر بخش هواشناسی کشاورزی</label>
                <input
                  type="text"
                  value={
                    settingsDraft.weatherSectionTitle ||
                    'سامانه مستقل هواشناسی کشاورزی و گزارش صوتی به روز'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, weatherSectionTitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">توضیح زیرتیتر هواشناسی</label>
                <textarea
                  rows={2}
                  value={
                    settingsDraft.weatherSectionSubtitle ||
                    'وضعیت لحظه‌ای آب‌وهوا، دما و رطوبت خاک، سرعت باد و توصیه‌های دقیق باغبانی مطابق شهر انتخابی شما و ساعت دقیق دستگاه.'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, weatherSectionSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">استان مبدأ کارگاه</label>
                  <select
                    value={settingsDraft.managerProvince || 'خراسان رضوی'}
                    onChange={(e) => {
                      const prov = e.target.value;
                      const pObj = IRAN_PROVINCES.find((p) => p.name === prov);
                      const firstCity = pObj?.cities[0] || '';
                      setSettingsDraft((p) => ({
                        ...p,
                        managerProvince: prov,
                        managerCity: firstCity,
                        managerProvinceCity: `${prov} / ${firstCity}`,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  >
                    {IRAN_PROVINCES.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">شهر مبدأ کارگاه</label>
                  <select
                    value={settingsDraft.managerCity || 'گلبهار'}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        managerCity: e.target.value,
                        managerProvinceCity: `${p.managerProvince || 'خراسان رضوی'} / ${e.target.value}`,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  >
                    {(IRAN_PROVINCES.find((p) => p.name === (settingsDraft.managerProvince || 'خراسان رضوی'))
                      ?.cities || ['گلبهار', 'مشهد']
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">عرض جغرافیایی (Latitude)</label>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={settingsDraft.workshopLat ?? 36.5644}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, workshopLat: parseFloat(e.target.value) || 36.5644 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">طول جغرافیایی (Longitude)</label>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={settingsDraft.workshopLng ?? 59.1705}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, workshopLng: parseFloat(e.target.value) || 59.1705 }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const found = resolveCoords({
                      province: settingsDraft.managerProvince || 'خراسان رضوی',
                      city: settingsDraft.managerCity || 'گلبهار',
                    });
                    if (found) {
                      setSettingsDraft((p) => ({ ...p, workshopLat: found.lat, workshopLng: found.lng }));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>دریافت خودکار مختصات شهر انتخاب‌شده</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowWeatherMapPicker((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold cursor-pointer transition ${
                    showWeatherMapPicker
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{showWeatherMapPicker ? 'بستن نقشه انتخاب مختصات' : 'انتخاب مختصات از روی نقشه'}</span>
                </button>
              </div>
              {showWeatherMapPicker && (
                <InteractiveMapCoordPicker
                  lat={settingsDraft.workshopLat ?? 36.5644}
                  lng={settingsDraft.workshopLng ?? 59.1705}
                  cityLabel={settingsDraft.managerCity || 'گلبهار'}
                  onSelectCoords={(nextLat, nextLng) =>
                    setSettingsDraft((p) => ({ ...p, workshopLat: nextLat, workshopLng: nextLng }))
                  }
                  onRequestCityCenter={() =>
                    resolveCoords({
                      province: settingsDraft.managerProvince || 'خراسان رضوی',
                      city: settingsDraft.managerCity || 'گلبهار',
                    })
                  }
                />
              )}
            </div>
          )}

          {/* 9. CART, PAYMENT & SHIPPING SETTINGS */}
          {target.section === 'cart_checkout_section' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">شماره کارت بانکی</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.paymentCardNumber || ''}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, paymentCardNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">شماره شبا (IBAN)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.paymentIban || ''}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, paymentIban: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">نام دارنده حساب</label>
                  <input
                    type="text"
                    value={settingsDraft.paymentCardHolder || ''}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, paymentCardHolder: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">نام بانک</label>
                  <input
                    type="text"
                    value={settingsDraft.paymentBankName || ''}
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, paymentBankName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">سقف ارسال رایگان (تومان — ۰ برای غیرفعال)</label>
                  <input
                    type="number"
                    dir="ltr"
                    value={settingsDraft.freeShippingThresholdToman || 0}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        freeShippingThresholdToman: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">کرایه پایه پیک/باربری سبک (تومان)</label>
                  <input
                    type="number"
                    dir="ltr"
                    value={settingsDraft.shippingSmallFee || 0}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        shippingSmallFee: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">متن راهنمای تسویه و پیش‌فاکتور</label>
                <textarea
                  rows={2}
                  value={settingsDraft.paymentTermsNotice || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, paymentTermsNotice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">متن پاورقی پیش‌فاکتور مشتریان</label>
                <input
                  type="text"
                  value={settingsDraft.invoiceFooterNote || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, invoiceFooterNote: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          )}

          {/* 10. ORDERS SECTION */}
          {target.section === 'orders_section' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">تیتر هدر صفحه سفارشات</label>
                <input
                  type="text"
                  value={settingsDraft.ordersSectionTitle || 'سفارشات و پیش‌فاکتورهای من'}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, ordersSectionTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">متن توضیح پیگیری سفارشات</label>
                <textarea
                  rows={2}
                  value={
                    settingsDraft.ordersSectionSubtitle ||
                    'وضعیت هر سفارش از لحظه ثبت تا تایید پیش‌فاکتور، بارگیری در کارگاه و تحویل باربری به‌صورت لحظه‌ای به‌روزرسانی می‌شود.'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, ordersSectionSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">متن یادداشت انتهای پیش‌فاکتور قابل چاپ</label>
                <input
                  type="text"
                  value={settingsDraft.invoiceFooterNote || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, invoiceFooterNote: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          )}

          {/* 11. CLUB & REVIEWS SECTION */}
          {target.section === 'club_reviews_section' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">عنوان باشگاه وفاداری مشتریان</label>
                  <input
                    type="text"
                    value={
                      settingsDraft.clubSectionTitle || 'باشگاه وفاداری مشتریان و گالری مزارع کارگاه'
                    }
                    onChange={(e) => setSettingsDraft((p) => ({ ...p, clubSectionTitle: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">امتیاز به ازای هر ۱۰ هزار تومان خرید</label>
                  <input
                    type="number"
                    dir="ltr"
                    value={settingsDraft.loyaltyClubConfig?.pointsPerTenThousandToman ?? 1}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        loyaltyClubConfig: {
                          ...(p.loyaltyClubConfig || {
                            enabled: true,
                            pointsPerTenThousandToman: 1,
                            autoApproveReviews: false,
                            tiers: [],
                          }),
                          pointsPerTenThousandToman: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 cursor-pointer font-bold">
                <span>انتشار خودکار دیدگاه‌های جدید مشتریان بدون نیاز به تایید دستی</span>
                <input
                  type="checkbox"
                  checked={Boolean(settingsDraft.loyaltyClubConfig?.autoApproveReviews)}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({
                      ...p,
                      loyaltyClubConfig: {
                        ...(p.loyaltyClubConfig || {
                          enabled: true,
                          pointsPerTenThousandToman: 1,
                          autoApproveReviews: false,
                          tiers: [],
                        }),
                        autoApproveReviews: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-2">
                <div className="font-black text-stone-900 dark:text-white">
                  مدیریت سریع نظرات مشتریان ({toFa((settingsDraft.customerReviews || []).length)})
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {(settingsDraft.customerReviews || []).map((rev: CustomerReviewItem) => (
                    <div
                      key={rev.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">{rev.customerName}</span>
                        <input
                          type="text"
                          value={rev.provinceCity || ''}
                          onChange={(e) =>
                            setSettingsDraft((p) => ({
                              ...p,
                              customerReviews: (p.customerReviews || []).map((r) =>
                                r.id === rev.id ? { ...r, provinceCity: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="استان و شهر..."
                          className="px-2 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px]"
                        />
                        <div className="flex items-center gap-1.5">
                          <label className="flex items-center gap-1 text-[10.5px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rev.approved}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({
                                  ...p,
                                  customerReviews: (p.customerReviews || []).map((r) =>
                                    r.id === rev.id ? { ...r, approved: e.target.checked } : r
                                  ),
                                }))
                              }
                            />
                            <span>تاییدشده</span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setSettingsDraft((p) => ({
                                ...p,
                                customerReviews: (p.customerReviews || []).filter((r) => r.id !== rev.id),
                              }))
                            }
                            className="p-1 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                            title="حذف نظر"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={rev.comment}
                        onChange={(e) =>
                          setSettingsDraft((p) => ({
                            ...p,
                            customerReviews: (p.customerReviews || []).map((r) =>
                              r.id === rev.id ? { ...r, comment: e.target.value } : r
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12. PROFILE / WORKSHOP SECTION */}
          {target.section === 'profile_workshop_section' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">نام و نام خانوادگی مدیر کارگاه</label>
                <input
                  type="text"
                  value={settingsDraft.managerFullName || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, managerFullName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">سمت و عنوان تخصصی</label>
                <input
                  type="text"
                  value={settingsDraft.managerTitle || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, managerTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">شماره تماس مستقیم مدیریت</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsDraft.managerPhone || settingsDraft.supportPhone}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, managerPhone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">کد پروانه / شماره نظام</label>
                <input
                  type="text"
                  value={settingsDraft.managerLicenseCode || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, managerLicenseCode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">نشانی کارگاه</label>
                <input
                  type="text"
                  value={settingsDraft.workshopAddress || settingsDraft.managerAddress || ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({
                      ...p,
                      workshopAddress: e.target.value,
                      managerAddress: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">معرفی و بیوگرافی کوتاه کارگاه</label>
                <textarea
                  rows={2}
                  value={settingsDraft.managerBioNote || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, managerBioNote: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>

              <div className="sm:col-span-2 pt-3 mt-1 border-t border-stone-200 dark:border-stone-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-emerald-900 dark:text-emerald-300">
                      مشاوران کارگاه (افزودن مشاور جدید)
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      مشاوران افزوده‌شده در کارت مشاوره کارگاه و تماس با ما برای مشتریان نمایش داده می‌شوند.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddConsultant((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddConsultant ? 'بستن فرم' : 'افزودن مشاور جدید'}</span>
                  </button>
                </div>

                {showAddConsultant && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newConsultantDraft.name}
                      onChange={(e) => setNewConsultantDraft((p) => ({ ...p, name: e.target.value }))}
                      placeholder="نام و نام خانوادگی مشاور *"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                    <input
                      type="text"
                      value={newConsultantDraft.roleTitle}
                      onChange={(e) => setNewConsultantDraft((p) => ({ ...p, roleTitle: e.target.value }))}
                      placeholder="سمت / حوزه (مثلاً مشاور تغذیه باغات)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={newConsultantDraft.phone}
                      onChange={(e) => setNewConsultantDraft((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="شماره تماس مستقیم *"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                    />
                    <input
                      type="text"
                      value={newConsultantDraft.specialty}
                      onChange={(e) => setNewConsultantDraft((p) => ({ ...p, specialty: e.target.value }))}
                      placeholder="تخصص کلیدی (اختیاری)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                    />
                    <input
                      type="text"
                      value={newConsultantDraft.workingHours}
                      onChange={(e) => setNewConsultantDraft((p) => ({ ...p, workingHours: e.target.value }))}
                      placeholder="ساعات پاسخگویی (اختیاری)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 sm:col-span-2"
                    />
                    <div className="sm:col-span-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddConsultant(false);
                          setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-stone-200 dark:bg-stone-800 font-bold text-[11px]"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cleanName = newConsultantDraft.name.trim();
                          const cleanPhone = newConsultantDraft.phone.trim();
                          if (!cleanName || !cleanPhone) {
                            setErrorMsg('نام مشاور و شماره تماس مستقیم الزامی است.');
                            return;
                          }
                          setErrorMsg('');
                          const created: WorkshopConsultantItem = {
                            id: `cons-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            name: cleanName,
                            roleTitle: newConsultantDraft.roleTitle.trim() || 'مشاور تخصصی کارگاه',
                            specialty: newConsultantDraft.specialty.trim(),
                            phone: cleanPhone,
                            workingHours: newConsultantDraft.workingHours.trim(),
                            isActive: true,
                          };
                          setSettingsDraft((p) => ({
                            ...p,
                            workshopConsultants: [...(p.workshopConsultants || []), created],
                          }));
                          setNewConsultantDraft({ name: '', roleTitle: '', specialty: '', phone: '', workingHours: '' });
                          setShowAddConsultant(false);
                        }}
                        className="px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer"
                      >
                        افزودن به لیست مشاوران
                      </button>
                    </div>
                  </div>
                )}

                {(settingsDraft.workshopConsultants || []).length > 0 && (
                  <div className="space-y-2">
                    {(settingsDraft.workshopConsultants || []).map((cons) => (
                      <div
                        key={cons.id}
                        className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={cons.name}
                            onChange={(e) =>
                              setSettingsDraft((p) => ({
                                ...p,
                                workshopConsultants: (p.workshopConsultants || []).map((item) =>
                                  item.id === cons.id ? { ...item, name: e.target.value } : item
                                ),
                              }))
                            }
                            placeholder="نام مشاور"
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                          />
                          <input
                            type="text"
                            value={cons.roleTitle}
                            onChange={(e) =>
                              setSettingsDraft((p) => ({
                                ...p,
                                workshopConsultants: (p.workshopConsultants || []).map((item) =>
                                  item.id === cons.id ? { ...item, roleTitle: e.target.value } : item
                                ),
                              }))
                            }
                            placeholder="سمت / عنوان"
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              dir="ltr"
                              value={cons.phone}
                              onChange={(e) =>
                                setSettingsDraft((p) => ({
                                  ...p,
                                  workshopConsultants: (p.workshopConsultants || []).map((item) =>
                                    item.id === cons.id ? { ...item, phone: e.target.value } : item
                                  ),
                                }))
                              }
                              placeholder="شماره تماس"
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSettingsDraft((p) => ({
                                  ...p,
                                  workshopConsultants: (p.workshopConsultants || []).filter((item) => item.id !== cons.id),
                                }))
                              }
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/60"
                              title="حذف مشاور"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 13. BLOG INDEX SECTION */}
          {target.section === 'blog_section' && (
            <div className="space-y-4">
              <div>
                <label className="block font-bold mb-1">تیتر بخش دانشنامه</label>
                <input
                  type="text"
                  value={
                    settingsDraft.blogSectionTitle || 'دانشنامه علمی تغذیه خاک، چالکود و کشت ارگانیک'
                  }
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, blogSectionTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">زیرعنوان هدر دانشنامه</label>
                <input
                  type="text"
                  value={
                    settingsDraft.blogSectionSubtitle ||
                    'تدوین‌شده بر اساس منابع معتبر علمی و تجربه میدانی کارگاه رُستار'
                  }
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, blogSectionSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-950 dark:text-emerald-200">
                  تعداد کل مقالات فعلی: {toFa(mergedArticles.length)} مقاله
                </span>
                <button
                  type="button"
                  onClick={() => {
                    target.section = 'blog_article';
                    const todayIso = new Date().toISOString().slice(0, 10);
                    setArticleDraft({
                      slug: `article-${Date.now().toString(36)}`,
                      title: 'مقاله تخصصی جدید کارگاه رُستار',
                      subtitle: 'راهنمای علمی و کاربردی برای کشاورزان و باغداران',
                      excerpt: 'چکیده کوتاه مقاله...',
                      categoryLabel: 'تغذیه خاک و کود آلی',
                      coverImage: 'img/products/vermicompost-grade-a.webp',
                      coverAlt: 'مقاله تخصصی تغذیه خاک رُستار',
                      publishedAt: '۱۴۰۵/۰۹/۰۸',
                      publishedDateIso: todayIso,
                      modifiedDateIso: todayIso,
                      readTimeMinutes: 5,
                      authorName: 'تحریریه علمی رُستار',
                      sources: ['استاندارد ملی ISIRI 13724'],
                      plainSummary: ['خلاصه اجرایی شماره ۱'],
                      scientificAnalysis: ['تحلیل تخصصی علمی شماره ۱'],
                      relatedProductIds: ['prod-vermicompost-grade-a'],
                      isCustom: true,
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>نگارش مقاله جدید</span>
                </button>
              </div>
            </div>
          )}

          {/* 14. SINGLE BLOG ARTICLE EDITOR */}
          {target.section === 'blog_article' && articleDraft && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">عنوان مقاله *</label>
                  <input
                    type="text"
                    required
                    value={articleDraft.title}
                    onChange={(e) => setArticleDraft((a) => (a ? { ...a, title: e.target.value } : a))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">دسته‌بندی مقاله</label>
                  <input
                    type="text"
                    value={articleDraft.categoryLabel}
                    onChange={(e) =>
                      setArticleDraft((a) => (a ? { ...a, categoryLabel: e.target.value } : a))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">زیرعنوان</label>
                  <input
                    type="text"
                    value={articleDraft.subtitle}
                    onChange={(e) => setArticleDraft((a) => (a ? { ...a, subtitle: e.target.value } : a))}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">نویسنده / زمان مطالعه (دقیقه)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={articleDraft.authorName}
                      onChange={(e) =>
                        setArticleDraft((a) => (a ? { ...a, authorName: e.target.value } : a))
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                    />
                    <input
                      type="number"
                      dir="ltr"
                      value={articleDraft.readTimeMinutes || 5}
                      onChange={(e) =>
                        setArticleDraft((a) =>
                          a ? { ...a, readTimeMinutes: Math.max(1, Number(e.target.value) || 5) } : a
                        )
                      }
                      className="w-20 px-2 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-center"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700">
                <img
                  src={getPublicProductImageUrl(articleDraft.coverImage || 'img/products/vermicompost-grade-a.webp')}
                  alt={articleDraft.coverAlt || articleDraft.title}
                  onError={(e) => applyImageFallback(e, 'img/products/vermicompost-grade-a.webp')}
                  className="w-full h-24 object-cover rounded-xl border border-stone-200"
                />
                <div className="sm:col-span-2 space-y-2">
                  <label className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>آپلود عکس کاور مقاله</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadArticleCover(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={articleDraft.coverImage}
                    onChange={(e) =>
                      setArticleDraft((a) => (a ? { ...a, coverImage: e.target.value } : a))
                    }
                    className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 font-mono text-left text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">چکیده روی کارت</label>
                <textarea
                  rows={2}
                  value={articleDraft.excerpt}
                  onChange={(e) => setArticleDraft((a) => (a ? { ...a, excerpt: e.target.value } : a))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">توضیح ساده و کاربردی (هر خط یک مورد)</label>
                <textarea
                  rows={3}
                  value={(articleDraft.plainSummary || []).join('\n')}
                  onChange={(e) =>
                    setArticleDraft((a) =>
                      a ? { ...a, plainSummary: e.target.value.split('\n').filter(Boolean) } : a
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">تحلیل تخصصی و علمی (هر پاراگراف در یک خط)</label>
                <textarea
                  rows={4}
                  value={(articleDraft.scientificAnalysis || []).join('\n')}
                  onChange={(e) =>
                    setArticleDraft((a) =>
                      a ? { ...a, scientificAnalysis: e.target.value.split('\n').filter(Boolean) } : a
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">منابع و مراجع علمی معتبر (هر خط یک منبع)</label>
                <textarea
                  rows={2}
                  value={(articleDraft.sources || []).join('\n')}
                  onChange={(e) =>
                    setArticleDraft((a) =>
                      a ? { ...a, sources: e.target.value.split('\n').filter(Boolean) } : a
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          )}

          {/* 15. LEGAL / TRUST PAGE EDITOR */}
          {target.section === 'legal_page' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">عنوان صفحه در هدر</label>
                <input
                  type="text"
                  value={activeLegalDraft.title}
                  onChange={(e) => updateLegalDraft({ title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">تیتر اصلی داخل صفحه</label>
                <input
                  type="text"
                  value={activeLegalDraft.heading}
                  onChange={(e) => updateLegalDraft({ heading: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              {(activeLegalKey === 'about' || activeLegalKey === 'contact') && (
                <div>
                  <label className="block font-bold mb-1">متن کامل معرفی / توضیحات</label>
                  <textarea
                    rows={4}
                    value={activeLegalDraft.body}
                    onChange={(e) => updateLegalDraft({ body: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
              )}
              {activeLegalKey === 'contact' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold mb-1">تلفن مستقیم پشتیبانی</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={settingsDraft.supportPhone}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, supportPhone: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">آدرس کارگاه</label>
                    <input
                      type="text"
                      value={settingsDraft.workshopAddress || ''}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, workshopAddress: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                    />
                  </div>
                </div>
              )}
              {(activeLegalKey === 'shipping' ||
                activeLegalKey === 'returns' ||
                activeLegalKey === 'terms' ||
                activeLegalKey === 'privacy') && (
                <div>
                  <label className="block font-bold mb-1">بندهای قوانین و توضیحات (هر بند در یک خط)</label>
                  <textarea
                    rows={6}
                    value={(activeLegalDraft.bullets || []).join('\n')}
                    onChange={(e) => updateLegalDraft({ bullets: e.target.value.split('\n').filter(Boolean) })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                  />
                </div>
              )}
            </div>
          )}

          {/* 16. AUTOMATIC DYNAMIC CUSTOM FEATURE FIELDS (IF ANY) */}
          {((target.autoFields && target.autoFields.length > 0) ||
            (descriptor.autoFields && descriptor.autoFields.length > 0)) && (
            <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-3">
              <div className="font-black text-amber-950 dark:text-amber-200">
                تنظیمات اختصاصی این بخش
              </div>
              <div className="space-y-3">
                {[...(descriptor.autoFields || []), ...(target.autoFields || [])].map(renderAutoField)}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-bold cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold shadow-md cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال ذخیره و اعمال...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <Save className="w-4 h-4" />
                <span>ذخیره و اعمال آنی روی فروشگاه</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
