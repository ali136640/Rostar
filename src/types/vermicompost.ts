export type ProductType = 
  | 'vermicompost' // ورمیکمپوست درجه ۱ صادراتی
  | 'traditional_compost' // کمپوست سنتی پوسیده گاوی/گیاهی
  | 'worm_tea' // چای کمپوست و عصاره مایع ورمی‌تی
  | 'spent_coffee_substrate'; // بستر تخصصی تفاله قهوه قارچ و گیاهان اسیددوست

export interface CustomRawMaterial {
  id: string;
  name: string;
  category: 'carbon' | 'nitrogen' | 'mineral' | 'starter' | 'additive';
  enabled: boolean;
  ratioPercent: number; // درصد در توده
  pricePerUnit: number; // قیمت هر واحد (تومان)
  unit: 'kg' | 'liter';
  moisturePercent: number; // درصد رطوبت ورودی
  roleDescription: string;
  sourceProductId?: string;
}

export type PersonnelUnit =
  | 'management'
  | 'accounting'
  | 'sales_marketing'
  | 'precompost'
  | 'bed'
  | 'lab'
  | 'packaging'
  | 'other';

export type PayrollCalculationMode =
  | 'law_monthly'
  | 'daily_attendance'
  | 'hourly'
  | 'fixed_agreed';

export type PayrollCostingBasis = 'employer_total' | 'gross' | 'net';

export interface LaborLawConfig {
  year: number; // e.g., 1405
  dailyMinWage: number; // حداقل مزد روزانه (تومان) - ۱۴۰۵: 554,185
  monthlyHousingAllowance: number; // حق مسکن ماهانه (تومان) - ۱۴۰۵: 3,000,000
  monthlyGroceryAllowance: number; // بن خواربار کارگری ماهانه (تومان) - ۱۴۰۵: 2,200,000
  monthlyMaritalAllowance: number; // حق تاهل ماهانه (تومان) - ۱۴۰۵: 500,000
  monthlyChildAllowancePerChild: number; // حق اولاد هر فرزند ماهانه (تومان) - ۱۴۰۵: 1,662,555
  monthlyAnnualSeniorityBase: number; // پایه سنوات سالانه (تومان در ماه به ازای هر سال) - ۱۴۰۵: 500,000
  standardMonthlyHours: number; // ساعت کار قانونی ماهانه (پیش‌فرض ۲۲۰)
  standardDailyHours: number; // ساعت کار قانونی روزانه (پیش‌فرض ۷.۳۳۳)
  overtimeMultiplier: number; // ضریب اضافه‌کار (۱.۴)
  holidayMultiplier: number; // ضریب تعطیل‌کاری / جمعه‌کاری (۱.۴ یا ۱.۹۶ یا ۲.۴)
  nightShiftMultiplier: number; // فوق‌العاده شب‌کاری (۰.۳۵)
  employeeInsuranceRatePercent: number; // بیمه سهم کارگر (۷٪)
  employerInsuranceRatePercent: number; // بیمه سهم کارفرما (۲۰٪)
  unemploymentInsuranceRatePercent: number; // بیمه بیکاری (۳٪)
  insuranceSalaryCapMultiple: number; // سقف بیمه تامین اجتماعی (۷ برابر حداقل مزد)
  taxMonthlyExemption: number; // سقف معافیت مالیات حقوق ماهانه ۱۴۰۵: 40,000,000 تومان
  deductTwoSeventhEmployeeInsuranceFromTax: boolean; // کسر ۲/۷ بیمه کارگر از درآمد مشمول مالیات
  prorateAllowancesByDaysWorked: boolean; // محاسبه بن/مسکن/تاهل متناسب با روزهای کارکرد
}

export interface PayrollPeriodConfig {
  year: number;
  monthIndex: number; // 1..12 (1=فروردین ... 9=آذر ... 12=اسفند)
  monthName: string;
  standardDays: number; // 29 | 30 | 31
  currencyDisplay: 'toman' | 'rial';
  costingBasis: PayrollCostingBasis; // مبنای ثبت در هزینه تولید کارگاه
}

export interface PersonnelMember {
  id: string;
  personnelCode?: string; // کد پرسنلی
  fullName: string;
  roleTitle: string; // سمت
  unit: PersonnelUnit;
  monthlySalary: number; // هزینه موثر ماهانه لحاظ شده در بهای تمام‌شده کارگاه (تومان)
  phone?: string;
  nationalCode?: string;
  insuranceNumber?: string;
  bankCardOrShaba?: string;
  isActive: boolean;
  hireDate?: string;
  notes?: string;

