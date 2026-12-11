import {
  LaborLawConfig,
  PayrollCalculationMode,
  PayrollCostingBasis,
  PayrollPeriodConfig,
  PersonnelMember,
  PersonnelUnit,
} from '../types/vermicompost';

export const LABOR_LAW_1405_DEFAULTS: LaborLawConfig = {
  year: 1405,
  // مصوبه شورای عالی کار برای سال ۱۴۰۵ (مبالغ به تومان)
  dailyMinWage: 554185, // ۵,۵۴۱,۸۵۰ ریال روزانه = ۱۶,۶۲۵,۵۵۰ تومان ماهانه (۳۰ روز)
  monthlyHousingAllowance: 3000000, // حق مسکن ۳۰ روزه: ۳۰,۰۰۰,۰۰۰ ریال
  monthlyGroceryAllowance: 2200000, // بن کارگری ۳۰ روزه: ۲۲,۰۰۰,۰۰۰ ریال
  monthlyMaritalAllowance: 500000, // حق تاهل: ۵,۰۰۰,۰۰۰ ریال
  monthlyChildAllowancePerChild: 1662555, // حق اولاد هر فرزند (۳ روز حداقل مزد): ۱۶,۶۲۵,۵۵۰ ریال
  monthlyAnnualSeniorityBase: 500000, // پایه سنوات سالانه: ۵,۰۰۰,۰۰۰ ریال در ماه
  standardMonthlyHours: 220, // ۴۴ ساعت در هفته => ۲۲۰ ساعت ماهانه
  standardDailyHours: 7.3333, // ۷ ساعت و ۲۰ دقیقه
  overtimeMultiplier: 1.4, // ماده ۵۹ قانون کار: +۴۰٪
  holidayMultiplier: 1.4, // فوق‌العاده جمعه‌کاری و تعطیل‌کاری (+۴۰٪ یا ۲.۴ بدون جایگزین)
  nightShiftMultiplier: 0.35, // ماده ۵۸: +۳۵٪ فوق‌العاده شب‌کاری
  employeeInsuranceRatePercent: 7, // بیمه تامین اجتماعی سهم کارگر
  employerInsuranceRatePercent: 20, // بیمه تامین اجتماعی سهم کارفرما
  unemploymentInsuranceRatePercent: 3, // بیمه بیکاری کارفرما
  insuranceSalaryCapMultiple: 7, // سقف دستمزد مشمول بیمه = ۷ برابر حداقل مزد
  taxMonthlyExemption: 40000000, // معافیت مالیات حقوق ۱۴۰۵: ۴۰ میلیون تومان ماهانه
  deductTwoSeventhEmployeeInsuranceFromTax: true, // معافیت ۲/۷ بیمه سهم کارگر از مالیات حقوق
  prorateAllowancesByDaysWorked: true, // محاسبه مزایا متناسب با روزهای کارکرد
};

export const PERSIAN_MONTHS: { index: number; name: string; defaultDays: number }[] = [
  { index: 1, name: 'فروردین', defaultDays: 31 },
  { index: 2, name: 'اردیبهشت', defaultDays: 31 },
  { index: 3, name: 'خرداد', defaultDays: 31 },
  { index: 4, name: 'تیر', defaultDays: 31 },
  { index: 5, name: 'مرداد', defaultDays: 31 },
  { index: 6, name: 'شهریور', defaultDays: 31 },
  { index: 7, name: 'مهر', defaultDays: 30 },
  { index: 8, name: 'آبان', defaultDays: 30 },
  { index: 9, name: 'آذر', defaultDays: 30 },
  { index: 10, name: 'دی', defaultDays: 30 },
  { index: 11, name: 'بهمن', defaultDays: 30 },
  { index: 12, name: 'اسفند', defaultDays: 29 },
];

export const DEFAULT_PAYROLL_PERIOD: PayrollPeriodConfig = {
  year: 1405,
  monthIndex: 9,
  monthName: 'آذر',
  standardDays: 30,
  currencyDisplay: 'toman',
  costingBasis: 'employer_total',
};

export const PERSONNEL_UNIT_LABELS: Record<PersonnelUnit, string> = {
  management: 'مدیریت و سرپرستی کل',
  accounting: 'حسابداری و امور مالی',
  sales_marketing: 'فروش و بازاریابی',
  precompost: 'واحد پیش‌کمپوست و دپو',
  bed: 'سالن بستر و پرورش کرم',
  lab: 'آزمایشگاه و کنترل کیفی',
  packaging: 'واحد سرند و بسته‌بندی',
  other: 'سایر / خدمات و ترابری',
};

export const CALCULATION_MODE_LABELS: Record<PayrollCalculationMode, string> = {
  law_monthly: 'قانون کار ۱۴۰۵ (ماهانه)',
  daily_attendance: 'روزانه / تردد کارگاهی',
  hourly: 'دستمزد ساعتی',
  fixed_agreed: 'توافقی ثابت ماهانه',
};

export const COSTING_BASIS_LABELS: Record<PayrollCostingBasis, string> = {
  employer_total: 'بهای تمام‌شده کل کارفرما (شامل ۲۳٪ بیمه)',
  gross: 'جمع حقوق و مزایای ناخالص',
  net: 'خالص پرداختی به پرسنل',
};

