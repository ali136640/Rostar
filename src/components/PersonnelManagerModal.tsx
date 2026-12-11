import React from 'react';
import {
  LaborLawConfig,
  PayrollPeriodConfig,
  PersonnelMember,
} from '../types/vermicompost';
import { PayrollDesktopDashboard } from './payroll/PayrollDesktopDashboard';
import { X } from 'lucide-react';

interface PersonnelManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnelList: PersonnelMember[];
  laborLawConfig?: LaborLawConfig;
  payrollPeriod?: PayrollPeriodConfig;
  monthlyProductionCapacityKg?: number;
  workshopName?: string;
  onUpdatePersonnelList: (updated: PersonnelMember[]) => void;
  onUpdatePayrollState?: (next: {
    personnelList: PersonnelMember[];
    laborLawConfig: LaborLawConfig;
    payrollPeriod: PayrollPeriodConfig;
  }) => void;
}

export const PersonnelManagerModal: React.FC<PersonnelManagerModalProps> = ({
  isOpen,
  onClose,
  personnelList,
  laborLawConfig,
  payrollPeriod,
  monthlyProductionCapacityKg,
  workshopName,
  onUpdatePersonnelList,
  onUpdatePayrollState,
}) => {
  if (!isOpen) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-5 overflow-y-auto no-print"
    >
      <div className="w-full max-w-7xl bg-stone-50 dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl p-4 sm:p-6 my-4 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-4 p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-200/70 dark:hover:bg-stone-800 z-10"
          aria-label="بستن پنجره پرسنل"
        >
          <X className="w-5 h-5" />
        </button>

        <PayrollDesktopDashboard
          personnelList={personnelList}
          laborLawConfig={laborLawConfig}
          payrollPeriod={payrollPeriod}
          monthlyProductionCapacityKg={monthlyProductionCapacityKg}
          workshopName={workshopName}
          onUpdatePayrollState={(next) => {
            if (onUpdatePayrollState) {
              onUpdatePayrollState(next);
            } else {
              onUpdatePersonnelList(next.personnelList);
            }
          }}
          onCloseModal={onClose}
        />
      </div>
    </div>
  );
};
