import React from 'react';
import {
  ArrowLeft,
  DollarSign,
  Users,
  Wrench,
  Sparkles,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Sliders,
  Lock,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';

export type ComingSoonModuleType =
  | 'finance'
  | 'hrm'
  | 'engineering'
  | 'housekeeping';

interface ModuleConfig {
  title: string;
  subtitle: string;
  icon: React.ElementType;
  colorClass: string;
  badgeClass: string;
  plannedQuarter: string;
  description: string;
  features: string[];
}

const MODULE_CONFIGS: Record<ComingSoonModuleType, ModuleConfig> = {
  finance: {
    title: 'Finance',
    subtitle: 'Bank Reconciliation Statement (BRS) verification — matching sales figures & settlements against bank statements',
    icon: DollarSign,
    colorClass: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    plannedQuarter: 'Finance & BRS Module',
    description:
      'Primarily handles verification of the Bank Reconciliation Statement (BRS) — ensuring daily banquet sales figures, advances, and 5-mode settlement amounts match bank statements cleanly alongside GST cost centers and credit aging.',
    features: [
      'Daily Bank Reconciliation Statement (BRS) verification vs. banquet settlements',
      '5-mode cashier collection matching (Cash, UPI, Card, NEFT/RTGS, Cheque)',
      'Variance flagging for unsettled POS batches and pending corporate deposits',
      'GST SAC cost center mapping & corporate credit aging ledgers',
    ],
  },
  hrm: {
    title: 'HRM',
    subtitle: 'Leaves, weekly offs, attendance tracking, duty rosters & payroll management',
    icon: Users,
    colorClass: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    plannedQuarter: 'HRM Module',
    description:
      'Manages staff leaves, weekly offs, daily attendance logs, banquet service duty rosters, and monthly payroll calculations across both dedicated departments and lean multi-hat hotel teams.',
    features: [
      'Employee leave requests, weekly off schedules & comp-off balances',
      'Shift attendance tracking & pax-driven banquet staffing ratios',
      'Monthly payroll processing, overtime & casual staff wage vouchers',
      'Department roster allocation for Level 1 Managers & Level 2 Supervisors',
    ],
  },
  engineering: {
    title: 'Engineering',
    subtitle: 'Audio-Visual (AV) systems & venue climate control (HVAC) operations',
    icon: Wrench,
    colorClass: 'text-rose-600 bg-rose-50 border-rose-200',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    plannedQuarter: 'Engineering Module',
    description:
      'Controls Audio-Visual (AV) setups — microphones, projectors, LED screens, stage lighting, and sound checks — together with venue climate control (HVAC pre-cooling and ambient temperature calibration) before every event.',
    features: [
      'Venue climate control (HVAC) pre-cooling & temperature calibration schedules',
      'Audio-Visual (AV) console, wireless mics, projector & LED wall readiness checks',
      'Stage lighting load verification & acoustic soundcheck sign-off per FP',
      'Multi-hat handoff checklists for dedicated Engineers or Operations Managers',
    ],
  },
  housekeeping: {
    title: 'Housekeeping',
    subtitle: 'Flower arrangements, linen & laundry turnaround, and washroom & venue cleaning staff',
    icon: Sparkles,
    colorClass: 'text-teal-600 bg-teal-50 border-teal-200',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
    plannedQuarter: 'Housekeeping Module',
    description:
      'Coordinates banquet venue flower arrangements, table linen and laundry turnaround, and dedicated staff scheduling for washroom hygiene and pre/post-event hall cleaning.',
    features: [
      'Stage, reception & table centerpiece flower arrangement readiness tracking',
      'Banquet linen, chair cover & napkin laundry dispatch and turnaround logs',
      'Dedicated washroom attendant & sanitization checklists throughout functions',
      'Pre-event hall deep cleaning & rapid post-session turnover verification',
    ],
  },
};

interface ComingSoonViewProps {
  module: ComingSoonModuleType;
  onBackToDashboard: () => void;
  onOpenErpMasters?: () => void;
}

export const ComingSoonView: React.FC<ComingSoonViewProps> = ({
  module,
  onBackToDashboard,
  onOpenErpMasters,
}) => {
  const { erpMasters, canEditMasters, activeUnit } = useBEMS();
  const config = MODULE_CONFIGS[module] || MODULE_CONFIGS.finance;
  const Icon = config.icon;
  const housekeepingItems = erpMasters.housekeepingChecklistItems || [];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Navigation Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-teal-900 hover:bg-sky-100/60 border border-slate-200 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-600">
          <span className="font-bold text-slate-800">Unit {activeUnit.code}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-teal-800">{config.plannedQuarter}</span>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white border border-sky-200 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
          <Icon className="w-64 h-64 text-slate-900" />
        </div>

        <div className="relative z-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border shadow-sm shrink-0 ${config.colorClass}`}>
                <Icon className="w-7 h-7" />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {config.title}
                  </h1>
                  <span className="text-[11px] font-mono text-teal-700 font-semibold">
                    · Masters Configurable
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {config.subtitle}
                </p>
              </div>
            </div>

            {onOpenErpMasters && (
              <button
                onClick={onOpenErpMasters}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition-colors cursor-pointer shrink-0"
              >
                {canEditMasters ? (
                  <>
                    <Sliders className="w-3.5 h-3.5 text-teal-400" />
                    <span>Edit Module Masters</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-slate-300" />
                    <span>View ERP Masters</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="p-4 bg-sky-50/70 border border-sky-100 rounded-2xl">
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {config.description}
            </p>
          </div>

          {/* Live Unit-Configured ERP Foundation Masters Preview */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-teal-600" />
                <span>Configured {activeUnit.code} Master Parameters</span>
              </h3>
              <span className="text-[10px] font-mono text-slate-500">
                {canEditMasters ? 'Editable by Unit Admin' : 'Read-Only View'}
              </span>
            </div>

            {module === 'finance' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {erpMasters.financeCostCenters.filter(cc => cc.isActive).map(cc => (
                    <div key={cc.id} className="p-2.5 bg-white border border-emerald-200 rounded-xl flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-800">{cc.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">GL {cc.glPrefix}</div>
                      </div>
                      <div className="text-right font-mono text-[10px] tabular-nums">
                        <div className="font-bold text-emerald-700">{cc.code}</div>
                        <div className="text-slate-500">SAC {cc.sacCode}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="font-semibold">Credit Aging Buckets:</span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {erpMasters.creditAgingBuckets.join(' · ')}
                  </span>
                </div>
              </div>
            )}

            {module === 'hrm' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {erpMasters.hrmDesignations.filter(d => d.isActive).map(d => (
                  <div key={d.id} className="p-2.5 bg-white border border-indigo-200 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">{d.designation}</div>
                      <div className="text-[10px] text-slate-500">{d.department}</div>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums">
                      <div className="font-bold text-indigo-700">1 : {d.guestsPerStaffRatio} pax</div>
                      <div className="text-[10px] text-slate-500">{d.standardShiftHours}h shift</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {module === 'engineering' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {erpMasters.engineeringChecklistItems.filter(item => item.isActive).map(item => (
                  <div key={item.id} className="p-2.5 bg-white border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800">{item.taskName}</div>
                      <div className="text-[10px] text-slate-500">{item.category}</div>
                    </div>
                    <div className="text-right font-mono text-[10px] tabular-nums whitespace-nowrap shrink-0">
                      <div className="font-bold text-rose-700">-{item.leadMinutesBeforeEvent} mins</div>
                      <div className="text-slate-500">{item.isMandatory ? 'Mandatory' : 'Optional'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {module === 'housekeeping' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {housekeepingItems.filter(item => item.isActive).map(item => (
                  <div key={item.id} className="p-2.5 bg-white border border-teal-200 rounded-xl flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800">{item.taskName}</div>
                      <div className="text-[10px] text-slate-500">{item.category}</div>
                    </div>
                    <div className="text-right font-mono text-[10px] tabular-nums whitespace-nowrap shrink-0">
                      <div className="font-bold text-teal-700">-{item.leadMinutesBeforeEvent} mins</div>
                      <div className="text-slate-500">{item.isMandatory ? 'Mandatory' : 'Optional'}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              <span>Core Module Capabilities In Active Design</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {config.features.map((feature, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-white border border-slate-200 rounded-xl flex items-start gap-2.5 text-xs text-slate-700 shadow-2xs"
                >
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span className="font-medium">{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>Module architecture aligned with HotQube Hospitality ERP standard.</span>
            </div>

            <button
              onClick={onBackToDashboard}
              className="px-4 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Return to Daily Operations</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