export interface RolePresetTemplate {
  id: string;
  label: string;
  roleTitle: string;
  unit: PersonnelUnit;
  calculationMode: PayrollCalculationMode;
  dailyRateMultiplier?: number; // نسبت به حداقل مزد ۱۴۰۵
  hourlyRateOverride?: number;
  jobResponsibilityAllowance: number;
  salesCommission: number;
  transportAllowance: number;
  seniorityYears: number;
  hasInsurance: boolean;
  hasTax: boolean;
  notes: string;
}

export const PAYROLL_ROLE_PRESETS: RolePresetTemplate[] = [
  {
    id: 'preset-management',
    label: 'مدیریت کارگاه و فروش',
    roleTitle: 'مدیر تولید و راهبری مجموعه',
    unit: 'management',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.8,
    jobResponsibilityAllowance: 8500000,
    salesCommission: 0,
    transportAllowance: 2000000,
    seniorityYears: 3,
    hasInsurance: true,
    hasTax: true,
    notes: 'راهبری کل خط تولید، تایید کیفی محموله‌ها و مدیریت فروش عمده',
  },
  {
    id: 'preset-accounting',
    label: 'حسابدار و امور مالی',
    roleTitle: 'حسابدار و مسئول اسناد مالی',
    unit: 'accounting',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.35,
    jobResponsibilityAllowance: 4500000,
    salesCommission: 0,
    transportAllowance: 1500000,
    seniorityYears: 2,
    hasInsurance: true,
    hasTax: true,
    notes: 'ثبت اسناد هزینه، حقوق و دستمزد، لیست بیمه و مالیات و فاکتورهای فروش',
  },
  {
    id: 'preset-sales',
    label: 'مشاور فروش و بازاریابی',
    roleTitle: 'کارشناس فروش و مشاور تغذیه گیاهی',
    unit: 'sales_marketing',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.15,
    jobResponsibilityAllowance: 2500000,
    salesCommission: 6000000,
    transportAllowance: 1800000,
    seniorityYears: 1,
    hasInsurance: true,
    hasTax: true,
    notes: 'پیگیری سفارش مشتریان، جذب گلخانه‌ها و دریافت پورسانت فروش',
  },
  {
    id: 'preset-precompost',
    label: 'سرپرست پیش‌کمپوست',
    roleTitle: 'سرپرست واحد پیش‌کمپوست و دپو',
    unit: 'precompost',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.25,
    jobResponsibilityAllowance: 3500000,
    salesCommission: 0,
    transportAllowance: 1200000,
    seniorityYears: 2,
    hasInsurance: true,
    hasTax: true,
    notes: 'پاستوریزاسیون حرارتی، کنترل دمای ۵۵ تا ۶۵ درجه و زیرورو کردن دپو',
  },
  {
    id: 'preset-bed',
    label: 'سرپرست سالن بستر و کرم',
    roleTitle: 'سرپرست سالن بستر، رطوبت و سرند',
    unit: 'bed',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.25,
    jobResponsibilityAllowance: 3500000,
    salesCommission: 0,
    transportAllowance: 1200000,
    seniorityYears: 2,
    hasInsurance: true,
    hasTax: true,
    notes: 'تغذیه دوره‌ای پشته، آبیاری مه‌پاش و تنظیم رطوبت ۶۵ تا ۷۵ درصد',
  },
  {
    id: 'preset-worker',
    label: 'کارگر خط تولید (قانون کار ۱۴۰۵)',
    roleTitle: 'کارگر تولید، سرند و کیسه‌بندی',
    unit: 'packaging',
    calculationMode: 'daily_attendance',
    dailyRateMultiplier: 1,
    jobResponsibilityAllowance: 0,
    salesCommission: 0,
    transportAllowance: 1000000,
    seniorityYears: 1,
    hasInsurance: true,
    hasTax: true,
    notes: 'توزین، سرند ۳ میلی‌متری، دوخت کیسه و بارگیری محصول نهایی',
  },
  {
    id: 'preset-lab',
    label: 'کارشناس آزمایشگاه و QC',
    roleTitle: 'کارشناس کنترل کیفی و آزمون زیستی',
    unit: 'lab',
    calculationMode: 'law_monthly',
    dailyRateMultiplier: 1.3,
    jobResponsibilityAllowance: 3000000,
    salesCommission: 0,
    transportAllowance: 1200000,
    seniorityYears: 1,
    hasInsurance: true,
    hasTax: true,
    notes: 'پایش pH، شوری EC، رطوبت و صدور تاییدیه استاندارد ISIRI 13724',
  },
  {
    id: 'preset-hourly',
    label: 'نیروی ساعتی / روزمزد فصلی',
    roleTitle: 'کارگر کمکی بارگیری و سورتینگ (ساعتی)',
    unit: 'other',
    calculationMode: 'hourly',
    hourlyRateOverride: 115000,
    jobResponsibilityAllowance: 0,
    salesCommission: 0,
    transportAllowance: 0,
    seniorityYears: 0,
    hasInsurance: false,
    hasTax: false,
    notes: 'محاسبه دقیق بر اساس ساعت کارکرد واقعی و اضافه‌کار فصلی',
  },
];

