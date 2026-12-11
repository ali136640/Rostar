import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { PlantProfile } from '../types/storefront';

interface FertilizerEfficiencyChartProps {
  plant: PlantProfile;
  soilCondition: 'normal' | 'saline_heavy';
  strategy: 'smart_auto' | 'combo' | 'vermi_only' | 'trio_houseplant';
  growthStage: 'young' | 'mature' | 'veteran';
  treeAgeYears: number;
  unitsCount: number;
  storeName?: string;
  isMobilePreview?: boolean;
}

type ChartViewMode = 'efficiency' | 'timeline';

interface EfficiencyMetricDatum {
  metric: string;
  comboRegimen: number;
  pureVermi: number;
  compostZeolite: number;
  chemicalBaseline: number;
}

interface TimelineDatum {
  month: string;
  activeStrategy: number;
  pureVermi: number;
  chemicalBaseline: number;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
}

function CustomPersianTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      dir="rtl"
      className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-sm border border-stone-200 dark:border-stone-700 rounded-xl p-3 shadow-lg text-[11px] min-w-[190px]"
    >
      <div className="font-extrabold text-stone-900 dark:text-stone-100 pb-1.5 mb-1.5 border-b border-stone-200 dark:border-stone-800">
        {label}
      </div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name || idx}`}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-1.5 text-stone-700 dark:text-stone-300">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#059669' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-extrabold text-stone-900 dark:text-stone-100">
              {typeof entry.value === 'number'
                ? `${entry.value.toLocaleString('fa-IR')}٪`
                : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const clampScore = (val: number) => Math.max(15, Math.min(99, Math.round(val)));

export const FertilizerEfficiencyChart: React.FC<FertilizerEfficiencyChartProps> = ({
  plant,
  soilCondition,
  strategy,
  growthStage,
  treeAgeYears,
  unitsCount,
  storeName = 'روستار',
  isMobilePreview = false,
}) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('efficiency');

  const resolvedStrategy = useMemo(() => {
    if (strategy !== 'smart_auto') return strategy;
    if (plant.category === 'houseplants') return 'trio_houseplant';
    if (plant.scientificDose.comboStrategy === 'vermi_only') return 'vermi_only';
    return 'combo';
  }, [strategy, plant.category, plant.scientificDose.comboStrategy]);

  const strategyMeta = useMemo(() => {
    if (resolvedStrategy === 'trio_houseplant') {
      return {
        label: 'پکیج سه‌گانه آپارتمانی (ورمی + بستر قهوه + ورمی‌تی)',
        shortLabel: 'پکیج سه‌گانه گلدان',
      };
    }
    if (resolvedStrategy === 'vermi_only') {
      return {
        label: 'تغذیه با ورمیکمپوست درجه ۱ خالص',
        shortLabel: 'ورمیکمپوست خالص',
      };
    }
    return {
      label: 'پکیج ترکیبی (ورمیکمپوست + کمپوست + زئولیت + ورمی‌تی)',
      shortLabel: 'پکیج ترکیبی کارگاهی',
    };
  }, [resolvedStrategy]);

  const { efficiencyData, timelineData, kpis } = useMemo(() => {
    const isSaline = soilCondition === 'saline_heavy';
    const isOrchard = plant.category === 'orchard';
    const isHouseplant = plant.category === 'houseplants';
    const isGreenhouse = plant.category === 'greenhouse';

    const stageBoost =
      isOrchard
        ? treeAgeYears >= 10
          ? 3
          : treeAgeYears <= 2
          ? -1
          : 1
        : growthStage === 'veteran'
        ? 3
        : growthStage === 'young'
        ? -1
        : 1;

    const comboLabelBonus = isHouseplant ? 4 : isOrchard ? 3 : 2;
    const salineBufferPenaltyChem = isSaline ? -18 : 0;
    const salineOrganicBonus = isSaline ? 5 : 0;

    const uptakeCombo = clampScore(91 + comboLabelBonus + stageBoost * 0.5);
    const uptakeVermi = clampScore(88 + (isHouseplant ? 3 : 0) + stageBoost * 0.5);
    const uptakeCompost = clampScore(78 + (isOrchard ? 4 : 0));
    const uptakeChem = clampScore(72 - (isSaline ? 12 : 0) - (isHouseplant ? 6 : 0));

    const moistureCombo = clampScore(92 + salineOrganicBonus);
    const moistureVermi = clampScore(85 + (isSaline ? 2 : 0));
    const moistureCompost = clampScore(86 + salineOrganicBonus);
    const moistureChem = clampScore(34 + (isSaline ? -8 : 0));

    const ecCombo = clampScore(90 + (isSaline ? 6 : 0));
    const ecVermi = clampScore(83 + (isSaline ? 3 : 0));
    const ecCompost = clampScore(89 + (isSaline ? 5 : 0));
    const ecChem = clampScore(38 + salineBufferPenaltyChem);

    const persistenceCombo = clampScore(94 + (isOrchard ? 3 : 0));
    const persistenceVermi = clampScore(86);
    const persistenceCompost = clampScore(88 + (isOrchard ? 3 : 0));
    const persistenceChem = clampScore(31 - (isGreenhouse ? 4 : 0));

    const yieldCombo = clampScore(91 + stageBoost);
    const yieldVermi = clampScore(87 + (isHouseplant ? 3 : 0));
    const yieldCompost = clampScore(80 + (isOrchard ? 3 : 0));
    const yieldChem = clampScore(64 + (isSaline ? -10 : 0));

    const rows: EfficiencyMetricDatum[] = [
      {
        metric: 'جذب و ریشه‌زایی',
        comboRegimen: uptakeCombo,
        pureVermi: uptakeVermi,
        compostZeolite: uptakeCompost,
        chemicalBaseline: uptakeChem,
      },
      {
        metric: 'حفظ رطوبت خاک',
        comboRegimen: moistureCombo,
        pureVermi: moistureVermi,
        compostZeolite: moistureCompost,
        chemicalBaseline: moistureChem,
      },
      {
        metric: 'تعدیل شوری و EC',
        comboRegimen: ecCombo,
        pureVermi: ecVermi,
        compostZeolite: ecCompost,
        chemicalBaseline: ecChem,
      },
      {
        metric: 'ماندگاری ۶ ماهه',
        comboRegimen: persistenceCombo,
        pureVermi: persistenceVermi,
        compostZeolite: persistenceCompost,
        chemicalBaseline: persistenceChem,
      },
      {
        metric: 'راندمان محصول',
        comboRegimen: yieldCombo,
        pureVermi: yieldVermi,
        compostZeolite: yieldCompost,
        chemicalBaseline: yieldChem,
      },
    ];

    // 6-Month cumulative bioavailability & soil health stability timeline
    const activeScores =
      resolvedStrategy === 'vermi_only'
        ? [72, 82, 87, 89, 86, 83]
        : resolvedStrategy === 'trio_houseplant'
        ? [78, 88, 93, 95, 94, 92]
        : [75, 86, 92, 95, 96, 94];

    const vermiScores = [71, 80, 86, 87, 85, 81];
    const chemScores = isSaline
      ? [74, 54, 41, 32, 26, 22]
      : [82, 65, 49, 39, 32, 28];

    const months = ['ماه اول', 'ماه دوم', 'ماه سوم', 'ماه چهارم', 'ماه پنجم', 'ماه ششم'];
    const timeline: TimelineDatum[] = months.map((month, idx) => ({
      month,
      activeStrategy: clampScore(activeScores[idx] + (isSaline && resolvedStrategy !== 'vermi_only' ? 2 : 0)),
      pureVermi: vermiScores[idx],
      chemicalBaseline: chemScores[idx],
    }));

    const avgActive =
      resolvedStrategy === 'vermi_only'
        ? Math.round((uptakeVermi + moistureVermi + ecVermi + persistenceVermi + yieldVermi) / 5)
        : Math.round((uptakeCombo + moistureCombo + ecCombo + persistenceCombo + yieldCombo) / 5);

    const avgChem = Math.round((uptakeChem + moistureChem + ecChem + persistenceChem + yieldChem) / 5);
    const advantageOverChemical = Math.max(8, avgActive - avgChem);
    const leachingReduction = isSaline
      ? resolvedStrategy === 'vermi_only'
        ? 46
        : 58
      : resolvedStrategy === 'vermi_only'
      ? 38
      : 49;

    return {
      efficiencyData: rows,
      timelineData: timeline,
      kpis: {
        activeScore: avgActive,
        advantageOverChemical,
        leachingReduction,
      },
    };
  }, [plant.category, soilCondition, growthStage, treeAgeYears, resolvedStrategy]);

  const soilBadgeLabel =
    soilCondition === 'saline_heavy'
      ? 'خاک یا آب شور / رسی سنگین'
      : 'خاک لومی / آبیاری معمولی';

  return (
    <section
      aria-labelledby="efficiency-chart-heading"
      className="bg-white dark:bg-stone-900 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4"
    >
      {/* Section Header + Mode Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400">
            <BarChart3 className="w-5 h-5 shrink-0" />
            <h3
              id="efficiency-chart-heading"
              className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100"
            >
              نمودار تحلیلی مقایسه بازدهی کودها برای {plant.name}
            </h3>
          </div>
          <p className="text-[11px] text-stone-600 dark:text-stone-400">
            شبیه‌سازی آزمایشگاهی {storeName} بر اساس وضعیت «{soilBadgeLabel}» و استراتژی فعال{' '}
            <strong className="text-emerald-800 dark:text-emerald-300">{strategyMeta.shortLabel}</strong>
            {unitsCount > 0 && (
              <span className="font-mono tabular-nums">
                {' '}
                ({unitsCount.toLocaleString('fa-IR')} {plant.scientificDose.unitLabel})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700">
          <button
            type="button"
            onClick={() => setViewMode('efficiency')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              viewMode === 'efficiency'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>شاخص‌های بازدهی</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              viewMode === 'timeline'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>روند پایداری ۶ ماهه</span>
          </button>
        </div>
      </div>

      {/* Hairline Biotech KPI Telemetry Strip (No Pill Boxes) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800 py-2.5">
        <div className="py-1.5 sm:py-0 sm:px-3 flex items-center justify-between sm:block">
          <div className="text-[10.5px] font-semibold text-stone-500 dark:text-stone-400">
            شاخص راندمان برنامه منتخب
          </div>
          <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
            {kpis.activeScore.toLocaleString('fa-IR')} / ۱۰۰
          </div>
        </div>
        <div className="py-1.5 sm:py-0 sm:px-3 flex items-center justify-between sm:block">
          <div className="text-[10.5px] font-semibold text-stone-500 dark:text-stone-400">
            برتری نسبت به کود شیمیایی مرسوم
          </div>
          <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-sky-700 dark:text-sky-400">
            +{kpis.advantageOverChemical.toLocaleString('fa-IR')}٪ بازدهی بیشتر
          </div>
        </div>
        <div className="py-1.5 sm:py-0 sm:px-3 flex items-center justify-between sm:block">
          <div className="text-[10.5px] font-semibold text-stone-500 dark:text-stone-400">
            کاهش آبشویی ازت و حفظ رطوبت
          </div>
          <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-amber-700 dark:text-amber-400">
            +{kpis.leachingReduction.toLocaleString('fa-IR')}٪ پایداری ریشه
          </div>
        </div>
      </div>

      {/* Recharts Interactive Visualization (Wrapped in dir="ltr" to prevent SVG coordinate mirroring) */}
      <div
        dir="ltr"
        className="w-full pt-1"
        style={{ height: isMobilePreview ? 270 : 320 }}
      >
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'efficiency' ? (
            <BarChart
              data={efficiencyData}
              margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
              barCategoryGap="18%"
              barGap={3}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(120, 113, 108, 0.22)"
              />
              <XAxis
                dataKey="metric"
                tick={{ fontSize: isMobilePreview ? 10 : 11, fill: '#78716c' }}
                axisLine={{ stroke: 'rgba(120, 113, 108, 0.3)' }}
                tickLine={false}
                interval={0}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
                width={34}
                tickFormatter={(v: number) => `${v.toLocaleString('fa-IR')}`}
              />
              <Tooltip content={<CustomPersianTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
              />
              <Bar
                dataKey="comboRegimen"
                name={plant.category === 'houseplants' ? 'پکیج سه‌گانه گلدان' : 'پکیج ترکیبی (ورمی+کمپوست+زئولیت)'}
                fill="#059669"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="pureVermi"
                name="ورمیکمپوست خالص"
                fill="#0284c7"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="compostZeolite"
                name="کمپوست + زئولیت"
                fill="#d97706"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="chemicalBaseline"
                name="کود شیمیایی مرسوم"
                fill="#78716c"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          ) : (
            <AreaChart
              data={timelineData}
              margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
            >
              <defs>
                <linearGradient id="rostarActiveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.03} />
                </linearGradient>
                <linearGradient id="rostarVermiGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="rostarChemGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#78716c" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#78716c" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(120, 113, 108, 0.22)"
              />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#78716c' }}
                axisLine={{ stroke: 'rgba(120, 113, 108, 0.3)' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#78716c' }}
                axisLine={false}
                tickLine={false}
                width={34}
                tickFormatter={(v: number) => `${v.toLocaleString('fa-IR')}`}
              />
              <Tooltip content={<CustomPersianTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
              />
              <Area
                type="monotone"
                dataKey="activeStrategy"
                name={`برنامه فعال (${strategyMeta.shortLabel})`}
                stroke="#059669"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#rostarActiveGrad)"
              />
              <Area
                type="monotone"
                dataKey="pureVermi"
                name="ورمیکمپوست خالص"
                stroke="#0284c7"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#rostarVermiGrad)"
              />
              <Area
                type="monotone"
                dataKey="chemicalBaseline"
                name="کود شیمیایی مرسوم (افت آبشویی)"
                stroke="#78716c"
                strokeWidth={2}
                strokeDasharray="4 4"
                fillOpacity={1}
                fill="url(#rostarChemGrad)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Scientific Footnote */}
      <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-stone-500 dark:text-stone-400">
        <span>
          {soilCondition === 'saline_heavy'
            ? 'در خاک‌ها و آب‌های شور، ترکیب ورمیکمپوست + زئولیت کلینوپتیلولیت با تبادل کاتیونی بالا مانع شوک نمکی ریشه می‌شود.'
            : 'تغذیه آهسته‌رهش آلی در ۶ ماه اول هم‌زمان جمعیت میکروبی مفید و ظرفیت نگهداری آب خاک را ارتقا می‌دهد.'}
        </span>
        <span className="font-semibold text-stone-700 dark:text-stone-300">
          {strategyMeta.label}
        </span>
      </div>
    </section>
  );
};
