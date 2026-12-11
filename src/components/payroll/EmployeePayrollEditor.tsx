import React, { useMemo, useState } from 'react';
import {
  LaborLawConfig,
  PayrollCalculationMode,
  PayrollPeriodConfig,
  PersonnelMember,
  PersonnelUnit,
} from '../../types/vermicompost';
import {
  CALCULATION_MODE_LABELS,
  calculateEmployeePayroll,
  formatPayrollAmount,
  getPayrollUnitLabel,
  PAYROLL_ROLE_PRESETS,
  PERSONNEL_UNIT_LABELS,
  RolePresetTemplate,
} from '../../utils/iranPayrollEngine';
import { Check, Sparkles, X, Calculator } from 'lucide-react';

interface EmployeePayrollEditorProps {
  initialMember: PersonnelMember | null;
  laborLaw: LaborLawConfig;
  period: PayrollPeriodConfig;
  nextPersonnelCode: string;
  onSave: (member: PersonnelMember) => void;
  onCancel: () => void;
}

export const EmployeePayrollEditor: React.FC<EmployeePayrollEditorProps> = ({
  initialMember,
  laborLaw,
  period,
  nextPersonnelCode,
  onSave,
  onCancel,
}) => {
  const isNew = !initialMember;
  const [formError, setFormError] = useState<string | null>(null);

  const [draft, setDraft] = useState<PersonnelMember>(() => {
    if (initialMember) {
      const isLegacy = initialMember.calculationMode === undefined;
      return {
        ...initialMember,
        calculationMode: initialMember.calculationMode || (isLegacy ? 'fixed_agreed' : 'law_monthly'),
        daysInMonth: initialMember.daysInMonth || period.standardDays,
        daysWorked: initialMember.daysWorked ?? (initialMember.daysInMonth || period.standardDays),
        paidLeaveDays: initialMember.paidLeaveDays ?? 0,
        unpaidAbsenceDays: initialMember.unpaidAbsenceDays ?? 0,
        maritalStatus: initialMember.maritalStatus || 'single',
        childrenCount: initialMember.childrenCount ?? 0,
        seniorityYears: initialMember.seniorityYears ?? 1,
        dailyRateOverride: initialMember.dailyRateOverride ?? laborLaw.dailyMinWage,
        hourlyRateOverride:
          initialMember.hourlyRateOverride ??
          Math.round(laborLaw.dailyMinWage / laborLaw.standardDailyHours),
        fixedAgreedSalary:
          initialMember.fixedAgreedSalary ?? (isLegacy ? initialMember.monthlySalary : 22000000),
        regularHoursWorked: initialMember.regularHoursWorked ?? 176,
        overtimeHours: initialMember.overtimeHours ?? 0,
        holidayHours: initialMember.holidayHours ?? 0,
        nightShiftHours: initialMember.nightShiftHours ?? 0,
        latenessMinutes: initialMember.latenessMinutes ?? 0,
        jobResponsibilityAllowance: initialMember.jobResponsibilityAllowance ?? 0,
        salesCommission: initialMember.salesCommission ?? 0,
        bonusAmount: initialMember.bonusAmount ?? 0,
        transportAllowance: initialMember.transportAllowance ?? 0,
        advancePayment: initialMember.advancePayment ?? 0,
        loanInstallment: initialMember.loanInstallment ?? 0,
        otherDeductions: initialMember.otherDeductions ?? 0,
        hasInsurance: isLegacy ? false : initialMember.hasInsurance !== false,
        hasTax: isLegacy ? false : initialMember.hasTax !== false,
      };
    }
    return {
      id: `per-${Date.now()}`,
      personnelCode: nextPersonnelCode,
      fullName: '',
      roleTitle: '',
      unit: 'packaging',
      monthlySalary: 0,
      isActive: true,
      hireDate: new Date().toLocaleDateString('fa-IR'),
      calculationMode: 'law_monthly',
      maritalStatus: 'single',
      childrenCount: 0,
      seniorityYears: 1,
      daysInMonth: period.standardDays,
      daysWorked: period.standardDays,
      paidLeaveDays: 0,
      unpaidAbsenceDays: 0,
      dailyRateOverride: laborLaw.dailyMinWage,
      hourlyRateOverride: Math.round(laborLaw.dailyMinWage / laborLaw.standardDailyHours),
      fixedAgreedSalary: 22000000,
      regularHoursWorked: 176,
      overtimeHours: 0,
      holidayHours: 0,
      nightShiftHours: 0,
      latenessMinutes: 0,
      jobResponsibilityAllowance: 0,
      salesCommission: 0,
      bonusAmount: 0,
      transportAllowance: 1000000,
      advancePayment: 0,
      loanInstallment: 0,
      otherDeductions: 0,
      hasInsurance: true,
      hasTax: true,
    };
  });

  const liveBreakdown = useMemo(
    () => calculateEmployeePayroll(draft, laborLaw, period),
    [draft, laborLaw, period]
  );

  const fmt = (val: number) => formatPayrollAmount(val, period.currencyDisplay);
  const unitLabel = getPayrollUnitLabel(period.currencyDisplay);

  const updateNum = (field: keyof PersonnelMember, raw: string) => {
    const cleaned = raw.replace(/[^\d.]/g, '');
    const num = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
    setDraft((prev) => ({ ...prev, [field]: num }));
  };

  const applyPreset = (preset: RolePresetTemplate) => {
    setDraft((prev) => ({
      ...prev,
      roleTitle: preset.roleTitle,
      unit: preset.unit,
      calculationMode: preset.calculationMode,
      dailyRateOverride: preset.dailyRateMultiplier
        ? Math.round(laborLaw.dailyMinWage * preset.dailyRateMultiplier)
        : laborLaw.dailyMinWage,
      hourlyRateOverride:
        preset.hourlyRateOverride ||
        Math.round(laborLaw.dailyMinWage / laborLaw.standardDailyHours),
      jobResponsibilityAllowance: preset.jobResponsibilityAllowance,
      salesCommission: preset.salesCommission,
      transportAllowance: preset.transportAllowance,
      seniorityYears: preset.seniorityYears,
      hasInsurance: preset.hasInsurance,
      hasTax: preset.hasTax,
      notes: prev.notes || preset.notes,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.fullName.trim()) {
      setFormError('لطفاً نام و نام خانوادگی پرسنل را وارد کنید.');
      return;
    }
    if (!draft.roleTitle.trim()) {
      setFormError('لطفاً سمت سازمانی پرسنل را وارد کنید.');
      return;
    }
    setFormError(null);
    onSave({
      ...draft,
      fullName: draft.fullName.trim(),
      roleTitle: draft.roleTitle.trim(),
      monthlySalary: liveBreakdown.appliedWorkshopCost,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
            {isNew ? 'ثبت پرونده پرسنلی جدید (قانون کار ۱۴۰۵)' : `ویرایش پرونده حقوقی: ${draft.fullName}`}
          </h3>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            نرخ پایه مصوب قانون کار {laborLaw.year.toLocaleString('fa-IR')}: روزانه{' '}
            {laborLaw.dailyMinWage.toLocaleString('fa-IR')} تومان · ماهانه ۳۰ روز{' '}
            {(laborLaw.dailyMinWage * 30).toLocaleString('fa-IR')} تومان
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0 flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>انصراف</span>
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>ذخیره و اعمال در دفتر حقوق</span>
          </button>
        </div>
      </div>

      {/* Role Presets Ribbon */}
      <div className="px-5 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/50 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-700 dark:text-stone-300">
          <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          <span>الگوهای سریع سمت و دستمزد کارگاهی (تکمیل خودکار بر اساس قانون کار ۱۴۰۵):</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PAYROLL_ROLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:border-emerald-500 hover:text-emerald-800 dark:hover:text-emerald-300 text-[11px] font-medium text-stone-700 dark:text-stone-300 transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {formError && (
        <div className="mx-5 mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-800 dark:text-rose-200">
          {formError}
        </div>
      )}

      {/* Main Editor Grid + Live Audit Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-stone-200 dark:divide-stone-800">
        {/* Form Columns (8 cols) */}
        <div className="lg:col-span-8 p-5 space-y-5 text-xs">
          {/* 1. Identity & Organizational Unit */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 pb-1.5 border-b border-stone-200 dark:border-stone-800">
              ۱. مشخصات هویتی و شغلی
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                  placeholder="مثال: علی رضایی"
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  سمت سازمانی *
                </label>
                <input
                  type="text"
                  value={draft.roleTitle}
                  onChange={(e) => setDraft({ ...draft, roleTitle: e.target.value })}
                  placeholder="مثال: حسابدار / کارگر تولید"
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  واحد فعالیت
                </label>
                <select
                  value={draft.unit}
                  onChange={(e) => setDraft({ ...draft, unit: e.target.value as PersonnelUnit })}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                >
                  {Object.entries(PERSONNEL_UNIT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  کد پرسنلی
                </label>
                <input
                  type="text"
                  value={draft.personnelCode || ''}
                  onChange={(e) => setDraft({ ...draft, personnelCode: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  کد ملی
                </label>
                <input
                  type="text"
                  value={draft.nationalCode || ''}
                  onChange={(e) => setDraft({ ...draft, nationalCode: e.target.value })}
                  placeholder="۱۰ رقمی"
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  شماره بیمه تامین اجتماعی
                </label>
                <input
                  type="text"
                  value={draft.insuranceNumber || ''}
                  onChange={(e) => setDraft({ ...draft, insuranceNumber: e.target.value })}
                  placeholder="۸ رقمی"
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  وضعیت تاهل
                </label>
                <select
                  value={draft.maritalStatus || 'single'}
                  onChange={(e) =>
                    setDraft({ ...draft, maritalStatus: e.target.value as 'single' | 'married' })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950"
                >
                  <option value="single">مجرد (بدون حق تاهل)</option>
                  <option value="married">متاهل (مشمول ۵۰۰ هزار ت حق تاهل)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  تعداد فرزندان (حق اولاد)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={draft.childrenCount ?? 0}
                  onChange={(e) => updateNum('childrenCount', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  سابقه سنوات در کارگاه (سال)
                </label>
                <input
                  type="number"
                  min={0}
                  max={35}
                  value={draft.seniorityYears ?? 0}
                  onChange={(e) => updateNum('seniorityYears', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 2. Calculation Mode & Attendance */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 pb-1.5 border-b border-stone-200 dark:border-stone-800">
              ۲. نحوه محاسبه حقوق و کارکرد روزانه / ساعتی
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['law_monthly', 'daily_attendance', 'hourly', 'fixed_agreed'] as PayrollCalculationMode[]).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft({ ...draft, calculationMode: mode })}
                    className={`px-3 py-2 rounded-lg border text-[11px] font-bold transition-colors text-center ${
                      draft.calculationMode === mode
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500'
                    }`}
                  >
                    {CALCULATION_MODE_LABELS[mode]}
                  </button>
                )
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {draft.calculationMode === 'fixed_agreed' ? (
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    حقوق پایه توافقی ماهانه (تومان)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.fixedAgreedSalary ?? 0}
                    onChange={(e) => updateNum('fixedAgreedSalary', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono font-bold tabular-nums"
                  />
                </div>
              ) : draft.calculationMode === 'hourly' ? (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      نرخ هر ساعت عادی (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draft.hourlyRateOverride ?? 0}
                      onChange={(e) => updateNum('hourlyRateOverride', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      ساعات کارکرد عادی در ماه
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={400}
                      value={draft.regularHoursWorked ?? 0}
                      onChange={(e) => updateNum('regularHoursWorked', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono font-bold tabular-nums"
                    />
                  </div>
                </>
              ) : (
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                      مزد روزانه پایه (تومان)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, dailyRateOverride: laborLaw.dailyMinWage })
                      }
                      className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      اعمال پایه قانون کار ۱۴۰۵ ({laborLaw.dailyMinWage.toLocaleString('fa-IR')})
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={draft.dailyRateOverride ?? laborLaw.dailyMinWage}
                    onChange={(e) => updateNum('dailyRateOverride', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono font-bold tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  روز کارکرد (از {period.standardDays} روز)
                </label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={draft.daysWorked ?? period.standardDays}
                  onChange={(e) => updateNum('daysWorked', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  غیبت بدون حقوق (روز)
                </label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={draft.unpaidAbsenceDays ?? 0}
                  onChange={(e) => updateNum('unpaidAbsenceDays', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  اضافه‌کار عادی (ساعت ×۱.۴)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={draft.overtimeHours ?? 0}
                  onChange={(e) => updateNum('overtimeHours', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  جمعه‌کاری / تعطیل‌کاری (ساعت)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={draft.holidayHours ?? 0}
                  onChange={(e) => updateNum('holidayHours', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  شب‌کاری (ساعت +۳۵٪)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={draft.nightShiftHours ?? 0}
                  onChange={(e) => updateNum('nightShiftHours', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  کسر تاخیر و تعجیل (دقیقه)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.latenessMinutes ?? 0}
                  onChange={(e) => updateNum('latenessMinutes', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 3. Role Allowances, Commission & Deductions */}
          <div className="space-y-3">
            <h4 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 pb-1.5 border-b border-stone-200 dark:border-stone-800">
              ۳. مزایای شغلی، پورسانت فروش و کسورات دوره (تومان)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  حق سرپرستی / تخصصی
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.jobResponsibilityAllowance ?? 0}
                  onChange={(e) => updateNum('jobResponsibilityAllowance', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  پورسانت فروش / بازاریابی
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.salesCommission ?? 0}
                  onChange={(e) => updateNum('salesCommission', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  پاداش / کارانه ماهانه
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.bonusAmount ?? 0}
                  onChange={(e) => updateNum('bonusAmount', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  کمک‌هزینه ایاب‌وذهاب و غذا
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.transportAllowance ?? 0}
                  onChange={(e) => updateNum('transportAllowance', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-rose-700 dark:text-rose-400 mb-1">
                  مساعده دریافتی (کسر)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.advancePayment ?? 0}
                  onChange={(e) => updateNum('advancePayment', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-rose-700 dark:text-rose-400 mb-1">
                  قسط وام پرسنلی (کسر)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.loanInstallment ?? 0}
                  onChange={(e) => updateNum('loanInstallment', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-rose-700 dark:text-rose-400 mb-1">
                  سایر کسورات / جریمه
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.otherDeductions ?? 0}
                  onChange={(e) => updateNum('otherDeductions', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-stone-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  شماره کارت / شبا
                </label>
                <input
                  type="text"
                  value={draft.bankCardOrShaba || ''}
                  onChange={(e) => setDraft({ ...draft, bankCardOrShaba: e.target.value })}
                  placeholder="6037-..."
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  تلفن تماس
                </label>
                <input
                  type="text"
                  value={draft.phone || ''}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  placeholder="۰۹۱۲..."
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  شرح وظایف و یادداشت پرونده
                </label>
                <input
                  type="text"
                  value={draft.notes || ''}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950"
                />
              </div>
            </div>

            {/* Checkboxes */}
            <div className="flex flex-wrap items-center gap-5 pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={draft.hasInsurance !== false}
                  onChange={(e) => setDraft({ ...draft, hasInsurance: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-700"
                />
                <span>مشمول بیمه تامین اجتماعی (۷٪ کارگر + ۲۳٪ کارفرما)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={draft.hasTax !== false}
                  onChange={(e) => setDraft({ ...draft, hasTax: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-700"
                />
                <span>مشمول مالیات پلکانی حقوق ۱۴۰۵</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-700"
                />
                <span>فعال در لیست حقوق دوره و بهای تمام‌شده</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Calculation Audit Column (4 cols) */}
        <div className="lg:col-span-4 bg-stone-50/70 dark:bg-stone-950/60 p-5 space-y-4 text-xs tabular-nums">
          <div className="flex items-center gap-2 font-extrabold text-stone-900 dark:text-stone-100 pb-2 border-b border-stone-200 dark:border-stone-800">
            <Calculator className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>پیش‌نمایش لحظه‌ای فیش حقوقی</span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between text-stone-500 dark:text-stone-400">
              <span>مزد روزانه / نرخ ساعتی موثر:</span>
              <span className="font-mono font-bold text-stone-800 dark:text-stone-200">
                {fmt(liveBreakdown.effectiveDailyWage)} / {fmt(liveBreakdown.effectiveHourlyWage)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>حقوق پایه ({liveBreakdown.effectivePaidDays.toLocaleString('fa-IR')} روز):</span>
              <span className="font-mono font-semibold">{fmt(liveBreakdown.baseSalary)}</span>
            </div>
            <div className="flex justify-between">
              <span>پایه سنوات + مسکن + بن:</span>
              <span className="font-mono font-semibold">
                {fmt(liveBreakdown.seniorityPay + liveBreakdown.housingAllowance + liveBreakdown.groceryAllowance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>حق تاهل + حق اولاد:</span>
              <span className="font-mono font-semibold">
                {fmt(liveBreakdown.maritalAllowance + liveBreakdown.childAllowance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>اضافه‌کار + تعطیل‌کاری + شب‌کاری:</span>
              <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                {fmt(liveBreakdown.overtimePay + liveBreakdown.holidayPay + liveBreakdown.nightShiftPay)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>سرپرستی + پورسانت + پاداش + ایاب:</span>
              <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                {fmt(
                  liveBreakdown.jobResponsibilityAllowance +
                    liveBreakdown.salesCommission +
                    liveBreakdown.bonusAmount +
                    liveBreakdown.transportAllowance
                )}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-stone-200 dark:border-stone-800 font-extrabold text-emerald-800 dark:text-emerald-300">
              <span>جمع ناخالص حقوق و مزایا:</span>
              <span className="font-mono">
                {fmt(liveBreakdown.grossEarnings)} {unitLabel}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 text-[11px] pt-2 border-t border-stone-200 dark:border-stone-800">
            <div className="flex justify-between">
              <span>بیمه کارگر ({laborLaw.employeeInsuranceRatePercent.toLocaleString('fa-IR')}٪):</span>
              <span className="font-mono text-rose-700 dark:text-rose-400">
                -{fmt(liveBreakdown.employeeInsurance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>مالیات حقوق پلکانی ۱۴۰۵:</span>
              <span className="font-mono text-rose-700 dark:text-rose-400">
                -{fmt(liveBreakdown.incomeTax)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>مساعده + وام + کسورات/تاخیر:</span>
              <span className="font-mono text-rose-700 dark:text-rose-400">
                -
                {fmt(
                  liveBreakdown.advancePayment +
                    liveBreakdown.loanInstallment +
                    liveBreakdown.otherDeductions +
                    liveBreakdown.absenceAndLatenessDeduction
                )}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-stone-900 dark:bg-emerald-950 text-white space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[11px] text-stone-300">خالص قابل پرداخت:</span>
              <span className="font-mono text-base font-extrabold text-emerald-300">
                {fmt(liveBreakdown.netPayable)} {unitLabel}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] pt-2 border-t border-stone-700 dark:border-emerald-800">
              <span className="text-stone-300">بیمه ۲۳٪ کارفرما:</span>
              <span className="font-mono font-bold text-indigo-300">
                {fmt(liveBreakdown.totalEmployerInsurance23Percent)} {unitLabel}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-stone-300 font-bold">بهای تمام‌شده کل پرسنل:</span>
              <span className="font-mono font-extrabold text-white">
                {fmt(liveBreakdown.totalEmployerCost)} {unitLabel}
              </span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