export interface TaxBracketStep {
  label: string;
  ratePercent: number;
  taxableSlice: number;
  taxAmount: number;
}

export interface EmployeePayrollBreakdown {
  memberId: string;
  calculationMode: PayrollCalculationMode;
  daysInMonth: number;
  effectivePaidDays: number;
  unpaidAbsenceDays: number;
  effectiveDailyWage: number;
  effectiveHourlyWage: number;

  // Earnings (درآمدها و مزایا)
  baseSalary: number;
  seniorityPay: number;
  housingAllowance: number;
  groceryAllowance: number;
  maritalAllowance: number;
  childAllowance: number;
  overtimePay: number;
  holidayPay: number;
  nightShiftPay: number;
  jobResponsibilityAllowance: number;
  salesCommission: number;
  bonusAmount: number;
  transportAllowance: number;
  grossEarnings: number;

  // Insurance & Tax Bases
  insurableEarnings: number;
  insuranceCapApplied: number;
  taxableEarnings: number;
  taxBracketSteps: TaxBracketStep[];

  // Deductions (کسورات)
  employeeInsurance: number; // ۷٪ سهم کارگر
  incomeTax: number; // مالیات پلکانی ۱۴۰۵
  absenceAndLatenessDeduction: number;
  advancePayment: number;
  loanInstallment: number;
  otherDeductions: number;
  totalDeductions: number;

  // Net & Employer Cost
  netPayable: number; // خالص پرداختی به پرسنل
  employerInsurance20Percent: number;
  unemploymentInsurance3Percent: number;
  totalEmployerInsurance23Percent: number;
  totalEmployerCost: number; // بهای تمام‌شده کل پرسنل برای کارگاه
  appliedWorkshopCost: number; // مبلغ منعکس‌شده در monthlySalary کارگاه
}

export interface PayrollPeriodSummary {
  totalEmployees: number;
  activeEmployees: number;
  totalDaysWorked: number;
  totalRegularHours: number;
  totalOvertimeHours: number;
  totalHolidayHours: number;

  totalBaseSalary: number;
  totalStatutoryAllowances: number; // مسکن + بن + تاهل + اولاد + سنوات
  totalVariableAndRolePay: number; // اضافه‌کار + تعطیل‌کاری + شب‌کاری + سرپرستی + پورسانت + پاداش + ایاب و ذهاب
  totalGrossEarnings: number;

  totalInsurableEarnings: number;
  totalEmployeeInsurance: number;
  totalEmployerInsurance20: number;
  totalUnemploymentInsurance3: number;
  totalEmployerInsurance23: number;
  totalSocialSecurity30Percent: number; // جمع لیست بیمه تامین اجتماعی (۳۰٪)

  totalIncomeTax: number;
  totalAdvancesAndLoans: number;
  totalOtherDeductions: number;
  totalDeductions: number;

  totalNetPayable: number;
  totalEmployerCost: number;
  totalAppliedWorkshopPayroll: number;
}

