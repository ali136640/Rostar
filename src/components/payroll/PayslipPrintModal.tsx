import React from 'react';
import {
  LaborLawConfig,
  PayrollPeriodConfig,
  PersonnelMember,
} from '../../types/vermicompost';
import {
  CALCULATION_MODE_LABELS,
  EmployeePayrollBreakdown,
  formatPayrollAmount,
  getPayrollUnitLabel,
  PERSONNEL_UNIT_LABELS,
} from '../../utils/iranPayrollEngine';
import { Printer, X, Building2 } from 'lucide-react';

interface PayslipPrintModalProps {
  member: PersonnelMember | null;
  breakdown: EmployeePayrollBreakdown | null;
  laborLaw: LaborLawConfig;
  period: PayrollPeriodConfig;
  workshopName: string;
  onClose: () => void;
}

export const PayslipPrintModal: React.FC<PayslipPrintModalProps> = ({
  member,
  breakdown,
  laborLaw,
  period,
  workshopName,
  onClose,
}) => {
  if (!member || !breakdown) return null;

  const fmt = (val: number) => formatPayrollAmount(val, period.currencyDisplay);
  const unitLabel = getPayrollUnitLabel(period.currencyDisplay);

  const earningsRows = [
    { label: 'حقوق پایه (کارکرد عادی)', amount: breakdown.baseSalary },
    { label: `پایه سنوات (${member.seniorityYears || 0} سال)`, amount: breakdown.seniorityPay },
    { label: 'حق مسکن', amount: breakdown.housingAllowance },
    { label: 'بن خواربار و اقلام مصرفی', amount: breakdown.groceryAllowance },
    { label: 'حق تأهل', amount: breakdown.maritalAllowance },
    { label: `حق اولاد (${member.childrenCount || 0} فرزند)`, amount: breakdown.childAllowance },
    {
      label: `اضافه‌کار عادی (${member.overtimeHours || 0} ساعت × ${laborLaw.overtimeMultiplier.toLocaleString('fa-IR')})`,
      amount: breakdown.overtimePay,
    },
    {
      label: `تعطیل‌کاری / جمعه‌کاری (${member.holidayHours || 0} ساعت × ${laborLaw.holidayMultiplier.toLocaleString('fa-IR')})`,
      amount: breakdown.holidayPay,
    },
    {
      label: `فوق‌العاده شب‌کاری (${member.nightShiftHours || 0} ساعت × ${Math.round(laborLaw.nightShiftMultiplier * 100).toLocaleString('fa-IR')}٪)`,
      amount: breakdown.nightShiftPay,
    },
    { label: 'حق سرپرستی / مسئولیت و تخصصی', amount: breakdown.jobResponsibilityAllowance },
    { label: 'پورسانت فروش و بازاریابی', amount: breakdown.salesCommission },
    { label: 'پاداش و کارانه بهره‌وری', amount: breakdown.bonusAmount },
    { label: 'کمک‌هزینه ایاب‌وذهاب و غذا', amount: breakdown.transportAllowance },
  ].filter((r) => r.amount > 0);

  const deductionRows = [
    {
      label: `حق بیمه تامین اجتماعی سهم کارگر (${laborLaw.employeeInsuranceRatePercent.toLocaleString('fa-IR')}٪)`,
      amount: breakdown.employeeInsurance,
    },
    { label: 'مالیات بر حقوق (جدول پلکانی ۱۴۰۵)', amount: breakdown.incomeTax },
    {
      label: `کسر تاخیر و تعجیل (${member.latenessMinutes || 0} دقیقه)`,
      amount: breakdown.absenceAndLatenessDeduction,
    },
    { label: 'مساعده دریافتی طی دوره', amount: breakdown.advancePayment },
    { label: 'قسط وام پرسنلی', amount: breakdown.loanInstallment },
    { label: 'سایر کسورات / جرائم', amount: breakdown.otherDeductions },
  ].filter((r) => r.amount > 0);

  const maxRowCount = Math.max(earningsRows.length, deductionRows.length, 4);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto printable-modal-backdrop"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden printable-invoice-sheet">
        {/* Screen Action Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-stone-50 dark:bg-stone-950 border-b border-stone-200 dark:border-stone-800 no-print">
          <div className="flex items-center gap-2 text-xs font-bold text-stone-800 dark:text-stone-200">
            <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>پیش‌نمایش رسمی فیش حقوق و دستمزد پرسنل (استاندارد حسابداری و قانون کار)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>چاپ / ذخیره PDF فیش</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800"
              aria-label="بستن فیش حقوقی"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Content */}
        <div className="p-5 sm:p-7 space-y-5 text-stone-900 dark:text-stone-100 text-xs">
          {/* Payslip Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-stone-800 dark:border-stone-700">
            <div>
              <div className="text-base font-extrabold text-stone-950 dark:text-white">
                {workshopName}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                فیش حقوق و دستمزد پرسنل — مطابق مصوبه قانون کار سال {laborLaw.year.toLocaleString('fa-IR')}
              </div>
            </div>
            <div className="text-left sm:text-left space-y-0.5 tabular-nums">
              <div className="font-bold text-sm text-emerald-800 dark:text-emerald-400">
                دوره پرداخت: {period.monthName} {period.year.toLocaleString('fa-IR')}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                واحد پولی گزارش: {unitLabel} · روزهای دوره: {breakdown.daysInMonth.toLocaleString('fa-IR')} روز
              </div>
            </div>
          </div>

          {/* Employee Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 text-[11px] tabular-nums">
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">نام و نام خانوادگی</span>
              <span className="font-bold text-stone-900 dark:text-stone-100">{member.fullName}</span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">کد پرسنلی / کد ملی</span>
              <span className="font-mono font-semibold">
                {member.personnelCode || '—'} · {member.nationalCode || 'ثبت‌نشده'}
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">سمت و واحد سازمانی</span>
              <span className="font-semibold">
                {member.roleTitle} ({PERSONNEL_UNIT_LABELS[member.unit] || member.unit})
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">نوع محاسبه / شماره بیمه</span>
              <span className="font-semibold">
                {CALCULATION_MODE_LABELS[breakdown.calculationMode]} · {member.insuranceNumber || '—'}
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">کارکرد موثر / غیبت</span>
              <span className="font-mono font-bold">
                {breakdown.effectivePaidDays.toLocaleString('fa-IR')} روز
                {breakdown.unpaidAbsenceDays > 0
                  ? ` (${breakdown.unpaidAbsenceDays.toLocaleString('fa-IR')} غیبت)`
                  : ''}
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">مزد روزانه / نرخ ساعتی</span>
              <span className="font-mono font-semibold">
                {fmt(breakdown.effectiveDailyWage)} / {fmt(breakdown.effectiveHourlyWage)} {unitLabel}
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">ساعات کار / اضافه / تعطیل</span>
              <span className="font-mono font-semibold">
                {breakdown.calculationMode === 'hourly'
                  ? `${(member.regularHoursWorked || 0).toLocaleString('fa-IR')} س عادی`
                  : `${Math.round(breakdown.effectivePaidDays * laborLaw.standardDailyHours).toLocaleString('fa-IR')} س`}{' '}
                · {(member.overtimeHours || 0).toLocaleString('fa-IR')} اض ·{' '}
                {(member.holidayHours || 0).toLocaleString('fa-IR')} تع
              </span>
            </div>
            <div>
              <span className="text-stone-500 dark:text-stone-400 block">شماره کارت / شبا واریز</span>
              <span className="font-mono font-semibold">{member.bankCardOrShaba || 'پرداخت نقدی / ثبت‌نشده'}</span>
            </div>
          </div>

          {/* Two-Column Accounting Earnings vs Deductions Table */}
          <div className="grid grid-cols-1 md:grid-cols-2 border border-stone-300 dark:border-stone-700 rounded-xl overflow-hidden tabular-nums">
            {/* Earnings Column */}
            <div className="md:border-l border-b md:border-b-0 border-stone-300 dark:border-stone-700">
              <div className="px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 border-b border-stone-300 dark:border-stone-700 font-bold text-emerald-900 dark:text-emerald-200 flex justify-between">
                <span>شرح حقوق و مزایا (بستانکار)</span>
                <span>مبلغ ({unitLabel})</span>
              </div>
              <div className="divide-y divide-stone-200 dark:divide-stone-800">
                {Array.from({ length: maxRowCount }).map((_, idx) => {
                  const row = earningsRows[idx];
                  return (
                    <div
                      key={`earn-${idx}`}
                      className="px-3.5 py-2 flex items-center justify-between min-h-[34px]"
                    >
                      <span className="text-stone-700 dark:text-stone-300">{row ? row.label : ''}</span>
                      <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                        {row ? fmt(row.amount) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="px-3.5 py-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 border-t border-stone-300 dark:border-stone-700 flex items-center justify-between font-extrabold text-emerald-950 dark:text-emerald-100">
                <span>جمع کل حقوق و مزایای ناخالص</span>
                <span className="font-mono">
                  {fmt(breakdown.grossEarnings)} {unitLabel}
                </span>
              </div>
            </div>

            {/* Deductions Column */}
            <div>
              <div className="px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-stone-300 dark:border-stone-700 font-bold text-rose-900 dark:text-rose-200 flex justify-between">
                <span>شرح کسورات قانونی و توافقی (بدهکار)</span>
                <span>مبلغ ({unitLabel})</span>
              </div>
              <div className="divide-y divide-stone-200 dark:divide-stone-800">
                {Array.from({ length: maxRowCount }).map((_, idx) => {
                  const row = deductionRows[idx];
                  return (
                    <div
                      key={`ded-${idx}`}
                      className="px-3.5 py-2 flex items-center justify-between min-h-[34px]"
                    >
                      <span className="text-stone-700 dark:text-stone-300">
                        {row ? row.label : idx === 0 && deductionRows.length === 0 ? 'بدون کسورات در این دوره' : ''}
                      </span>
                      <span className="font-mono font-semibold text-rose-700 dark:text-rose-300">
                        {row ? fmt(row.amount) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="px-3.5 py-2.5 bg-rose-50/70 dark:bg-rose-950/30 border-t border-stone-300 dark:border-stone-700 flex items-center justify-between font-extrabold text-rose-950 dark:text-rose-100">
                <span>جمع کل کسورات</span>
                <span className="font-mono">
                  {fmt(breakdown.totalDeductions)} {unitLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Net Payable + Employer Share Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
            <div className="p-4 rounded-xl bg-stone-900 dark:bg-emerald-950 text-white border border-stone-800 dark:border-emerald-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-stone-300">خالص دریافتی قابل پرداخت به پرسنل</div>
                <div className="text-[10px] text-stone-400 mt-0.5">ناخالص منهای بیمه کارگر، مالیات و مساعده</div>
              </div>
              <div className="text-lg font-extrabold font-mono text-emerald-300">
                {fmt(breakdown.netPayable)} <span className="text-xs font-sans">{unitLabel}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-stone-400">مزد مشمول بیمه تامین اجتماعی:</span>
                <span className="font-mono font-bold">
                  {fmt(breakdown.insurableEarnings)} {unitLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500 dark:text-stone-400">
                  بیمه سهم کارفرما ({(laborLaw.employerInsuranceRatePercent + laborLaw.unemploymentInsuranceRatePercent).toLocaleString('fa-IR')}٪ شامل بیکاری):
                </span>
                <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                  {fmt(breakdown.totalEmployerInsurance23Percent)} {unitLabel}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-stone-200 dark:border-stone-700 font-extrabold">
                <span>بهای تمام‌شده کل پرسنل برای کارگاه:</span>
                <span className="font-mono">
                  {fmt(breakdown.totalEmployerCost)} {unitLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[11px] text-stone-600 dark:text-stone-400 print-break-avoid">
            <div className="border-t border-dashed border-stone-300 dark:border-stone-700 pt-2">
              امضای دریافت‌کننده ({member.fullName})
            </div>
            <div className="border-t border-dashed border-stone-300 dark:border-stone-700 pt-2">
              تایید واحد حسابداری و امور مالی
            </div>
            <div className="border-t border-dashed border-stone-300 dark:border-stone-700 pt-2">
              مهر و امضای مدیریت کارگاه
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