  // Comprehensive Payroll & Attendance Fields (all optional for full backward compatibility)
  calculationMode?: PayrollCalculationMode;
  maritalStatus?: 'single' | 'married';
  childrenCount?: number;
  seniorityYears?: number; // سابقه سنوات (تعداد سال)

  daysInMonth?: number; // تعداد روز دوره (۳۰ / ۳۱ / ۲۹)
  daysWorked?: number; // روزهای کارکرد عادی + تعطیلات رسمی ماه
  paidLeaveDays?: number; // مرخصی استحقاقی استفاده‌شده (مشمول حقوق)
  unpaidAbsenceDays?: number; // غیبت / مرخصی بدون حقوق

  dailyRateOverride?: number; // دستمزد روزانه توافقی (اگر بالاتر از حداقل مزد قانون کار باشد)
  hourlyRateOverride?: number; // دستمزد ساعتی توافقی (در حالت ساعتی یا نرخ خاص)
  fixedAgreedSalary?: number; // مبلغ پایه یا خالص/ناخالص توافقی در حالت ثابت
  regularHoursWorked?: number; // ساعات کارکرد عادی در حالت ساعتی
  overtimeHours?: number; // ساعات اضافه‌کار عادی (۴۰٪)
  holidayHours?: number; // ساعات جمعه‌کاری و تعطیل‌کاری
  nightShiftHours?: number; // ساعات شب‌کاری (۳۵٪)
  latenessMinutes?: number; // کسور تاخیر و تعجیل (دقیقه)

  jobResponsibilityAllowance?: number; // حق سرپرستی / فنی / مدیریت / مسئولیت (تومان)
  salesCommission?: number; // پورسانت فروش و بازاریابی (تومان)
  bonusAmount?: number; // پاداش / کارانه ماهانه (تومان)
  transportAllowance?: number; // کمک‌هزینه ایاب‌وذهاب و غذا (تومان)

  advancePayment?: number; // مساعده دریافتی (تومان)
  loanInstallment?: number; // قسط وام پرسنلی (تومان)
  otherDeductions?: number; // سایر کسورات / خسارت (تومان)

  hasInsurance?: boolean; // مشمول بیمه تامین اجتماعی (۷٪ کارگر + ۲۳٪ کارفرما)
  hasTax?: boolean; // مشمول مالیات پلکانی حقوق ۱۴۰۵
}

export interface ProductBatchRecord {
  id: string;
  batchCode: string;
  periodLabel: string;
  startDate: string;
  targetOutputKg: number;
  status: 'planned' | 'in_progress' | 'completed';
  notes?: string;
}

export interface ProductProductionDossier {
  productId: string;
  productName: string;
  fileName: string;
  linkedFormulaType: ProductType;
  enabledForProduction: boolean;
  conversionFactor: number;
  shrinkagePercent: number;
  rawMaterials: CustomRawMaterial[];
  costPackagingPerUnit: number;
  costProcessingEnergyPerUnit: number;
  targetMarginPercent: number;
  sellingPricePerUnit: number;
  isCustomSellingPrice: boolean;
  batches: ProductBatchRecord[];
  updatedAt?: string;
}

export interface ProductProductionProfile {
  productId: string;
  enabledForProduction: boolean;
  allocatedMonthlyCapacityKg: number;
  rawMaterialsCostPerUnit: number;
  packagingAndEnergyPerUnit: number;
  targetMarginPercent: number;
  batchNotes?: string;
}

export interface BatchConfig {
  targetOutputKg: number; // e.g. 1000 kg
  productType: ProductType; // ورمیکمپوست یا کمپوست معمولی یا ...
  
  // Ratios (0-100%)
  coffeeRatioPercent: number; // default 28.33%, can now be 0 to 100%
  cowManureRatioPercent: number;
  zeoliteRatioPercent: number;
  calciumCarbonateRatioPercent: number;
  moistureInputPercent: number;
  moistureOutputPercent: number;
  batchCode: string;
  startDate: string;

  // Custom Raw Materials list with toggle enabled/disabled
  rawMaterials: CustomRawMaterial[];

  // Pricing inputs
  priceCowManurePerKg: number;
  priceCoffeePerKg: number;
  priceZeolitePerKg: number;
  priceCalciumCarbonatePerKg: number;
  priceMolassesPerLiter: number;
  costPackagingPerKg: number;
  costLaborEnergyPerKg: number;
  