export function normalizeLaborLawConfig(raw?: Partial<LaborLawConfig> | null): LaborLawConfig {
  return {
    ...LABOR_LAW_1405_DEFAULTS,
    ...(raw || {}),
    year: Number(raw?.year) || LABOR_LAW_1405_DEFAULTS.year,
    dailyMinWage: Math.max(1, Number(raw?.dailyMinWage) || LABOR_LAW_1405_DEFAULTS.dailyMinWage),
    monthlyHousingAllowance: Math.max(
      0,
      Number(raw?.monthlyHousingAllowance ?? LABOR_LAW_1405_DEFAULTS.monthlyHousingAllowance)
    ),
    monthlyGroceryAllowance: Math.max(
      0,
      Number(raw?.monthlyGroceryAllowance ?? LABOR_LAW_1405_DEFAULTS.monthlyGroceryAllowance)
    ),
    monthlyMaritalAllowance: Math.max(
      0,
      Number(raw?.monthlyMaritalAllowance ?? LABOR_LAW_1405_DEFAULTS.monthlyMaritalAllowance)
    ),
    monthlyChildAllowancePerChild: Math.max(
      0,
      Number(
        raw?.monthlyChildAllowancePerChild ?? LABOR_LAW_1405_DEFAULTS.monthlyChildAllowancePerChild
      )
    ),
    monthlyAnnualSeniorityBase: Math.max(
      0,
      Number(raw?.monthlyAnnualSeniorityBase ?? LABOR_LAW_1405_DEFAULTS.monthlyAnnualSeniorityBase)
    ),
    standardMonthlyHours: Math.max(
      1,
      Number(raw?.standardMonthlyHours) || LABOR_LAW_1405_DEFAULTS.standardMonthlyHours
    ),
    standardDailyHours: Math.max(
      1,
      Number(raw?.standardDailyHours) || LABOR_LAW_1405_DEFAULTS.standardDailyHours
    ),
    overtimeMultiplier: Math.max(
      1,
      Number(raw?.overtimeMultiplier) || LABOR_LAW_1405_DEFAULTS.overtimeMultiplier
    ),
    holidayMultiplier: Math.max(
      1,
      Number(raw?.holidayMultiplier) || LABOR_LAW_1405_DEFAULTS.holidayMultiplier
    ),
    nightShiftMultiplier: Math.max(
      0,
      Number(raw?.nightShiftMultiplier ?? LABOR_LAW_1405_DEFAULTS.nightShiftMultiplier)
    ),
    employeeInsuranceRatePercent: Math.max(
      0,
      Number(raw?.employeeInsuranceRatePercent ?? LABOR_LAW_1405_DEFAULTS.employeeInsuranceRatePercent)
    ),
    employerInsuranceRatePercent: Math.max(
      0,
      Number(raw?.employerInsuranceRatePercent ?? LABOR_LAW_1405_DEFAULTS.employerInsuranceRatePercent)
    ),
    unemploymentInsuranceRatePercent: Math.max(
      0,
      Number(
        raw?.unemploymentInsuranceRatePercent ??
          LABOR_LAW_1405_DEFAULTS.unemploymentInsuranceRatePercent
      )
    ),
    insuranceSalaryCapMultiple: Math.max(
      1,
      Number(raw?.insuranceSalaryCapMultiple) || LABOR_LAW_1405_DEFAULTS.insuranceSalaryCapMultiple
    ),
    taxMonthlyExemption: Math.max(
      0,
      Number(raw?.taxMonthlyExemption ?? LABOR_LAW_1405_DEFAULTS.taxMonthlyExemption)
    ),
    deductTwoSeventhEmployeeInsuranceFromTax:
      raw?.deductTwoSeventhEmployeeInsuranceFromTax ??
      LABOR_LAW_1405_DEFAULTS.deductTwoSeventhEmployeeInsuranceFromTax,
    prorateAllowancesByDaysWorked:
      raw?.prorateAllowancesByDaysWorked ??
      LABOR_LAW_1405_DEFAULTS.prorateAllowancesByDaysWorked,
  };
}

export function normalizePayrollPeriod(raw?: Partial<PayrollPeriodConfig> | null): PayrollPeriodConfig {
  const monthIdx = Math.min(12, Math.max(1, Number(raw?.monthIndex) || DEFAULT_PAYROLL_PERIOD.monthIndex));
  const foundMonth = PERSIAN_MONTHS.find((m) => m.index === monthIdx) || PERSIAN_MONTHS[8];
  const standardDays =
    raw?.standardDays === 29 || raw?.standardDays === 30 || raw?.standardDays === 31
      ? raw.standardDays
      : foundMonth.defaultDays;
  return {
    year: Number(raw?.year) || DEFAULT_PAYROLL_PERIOD.year,
    monthIndex: monthIdx,
    monthName: raw?.monthName || foundMonth.name,
    standardDays,
    currencyDisplay: raw?.currencyDisplay === 'rial' ? 'rial' : 'toman',
    costingBasis:
      raw?.costingBasis === 'gross' || raw?.costingBasis === 'net'
        ? raw.costingBasis
        : 'employer_total',
  };
}

/**
 * محاسبه مالیات پلکانی حقوق سال ۱۴۰۵ (جدول مصوب قانون بودجه ۱۴۰۵):
 * - تا ۴۰ میلیون تومان: معاف (۰٪)
 * - ۴۰ تا ۸۰ میلیون: ۱۰٪
 * - ۸۰ تا ۱۰۰ میلیون: ۱۵٪
 * - ۱۰۰ تا ۱۲۰ میلیون: ۲۰٪
 * - ۱۲۰ تا ۱۴۰ میلیون: ۲۵٪
 * - مازاد بر ۱۴۰ میلیون: ۳۰٪
 */
