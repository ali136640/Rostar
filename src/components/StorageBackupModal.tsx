import React, { useMemo, useRef, useState } from 'react';
import { WorkshopAppState } from '../types/vermicompost';
import {
  exportWorkshopBackup,
} from '../utils/storage';
import {
  BackupPreviewInfo,
  createFullAppBackupWithVoices,
  downloadBackupZipBundle,
  getLastExternalBackupDownloadMs,
  inspectBackupPayloadSummary,
  markExternalBackupDownloadedNow,
  restoreFullAppBackup,
} from '../utils/appBackup';
import {
  Download,
  Upload,
  RotateCcw,
  Check,
  AlertTriangle,
  X,
  HardDrive,
  FileJson,
  PackageCheck,
} from 'lucide-react';

interface StorageBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  appState: WorkshopAppState;
  onRestoreState: (state: WorkshopAppState) => void;
  onResetDefaults: () => void;
}

interface PendingRestorePreview {
  kind: 'full_app' | 'workshop_only';
  fileName: string;
  workshopName: string;
  batchCode: string;
  createdAtFa: string;
  ordersCount?: number;
  productOverridesCount?: number;
  usersCount?: number;
  voiceClipsCount?: number;
  fullPreview?: BackupPreviewInfo;
  workshopState: WorkshopAppState;
}