  // Profit Margin & Selling Price
  targetProfitMarginPercent: number; // e.g. 35% منطقی
  sellingPricePerKg: number; // can be overridden by user
  isCustomSellingPrice: boolean; // if true, user typed a price; if false, uses suggested price
  currency: 'تومان' | 'ریال';

  // Monthly Overhead
  monthlyFacilityRent: number;
  monthlyUtilitiesAndMisc: number; // قبوض و مصارف جاری ماهانه
  monthlyProductionCapacityKg: number;
  
  // Dynamic Personnel List & 1405 Payroll Settings
  personnelList: PersonnelMember[];
  laborLawConfig?: LaborLawConfig;
  payrollPeriod?: PayrollPeriodConfig;

  // Multi-product workshop production capacity & segregated unit cost profiles
  productCostProfiles?: Record<string, ProductProductionProfile>;

  // Separate per-product dossier files and independent period batches
  productDossiers?: Record<string, ProductProductionDossier>;
  activeDossierProductId?: string;
  activePeriodLabel?: string;
  conversionFactorOverride?: number;
}

export interface FormulationResult {
  targetOutputKg: number;
  productType: ProductType;
  totalRawFeedKg: number;
  conversionFactor: number;
  shrinkagePercent: number;

  // Calculated weights of active materials
  activeMaterialsBreakdown: {
    id: string;
    name: string;
    ratioPercent: number;
    weightKg: number;
    pricePerUnit: number;
    totalCost: number;
    unitCostPerKgFinished: number;
    unit: string;
  }[];

  // Classic fields kept for compatibility
  cowManureKg: number;
  coffeeKg: number;
  zeoliteKg: number;
  calciumCarbonateKg: number;
  molassesLiters: number;
  wormBiomassKg: number;
  wormCountApprox: number;
  bedAreaM2: number;
  bedHeightCm: number;
  feedingCycles: number;
  feedPerCycleKg: number;
  daysBetweenFeedings: number;
  totalDurationDays: number;

  // Financial Outputs
  totalCowManureCost: number;
  totalCoffeeCost: number;
  totalZeoliteCost: number;
  totalCalciumCarbonateCost: number;
  totalMolassesCost: number;
  totalRawMaterialsCost: number;
  totalPackagingCost: number;
  totalLaborEnergyCost: number;

  // Monthly Overhead Allocation
  activePersonnelCount: number;
  monthlyLaborPayrollTotal: number;
  monthlyFacilityRent: number;
  monthlyUtilitiesAndMisc: number;
  monthlyFixedOverheadTotal: number;
  
  laborCostPerKgFinished: number;
  rentCostPerKgFinished: number;
  utilitiesCostPerKgFinished: number;
  totalOverheadPerKgFinished: number;
  
  totalBatchLaborCost: number;
  totalBatchRentCost: number;
  totalBatchUtilitiesCost: number;
  totalBatchOverheadCost: number;

  totalBatchProductionCost: number;
  costPerKgFinished: number;
  rawFeedCostPerKgFinished: number;
  
  // Suggested Selling Price based on target logical margin
  suggestedSellingPricePerKg: number;
  suggestedRevenue: number;
  suggestedGrossProfit: number;

  // Actual values using current sellingPricePerKg
  projectedRevenue: number;
  projectedGrossProfit: number;
  profitMarginPercent: number;
  breakEvenSellingPrice: number;
}

export interface BioassayChecklist {
  tempBelow25: boolean;
  odorClean: boolean;
  moistureTested: boolean;
  wormBioassay24h: boolean;
  operatorNotes: string;
  signedBy: string;
  isApproved: boolean;
  approvalDate?: string;
}

export interface FeedingCycleLog {
  cycleNumber: number;
  targetDay: number;
  feedKg: number;
  layerThicknessCm: number;
  isApplied: boolean;
  textureChecked: boolean;
  dateApplied?: string;
}

export interface TroubleCase {
  id: string;
  symptom: string;
  category: 'moisture' | 'ph' | 'temperature' | 'odor' | 'sieving';
  cause: string;
  remedy: string;
  urgency: 'high' | 'medium' | 'critical';
}

export interface LabSignatories {
  workshopName: string;
  precompostSupervisor: string;
  precompostTitle: string;
  bedSupervisor: string;
  bedTitle: string;
  technicalManager: string;
  technicalTitle: string;
  laboratoryName: string;
  standardCode: string;
}

export interface WorkshopAppState {
  config: BatchConfig;
  checklist: BioassayChecklist;
  cycles: FeedingCycleLog[];
  signatories: LabSignatories;
  lastUpdated: string;
}