export function calculate1405ProgressiveIncomeTax(
  taxableMonthlyToman: number,
  monthlyExemptionToman: number = 40000000
): { totalTax: number; steps: TaxBracketStep[] } {
  const income = Math.max(0, Math.round(taxableMonthlyToman));
  const exemption = Math.max(0, Math.round(monthlyExemptionToman));
  if (income <= exemption) {
    return {
      totalTax: 0,
      steps: [
        {
          label: `تا ${(exemption / 1000000).toLocaleString('fa-IR')} میلیون (معاف)`,
          ratePercent: 0,
          taxableSlice: income,
          taxAmount: 0,
        },
      ],
    };
  }

  // پله‌ها متناسب با سقف معافیت تنظیم می‌شوند (در دیفالت ۴۰ میلیون: ۴۰-۸۰-۱۰۰-۱۲۰-۱۴۰)
  const delta = exemption - 40000000;
  const brackets = [
    { from: 0, to: exemption, rate: 0, label: `معافیت پایه (۰٪)` },
    {
      from: exemption,
      to: 80000000 + delta,
      rate: 10,
      label: `پله ۱۰٪ (${((exemption) / 1000000).toLocaleString('fa-IR')} تا ${((80000000 + delta) / 1000000).toLocaleString('fa-IR')} م)`,
    },
    {
      from: 80000000 + delta,
      to: 100000000 + delta,
      rate: 15,
      label: `پله ۱۵٪ (${((80000000 + delta) / 1000000).toLocaleString('fa-IR')} تا ${((100000000 + delta) / 1000000).toLocaleString('fa-IR')} م)`,
    },
    {
      from: 100000000 + delta,
      to: 120000000 + delta,
      rate: 20,
      label: `پله ۲۰٪ (${((100000000 + delta) / 1000000).toLocaleString('fa-IR')} تا ${((120000000 + delta) / 1000000).toLocaleString('fa-IR')} م)`,
    },
    {
      from: 120000000 + delta,
      to: 140000000 + delta,
      rate: 25,
      label: `پله ۲۵٪ (${((120000000 + delta) / 1000000).toLocaleString('fa-IR')} تا ${((140000000 + delta) / 1000000).toLocaleString('fa-IR')} م)`,
    },
    {
      from: 140000000 + delta,
      to: Number.POSITIVE_INFINITY,
      rate: 30,
      label: `پله ۳۰٪ (مازاد بر ${((140000000 + delta) / 1000000).toLocaleString('fa-IR')} م)`,
    },
  ];

  const steps: TaxBracketStep[] = [];
  let totalTax = 0;

  for (const b of brackets) {
    if (income <= b.from) break;
    const slice = Math.min(income, b.to) - b.from;
    if (slice > 0) {
      const taxAmount = Math.round((slice * b.rate) / 100);
      totalTax += taxAmount;
      steps.push({
        label: b.label,
        ratePercent: b.rate,
        taxableSlice: slice,
        taxAmount,
      });
    }
  }

  return { totalTax, steps };
}

