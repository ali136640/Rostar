import React, { useMemo, useState } from 'react';
import {
  LaborLawConfig,
  PayrollCalculationMode,
  PayrollCostingBasis,
  PayrollPeriodConfig,
  PersonnelMember,
  PersonnelUnit,
} from '../../types/vermicompost';
import {
  CALCULATION_MODE_LABELS,
  calculatePayrollSummary,
  COSTING_BASIS_LABELS,
  exportPayrollLedgerCsv,
  formatPayrollAmount,
  getPayrollUnitLabel,
  LABOR_LAW_1405_DEFAULTS,
  normalizeLaborLawConfig,
  normalizePayrollPeriod,
  PERSIAN_MONTHS,
  PERSONNEL_UNIT_LABELS,
  reconcilePersonnelMonthlySalaries,
} from '../../utils/iranPayrollEngine';
import { useDeviceClock } from '../../utils/deviceTime';
import { PayslipPrintModal } from './PayslipPrintModal';
import { EmployeePayrollEditor } from './EmployeePayrollEditor';
import {
  Users,
  UserPlus,
  Download,
  FileText,
  Edit3,
  Trash2,
  Check,
  Search,
  SlidersHorizontal,
  RotateCcw,
  ShieldCheck,
  Calculator,
  Award,
  MinusCircle,
  FileSignature,
  Scale,
  CalendarDays,
  TrendingUp,
  Table2,
  Receipt,
  Landmark,
  Clock3,
  CalendarOff,
  Briefcase,
  UserRound,
} from 'lucide-react';

export type PayrollDesktopModuleId =
  | 'base_info'
  | 'employees'
  | 'benefits'
  | 'deductions'
  | 'methods'
  | 'contract'
  | 'tax_table'
  | 'calendar'
  | 'bonus_penalty'
  | 'payroll_sheet'
  | 'payslip'
  | 'insurance_list'
  | 'tax_list'
  | 'attendance'
  | 'leave'
  | 'mission';

interface LauncherTileDef {
  id: PayrollDesktopModuleId;
  label: string;
  row: 1 | 2;
  icon: React.ComponentType<{ className?: string }>;
}

const LAUNCHER_TILES: LauncherTileDef[] = [
  // Row 1 (Right to Left in RTL)
  { id: 'base_info', label: 'اطلاعات پایه', row: 1, icon: SlidersHorizontal },
  { id: 'employees', label: 'کارمندان', row: 1, icon: Users },
  { id: 'benefits', label: 'مزایا', row: 1, icon: Award },
  { id: 'deductions', label: 'کسورات', row: 1, icon: MinusCircle },
  { id: 'methods', label: 'روش‌های محاسباتی', row: 1, icon: Calculator },
  { id: 'contract', label: 'حکم کارگزینی', row: 1, icon: FileSignature },
  { id: 'tax_table', label: 'جدول مالیاتی', row: 1, icon: Scale },
  { id: 'calendar', label: 'تقویم کاری', row: 1, icon: CalendarDays },
  { id: 'bonus_penalty', label: 'پاداش و جریمه', row: 1, icon: TrendingUp },
  { id: 'payroll_sheet', label: 'کارکرد کارمندان', row: 1, icon: Table2 },
  { id: 'payslip', label: 'فیش حقوقی', row: 1, icon: Receipt },
  // Row 2 (Right to Left in RTL)
  { id: 'insurance_list', label: 'لیست بیمه', row: 2, icon: ShieldCheck },
  { id: 'tax_list', label: 'لیست دارایی', row: 2, icon: Landmark },
  { id: 'attendance', label: 'حضور و غیاب', row: 2, icon: Clock3 },
  { id: 'leave', label: 'مرخصی', row: 2, icon: CalendarOff },
  { id: 'mission', label: 'مأموریت', row: 2, icon: Briefcase },
];

const AnalogDesktopClock: React.FC<{ date: Date }> = ({ date }) => {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-24 h-24 mx-auto drop-shadow-sm select-none"
      aria-label="ساعت عقربه‌ای زنده"
    >
      <circle cx="60" cy="60" r="56" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="2" />
      <circle cx="60" cy="60" r="50" fill="#ffffff" stroke="#d6d3d1" strokeWidth="1.5" />
      {Array.from({ length: 12 }).map((_, i) => {
        const angle = (i * 30 * Math.PI) / 180;
        const rOuter = 45;
        const rInner = i % 3 === 0 ? 37 : 41;
        return (
          <line
            key={i}
            x1={60 + Math.sin(angle) * rInner}
            y1={60 - Math.cos(angle) * rInner}
            x2={60 + Math.sin(angle) * rOuter}
            y2={60 - Math.cos(angle) * rOuter}
            stroke={i % 3 === 0 ? '#1c1917' : '#78716c'}
            strokeWidth={i % 3 === 0 ? '2.2' : '1.2'}
            strokeLinecap="round"
          />
        );
      })}
      {/* Hour hand */}
      <line
        x1="60"
        y1="64"
        x2="60"
        y2="34"
        stroke="#1c1917"
        strokeWidth="3.2"
        strokeLinecap="round"
        transform={`rotate(${hourDeg} 60 60)`}
      />
      {/* Minute hand */}
      <line
        x1="60"
        y1="66"
        x2="60"
        y2="23"
        stroke="#292524"
        strokeWidth="2.2"
        strokeLinecap="round"
        transform={`rotate(${minDeg} 60 60)`}
      />
      {/* Second hand */}
      <line
        x1="60"
        y1="70"
        x2="60"
        y2="20"
        stroke="#b91c1c"
        strokeWidth="1.2"
        strokeLinecap="round"
        transform={`rotate(${secDeg} 60 60)`}
      />
      <circle cx="60" cy="60" r="3" fill="#1c1917" />
    </svg>
  );
};

interface PayrollDesktopDashboardProps {
  personnelList: PersonnelMember[];
  laborLawConfig?: LaborLawConfig;
  payrollPeriod?: PayrollPeriodConfig;
  monthlyProductionCapacityKg?: number;
  workshopName?: string;
  onUpdatePayrollState: (next: {
    personnelList: PersonnelMember[];
    laborLawConfig: LaborLawConfig;
    payrollPeriod: PayrollPeriodConfig;
  }) => void;
  onCloseModal?: () => void;
}