export const StorageBackupModal: React.FC<StorageBackupModalProps> = ({
  isOpen,
  onClose,
  appState,
  onRestoreState,
  onResetDefaults,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [pendingPreview, setPendingPreview] = useState<PendingRestorePreview | null>(null);
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = useState(false);

  const lastDownloadMs = useMemo(() => (isOpen ? getLastExternalBackupDownloadMs() : 0), [isOpen]);
  const isExternalBackupStale = useMemo(() => {
    if (!lastDownloadMs) return true;
    return Date.now() - lastDownloadMs > 7 * 24 * 60 * 60 * 1000;
  }, [lastDownloadMs]);

  if (!isOpen) return null;

  const handleExport = () => {
    exportWorkshopBackup(appState);
    markExternalBackupDownloadedNow();
  };

  const handleExportZip = async () => {
    setIsExportingZip(true);
    try {
      const res = await createFullAppBackupWithVoices(appState, 'بسته پشتیبان زیپ کارگاه و فروشگاه');
      downloadBackupZipBundle(res.backup);
      const voiceCount = res.backup.summary.voiceClipsCount || 0;
      setImportStatus({
        ok: true,
        text: `بسته کامل پشتیبان (.zip) همراه با ${voiceCount.toLocaleString('fa-IR')} فایل صوتی استودیو ویس دانلود شد ✓`,
      });
    } catch {
      setImportStatus({
        ok: false,
        text: 'ساخت فایل زیپ با خطا مواجه شد؛ از خروجی JSON استفاده کنید.',
      });
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus(null);
    setConfirmOverwriteChecked(false);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = String(event.target?.result || '');
      try {
        // First inspect as full-app backup snapshot
        const fullInfo = inspectBackupPayloadSummary(text);
        setPendingPreview({
          kind: 'full_app',
          fileName: file.name,
          workshopName: fullInfo.workshopName,
          batchCode: fullInfo.batchCode,
          createdAtFa: fullInfo.createdAtFa,
          ordersCount: fullInfo.ordersCount,
          productOverridesCount: fullInfo.productOverridesCount,
          usersCount: fullInfo.usersCount,
          voiceClipsCount: fullInfo.voiceClipsCount,
          fullPreview: fullInfo,
          workshopState: fullInfo.snapshot.data.workshopState,
        });
        return;
      } catch {
        // Fall through to workshop-only JSON format check
      }

      try {
        const parsed = JSON.parse(text);
        if (parsed && parsed.config && typeof parsed.config === 'object') {
          setPendingPreview({
            kind: 'workshop_only',
            fileName: file.name,
            workshopName: 'پشتیبان خط تولید و فرمولاسیون',
            batchCode: String(parsed.config.batchCode || 'BATCH-01'),
            createdAtFa: String(parsed.lastUpdated || 'نامشخص'),
            workshopState: parsed as WorkshopAppState,
          });
        } else {
          setPendingPreview(null);
          setImportStatus({
            ok: false,
            text: 'خطا: ساختار فایل پشتیبان معتبر نیست.',
          });
        }
      } catch {
        setPendingPreview(null);
        setImportStatus({
          ok: false,
          text: 'خطا در خواندن فایل JSON پشتیبان.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingPreview || !confirmOverwriteChecked) return;
    if (pendingPreview.kind === 'full_app' && pendingPreview.fullPreview) {
      const restored = restoreFullAppBackup(pendingPreview.fullPreview.snapshot);
      if (!restored.ok) {
        setImportStatus({
          ok: false,
          text: restored.error || 'خطا در بازگردانی نسخه پشتیبان کامل.',
        });
        return;
      }
      onRestoreState(restored.workshopState || pendingPreview.workshopState);
    } else {
      onRestoreState(pendingPreview.workshopState);
    }

    setPendingPreview(null);
    setConfirmOverwriteChecked(false);
    setImportStatus({
      ok: true,
      text: 'فایل پشتیبان با موفقیت بازگردانی و اعمال شد ✓',
    });
    setTimeout(() => {
      setImportStatus(null);
      onClose();
    }, 1400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="w-full max-w-xl bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden text-right font-sans my-8">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-stone-900 text-white relative">
          <button
            onClick={onClose}
            aria-label="بستن"
            className="absolute left-5 top-5 p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-700/80 flex items-center justify-center shrink-0">
              <HardDrive className="w-6 h-6 text-emerald-200" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold">مدیریت حافظه، ماتریس ذخیره‌سازی و پشتیبان‌گیری</h3>
              <p className="text-xs text-stone-400 mt-0.5">
                ذخیره آفلاین در دستگاه + خروجی فشرده (.zip / .json) بدون وابستگی به سرویس پولی
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Stale external backup warning */}
          {isExternalBackupStale && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>یادآور پشتیبان‌گیری برون‌خط:</strong>{' '}
                {lastDownloadMs
                  ? 'بیش از ۷ روز از آخرین دانلود فایل پشتیبان شما گذشته است.'
                  : 'هنوز فایل پشتیبان روی سیستم یا گوشی خود دانلود نکرده‌اید.'}{' '}
                برای اطمینان کامل، یک نسخه ZIP یا JSON در دستگاه خود ذخیره کنید.
              </div>
            </div>
          )}

          {/* Honest Storage Matrix */}
          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-800 space-y-2 text-[11px]">
            <div className="font-extrabold text-stone-900 dark:text-stone-100">
              ماتریس محل نگهداری داده‌ها (شفافیت ذخیره‌سازی):
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-stone-700 dark:text-stone-300">
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                <strong className="text-emerald-800 dark:text-emerald-400">۱. حافظه مرورگر (IndexedDB + LocalStorage):</strong>{' '}
                آفلاین و سریع روی همین مرورگر؛ در صورت پاک کردن داده‌های مرورگر حذف می‌شود. (بچ فعال: {appState.config.startDate})
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                <strong className="text-amber-700 dark:text-amber-400">۲. دیسک موقت سرور (Ephemeral Server Disk):</strong>{' '}
                در هاست‌های رایگان ابری ممکن است پس از راه‌اندازی مجدد سرویس پاک شود و جایگزین بکاپ نیست.
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                <strong className="text-sky-800 dark:text-sky-400">۳. پشتیبان فشرده تلگرام (.json.gz) و فایل زیپ شخصی:</strong>{' '}
                تنها نسخه ماندگار رایگان برای انتقال بین دستگاه‌ها در صورت فعال‌بودن بات تلگرام یا دانلود مستقیم فایل زیر.
              </div>
            </div>
          </div>

          {/* Backup / Export */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-800 space-y-3">
            <div>
              <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <FileJson className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                <span>خروجی پشتیبان (فایل ZIP کامل یا JSON کارگاه)</span>
              </h4>
              <p className="text-[11px] text-stone-500 mt-0.5">
                برای انتقال کل تنظیمات، محصولات، سفارش‌ها و صوت‌ها بین سیستم‌ها بسته ZIP کامل پیشنهاد می‌شود.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isExportingZip}
                onClick={handleExportZip}
                className="py-2.5 px-3 bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <PackageCheck className="w-4 h-4" />
                <span>{isExportingZip ? 'در حال بسته‌بندی...' : 'دانلود بسته کامل (.zip)'}</span>
              </button>

              <button
                type="button"
                onClick={handleExport}
                className="py-2.5 px-3 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>فایل پشتیبان کارگاه (.json)</span>
              </button>
            </div>
          </div>

          {/* Restore / Import + Pre-Restore Validation Preview */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-800 space-y-3">
            <div>
              <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                <span>بازگردانی امن فایل پشتیبان (همراه با پیش‌نمایش و تایید)</span>
              </h4>
              <p className="text-[11px] text-stone-500 mt-0.5">
                ابتدا فایل JSON پشتیبان را بررسی می‌کنیم و تنها پس از تایید شما اعمال خواهد شد.
              </p>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".json,application/json"
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-4 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>انتخاب فایل JSON پشتیبان برای پیش‌نمایش</span>
            </button>

            {pendingPreview && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-800 dark:text-emerald-400 flex items-center gap-1">
                    <Check className="w-4 h-4" />
                    <span>اعتبارسنجی ساختار فایل تایید شد</span>
                  </span>
                  <span className="text-[10.5px] font-mono text-stone-500" dir="ltr">
                    {pendingPreview.fileName}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-700 dark:text-stone-300">
                  <div>مجموعه: <strong>{pendingPreview.workshopName}</strong></div>
                  <div>کد بچ: <strong className="font-mono">{pendingPreview.batchCode}</strong></div>
                  <div>تاریخ نسخه: <strong>{pendingPreview.createdAtFa}</strong></div>
                  {pendingPreview.kind === 'full_app' && (
                    <>
                      <div>سفارش‌ها: <strong>{(pendingPreview.ordersCount || 0).toLocaleString('fa-IR')}</strong></div>
                      <div>تغییرات کالا: <strong>{(pendingPreview.productOverridesCount || 0).toLocaleString('fa-IR')}</strong></div>
                      <div>کاربران/صوت‌ها: <strong>{((pendingPreview.usersCount || 0) + (pendingPreview.voiceClipsCount || 0)).toLocaleString('fa-IR')}</strong></div>
                    </>
                  )}
                </div>

                <label className="flex items-center gap-2 pt-1 text-[11px] font-bold text-stone-800 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmOverwriteChecked}
                    onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                    className="accent-emerald-700"
                  />
                  <span>تایید می‌کنم که اطلاعات فعلی با این نسخه جایگزین شود.</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!confirmOverwriteChecked}
                    onClick={handleConfirmRestore}
                    className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-[11px]"
                  >
                    بازگردانی نهایی اطلاعات
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPreview(null);
                      setConfirmOverwriteChecked(false);
                    }}
                    className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 text-[11px]"
                  >
                    انصراف
                  </button>
                </div>
              </div>
            )}

            {importStatus && (
              <div
                className={`text-xs text-center font-bold pt-1 ${
                  importStatus.ok
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {importStatus.text}
              </div>
            )}
          </div>

          {/* Reset Defaults */}
          <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
            {!isResetConfirmOpen ? (
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(true)}
                className="text-xs text-rose-700 dark:text-rose-400 hover:underline flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی حافظه به مقادیر پیش‌فرض کارگاه</span>
              </button>
            ) : (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl space-y-2">
                <div className="text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>آیا از بازنشانی داده‌ها به حالت اولیه اطمینان دارید؟</span>
                </div>
                <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-relaxed">
                  این کار تمام قیمت‌های خرید و تنظیمات ذخیره‌شده را به حالت اولیه برمی‌گرداند.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaults();
                      setIsResetConfirmOpen(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold"
                  >
                    بله، بازنشانی شود
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsResetConfirmOpen(false)}
                    className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs"
                  >
                    انصراف
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-stone-50 dark:bg-stone-800/60 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-200 rounded-lg text-xs font-semibold"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};