export function calculateEmployeePayroll(
  member: PersonnelMember,
  rawLaw?: Partial<LaborLawConfig>,
  rawPeriod?: Partial<PayrollPeriodConfig>
): EmployeePayrollBreakdown {
  const law = normalizeLaborLawConfig(rawLaw);
  const period = normalizePayrollPeriod(rawPeriod);

  // Backward compatibility: legacy records saved prior to the 1405 Payroll module lack `calculationMode`
  const isLegacyFixedRecord = member.calculationMode === undefined;
  const calculationMode: PayrollCalculationMode = isLegacyFixedRecord
    ? 'fixed_agreed'
    : member.calculationMode || 'law_monthly';

  const daysInMonth = Math.max(1, Math.min(31, Number(member.daysInMonth) || period.standardDays));
  const rawDaysWorked =
    member.daysWorked !== undefined ? Math.max(0, Number(member.daysWorked)) : daysInMonth;
  const paidLeaveDays = Math.max(0, Number(member.paidLeaveDays) || 0);
  const unpaidAbsenceDays = Math.max(0, Number(member.unpaidAbsenceDays) || 0);
  const effectivePaidDays = Math.min(
    daysInMonth,
    Math.max(0, rawDaysWorked + paidLeaveDays - unpaidAbsenceDays)
  );
  const prorationRatio =
    calculationMode === 'hourly'
      ? Math.min(1, Math.max(0, (Number(member.regularHoursWorked) || 0) / law.standardMonthlyHours))
      : daysInMonth > 0
        ? effectivePaidDays / daysInMonth
        : 1;
  const allowanceRatio = law.prorateAllowancesByDaysWorked ? effectivePaidDays / 30 : 1;

  const seniorityYears = Math.max(0, Number(member.seniorityYears) || 0);
  const dailySeniority = (law.monthlyAnnualSeniorityBase / 30) * seniorityYears;

  const hasCustomDaily =
    typeof member.dailyRateOverride === 'number' && member.dailyRateOverride > 0;
  const effectiveDailyWage = hasCustomDaily
    ? Math.round(member.dailyRateOverride!)
    : law.dailyMinWage;

  const defaultHourlyWage =
    (effectiveDailyWage + dailySeniority) / law.standardDailyHours;
  const effectiveHourlyWage =
    typeof member.hourlyRateOverride === 'number' && member.hourlyRateOverride > 0
      ? Math.round(member.hourlyRateOverride)
      : Math.round(defaultHourlyWage);

  let baseSalary = 0;
  let seniorityPay = 0;
  let housingAllowance = 0;
  let groceryAllowance = 0;
  let maritalAllowance = 0;
  let childAllowance = 0;

  if (calculationMode === 'fixed_agreed') {
    const fixedBase =
      typeof member.fixedAgreedSalary === 'number' && member.fixedAgreedSalary >= 0
        ? member.fixedAgreedSalary
        : Math.max(0, Number(member.monthlySalary) || 0);
    baseSalary = Math.round(
      daysInMonth > 0 ? fixedBase * (effectivePaidDays / daysInMonth) : fixedBase
    );
  } else if (calculationMode === 'hourly') {
    const regularHours = Math.max(0, Number(member.regularHoursWorked) || 0);
    baseSalary = Math.round(regularHours * effectiveHourlyWage);
  } else {
    // 'law_monthly' or 'daily_attendance'
    baseSalary = Math.round(effectiveDailyWage * effectivePaidDays);
    seniorityPay = Math.round(dailySeniority * effectivePaidDays);
    housingAllowance = Math.round((law.monthlyHousingAllowance / 30) * (law.prorateAllowancesByDaysWorked ? effectivePaidDays : 30));
    groceryAllowance = Math.round((law.monthlyGroceryAllowance / 30) * (law.prorateAllowancesByDaysWorked ? effectivePaidDays : 30));
    maritalAllowance =
      member.maritalStatus === 'married'
        ? Math.round((law.monthlyMaritalAllowance / 30) * (law.prorateAllowancesByDaysWorked ? effectivePaidDays : 30))
        : 0;
    const children = Math.max(0, Math.floor(Number(member.childrenCount) || 0));
    // طبق قانون کار: حق اولاد برای روزهای کارکرد یا کامل به ازای هر فرزند مشمول است
    childAllowance = Math.round(
      law.monthlyChildAllowancePerChild * children * (law.prorateAllowancesByDaysWorked ? Math.min(1, allowanceRatio) : 1)
    );
  }

  const overtimeHours = Math.max(0, Number(member.overtimeHours) || 0);
  const holidayHours = Math.max(0, Number(member.holidayHours) || 0);
  const nightShiftHours = Math.max(0, Number(member.nightShiftHours) || 0);

  const overtimePay = Math.round(overtimeHours * effectiveHourlyWage * law.overtimeMultiplier);
  const holidayPay = Math.round(holidayHours * effectiveHourlyWage * law.holidayMultiplier);
  const nightShiftPay = Math.round(nightShiftHours * effectiveHourlyWage * law.nightShiftMultiplier);

  const jobResponsibilityAllowance = Math.max(
    0,
    Math.round(
      (Number(member.jobResponsibilityAllowance) || 0) *
        (calculationMode === 'hourly' ? 1 : prorationRatio > 0 ? Math.min(1, effectivePaidDays / daysInMonth) : 0)
    )
  );
  const salesCommission = Math.max(0, Math.round(Number(member.salesCommission) || 0));
  const bonusAmount = Math.max(0, Math.round(Number(member.bonusAmount) || 0));
  const transportAllowance = Math.max(0, Math.round(Number(member.transportAllowance) || 0));

  const grossEarnings =
    baseSalary +
    seniorityPay +
    housingAllowance +
    groceryAllowance +
    maritalAllowance +
    childAllowance +
    overtimePay +
    holidayPay +
    nightShiftPay +
    jobResponsibilityAllowance +
    salesCommission +
    bonusAmount +
    transportAllowance;

  const hasInsurance = isLegacyFixedRecord ? false : member.hasInsurance !== false;
  const hasTax = isLegacyFixedRecord ? false : member.hasTax !== false;

  // طبق بخشنامه تامین اجتماعی: حق اولاد، کمک هزینه سفر/پاداش موردی از مزد مشمول بیمه مستثنی هستند
  const rawInsurable =
    baseSalary +
    seniorityPay +
    housingAllowance +
    groceryAllowance +
    maritalAllowance +
    overtimePay +
    holidayPay +
    nightShiftPay +
    jobResponsibilityAllowance +
    salesCommission;

  const insuranceCapApplied = Math.round(
    law.dailyMinWage * daysInMonth * law.insuranceSalaryCapMultiple
  );
  const insurableEarnings = hasInsurance
    ? Math.min(rawInsurable, insuranceCapApplied)
    : 0;

  const employeeInsurance = hasInsurance
    ? Math.round((insurableEarnings * law.employeeInsuranceRatePercent) / 100)
    : 0;
  const employerInsurance20Percent = hasInsurance
    ? Math.round((insurableEarnings * law.employerInsuranceRatePercent) / 100)
    : 0;
  const unemploymentInsurance3Percent = hasInsurance
    ? Math.round((insurableEarnings * law.unemploymentInsuranceRatePercent) / 100)
    : 0;
  const totalEmployerInsurance23Percent =
    employerInsurance20Percent + unemploymentInsurance3Percent;

  // درآمد مشمول مالیات: ناخالص منهای معافیت ۲/۷ بیمه کارگر (در صورت فعال بودن)
  const twoSeventhInsuranceExemption =
    hasInsurance && law.deductTwoSeventhEmployeeInsuranceFromTax
      ? Math.round((employeeInsurance * 2) / 7)
      : 0;
  const taxableEarnings = hasTax
    ? Math.max(0, grossEarnings - twoSeventhInsuranceExemption)
    : 0;

  const taxCalc = hasTax
    ? calculate1405ProgressiveIncomeTax(taxableEarnings, law.taxMonthlyExemption)
    : { totalTax: 0, steps: [] };
  const incomeTax = taxCalc.totalTax;

  // کسر تاخیر و تعجیل (دقیقه‌ای بر اساس مزد ساعتی)
  const latenessMinutes = Math.max(0, Number(member.latenessMinutes) || 0);
  const absenceAndLatenessDeduction = Math.round((latenessMinutes / 60) * effectiveHourlyWage);

  const advancePayment = Math.max(0, Math.round(Number(member.advancePayment) || 0));
  const loanInstallment = Math.max(0, Math.round(Number(member.loanInstallment) || 0));
  const otherDeductions = Math.max(0, Math.round(Number(member.otherDeductions) || 0));

  const totalDeductions =
    employeeInsurance +
    incomeTax +
    absenceAndLatenessDeduction +
    advancePayment +
    loanInstallment +
    otherDeductions;

  const netPayable = Math.max(0, grossEarnings - totalDeductions);
  const totalEmployerCost = grossEarnings + totalEmployerInsurance23Percent;

  let appliedWorkshopCost = totalEmployerCost;
  if (isLegacyFixedRecord) {
    appliedWorkshopCost = Math.max(0, Math.round(Number(member.monthlySalary) || 0));
  } else if (period.costingBasis === 'gross') {
    appliedWorkshopCost = grossEarnings;
  } else if (period.costingBasis === 'net') {
    appliedWorkshopCost = netPayable;
  } else {
    appliedWorkshopCost = totalEmployerCost;
  }

  return {
    memberId: member.id,
    calculationMode,
    daysInMonth,
    effectivePaidDays,
    unpaidAbsenceDays,
    effectiveDailyWage,
    effectiveHourlyWage,
    baseSalary,
    seniorityPay,
    housingAllowance,
    groceryAllowance,
    maritalAllowance,
    childAllowance,
    overtimePay,
    holidayPay,
    nightShiftPay,
    jobResponsibilityAllowance,
    salesCommission,
    bonusAmount,
    transportAllowance,
    grossEarnings,
    insurableEarnings,
    insuranceCapApplied,
    taxableEarnings,
    taxBracketSteps: taxCalc.steps,
    employeeInsurance,
    incomeTax,
    absenceAndLatenessDeduction,
    advancePayment,
    loanInstallment,
    otherDeductions,
    totalDeductions,
    netPayable,
    employerInsurance20Percent,
    unemploymentInsurance3Percent,
    totalEmployerInsurance23Percent,
    totalEmployerCost,
    appliedWorkshopCost,
  };
}

