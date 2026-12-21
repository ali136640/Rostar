import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Save, Trash2, CheckCircle2, RotateCcw } from 'lucide-react';
import type { EncyclopediaArticleItem, StoreProduct, WorkshopStoreSettings } from '../../types/storefront';
import { BLOG_ARTICLES, getMergedEncyclopediaArticles } from '../../data/seoCatalogMeta';
import { toFa } from '../../utils/formatFa';
import { resolveStoreName } from '../../utils/storeStorage';

interface AdminEncyclopediaManagerProps {
  storeSettings: WorkshopStoreSettings;
  products: StoreProduct[];
  onSaveSettings: (partial: Partial<WorkshopStoreSettings>) => void;
}

const COVER_IMAGE_OPTIONS = [
  { label: 'ورمیکمپوست گرید A', value: 'img/products/vermicompost-grade-a.webp' },
  { label: 'کمپوست حرارتی / چالکود', value: 'img/products/thermo-compost.webp' },
  { label: 'عصاره مایع ورمی‌تی', value: 'img/products/vermi-tea-liquid.webp' },
  { label: 'بستر تفاله قهوه و زئولیت', value: 'img/products/coffee-zeolite-substrate.webp' },
  { label: 'زئولیت شکری کشاورزی', value: 'img/products/agricultural-zeolite.webp' },
  { label: 'توده زنده کرم ایزینیا فتیدا', value: 'img/products/live-worm-starter.webp' },
  { label: 'برگه کنترل کیفیت آزمایشگاهی', value: 'img/products/lab-quality-analysis.webp' },
  { label: 'چالکود باغ پسته و انار', value: 'img/encyclopedia/orchard-chalkood.jpg' },
  { label: 'مزرعه زعفران و زرشک خراسان', value: 'img/encyclopedia/saffron-barberry.jpg' },
  { label: 'میکروبیوم خاک و ریشه فعال', value: 'img/encyclopedia/soil-microbiome.jpg' },
  { label: 'گلخانه مدرن و آبیاری قطره‌ای', value: 'img/encyclopedia/greenhouse-drip.jpg' },
  { label: 'بستر پرورش کرم ایزینیا فتیدا', value: 'img/encyclopedia/vermi-reactor.jpg' },
  { label: 'تعویض خاک گیاهان آپارتمانی', value: 'img/encyclopedia/houseplant-potting.jpg' },
];

const EMPTY_FORM = {
  slug: '',
  title: '',
  subtitle: '',
  categoryLabel: 'تغذیه باغات و خاک‌شناسی',
  excerpt: '',
  coverImage: 'img/products/vermicompost-grade-a.webp',
  coverAlt: '',
  readTimeMinutes: 5,
  authorName: 'تحریریه علمی رُستار',
  plainSummaryText: '',
  scientificAnalysisText: '',
  sourcesText: '',
  relatedProductIds: ['prod-vermicompost-grade-a'] as string[],
};

