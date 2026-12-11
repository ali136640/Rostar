import React from 'react';
import { Pencil } from 'lucide-react';

export type AdminEditableSectionId =
  | 'header_brand'
  | 'hero_banner'
  | 'catalog_controls'
  | 'product_item'
  | 'footer_full'
  | 'footer_trust_strip'
  | 'footer_contact'
  | 'footer_links'
  | 'footer_social_card'
  | 'footer_badges'
  | 'footer_copyright'
  | 'calculator_section'
  | 'tips_section'
  | 'weather_section'
  | 'cart_checkout_section'
  | 'orders_section'
  | 'club_reviews_section'
  | 'profile_workshop_section'
  | 'blog_section'
  | 'blog_article'
  | 'legal_page'
  | 'custom_feature';

export interface AdminAutoFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'toggle' | 'image' | 'video';
  placeholder?: string;
  helpText?: string;
  defaultValue?: string | number | boolean;
  /** Stored under storeSettings.customFeatureSettings[key] when true, else directly on WorkshopStoreSettings */
  inCustomMap?: boolean;
}

export interface AdminEditTargetContext {
  section: AdminEditableSectionId;
  title?: string;
  productId?: string;
  articleSlug?: string;
  legalPageKey?: 'about' | 'contact' | 'shipping' | 'returns' | 'terms' | 'privacy';
  autoFields?: AdminAutoFieldDef[];
}

export interface AdminSectionDescriptor {
  id: AdminEditableSectionId;
  title: string;
  description: string;
  autoFields?: AdminAutoFieldDef[];
}