export function reconcilePersonnelMonthlySalaries(
  personnelList: PersonnelMember[],
  rawLaw?: Partial<LaborLawConfig>,
  rawPeriod?: Partial<PayrollPeriodConfig>
): PersonnelMember[] {
  return (personnelList || []).map((member) => {
    const breakdown = calculateEmployeePayroll(member, rawLaw, rawPeriod);
    return {
      ...member,
      monthlySalary: breakdown.appliedWorkshopCost,
    };
  });
}

export function calculatePayrollSummary(
  personnelList: PersonnelMember[],
  rawLaw?: Partial<LaborLawConfig>,
  rawPeriod?: Partial<PayrollPeriodConfig>
): { summary: PayrollPeriodSummary; byId: Record<string, EmployeePayrollBreakdown> } {
  const byId: Record<string, EmployeePayrollBreakdown> = {};
  const summary: PayrollPeriodSummary = {
    totalEmployees: (personnelList || []).length,
    activeEmployees: 0,
    totalDaysWorked: 0,
    totalRegularHours: 0,
    totalOvertimeHours: 0,
    totalHolidayHours: 0,
    totalBaseSalary: 0,
    totalStatutoryAllowances: 0,
    totalVariableAndRolePay: 0,
    totalGrossEarnings: 0,
    totalInsurableEarnings: 0,
    totalEmployeeInsurance: 0,
    totalEmployerInsurance20: 0,
    totalUnemploymentInsurance3: 0,
    totalEmployerInsurance23: 0,
    totalSocialSecurity30Percent: 0,
    totalIncomeTax: 0,
    totalAdvancesAndLoans: 0,
    totalOtherDeductions: 0,
    totalDeductions: 0,
    totalNetPayable: 0,
    totalEmployerCost: 0,
    totalAppliedWorkshopPayroll: 0,
  };

  for (const member of personnelList || []) {
    const b = calculateEmployeePayroll(member, rawLaw, rawPeriod);
    byId[member.id] = b;
    if (!member.isActive) continue;

    summary.activeEmployees += 1;
    summary.totalDaysWorked += b.effectivePaidDays;
    summary.totalRegularHours +=
      b.calculationMode === 'hourly'
        ? Math.max(0, Number(member.regularHoursWorked) || 0)
        : Math.round(b.effectivePaidDays * (rawLaw?.standardDailyHours || LABOR_LAW_1405_DEFAULTS.standardDailyHours));
    summary.totalOvertimeHours += Math.max(0, Number(member.overtimeHours) || 0);
    summary.totalHolidayHours += Math.max(0, Number(member.holidayHours) || 0);

    summary.totalBaseSalary += b.baseSalary;
    summary.totalStatutoryAllowances +=
      b.seniorityPay + b.housingAllowance + b.groceryAllowance + b.maritalAllowance + b.childAllowance;
    summary.totalVariableAndRolePay +=
      b.overtimePay +
      b.holidayPay +
      b.nightShiftPay +
      b.jobResponsibilityAllowance +
      b.salesCommission +
      b.bonusAmount +
      b.transportAllowance;
    summary.totalGrossEarnings += b.grossEarnings;

    summary.totalInsurableEarnings += b.insurableEarnings;
    summary.totalEmployeeInsurance += b.employeeInsurance;
    summary.totalEmployerInsurance20 += b.employerInsurance20Percent;
    summary.totalUnemploymentInsurance3 += b.unemploymentInsurance3Percent;
    summary.totalEmployerInsurance23 += b.totalEmployerInsurance23Percent;
    summary.totalSocialSecurity30Percent += b.employeeInsurance + b.totalEmployerInsurance23Percent;

    summary.totalIncomeTax += b.incomeTax;
    summary.totalAdvancesAndLoans += b.advancePayment + b.loanInstallment;
    summary.totalOtherDeductions += b.otherDeductions + b.absenceAndLatenessDeduction;
    summary.totalDeductions += b.totalDeductions;

    summary.totalNetPayable += b.netPayable;
    summary.totalEmployerCost += b.totalEmployerCost;
    summary.totalAppliedWorkshopPayroll += b.appliedWorkshopCost;
  }

  return { summary, byId };
}