export const AdminEncyclopediaManager: React.FC<AdminEncyclopediaManagerProps> = ({
  storeSettings,
  products,
  onSaveSettings,
}) => {
  const mergedArticles = useMemo(
    () => getMergedEncyclopediaArticles(storeSettings),
    [storeSettings]
  );

  const customMap = useMemo(() => {
    const map = new Map<string, EncyclopediaArticleItem>();
    for (const item of storeSettings.encyclopediaArticles || []) {
      if (item?.slug) map.set(item.slug, item);
    }
    return map;
  }, [storeSettings.encyclopediaArticles]);

  const defaultSlugs = useMemo(() => new Set(BLOG_ARTICLES.map((a) => a.slug)), []);

  const activeStoreName = resolveStoreName(storeSettings);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savedNotice, setSavedNotice] = useState('');

  const startCreateNew = () => {
    setEditingSlug('__new__');
    setForm({ ...EMPTY_FORM, authorName: storeSettings.agronomistName?.trim() || activeStoreName });
    setSavedNotice('');
  };

  const startEditArticle = (art: EncyclopediaArticleItem) => {
    setEditingSlug(art.slug);
    setForm({
      slug: art.slug,
      title: art.title,
      subtitle: art.subtitle || '',
      categoryLabel: art.categoryLabel || 'تغذیه باغات',
      excerpt: art.excerpt || '',
      coverImage: art.coverImage || 'img/products/vermicompost-grade-a.webp',
      coverAlt: art.coverAlt || art.title,
      readTimeMinutes: art.readTimeMinutes || 5,
      authorName: art.authorName || storeSettings.agronomistName?.trim() || activeStoreName,
      plainSummaryText: (art.plainSummary || []).join('\n'),
      scientificAnalysisText: (art.scientificAnalysis || []).join('\n'),
      sourcesText: (art.sources || []).join('\n'),
      relatedProductIds: Array.isArray(art.relatedProductIds) ? art.relatedProductIds : [],
    });
    setSavedNotice('');
  };

  const toggleProduct = (pid: string) => {
    setForm((prev) => ({
      ...prev,
      relatedProductIds: prev.relatedProductIds.includes(pid)
        ? prev.relatedProductIds.filter((x) => x !== pid)
        : [...prev.relatedProductIds, pid],
    }));
  };

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    const rawSlug = (editingSlug && editingSlug !== '__new__' ? editingSlug : form.slug)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const slug = rawSlug || `article-${Date.now()}`;
    const title = form.title.trim();
    if (!title) return;

    const nowIso = new Date().toISOString().slice(0, 10);
    const todayFa = new Intl.DateTimeFormat('fa-IR').format(new Date());

    const plainSummary = form.plainSummaryText
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const scientificAnalysis = form.scientificAnalysisText
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const sources = form.sourcesText
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const existingCustom = customMap.get(slug);
    const baseDefault = BLOG_ARTICLES.find((a) => a.slug === slug);

    const nextArticle: EncyclopediaArticleItem = {
      slug,
      title,
      subtitle: form.subtitle.trim() || title,
      excerpt: form.excerpt.trim() || plainSummary[0] || title,
      categoryLabel: form.categoryLabel.trim() || 'دانشنامه کشاورزی',
      coverImage: form.coverImage || 'img/products/vermicompost-grade-a.webp',
      coverAlt: form.coverAlt.trim() || title,
      publishedAt: existingCustom?.publishedAt || baseDefault?.publishedAt || todayFa,
      publishedDateIso: existingCustom?.publishedDateIso || baseDefault?.publishedDateIso || nowIso,
      modifiedDateIso: nowIso,
      readTimeMinutes: Math.max(1, Number(form.readTimeMinutes) || 5),
      authorName: form.authorName.trim() || storeSettings.agronomistName?.trim() || activeStoreName,
      sources,
      plainSummary,
      scientificAnalysis,
      sections: existingCustom?.sections || baseDefault?.sections,
      relatedProductIds: form.relatedProductIds,
      isCustom: !defaultSlugs.has(slug),
    };

    const currentCustomList = [...(storeSettings.encyclopediaArticles || [])];
    const idx = currentCustomList.findIndex((x) => x.slug === slug);
    if (idx >= 0) {
      currentCustomList[idx] = nextArticle;
    } else {
      currentCustomList.unshift(nextArticle);
    }

    onSaveSettings({ encyclopediaArticles: currentCustomList });
    setEditingSlug(null);
    setSavedNotice(`مقاله «${title}» در دانشنامه ذخیره شد.`);
  };

  const handleDeleteOrRevert = (slug: string) => {
    const nextList = (storeSettings.encyclopediaArticles || []).filter((x) => x.slug !== slug);
    onSaveSettings({ encyclopediaArticles: nextList });
    if (editingSlug === slug) setEditingSlug(null);
    setSavedNotice(
      defaultSlugs.has(slug)
        ? 'تغییرات سفارشی مقاله پایه لغو و نسخه استاندارد بازیابی شد.'
        : 'مقاله سفارشی از دانشنامه حذف شد.'
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
        <div>
          <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-600" />
            <span>مدیریت دانشنامه علمی {activeStoreName} ({toFa(mergedArticles.length)} مقاله)</span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            ویرایش مقالات پایه یا افزودن مقالات جدید با بخش «توضیح ساده»، «تحلیل علمی» و «منابع معتبر».
          </p>
        </div>
        <button
          type="button"
          onClick={startCreateNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>افزودن مقاله جدید</span>
        </button>
      </div>

      {savedNotice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{savedNotice}</span>
        </div>
      )}

      {editingSlug && (
        <form
          onSubmit={handleSaveArticle}
          className="bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700/70 rounded-2xl p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
            <h4 className="font-black text-stone-900 dark:text-white text-sm">
              {editingSlug === '__new__' ? 'ایجاد مقاله جدید دانشنامه' : `ویرایش مقاله (${editingSlug})`}
            </h4>
            <button
              type="button"
              onClick={() => setEditingSlug(null)}
              className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-bold cursor-pointer"
            >
              انصراف
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                عنوان مقاله *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                نامک URL انگلیسی (Slug)
              </label>
              <input
                type="text"
                dir="ltr"
                disabled={editingSlug !== '__new__'}
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="vermicompost-saffron-guide"
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 disabled:opacity-60 text-left"
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                دسته‌بندی
              </label>
              <input
                type="text"
                value={form.categoryLabel}
                onChange={(e) => setForm((p) => ({ ...p, categoryLabel: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                زیرعنوان
              </label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                تصویر کاور
              </label>
              <select
                value={form.coverImage}
                onChange={(e) => setForm((p) => ({ ...p, coverImage: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
              >
                {COVER_IMAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  نویسنده
                </label>
                <input
                  type="text"
                  value={form.authorName}
                  onChange={(e) => setForm((p) => ({ ...p, authorName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  دقیقه مطالعه
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={form.readTimeMinutes}
                  onChange={(e) => setForm((p) => ({ ...p, readTimeMinutes: Number(e.target.value) || 5 }))}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
              خلاصه کارت (نمایش روی کاشی صفحه دانشنامه)
            </label>
            <textarea
              rows={2}
              value={form.excerpt}
              onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1 text-emerald-800 dark:text-emerald-300">
                توضیح ساده و کاربردی (هر خط یک بند اجرایی)
              </label>
              <textarea
                rows={5}
                value={form.plainSummaryText}
                onChange={(e) => setForm((p) => ({ ...p, plainSummaryText: e.target.value }))}
                placeholder="بند ۱: دوز ساده و زمان مصرف برای کشاورز..."
                className="w-full px-3 py-2 rounded-xl bg-emerald-50/40 dark:bg-stone-800 border border-emerald-200 dark:border-stone-700"
              />
            </div>

            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                تحلیل تخصصی و علمی (هر خط یک پاراگراف علمی)
              </label>
              <textarea
                rows={5}
                value={form.scientificAnalysisText}
                onChange={(e) => setForm((p) => ({ ...p, scientificAnalysisText: e.target.value }))}
                placeholder="تحلیل خاک‌شناسی، CEC، میکروبیوم و مکانیزم علمی..."
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1 text-amber-800 dark:text-amber-300">
              منابع و مراجع علمی (هر خط یک منبع)
            </label>
            <textarea
              rows={3}
              value={form.sourcesText}
              onChange={(e) => setForm((p) => ({ ...p, sourcesText: e.target.value }))}
              placeholder="استاندارد ملی ISIRI 13724 ..."
              className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700"
            />
          </div>

          <div>
            <span className="block font-bold mb-1.5 text-stone-700 dark:text-stone-300">
              محصولات مرتبط:
            </span>
            <div className="flex flex-wrap gap-2">
              {products.map((prod) => {
                const selected = form.relatedProductIds.includes(prod.id);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => toggleProduct(prod.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      selected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {prod.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>ذخیره مقاله در دانشنامه</span>
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {mergedArticles.map((art) => {
          const isOverridden = customMap.has(art.slug);
          const isBase = defaultSlugs.has(art.slug);
          return (
            <div
              key={art.slug}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 flex flex-col justify-between gap-3 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                    {art.categoryLabel}
                  </span>
                  <span className="text-[10px] font-bold text-stone-500">
                    {isOverridden ? (isBase ? 'پایه (ویرایش‌شده)' : 'سفارشی') : 'مقاله پایه'}
                  </span>
                </div>
                <h4 className="font-black text-stone-900 dark:text-white line-clamp-2">{art.title}</h4>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2">{art.excerpt}</p>
                <div className="text-[10px] text-stone-400 font-mono" dir="ltr">
                  /blog/{art.slug}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => startEditArticle(art)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-stone-800 dark:text-stone-200 font-bold cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>ویرایش</span>
                </button>
                {isOverridden && (
                  <button
                    type="button"
                    onClick={() => handleDeleteOrRevert(art.slug)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold cursor-pointer"
                  >
                    {isBase ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    <span>{isBase ? 'بازگردانی نسخه پایه' : 'حذف'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