export const ADMIN_SECTION_REGISTRY: Record<AdminEditableSectionId, AdminSectionDescriptor> = {
  header_brand: {
    id: 'header_brand',
    title: 'هدر، برندینگ، لوگو و نمایش عمومی',
    description: 'ویرایش نام کارگاه، شعار، لوگو، نام اپلیکیشن و تنظیمات هدر فروشگاه مشتریان',
  },
  hero_banner: {
    id: 'hero_banner',
    title: 'بنر اصلی هیرو، تضمین کیفیت و نشان استاندارد',
    description: 'ویرایش تیتر اصلی هیرو، متن زیرتیتر، نشان بالای کارت، کد ISIRI و حداقل سفارش',
  },
  catalog_controls: {
    id: 'catalog_controls',
    title: 'مدیریت کاتالوگ، فیلترها و افزودن محصول جدید',
    description: 'نمایش یا مخفی‌سازی موجودی، مرتب‌سازی و ایجاد یا مدیریت محصولات فروشگاه',
  },
  product_item: {
    id: 'product_item',
    title: 'ویرایش کامل محصول، تصاویر، ویدیو و بسته‌بندی‌ها',
    description: 'آپلود عکس اصلی و گالری، آپلود یا لینک فیلم محصول، مشخصات فنی، برگه آنالیز COA و قیمت بسته‌ها',
  },
  footer_full: {
    id: 'footer_full',
    title: 'ویرایش جامع تمام متن‌ها و بخش‌های فوتر',
    description: 'ویرایش یک‌جای تماس، ۵ باکس مزیت اعتماد، خدمات، کارت ویزیت شبکه‌ها، نماد اعتماد، خبرنامه و کپی‌رایت',
  },
  footer_trust_strip: {
    id: 'footer_trust_strip',
    title: 'ویرایش نوار ۵ باکس مزیت‌های اعتماد در فوتر',
    description: 'تغییر عنوان و متن زیرهر ۵ کارت اعتماد پایین فروشگاه',
  },
  footer_contact: {
    id: 'footer_contact',
    title: 'ویرایش ستون تماس مستقیم و نشانی کارگاه در فوتر',
    description: 'تیتر ستون، تلفن پشتیبانی، مشاوران، ساعات کاری، ایمیل و نشانی کارگاه',
  },
  footer_links: {
    id: 'footer_links',
    title: 'ویرایش ستون خدمات مشتریان، امکانات و شرایط تسویه در فوتر',
    description: 'تیتر ستون خدمات، امکانات هوشمند، قوانین و متن شرایط ارسال و تسویه',
  },
  footer_social_card: {
    id: 'footer_social_card',
    title: 'ویرایش کارت ویزیت شبکه‌های اجتماعی و کپی‌رایت کارت',
    description: 'تیتر ستون، زیرعنوان کارت ویزیت، آیدی تلگرام، پیج اینستاگرام و متن © روستار',
  },
  footer_badges: {
    id: 'footer_badges',
    title: 'ویرایش نشان اعتبار، اینماد و تیتر خبرنامه در فوتر',
    description: 'حالت نشان اعتبار، عنوان نشان، کد اینماد و تیتر کادر عضویت خبرنامه',
  },
  footer_copyright: {
    id: 'footer_copyright',
    title: 'ویرایش متن معرفی کارگاه و کپی‌رایت انتهای فوتر',
    description: 'متن توضیح انتهایی کارگاه و خط کپی‌رایت پایانی فوتر',
  },
  calculator_section: {
    id: 'calculator_section',
    title: 'ویرایش بخش محاسبه‌گر تخصصی دوز کود',
    description: 'فعال/غیرفعال‌سازی ماشین‌حساب و ویرایش عنوان و راهنمای این بخش',
  },
  tips_section: {
    id: 'tips_section',
    title: 'ویرایش بخش نکات طلایی باغبانی و مشاور هوشمند',
    description: 'عنوان، توضیحات، نام کارشناس پاسخگو و شخصیت مشاور علمی',
  },
  weather_section: {
    id: 'weather_section',
    title: 'ویرایش بخش هواشناسی کشاورزی و موقعیت مبدأ',
    description: 'عنوان بخش هواشناسی، استان/شهر مبدأ کارگاه و مختصات دقیق جغرافیایی',
  },
  cart_checkout_section: {
    id: 'cart_checkout_section',
    title: 'ویرایش سبد خرید، درگاه پرداخت، مهر فاکتور و نرخ ارسال',
    description: 'شماره کارت/شبا، توضیحات تسویه، مهر پیش‌فاکتور، سقف ارسال رایگان و کرایه‌ها',
  },
  orders_section: {
    id: 'orders_section',
    title: 'ویرایش بخش سفارشات و پیام پیگیری مشتریان',
    description: 'عنوان، زیرعنوان و متن پایین پیش‌فاکتور مشتریان',
  },
  club_reviews_section: {
    id: 'club_reviews_section',
    title: 'ویرایش باشگاه مشتریان، امتیازات، تخفیف‌ها و دیدگاه‌ها',
    description: 'عنوان باشگاه، امتیاز خرید، تایید خودکار دیدگاه‌ها و مدیریت سریع نظرات',
  },
  profile_workshop_section: {
    id: 'profile_workshop_section',
    title: 'ویرایش اطلاعات پروفایل کارگاه و مدیریت',
    description: 'نام مدیر، عنوان تخصصی، شماره تماس، شماره مجوز و شرح معرفی کارگاه',
  },
  blog_section: {
    id: 'blog_section',
    title: 'ویرایش بخش دانشنامه علمی و مقالات',
    description: 'ویرایش عنوان دانشنامه، توضیح هدر و دسترسی سریع به افزودن یا ویرایش مقالات',
  },
  blog_article: {
    id: 'blog_article',
    title: 'ویرایش مقاله علمی دانشنامه',
    description: 'ویرایش عنوان، زیرعنوان، تصویر کاور (آپلود یا لینک)، توضیح ساده، تحلیل تخصصی و منابع',
  },
  legal_page: {
    id: 'legal_page',
    title: 'ویرایش محتوای صفحه قانونی / اعتماد',
    description: 'ویرایش عنوان، تیتر، متن و بندهای صفحه درباره ما، تماس، ارسال، مرجوعی، قوانین یا حریم خصوصی',
  },
  custom_feature: {
    id: 'custom_feature',
    title: 'ویرایش تنظیمات ویژگی',
    description: 'ویرایش مستقیم فیلدهای این بخش و ذخیره در تنظیمات زنده فروشگاه',
  },
};

export interface AdminSectionEditButtonProps {
  visible?: boolean;
  label?: string;
  onEdit: () => void;
  variant?: 'inline' | 'overlay' | 'dark-surface';
  className?: string;
}

export const AdminSectionEditButton: React.FC<AdminSectionEditButtonProps> = ({
  visible = false,
  label = 'ویرایش',
  onEdit,
  variant = 'inline',
  className = '',
}) => {
  if (!visible) return null;

  const baseStyles =
    variant === 'overlay'
      ? 'bg-amber-400 hover:bg-amber-300 text-stone-950 border border-amber-500 shadow-lg'
      : variant === 'dark-surface'
      ? 'bg-amber-400/95 hover:bg-amber-300 text-stone-950 border border-amber-300 shadow-sm'
      : 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/80 dark:hover:bg-amber-900 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-2xs';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onEdit();
      }}
      title={label}
      aria-label={label}
      className={`no-print inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer ${baseStyles} ${className}`}
    >
      <Pencil className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
};