export function formatPayrollAmount(
  tomanAmount: number,
  display: 'toman' | 'rial' = 'toman'
): string {
  const val = display === 'rial' ? Math.round(tomanAmount * 10) : Math.round(tomanAmount);
  return val.toLocaleString('fa-IR');
}

export function getPayrollUnitLabel(display: 'toman' | 'rial' = 'toman'): string {
  return display === 'rial' ? 'ریال' : 'تومان';
}

export function exportPayrollLedgerCsv(
  personnelList: PersonnelMember[],
  rawLaw?: Partial<LaborLawConfig>,
  rawPeriod?: Partial<PayrollPeriodConfig>
): void {
  const period = normalizePayrollPeriod(rawPeriod);
  const multiplier = period.currencyDisplay === 'rial' ? 10 : 1;
  const currencyName = getPayrollUnitLabel(period.currencyDisplay);

  const headers = [
    'کد پرسنلی',
    'نام و نام خانوادگی',
    'کد ملی',
    'واحد سازمانی',
    'سمت',
    'نحوه محاسبه',
    'وضعیت فعالیت',
    'روز کارکرد',
    'اضافه‌کار (ساعت)',
    'تعطیل‌کاری (ساعت)',
    `حقوق پایه (${currencyName})`,
    `سنوات (${currencyName})`,
    `حق مسکن (${currencyName})`,
    `بن خواربار (${currencyName})`,
    `حق تاهل (${currencyName})`,
    `حق اولاد (${currencyName})`,
    `مبلغ اضافه‌کار و تعطیل‌کاری (${currencyName})`,
    `حق سرپرستی و پورسانت (${currencyName})`,
    `جمع ناخالص (${currencyName})`,
    `مزد مشمول بیمه (${currencyName})`,
    `بیمه ۷٪ کارگر (${currencyName})`,
    `مالیات حقوق (${currencyName})`,
    `مساعده و وام و کسورات (${currencyName})`,
    `خالص پرداختی (${currencyName})`,
    `بیمه ۲۳٪ کارفرما (${currencyName})`,
    `بهای تمام‌شده کارفرما (${currencyName})`,
    'شماره کارت / شبا',
  ];

  const escapeCell = (val: string | number) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = (personnelList || []).map((m) => {
    const b = calculateEmployeePayroll(m, rawLaw, period);
    return [
      m.personnelCode || m.id,
      m.fullName,
      m.nationalCode || '',
      PERSONNEL_UNIT_LABELS[m.unit] || m.unit,
      m.roleTitle,
      CALCULATION_MODE_LABELS[b.calculationMode],
      m.isActive ? 'فعال' : 'غیرفعال',
      b.effectivePaidDays,
      m.overtimeHours || 0,
      m.holidayHours || 0,
      Math.round(b.baseSalary * multiplier),
      Math.round(b.seniorityPay * multiplier),
      Math.round(b.housingAllowance * multiplier),
      Math.round(b.groceryAllowance * multiplier),
      Math.round(b.maritalAllowance * multiplier),
      Math.round(b.childAllowance * multiplier),
      Math.round((b.overtimePay + b.holidayPay + b.nightShiftPay) * multiplier),
      Math.round(
        (b.jobResponsibilityAllowance + b.salesCommission + b.bonusAmount + b.transportAllowance) *
          multiplier
      ),
      Math.round(b.grossEarnings * multiplier),
      Math.round(b.insurableEarnings * multiplier),
      Math.round(b.employeeInsurance * multiplier),
      Math.round(b.incomeTax * multiplier),
      Math.round(
        (b.advancePayment + b.loanInstallment + b.otherDeductions + b.absenceAndLatenessDeduction) *
          multiplier
      ),
      Math.round(b.netPayable * multiplier),
      Math.round(b.totalEmployerInsurance23Percent * multiplier),
      Math.round(b.totalEmployerCost * multiplier),
      m.bankCardOrShaba || '',
    ]
      .map(escapeCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `workshop-payroll-${period.year}-${String(period.monthIndex).padStart(2, '0')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