export const PayrollDesktopDashboard: React.FC<PayrollDesktopDashboardProps> = ({
  personnelList,
  laborLawConfig,
  payrollPeriod,
  monthlyProductionCapacityKg = 25600,
  workshopName = 'روستار',
  onUpdatePayrollState,
  onCloseModal,
}) => {
  const law = useMemo(() => normalizeLaborLawConfig(laborLawConfig), [laborLawConfig]);
  const period = useMemo(() => normalizePayrollPeriod(payrollPeriod), [payrollPeriod]);
  const clock = useDeviceClock(1000);

  const [activeModule, setActiveModule] = useState<PayrollDesktopModuleId>('attendance');
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<'all' | PersonnelUnit>('all');
  const [editingMember, setEditingMember] = useState<PersonnelMember | null | 'new'>(null);
  const [payslipMemberId, setPayslipMemberId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  const { summary, byId } = useMemo(
    () => calculatePayrollSummary(personnelList, law, period),
    [personnelList, law, period]
  );

  const fmt = (tomanVal: number) => formatPayrollAmount(tomanVal, period.currencyDisplay);
  const unitLabel = getPayrollUnitLabel(period.currencyDisplay);

  const commitChange = (
    nextList: PersonnelMember[],
    nextLaw: LaborLawConfig = law,
    nextPeriod: PayrollPeriodConfig = period,
    notice?: string
  ) => {
    const reconciled = reconcilePersonnelMonthlySalaries(nextList, nextLaw, nextPeriod);
    onUpdatePayrollState({
      personnelList: reconciled,
      laborLawConfig: nextLaw,
      payrollPeriod: nextPeriod,
    });
    if (notice) {
      setInlineNotice(notice);
      window.setTimeout(() => setInlineNotice(null), 3500);
    }
  };

  const handlePeriodChange = (patch: Partial<PayrollPeriodConfig>) => {
    const updatedPeriod = normalizePayrollPeriod({ ...period, ...patch });
    const updatedList =
      patch.standardDays !== undefined
        ? personnelList.map((m) => ({
            ...m,
            daysInMonth: updatedPeriod.standardDays,
            daysWorked:
              m.daysWorked === undefined || m.daysWorked === period.standardDays
                ? updatedPeriod.standardDays
                : Math.min(updatedPeriod.standardDays, m.daysWorked),
          }))
        : personnelList;
    commitChange(updatedList, law, updatedPeriod);
  };

  const handleLawFieldChange = (field: keyof LaborLawConfig, value: number | boolean) => {
    const nextLaw = normalizeLaborLawConfig({ ...law, [field]: value });
    commitChange(personnelList, nextLaw, period);
  };

  const handleResetLawDefaults = () => {
    commitChange(
      personnelList,
      LABOR_LAW_1405_DEFAULTS,
      period,
      'نرخ‌های رسمی قانون کار سال ۱۴۰۵ بازیابی و در کل لیست اعمال شد.'
    );
  };

  const handleUpgradeLegacyTo1405 = () => {
    const upgraded = personnelList.map((m) => {
      if (m.calculationMode !== undefined) return m;
      const impliedDaily =
        m.monthlySalary > 0
          ? Math.max(law.dailyMinWage, Math.round((m.monthlySalary * 0.72) / period.standardDays))
          : law.dailyMinWage;
      return {
        ...m,
        calculationMode: 'law_monthly' as const,
        daysInMonth: period.standardDays,
        daysWorked: period.standardDays,
        maritalStatus: 'single' as const,
        childrenCount: 0,
        seniorityYears: 1,
        dailyRateOverride: impliedDaily,
        overtimeHours: 0,
        holidayHours: 0,
        nightShiftHours: 0,
        hasInsurance: true,
        hasTax: true,
      };
    });
    commitChange(
      upgraded,
      law,
      period,
      'تمامی پرونده‌های قبلی به محاسبه استاندارد قانون کار ۱۴۰۵ ارتقا یافتند.'
    );
  };

  const handleMemberFieldUpdate = <K extends keyof PersonnelMember>(
    memberId: string,
    field: K,
    value: PersonnelMember[K]
  ) => {
    const nextList = personnelList.map((m) => {
      if (m.id !== memberId) return m;
      return {
        ...m,
        calculationMode: m.calculationMode || 'law_monthly',
        daysInMonth: period.standardDays,
        [field]: value,
      };
    });
    commitChange(nextList, law, period);
  };

  const handleInlineNumberUpdate = (
    memberId: string,
    field:
      | 'daysWorked'
      | 'paidLeaveDays'
      | 'unpaidAbsenceDays'
      | 'regularHoursWorked'
      | 'overtimeHours'
      | 'holidayHours'
      | 'nightShiftHours'
      | 'latenessMinutes'
      | 'jobResponsibilityAllowance'
      | 'salesCommission'
      | 'bonusAmount'
      | 'transportAllowance'
      | 'advancePayment'
      | 'loanInstallment'
      | 'otherDeductions'
      | 'childrenCount'
      | 'seniorityYears'
      | 'dailyRateOverride'
      | 'hourlyRateOverride',
    rawVal: string
  ) => {
    const num = Math.max(0, Number(rawVal.replace(/[^\d.]/g, '')) || 0);
    const clamped =
      field === 'daysWorked' || field === 'paidLeaveDays' || field === 'unpaidAbsenceDays'
        ? Math.min(period.standardDays, num)
        : num;
    handleMemberFieldUpdate(memberId, field, clamped);
  };

  const handleToggleActive = (memberId: string) => {
    const nextList = personnelList.map((m) =>
      m.id === memberId ? { ...m, isActive: !m.isActive } : m
    );
    commitChange(nextList, law, period);
  };

  const handleSaveEditor = (savedMember: PersonnelMember) => {
    const exists = personnelList.some((m) => m.id === savedMember.id);
    const nextList = exists
      ? personnelList.map((m) => (m.id === savedMember.id ? savedMember : m))
      : [...personnelList, savedMember];
    commitChange(
      nextList,
      law,
      period,
      exists
        ? `حکم و پرونده «${savedMember.fullName}» بروزرسانی شد.`
        : `پرسنل جدید «${savedMember.fullName}» به لیست حقوق اضافه شد.`
    );
    setEditingMember(null);
  };

  const handleConfirmDelete = (memberId: string) => {
    if (personnelList.length <= 1) {
      setInlineNotice('حداقل یک ردیف پرسنلی باید در لیست کارگاه باقی بماند.');
      setConfirmDeleteId(null);
      return;
    }
    const target = personnelList.find((m) => m.id === memberId);
    const nextList = personnelList.filter((m) => m.id !== memberId);
    setConfirmDeleteId(null);
    commitChange(
      nextList,
      law,
      period,
      target ? `پرونده «${target.fullName}» از لیست حذف شد.` : undefined
    );
  };

  const filteredPersonnel = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (personnelList || []).filter((m) => {
      if (unitFilter !== 'all' && m.unit !== unitFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.roleTitle.toLowerCase().includes(q) ||
        (m.personnelCode || '').toLowerCase().includes(q) ||
        (m.nationalCode || '').toLowerCase().includes(q)
      );
    });
  }, [personnelList, unitFilter, searchQuery]);

  const hasLegacyRecords = useMemo(
    () => (personnelList || []).some((m) => m.calculationMode === undefined),
    [personnelList]
  );

  const nextPersonnelCode = useMemo(() => {
    const numericCodes = (personnelList || [])
      .map((m) => parseInt(String(m.personnelCode || '').replace(/[^\d]/g, ''), 10))
      .filter((n) => !Number.isNaN(n) && n > 0);
    const maxCode = numericCodes.length > 0 ? Math.max(...numericCodes) : 100 + personnelList.length;
    return String(maxCode + 1);
  }, [personnelList]);

  const selectedPayslipMember = useMemo(
    () => (payslipMemberId ? personnelList.find((m) => m.id === payslipMemberId) || null : null),
    [payslipMemberId, personnelList]
  );

  const laborCostPerKgImpact =
    monthlyProductionCapacityKg > 0
      ? Math.round(summary.totalAppliedWorkshopPayroll / monthlyProductionCapacityKg)
      : 0;

  const weekdayPersian = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(clock.now);
    } catch {
      return 'امروز';
    }
  }, [clock.now]);

  const jalaliFullDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(clock.now);
    } catch {
      return clock.dateStr;
    }
  }, [clock.now, clock.dateStr]);

  const gregorianFullDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('fa-IR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(clock.now);
    } catch {
      return clock.now.toISOString().slice(0, 10);
    }
  }, [clock.now]);

  const handleTileClick = (id: PayrollDesktopModuleId) => {
    setActiveModule(id);
    if (id === 'contract') {
      setEditingMember('new');
    } else if (editingMember !== null && id !== 'employees') {
      setEditingMember(null);
    }
  };

  const activeTileMeta = LAUNCHER_TILES.find((t) => t.id === activeModule) || LAUNCHER_TILES[0];

  return (
    <div
      dir="rtl"
      className="rounded-2xl overflow-hidden border border-amber-500/70 dark:border-stone-800 shadow-lg text-right text-stone-900 dark:text-stone-100"
    >
      {/* ===================================================================== */}
      {/* GOLDEN ACCOUNTING DESKTOP SHELL (Matching Screenshot Style)           */}
      {/* ===================================================================== */}
      <div className="bg-gradient-to-b from-[#FFAA00] via-[#F7C724] to-[#F4C217] dark:from-stone-900 dark:via-stone-900 dark:to-stone-950">
        {/* Top Narrow Title Strip */}
        <div className="px-4 py-1.5 flex items-center justify-between text-[11px] font-bold text-stone-900/90 dark:text-amber-300">
          <span>
            سامانه جامع حقوق، دستمزد و کارکرد پرسنل — {workshopName} (قانون کار {law.year.toLocaleString('fa-IR')})
          </span>
          <span className="font-mono tabular-nums">
            دوره جاری: {period.monthName} {period.year.toLocaleString('fa-IR')} · {period.standardDays.toLocaleString('fa-IR')} روزه
          </span>
        </div>

        {/* Espresso-Brown Module Menu Ribbon */}
        <div className="px-3 pt-1 bg-[#5D4607] dark:bg-stone-950 border-t border-amber-700/40 dark:border-stone-800 flex items-center gap-1 overflow-x-auto text-[11px] font-semibold">
          {[
            { id: 'employees' as PayrollDesktopModuleId, label: 'اطلاعات پایه و کارمندان' },
            { id: 'attendance' as PayrollDesktopModuleId, label: 'حضور و غیاب و تردد' },
            { id: 'payroll_sheet' as PayrollDesktopModuleId, label: 'حقوق و دستمزد', isPrimaryDesktopTab: true },
            { id: 'insurance_list' as PayrollDesktopModuleId, label: 'لیست بیمه ۳۰٪' },
            { id: 'tax_list' as PayrollDesktopModuleId, label: 'لیست دارایی و مالیات' },
            { id: 'calendar' as PayrollDesktopModuleId, label: 'تقویم کاری و دوره' },
            { id: 'payslip' as PayrollDesktopModuleId, label: 'فیش حقوقی' },
            { id: 'base_info' as PayrollDesktopModuleId, label: 'نرخ قانون کار ۱۴۰۵' },
          ].map((ribbonItem) => {
            const isActive =
              activeModule === ribbonItem.id ||
              (ribbonItem.isPrimaryDesktopTab &&
                !['employees', 'attendance', 'insurance_list', 'tax_list', 'calendar', 'payslip', 'base_info'].includes(activeModule));
            return (
              <button
                key={ribbonItem.id}
                type="button"
                onClick={() => handleTileClick(ribbonItem.id)}
                className={`px-3 py-1.5 rounded-t-md whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#F8CF33] dark:bg-amber-400 text-stone-950 font-extrabold shadow-xs'
                    : 'text-amber-50/95 hover:bg-amber-900/50 dark:text-stone-300 dark:hover:bg-stone-800'
                }`}
              >
                {ribbonItem.label}
              </button>
            );
          })}
          <div className="flex-1" />
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              className="px-3 py-1 mb-0.5 rounded text-amber-100 hover:bg-rose-700/80 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              خروج
            </button>
          )}
        </div>

        {/* Main Golden Desktop Canvas: Icon Launcher Grid + Left Profile & Analog Clock Sidebar */}
        <div className="p-4 sm:p-5 flex flex-col xl:flex-row gap-5 items-stretch">
          {/* Desktop Launcher Icons (Row 1 + Row 2) */}
          <div className="flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Row 1 */}
              <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-11 gap-2">
                {LAUNCHER_TILES.filter((t) => t.row === 1).map((tile) => {
                  const Icon = tile.icon;
                  const active = activeModule === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => handleTileClick(tile.id)}
                      className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-xl transition-all text-center ${
                        active
                          ? 'bg-amber-950/15 dark:bg-amber-400/15 ring-1 ring-amber-950/35 dark:ring-amber-400/50'
                          : 'hover:bg-amber-950/10 dark:hover:bg-stone-800/70'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-b from-white via-stone-50 to-stone-200 dark:from-stone-800 dark:to-stone-900 border border-white/90 dark:border-stone-700 shadow-[0_2px_6px_rgba(93,70,7,0.22)] flex items-center justify-center text-stone-800 dark:text-amber-300 group-hover:-translate-y-0.5 transition-transform">
                        <Icon className="w-6 h-6 stroke-[1.8]" />
                      </div>
                      <span className="text-[11px] leading-tight font-bold text-stone-950 dark:text-stone-100">
                        {tile.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2 */}
              <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-11 gap-2">
                {LAUNCHER_TILES.filter((t) => t.row === 2).map((tile) => {
                  const Icon = tile.icon;
                  const active = activeModule === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => handleTileClick(tile.id)}
                      className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-xl transition-all text-center ${
                        active
                          ? 'bg-amber-950/15 dark:bg-amber-400/15 ring-1 ring-amber-950/35 dark:ring-amber-400/50'
                          : 'hover:bg-amber-950/10 dark:hover:bg-stone-800/70'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-b from-white via-stone-50 to-stone-200 dark:from-stone-800 dark:to-stone-900 border border-white/90 dark:border-stone-700 shadow-[0_2px_6px_rgba(93,70,7,0.22)] flex items-center justify-center text-stone-800 dark:text-amber-300 group-hover:-translate-y-0.5 transition-transform">
                        <Icon className="w-6 h-6 stroke-[1.8]" />
                      </div>
                      <span className="text-[11px] leading-tight font-bold text-stone-950 dark:text-stone-100">
                        {tile.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Desktop Bottom Financial Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-2 tabular-nums">
              <div className="bg-white/90 dark:bg-stone-800/90 backdrop-blur-xs rounded-xl border border-white dark:border-stone-700 px-3 py-2.5">
                <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                  پرسنل فعال / کارکرد
                </div>
                <div className="text-sm font-extrabold font-mono text-stone-950 dark:text-white mt-0.5">
                  {summary.activeEmployees.toLocaleString('fa-IR')} نفر ·{' '}
                  {summary.totalDaysWorked.toLocaleString('fa-IR')} روز
                </div>
              </div>
              <div className="bg-white/90 dark:bg-stone-800/90 backdrop-blur-xs rounded-xl border border-white dark:border-stone-700 px-3 py-2.5">
                <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                  جمع ناخالص حقوق و مزایا
                </div>
                <div className="text-sm font-extrabold font-mono text-stone-950 dark:text-white mt-0.5">
                  {fmt(summary.totalGrossEarnings)} {unitLabel}
                </div>
              </div>
              <div className="bg-white/90 dark:bg-stone-800/90 backdrop-blur-xs rounded-xl border border-white dark:border-stone-700 px-3 py-2.5">
                <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                  بیمه ۳۰٪ و مالیات {law.year.toLocaleString('fa-IR')}
                </div>
                <div className="text-sm font-extrabold font-mono text-indigo-800 dark:text-indigo-300 mt-0.5">
                  {fmt(summary.totalSocialSecurity30Percent + summary.totalIncomeTax)} {unitLabel}
                </div>
              </div>
              <div className="bg-stone-900 dark:bg-emerald-950 text-white rounded-xl border border-stone-800 dark:border-emerald-800 px-3 py-2.5">
                <div className="text-[10px] font-bold text-amber-300">
                  خالص پرداختی / سهم در تولید
                </div>
                <div className="text-sm font-extrabold font-mono mt-0.5">
                  {fmt(summary.totalNetPayable)} {unitLabel}{' '}
                  <span className="text-[10px] font-normal text-stone-300">
                    ({laborCostPerKgImpact.toLocaleString('fa-IR')} ت/ک)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Left Desktop Sidebar: System Manager Avatar + Analog Clock + Jalali/Gregorian Dates */}
          <div className="xl:w-52 shrink-0 flex flex-row xl:flex-col items-center justify-between xl:justify-start gap-4 xl:border-r xl:border-amber-950/15 dark:xl:border-stone-800 xl:pr-4 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-b from-white to-stone-100 dark:from-stone-800 dark:to-stone-900 border-2 border-white dark:border-stone-700 shadow-md flex items-center justify-center text-stone-600 dark:text-amber-300">
                <UserRound className="w-14 h-14 stroke-[1.5]" />
              </div>
              <span className="text-xs font-extrabold text-stone-950 dark:text-stone-100">
                مدیر سیستم
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <AnalogDesktopClock date={clock.now} />
              <div className="text-xs font-extrabold text-stone-950 dark:text-amber-200 mt-1">
                {weekdayPersian}
              </div>
              <div className="text-[11px] font-bold text-stone-900/90 dark:text-stone-300 tabular-nums">
                {jalaliFullDate}
              </div>
              <div className="text-[11px] font-semibold text-stone-800/80 dark:text-stone-400 tabular-nums">
                {gregorianFullDate}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 w-full max-w-[180px]">
              <button
                type="button"
                onClick={() => {
                  setActiveModule('employees');
                  setEditingMember('new');
                }}
                className="w-full px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-stone-950 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>ثبت کارمند جدید</span>
              </button>
              <button
                type="button"
                onClick={() => exportPayrollLedgerCsv(personnelList, law, period)}
                className="w-full px-3 py-1.5 rounded-lg bg-white/90 hover:bg-white dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 border border-stone-300/80 dark:border-stone-700 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>خروجی اکسل لیست</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ACTIVE ACCOUNTING MODULE WORKSPACE PANEL                              */}
      {/* ===================================================================== */}
      <div className="bg-stone-50 dark:bg-stone-950 p-4 sm:p-5 space-y-4">
        {/* Notices & Migration */}
        {inlineNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
            <span>{inlineNotice}</span>
            <button
              type="button"
              onClick={() => setInlineNotice(null)}
              className="text-emerald-700 dark:text-emerald-300 text-[11px] underline"
            >
              بستن
            </button>
          </div>
        )}

        {hasLegacyRecords && (
          <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-amber-950 dark:text-amber-200">
              <span className="font-bold">تطبیق داده‌های قبلی: </span>
              برخی پرسنل قبلی با مبلغ ثابت ذخیره شده‌اند. برای اعمال خودکار حق مسکن، بن، تاهل، اولاد، سنوات و بیمه ۱۴۰۵ کلیک کنید.
            </div>
            <button
              type="button"
              onClick={handleUpgradeLegacyTo1405}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              تبدیل به قانون کار ۱۴۰۵
            </button>
          </div>
        )}

        {/* Active Module Window Header */}
        <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center justify-center text-amber-800 dark:text-amber-300">
              <activeTileMeta.icon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-stone-950 dark:text-white">
                بخش فعال: {activeTileMeta.label}
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                کلیه تغییرات مستقیماً در حقوق دوره {period.monthName} {period.year.toLocaleString('fa-IR')} و بهای تمام‌شده محصولات کارگاه اعمال می‌شوند.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['employees', 'payroll_sheet', 'attendance', 'benefits', 'deductions', 'leave', 'mission', 'bonus_penalty'].includes(
              activeModule
            )) && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجوی نام یا کد پرسنلی..."
                    className="pr-8 pl-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs w-44 sm:w-52"
                  />
                </div>
                <select
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value as 'all' | PersonnelUnit)}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-semibold"
                >
                  <option value="all">همه واحدها ({personnelList.length})</option>
                  {Object.entries(PERSONNEL_UNIT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </>
            )}
            <button
              type="button"
              onClick={() => setEditingMember('new')}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>حکم / پرسنل جدید</span>
            </button>
          </div>
        </div>

        {/* Employee Contract Editor Drawer/Panel */}
        {editingMember !== null && (
          <EmployeePayrollEditor
            initialMember={editingMember === 'new' ? null : editingMember}
            laborLaw={law}
            period={period}
            nextPersonnelCode={nextPersonnelCode}
            onSave={handleSaveEditor}
            onCancel={() => setEditingMember(null)}
          />
        )}

        {/* =================================================================== */}
        {/* MODULE: اطلاعات پایه (Base Info / 1405 Labor Law Settings)         */}
        {/* =================================================================== */}
        {activeModule === 'base_info' && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200 dark:border-stone-800">
              <div>
                <h4 className="text-sm font-extrabold">
                  اطلاعات پایه و بخشنامه دستمزد قانون کار سال {law.year.toLocaleString('fa-IR')}
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  مبالغ پایه به تومان بوده و بلافاصله روی کل کارمندان و بهای تمام‌شده تولید اعمال می‌شوند.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetLawDefaults}
                className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازگردانی نرخ‌های مصوب رسمی ۱۴۰۵</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
              {[
                { key: 'dailyMinWage' as const, label: 'حداقل دستمزد روزانه (تومان)', hint: '۱۴۰۵: ۵۵۴,۱۸۵ تومان (۳۰ روز: ۱۶,۶۲۵,۵۵۰)' },
                { key: 'monthlyHousingAllowance' as const, label: 'حق مسکن ماهانه (تومان)', hint: '۱۴۰۵: ۳,۰۰۰,۰۰۰ تومان' },
                { key: 'monthlyGroceryAllowance' as const, label: 'بن خواربار کارگری ماهانه (تومان)', hint: '۱۴۰۵: ۲,۲۰۰,۰۰۰ تومان' },
                { key: 'monthlyMaritalAllowance' as const, label: 'حق تأهل ماهانه (تومان)', hint: '۱۴۰۵: ۵۰۰,۰۰۰ تومان' },
                { key: 'monthlyChildAllowancePerChild' as const, label: 'حق اولاد هر فرزند (تومان)', hint: '۱۴۰۵: ۱,۶۶۲,۵۵۵ تومان' },
                { key: 'monthlyAnnualSeniorityBase' as const, label: 'پایه سنوات سالانه (تومان در ماه)', hint: '۱۴۰۵: ۵۰۰,۰۰۰ تومان به ازای هر سال' },
                { key: 'employeeInsuranceRatePercent' as const, label: 'بیمه سهم کارگر (٪)', hint: 'تامین اجتماعی: ۷٪' },
                { key: 'employerInsuranceRatePercent' as const, label: 'بیمه سهم کارفرما (٪)', hint: 'تامین اجتماعی: ۲۰٪' },
                { key: 'unemploymentInsuranceRatePercent' as const, label: 'بیمه بیکاری کارفرما (٪)', hint: 'تامین اجتماعی: ۳٪' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="p-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40"
                >
                  <label className="block font-bold text-stone-800 dark:text-stone-200 mb-1">
                    {item.label}
                  </label>
                  <input
                    type="number"
                    value={law[item.key]}
                    onChange={(e) => handleLawFieldChange(item.key, Number(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono font-bold"
                  />
                  <div className="text-[10px] text-stone-500 mt-1">{item.hint}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MODULE: تقویم کاری (Work Calendar & Period Settings)                */}
        {/* =================================================================== */}
        {activeModule === 'calendar' && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 space-y-5 text-xs">
            <h4 className="text-sm font-extrabold pb-2 border-b border-stone-200 dark:border-stone-800">
              تقویم کاری، دوره پرداخت و ضرایب ساعات کار
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div>
                <label className="block font-bold mb-1">ماه دوره</label>
                <select
                  value={period.monthIndex}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    const found = PERSIAN_MONTHS.find((m) => m.index === idx);
                    handlePeriodChange({
                      monthIndex: idx,
                      monthName: found?.name || period.monthName,
                      standardDays: found?.defaultDays || period.standardDays,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-semibold"
                >
                  {PERSIAN_MONTHS.map((m) => (
                    <option key={m.index} value={m.index}>
                      {m.name} ({m.defaultDays} روزه)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">سال مالی</label>
                <input
                  type="number"
                  value={period.year}
                  onChange={(e) =>
                    handlePeriodChange({ year: Math.max(1400, Number(e.target.value) || 1405) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">تعداد روز استاندارد ماه</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[29, 30, 31].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handlePeriodChange({ standardDays: d })}
                      className={`py-2 rounded-lg border font-mono font-bold ${
                        period.standardDays === d
                          ? 'bg-amber-500 text-stone-950 border-amber-600'
                          : 'border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950'
                      }`}
                    >
                      {d.toLocaleString('fa-IR')} روز
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">واحد پولی نمایش لیست</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'toman' as const, label: 'تومان' },
                    { id: 'rial' as const, label: 'ریال' },
                  ].map((curr) => (
                    <button
                      key={curr.id}
                      type="button"
                      onClick={() => handlePeriodChange({ currencyDisplay: curr.id })}
                      className={`py-2 rounded-lg border font-bold ${
                        period.currencyDisplay === curr.id
                          ? 'bg-stone-900 dark:bg-amber-400 text-white dark:text-stone-950 border-stone-900'
                          : 'border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950'
                      }`}
                    >
                      {curr.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">ساعت کار موظفی ماهانه</label>
                <input
                  type="number"
                  value={law.standardMonthlyHours}
                  onChange={(e) =>
                    handleLawFieldChange('standardMonthlyHours', Number(e.target.value) || 220)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">ضریب اضافه‌کار عادی</label>
                <input
                  type="number"
                  step="0.05"
                  value={law.overtimeMultiplier}
                  onChange={(e) =>
                    handleLawFieldChange('overtimeMultiplier', Number(e.target.value) || 1.4)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">ضریب تعطیل‌کاری / جمعه‌کاری</label>
                <input
                  type="number"
                  step="0.05"
                  value={law.holidayMultiplier}
                  onChange={(e) =>
                    handleLawFieldChange('holidayMultiplier', Number(e.target.value) || 1.4)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">فوق‌العاده شب‌کاری (۰.۳۵ = ۳۵٪)</label>
                <input
                  type="number"
                  step="0.05"
                  value={law.nightShiftMultiplier}
                  onChange={(e) =>
                    handleLawFieldChange('nightShiftMultiplier', Number(e.target.value) || 0.35)
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MODULE: روش‌های محاسباتی (Calculation Methods & Costing Basis)     */}
        {/* =================================================================== */}
        {activeModule === 'methods' && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-stone-200 dark:border-stone-800">
              <div>
                <label className="block font-extrabold mb-1.5">
                  مبنای ثبت هزینه پرسنل در بهای تمام‌شده محصولات کارگاه
                </label>
                <select
                  value={period.costingBasis}
                  onChange={(e) =>
                    handlePeriodChange({ costingBasis: e.target.value as PayrollCostingBasis })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-bold"
                >
                  {Object.entries(COSTING_BASIS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={law.prorateAllowancesByDaysWorked}
                    onChange={(e) =>
                      handleLawFieldChange('prorateAllowancesByDaysWorked', e.target.checked)
                    }
                    className="w-4 h-4 rounded text-amber-600"
                  />
                  <span>تناسب بن، حق مسکن و تاهل با روزهای کارکرد واقعی</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={law.deductTwoSeventhEmployeeInsuranceFromTax}
                    onChange={(e) =>
                      handleLawFieldChange(
                        'deductTwoSeventhEmployeeInsuranceFromTax',
                        e.target.checked
                      )
                    }
                    className="w-4 h-4 rounded text-amber-600"
                  />
                  <span>کسر معافیت ۲/۷ بیمه سهم کارگر پیش از محاسبه مالیات</span>
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-right tabular-nums">
                <thead className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">پرسنل</th>
                    <th className="py-2.5 px-2 font-bold">روش محاسبه فعال</th>
                    <th className="py-2.5 px-2 font-bold text-center">مزد روزانه (تومان)</th>
                    <th className="py-2.5 px-2 font-bold text-center">نرخ ساعتی (تومان)</th>
                    <th className="py-2.5 px-2 font-bold text-center">بیمه‌پذیر / مالیات</th>
                    <th className="py-2.5 px-3 font-bold text-left">مبلغ منعکس در کارگاه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {personnelList.map((m) => {
                    const b = byId[m.id];
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-bold">
                          {m.fullName}
                          <div className="text-[10px] font-normal text-stone-500">{m.roleTitle}</div>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={b.calculationMode}
                            onChange={(e) =>
                              handleMemberFieldUpdate(
                                m.id,
                                'calculationMode',
                                e.target.value as PayrollCalculationMode
                              )
                            }
                            className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-semibold"
                          >
                            {Object.entries(CALCULATION_MODE_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input
                            type="number"
                            value={m.dailyRateOverride ?? b.effectiveDailyWage}
                            onChange={(e) =>
                              handleInlineNumberUpdate(m.id, 'dailyRateOverride', e.target.value)
                            }
                            className="w-28 px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <input
                            type="number"
                            value={m.hourlyRateOverride ?? b.effectiveHourlyWage}
                            onChange={(e) =>
                              handleInlineNumberUpdate(m.id, 'hourlyRateOverride', e.target.value)
                            }
                            className="w-24 px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                          />
                        </td>
                        <td className="py-2 px-2 text-center space-x-2 space-x-reverse">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={m.hasInsurance !== false}
                              onChange={(e) =>
                                handleMemberFieldUpdate(m.id, 'hasInsurance', e.target.checked)
                              }
                            />
                            <span>بیمه</span>
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={m.hasTax !== false}
                              onChange={(e) =>
                                handleMemberFieldUpdate(m.id, 'hasTax', e.target.checked)
                              }
                            />
                            <span>مالیات</span>
                          </label>
                        </td>
                        <td className="py-2.5 px-3 text-left font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                          {fmt(b.appliedWorkshopCost)} {unitLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MODULE: جدول مالیاتی (1405 Tax Brackets & Table)                    */}
        {/* =================================================================== */}
        {activeModule === 'tax_table' && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-xs tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200 dark:border-stone-800">
              <div>
                <h4 className="text-sm font-extrabold">
                  جدول پلکانی مالیات حقوق و دستمزد سال {law.year.toLocaleString('fa-IR')}
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  سقف معافیت قانونی ماهانه: {law.taxMonthlyExemption.toLocaleString('fa-IR')} تومان
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="font-bold">تغییر سقف معافیت ماهانه (تومان):</label>
                <input
                  type="number"
                  value={law.taxMonthlyExemption}
                  onChange={(e) =>
                    handleLawFieldChange('taxMonthlyExemption', Number(e.target.value) || 0)
                  }
                  className="w-36 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
              {[
                { range: 'تا ۴۰ میلیون تومان', rate: 'معاف (۰٪)', tone: 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800' },
                { range: '۴۰ تا ۸۰ میلیون', rate: '۱۰ درصد', tone: 'border-stone-200 bg-stone-50 dark:bg-stone-800/50 dark:border-stone-700' },
                { range: '۸۰ تا ۱۰۰ میلیون', rate: '۱۵ درصد', tone: 'border-stone-200 bg-stone-50 dark:bg-stone-800/50 dark:border-stone-700' },
                { range: '۱۰۰ تا ۱۲۰ میلیون', rate: '۲۰ درصد', tone: 'border-stone-200 bg-stone-50 dark:bg-stone-800/50 dark:border-stone-700' },
                { range: '۱۲۰ تا ۱۴۰ میلیون', rate: '۲۵ درصد', tone: 'border-stone-200 bg-stone-50 dark:bg-stone-800/50 dark:border-stone-700' },
                { range: 'مازاد ۱۴۰ میلیون', rate: '۳۰ درصد', tone: 'border-rose-200 bg-rose-50/60 dark:bg-rose-950/30 dark:border-rose-900' },
              ].map((b) => (
                <div key={b.range} className={`p-3 rounded-xl border ${b.tone}`}>
                  <div className="text-stone-600 dark:text-stone-400">{b.range}</div>
                  <div className="font-extrabold text-sm mt-1">{b.rate}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MODULE: لیست بیمه (SSO 30%) & لیست دارایی (Tax Ministry Report)    */}
        {/* =================================================================== */}
        {(activeModule === 'insurance_list' || activeModule === 'tax_list') && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h4 className="font-extrabold">
                  {activeModule === 'insurance_list'
                    ? 'لیست بیمه تامین اجتماعی (۷٪ کارگر + ۲۰٪ کارفرما + ۳٪ بیمه بیکاری)'
                    : `لیست دارایی و مالیات بر درآمد حقوق سال ${law.year.toLocaleString('fa-IR')}`}
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  جمع پرداختی سازمان تامین اجتماعی: {fmt(summary.totalSocialSecurity30Percent)} {unitLabel} · جمع مالیات دارایی: {fmt(summary.totalIncomeTax)} {unitLabel}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-right tabular-nums">
                <thead className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">نام و نام خانوادگی</th>
                    <th className="py-2.5 px-2 font-bold">کد ملی / شماره بیمه</th>
                    <th className="py-2.5 px-2 font-bold text-left">مزد مشمول بیمه</th>
                    <th className="py-2.5 px-2 font-bold text-left">۷٪ کارگر</th>
                    <th className="py-2.5 px-2 font-bold text-left">۲۳٪ کارفرما</th>
                    <th className="py-2.5 px-2 font-bold text-left">جمع بیمه ۳۰٪</th>
                    <th className="py-2.5 px-2 font-bold text-left">درآمد مشمول مالیات</th>
                    <th className="py-2.5 px-3 font-bold text-left">مالیات قابل پرداخت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {personnelList
                    .filter((m) => m.isActive)
                    .map((m) => {
                      const b = byId[m.id];
                      return (
                        <tr key={m.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                          <td className="py-2.5 px-3 font-bold">
                            {m.fullName}
                            <div className="text-[10px] font-normal text-stone-500">{m.roleTitle}</div>
                          </td>
                          <td className="py-2.5 px-2 font-mono text-stone-600 dark:text-stone-400">
                            {m.nationalCode || '—'} · {m.insuranceNumber || '—'}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono">{fmt(b.insurableEarnings)}</td>
                          <td className="py-2.5 px-2 text-left font-mono text-rose-700 dark:text-rose-400">
                            {fmt(b.employeeInsurance)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono">
                            {fmt(b.totalEmployerInsurance23Percent)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono font-bold text-indigo-800 dark:text-indigo-300">
                            {fmt(b.employeeInsurance + b.totalEmployerInsurance23Percent)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono">{fmt(b.taxableEarnings)}</td>
                          <td className="py-2.5 px-3 text-left font-mono font-bold text-amber-800 dark:text-amber-300">
                            {fmt(b.incomeTax)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* MODULE: فیش حقوقی (Payslip Cards Grid)                             */}
        {/* =================================================================== */}
        {activeModule === 'payslip' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 tabular-nums">
            {filteredPersonnel.map((m) => {
              const b = byId[m.id];
              return (
                <div
                  key={m.id}
                  className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sm">{m.fullName}</div>
                      <div className="text-[11px] text-stone-500">{m.roleTitle}</div>
                    </div>
                    <span className="font-mono text-[11px] text-stone-400">
                      #{m.personnelCode || m.id}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs border-y border-stone-100 dark:border-stone-800 py-2.5">
                    <div className="flex justify-between">
                      <span className="text-stone-500">جمع ناخالص:</span>
                      <span className="font-mono font-bold">
                        {fmt(b.grossEarnings)} {unitLabel}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">جمع کسورات:</span>
                      <span className="font-mono text-rose-600">
                        -{fmt(b.totalDeductions)} {unitLabel}
                      </span>
                    </div>
                    <div className="flex justify-between font-extrabold text-emerald-700 dark:text-emerald-400">
                      <span>خالص پرداختی:</span>
                      <span className="font-mono">
                        {fmt(b.netPayable)} {unitLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayslipMemberId(m.id)}
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>مشاهده و چاپ فیش حقوقی</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* =================================================================== */}
        {/* FOCUSED / MASTER INTERACTIVE TABLES FOR ALL REMAINING TILES        */}
        {/* =================================================================== */}
        {['employees', 'payroll_sheet', 'attendance', 'benefits', 'deductions', 'leave', 'mission', 'bonus_penalty', 'contract'].includes(
          activeModule
        ) && (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            {filteredPersonnel.length === 0 ? (
              <div className="p-10 text-center space-y-3 text-xs text-stone-500">
                <p>پرسنلی مطابق جستجوی شما یافت نشد.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setUnitFilter('all');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-stone-950 font-bold"
                >
                  نمایش همه پرسنل
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-right tabular-nums border-collapse">
                  <thead className="bg-stone-100 dark:bg-stone-800/90 text-stone-700 dark:text-stone-200 border-b border-stone-200 dark:border-stone-700">
                    <tr>
                      <th className="py-2.5 px-2.5 font-bold text-center">فعال</th>
                      <th className="py-2.5 px-2.5 font-bold">نام و سمت پرسنل</th>

                      {/* Attendance / Master Sheet Columns */}
                      {['attendance', 'payroll_sheet', 'employees', 'contract'].includes(activeModule) && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">کارکرد (روز/س)</th>
                          <th className="py-2.5 px-2 font-bold text-center">اضافه‌کار (س)</th>
                          <th className="py-2.5 px-2 font-bold text-center">تعطیل‌کاری (س)</th>
                        </>
                      )}

                      {activeModule === 'attendance' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">شب‌کاری (س)</th>
                          <th className="py-2.5 px-2 font-bold text-center">تاخیر (دقیقه)</th>
                        </>
                      )}

                      {/* Benefits Columns */}
                      {activeModule === 'benefits' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">سنوات (سال)</th>
                          <th className="py-2.5 px-2 font-bold text-center">فرزندان</th>
                          <th className="py-2.5 px-2 font-bold text-center">حق سرپرستی/تخصصی</th>
                          <th className="py-2.5 px-2 font-bold text-left">مسکن + بن + تاهل + اولاد</th>
                        </>
                      )}

                      {/* Deductions Columns */}
                      {activeModule === 'deductions' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">مساعده (تومان)</th>
                          <th className="py-2.5 px-2 font-bold text-center">قسط وام (تومان)</th>
                          <th className="py-2.5 px-2 font-bold text-center">سایر کسورات (تومان)</th>
                          <th className="py-2.5 px-2 font-bold text-left">بیمه۷٪ + مالیات</th>
                        </>
                      )}

                      {/* Leave Columns */}
                      {activeModule === 'leave' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">مرخصی با حقوق (روز)</th>
                          <th className="py-2.5 px-2 font-bold text-center">غیبت بدون حقوق (روز)</th>
                          <th className="py-2.5 px-2 font-bold text-center">کارکرد موثر نهایی</th>
                        </>
                      )}

                      {/* Mission Columns */}
                      {activeModule === 'mission' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">حق مأموریت / ایاب‌وذهاب</th>
                          <th className="py-2.5 px-2 font-bold text-center">پورسانت فروش / مأموریت</th>
                        </>
                      )}

                      {/* Bonus & Penalty Columns */}
                      {activeModule === 'bonus_penalty' && (
                        <>
                          <th className="py-2.5 px-2 font-bold text-center">پورسانت فروش</th>
                          <th className="py-2.5 px-2 font-bold text-center">پاداش و کارانه</th>
                          <th className="py-2.5 px-2 font-bold text-center">کسر تاخیر (دقیقه)</th>
                        </>
                      )}

                      <th className="py-2.5 px-2 font-bold text-left">حقوق پایه</th>
                      <th className="py-2.5 px-2 font-bold text-left">جمع ناخالص</th>
                      <th className="py-2.5 px-2 font-bold text-left">خالص پرداختی</th>
                      <th className="py-2.5 px-2 font-bold text-left">بهای کارفرما (+۲۳٪)</th>
                      <th className="py-2.5 px-2.5 font-bold text-center">فیش / حکم</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {filteredPersonnel.map((m) => {
                      const b = byId[m.id];
                      const isDeleting = confirmDeleteId === m.id;
                      const statutorySum =
                        b.housingAllowance + b.groceryAllowance + b.maritalAllowance + b.childAllowance + b.seniorityPay;
                      return (
                        <tr
                          key={m.id}
                          className={`hover:bg-amber-50/40 dark:hover:bg-stone-800/40 transition-colors ${
                            !m.isActive ? 'opacity-55 bg-stone-50/50 dark:bg-stone-950/30' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(m.id)}
                              className={`w-5 h-5 rounded inline-flex items-center justify-center border ${
                                m.isActive
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'border-stone-300 dark:border-stone-700 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </button>
                          </td>

                          <td className="py-2.5 px-2.5 min-w-[175px]">
                            <div className="font-bold text-stone-900 dark:text-stone-100">
                              {m.fullName}
                              {m.personnelCode && (
                                <span className="mr-1.5 text-[10px] font-mono font-normal text-stone-400">
                                  #{m.personnelCode}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-stone-500">
                              {m.roleTitle} · {PERSONNEL_UNIT_LABELS[m.unit] || m.unit}
                            </div>
                          </td>

                          {['attendance', 'payroll_sheet', 'employees', 'contract'].includes(activeModule) && (
                            <>
                              <td className="py-2 px-2 text-center">
                                {b.calculationMode === 'hourly' ? (
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={400}
                                      value={m.regularHoursWorked ?? 0}
                                      onChange={(e) =>
                                        handleInlineNumberUpdate(m.id, 'regularHoursWorked', e.target.value)
                                      }
                                      className="w-14 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                    />
                                    <span className="text-[10px] text-stone-400">س</span>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={period.standardDays}
                                      value={m.daysWorked ?? period.standardDays}
                                      onChange={(e) =>
                                        handleInlineNumberUpdate(m.id, 'daysWorked', e.target.value)
                                      }
                                      className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                    />
                                    <span className="text-[10px] text-stone-400">ر</span>
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={m.overtimeHours ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'overtimeHours', e.target.value)
                                  }
                                  className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={m.holidayHours ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'holidayHours', e.target.value)
                                  }
                                  className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                            </>
                          )}

                          {activeModule === 'attendance' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step="0.5"
                                  value={m.nightShiftHours ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'nightShiftHours', e.target.value)
                                  }
                                  className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={m.latenessMinutes ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'latenessMinutes', e.target.value)
                                  }
                                  className="w-14 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                            </>
                          )}

                          {activeModule === 'benefits' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={35}
                                  value={m.seniorityYears ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'seniorityYears', e.target.value)
                                  }
                                  className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  value={m.childrenCount ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'childrenCount', e.target.value)
                                  }
                                  className="w-12 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.jobResponsibilityAllowance ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(
                                      m.id,
                                      'jobResponsibilityAllowance',
                                      e.target.value
                                    )
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-left font-mono text-stone-700 dark:text-stone-300">
                                {fmt(statutorySum)}
                              </td>
                            </>
                          )}

                          {activeModule === 'deductions' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.advancePayment ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'advancePayment', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.loanInstallment ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'loanInstallment', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={50000}
                                  value={m.otherDeductions ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'otherDeductions', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-left font-mono text-rose-700 dark:text-rose-400">
                                {fmt(b.employeeInsurance + b.incomeTax)}
                              </td>
                            </>
                          )}

                          {activeModule === 'leave' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={period.standardDays}
                                  value={m.paidLeaveDays ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'paidLeaveDays', e.target.value)
                                  }
                                  className="w-14 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={period.standardDays}
                                  value={m.unpaidAbsenceDays ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'unpaidAbsenceDays', e.target.value)
                                  }
                                  className="w-14 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold">
                                {b.effectivePaidDays.toLocaleString('fa-IR')} روز
                              </td>
                            </>
                          )}

                          {activeModule === 'mission' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.transportAllowance ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'transportAllowance', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.salesCommission ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'salesCommission', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                            </>
                          )}

                          {activeModule === 'bonus_penalty' && (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.salesCommission ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'salesCommission', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  step={100000}
                                  value={m.bonusAmount ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'bonusAmount', e.target.value)
                                  }
                                  className="w-24 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-left"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={m.latenessMinutes ?? 0}
                                  onChange={(e) =>
                                    handleInlineNumberUpdate(m.id, 'latenessMinutes', e.target.value)
                                  }
                                  className="w-16 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono text-center"
                                />
                              </td>
                            </>
                          )}

                          <td className="py-2.5 px-2 text-left font-mono font-semibold whitespace-nowrap">
                            {fmt(b.baseSalary)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono font-bold whitespace-nowrap">
                            {fmt(b.grossEarnings)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono font-extrabold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {fmt(b.netPayable)}
                          </td>
                          <td className="py-2.5 px-2 text-left font-mono font-bold text-indigo-800 dark:text-indigo-300 whitespace-nowrap">
                            {fmt(b.totalEmployerCost)}
                          </td>

                          <td className="py-2 px-2.5 text-center whitespace-nowrap">
                            {isDeleting ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelete(m.id)}
                                  className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                                >
                                  تایید حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 text-[10px]"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPayslipMemberId(m.id)}
                                  className="px-2 py-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 hover:bg-amber-100 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>فیش</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMember(m)}
                                  className="p-1.5 rounded-md text-stone-500 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                                  title="حکم کارگزینی و جزئیات"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(m.id)}
                                  className="p-1.5 rounded-md text-stone-500 hover:text-rose-600 hover:bg-stone-100 dark:hover:bg-stone-800"
                                  title="حذف پرسنل"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot className="bg-stone-100 dark:bg-stone-800/90 border-t-2 border-stone-300 dark:border-stone-700 font-extrabold">
                    <tr>
                      <td colSpan={100} className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] tabular-nums">
                          <span>
                            جمع کل پرسنل فعال ({summary.activeEmployees.toLocaleString('fa-IR')} نفر) — مبنای هزینه تولید:{' '}
                            {COSTING_BASIS_LABELS[period.costingBasis]}
                          </span>
                          <div className="flex flex-wrap items-center gap-4 font-mono">
                            <span>ناخالص: {fmt(summary.totalGrossEarnings)} {unitLabel}</span>
                            <span className="text-emerald-800 dark:text-emerald-300">
                              خالص: {fmt(summary.totalNetPayable)} {unitLabel}
                            </span>
                            <span className="text-indigo-800 dark:text-indigo-300">
                              بهای کارفرما: {fmt(summary.totalEmployerCost)} {unitLabel}
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Printable Official Payslip Modal */}
      <PayslipPrintModal
        member={selectedPayslipMember}
        breakdown={selectedPayslipMember ? byId[selectedPayslipMember.id] : null}
        laborLaw={law}
        period={period}
        workshopName={workshopName}
        onClose={() => setPayslipMemberId(null)}
      />
    </div>
  );
};
