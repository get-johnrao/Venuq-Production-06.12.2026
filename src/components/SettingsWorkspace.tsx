import React, { useState, useEffect } from 'react';
import { useBEMS } from '../context/BEMSContext';
import { MasterTabType } from './masters/BanquetMastersHubModal';
import {
  Database,
  RefreshCw,
  HardDrive,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  FileText,
  Lock,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  Layers,
  Settings as SettingsIcon,
  Server,
  ExternalLink,
  ChevronRight,
  Calculator,
  CreditCard,
  Receipt,
  UtensilsCrossed,
  CalendarDays,
  Briefcase,
  Compass,
  UserCheck,
  ShieldAlert,
  Shield,
  UserPlus,
  User,
  Camera,
  Sliders,
  ClipboardList,
  Calendar,
  Wrench,
  UploadCloud,
  CalendarPlus,
  BookOpen,
} from 'lucide-react';
import { formatINR } from '../utils/formatters';
import { NightAuditModal } from './NightAuditModal';
import { UserManagement } from './UserManagement';
import { UserProfileModal } from './UserProfileModal';
import { SuperAdminBillingConsole } from './SuperAdminBillingConsole';
import { PropertyAdminSubscriptionPanel } from './PropertyAdminSubscriptionPanel';

interface SettingsWorkspaceProps {
  onBackToDashboard?: () => void;
  onOpenMaster: (tab: MasterTabType) => void;
  onOpenQuotationSettings: () => void;
  onOpenPropertyManagement: () => void;
  onOpenAuditLogs: () => void;
  highlightCacheCard?: boolean;
}

export const SettingsWorkspace: React.FC<SettingsWorkspaceProps> = ({
  onBackToDashboard,
  onOpenMaster,
  onOpenQuotationSettings,
  onOpenPropertyManagement,
  onOpenAuditLogs,
  highlightCacheCard = false,
}) => {
  const {
    activeUnit,
    activeUnitCode,
    activeBusinessDate,
    currentUser,
    canEditMasters,
    billingTariffRules,
    enquiries,
    nightAuditRecords,
    downloadMultiSheetMaster,
    exportUnitBackupJSON,
    importUnitBackupJSON,
    resetSampleUnit,
    cashierTallies,
    roleTemplates,
  } = useBEMS();

  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmResetSM00, setConfirmResetSM00] = useState(false);
  const [isNightAuditOpen, setIsNightAuditOpen] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPulseHighlighted, setIsPulseHighlighted] = useState(highlightCacheCard);

  useEffect(() => {
    if (highlightCacheCard) {
      setIsPulseHighlighted(true);
      const el = document.getElementById('offline-cache-card');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const timer = setTimeout(() => {
        setIsPulseHighlighted(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [highlightCacheCard]);

  const halfGst = Number((billingTariffRules.defaultTaxPercent / 2).toFixed(2));

  const handleExportBackup = () => {
    const json = exportUnitBackupJSON(activeUnitCode);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VenuQ_Backup_${activeUnitCode}_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const res = importUnitBackupJSON(text, activeUnitCode);
        if (res.success) {
          setImportStatus('Backup restored to Local Browser Storage!');
          setTimeout(() => setImportStatus(null), 4000);
        } else {
          setImportStatus(`Restore error: ${res.message}`);
        }
      } catch (err: any) {
        setImportStatus(`Failed to parse backup JSON: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-sky-200/80">
        <div>
          <div className="flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 text-teal-700" />
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Settings &amp; Master Configuration
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Enterprise administration, operational banquet masters, taxation rules, local browser persistence, and disaster recovery.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs px-2.5 py-1 rounded-xl bg-teal-100/80 text-teal-900 font-bold border border-teal-300">
            Active Unit: {activeUnitCode} ({activeUnit.name})
          </span>
        </div>
      </div>

      {/* SECTION 0: PROPERTY LICENSING, PER-MODULE USAGE, INVOICE LEDGER & INTERNAL AUDITS */}
      {currentUser?.role === 'SuperAdmin' && <SuperAdminBillingConsole />}
      {currentUser?.role === 'Admin' && <PropertyAdminSubscriptionPanel />}


      {/* SECTION 2: OPERATIONAL BANQUET, COMMERCIAL & ERP MASTERS */}
      <div className="bg-white border border-sky-200 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <span className="text-xs font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-teal-600" />
              <span>Operational, Commercial &amp; ERP Masters (18 Categories)</span>
            </span>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize venues, digital venue brochures, session slots, meal session menus, dropdown lists, BEO presets, Muhurtham dates, rate/tax tariffs, and ERP reference masters per unit.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold border ${
              canEditMasters
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}>
              {canEditMasters ? 'Editable (Unit Admin / SuperAdmin)' : 'Read-Only View'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            onClick={() => onOpenMaster('venues')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Venues &amp; Layouts
                </span>
                <span className="text-[10px] text-slate-500">Capacities, MG &amp; Hall Config</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('venueBrochure')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Venue Brochure &amp; Kit
                </span>
                <span className="text-[10px] text-slate-500">Sections, Photos, Links &amp; Maps</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('sessionSlots')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Session Slots &amp; Timings
                </span>
                <span className="text-[10px] text-slate-500">Slots, Lead Mins &amp; Closed Hours</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('mealSessions')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Meal Session Templates
                </span>
                <span className="text-[10px] text-slate-500">Additional Sessions, Menus &amp; Rates</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('menuPackages')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Menu &amp; F&amp;B Packages
                </span>
                <span className="text-[10px] text-slate-500">Buffet, High Tea &amp; Per-Plate Tiers</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('menuCourses')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Menu Courses &amp; Dish Library
                </span>
                <span className="text-[10px] text-slate-500">Prefixed Courses &amp; Veg / Non-Veg Dishes</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('inclusions')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Amenities &amp; Inclusions
                </span>
                <span className="text-[10px] text-slate-500">AV, Stage, Welcome Drinks &amp; FOC</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('eventTypes')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Event Types
                </span>
                <span className="text-[10px] text-slate-500">Weddings, Corporate &amp; Social</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('classifications')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Dropdowns &amp; Lists
                </span>
                <span className="text-[10px] text-slate-500">Seating, Shifts, Reasons &amp; Categories</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('beoPresets')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  BEO &amp; FP Presets
                </span>
                <span className="text-[10px] text-slate-500">Setup Defaults, Linen &amp; Signatories</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('muhurthamDates')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Muhurtham Calendar Master
                </span>
                <span className="text-[10px] text-slate-500">Auspicious Dates &amp; Yield Tiers</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('billingTariffs')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Rate, Tax &amp; Tariff Rules
                </span>
                <span className="text-[10px] text-slate-500">GST Slabs, SAC, Splits &amp; Hold Rules</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('corporateClients')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <Briefcase className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Corporate Clients &amp; Agencies
                </span>
                <span className="text-[10px] text-slate-500">GSTINs, Tiers &amp; Credit Terms</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('leadSources')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Lead Sources &amp; Channels
                </span>
                <span className="text-[10px] text-slate-500">Direct, Referral, Digital &amp; OTA</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('accountHandlers')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Key Account Managers
                </span>
                <span className="text-[10px] text-slate-500">Sales Coordinators &amp; Contacts</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('settlementModes')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Settlement Modes &amp; GL
                </span>
                <span className="text-[10px] text-slate-500">Cash, UPI, Card, NEFT &amp; BTC</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('invoiceSeries')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  Cashier Invoice Series
                </span>
                <span className="text-[10px] text-slate-500">Counters, Prefixes &amp; Sequences</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>

          <button
            onClick={() => onOpenMaster('erpMasters')}
            className="p-3.5 bg-slate-50/70 hover:bg-teal-50/80 border border-slate-200 hover:border-teal-300 rounded-2xl text-left flex items-center justify-between transition-all group cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-xs group-hover:text-teal-900">
                  ERP Foundation Masters
                </span>
                <span className="text-[10px] text-slate-500">Finance, HRM &amp; Engineering</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
          </button>
        </div>
      </div>

      {/* SECTION 3: BILLING, TAXATION & SHIFT NIGHT AUDIT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Statutory GST & Tariff Governance */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-teal-600" />
                <span>GST &amp; Tariff Slab Rules</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold border border-emerald-200 tabular-nums">
                {billingTariffRules.defaultTaxPercent}% Statutory
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Govern statutory CGST ({halfGst}%) + SGST ({halfGst}%), SAC codes, concession thresholds, and advance hold policies.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={() => onOpenMaster('billingTariffs')}
              className="w-full px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs border border-teal-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-teal-700" />
              <span>Configure Tariff &amp; GST Rules</span>
            </button>
          </div>
        </div>

        {/* Quotation & Proposal Terms */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Proposal &amp; Terms</span>
              </span>
              <span className="text-[10px] font-mono text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full font-bold border border-sky-200">
                Configurable
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Configure PDF proposal headers, payment schedule clauses, cancellation terms, and signatory profiles.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={onOpenQuotationSettings}
              className="w-full px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs border border-teal-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <SettingsIcon className="w-3.5 h-3.5 text-teal-700" />
              <span>Quotation Settings &amp; Terms</span>
            </button>
          </div>
        </div>

        {/* Autonomous Midnight Night Audit & Business Date Rollover */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-indigo-700" />
                <span>Night Audit &amp; Auto-Rollover</span>
              </span>
              <span className="text-xs font-medium text-emerald-700">
                Auto 00:00
              </span>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>Business Date</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {activeBusinessDate}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {nightAuditRecords.length} Sealed
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Automatically seals daily collections at 00:00 Midnight, flags uninvoiced confirmed functions for Finance review, and opens the next calendar day.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsNightAuditOpen(true)}
              className="w-full px-3.5 py-2 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-indigo-200" />
              <span>Open Night Audit Ledger</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 4: BUILT-IN VECTOR PDF / EXCEL ENGINE & DISASTER RECOVERY BACKUPS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Built-In Vector PDF & Excel Engine */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Built-In PDF &amp; Excel Engine</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                Native Browser PDF
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Generate vector Quotations, Function Prospectus (FP) packets, GST Receipts, and complete multi-sheet Excel workbooks directly in your browser.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              onClick={onOpenQuotationSettings}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs border border-emerald-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-700" />
              <span>PDF Letterhead &amp; Terms</span>
            </button>
            <button
              onClick={downloadMultiSheetMaster}
              className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Disaster Recovery JSON Snapshots */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
                <Database className="w-4 h-4 text-teal-600" />
                <span>JSON Snapshots &amp; Migration</span>
              </span>
              <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md font-semibold">
                Offline Safe
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Export complete encrypted unit bookings, rate records, and configurations to JSON. Restore on any device.
            </p>
          </div>

          {importStatus && (
            <div className="p-2 bg-sky-50 border border-sky-200 rounded-xl text-[11px] text-teal-900 font-mono">
              {importStatus}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              onClick={handleExportBackup}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>Export Backup</span>
            </button>

            <label className="px-3.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs border border-teal-200 flex items-center gap-1.5 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-teal-700" />
              <span>Restore Backup</span>
              <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {/* SECTION 5: MULTI-PROPERTY UNITS, PITCH SANDBOX & SECURITY */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* User Profile & Photo Upload */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-amber-500" />
                <span>Profile &amp; Photo</span>
              </span>
              <span className="text-[10px] font-mono text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full font-bold border border-amber-200">
                {currentUser?.department || 'Staff'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 py-1">
              {currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="w-10 h-10 rounded-full object-cover border-2 border-amber-400 shadow-xs shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                  {currentUser?.name?.slice(0, 2).toUpperCase() || 'US'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-bold text-xs text-slate-800 truncate">{currentUser?.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{currentUser?.username} • {currentUser?.designation || currentUser?.role}</div>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Upload custom avatar photo and update your direct phone and work email.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={() => setIsProfileModalOpen(true)}
              className="w-full px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs border border-amber-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-amber-600" />
              <span>My Profile</span>
            </button>
          </div>
        </div>

        {/* Multi-Property Management */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>{currentUser?.role === 'SuperAdmin' ? 'Multi-Property Registry' : 'Property Profile & Backup'}</span>
              </span>
              <span className="text-[10px] font-mono text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full font-bold border border-teal-200">
                {activeUnit.code} Active
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {currentUser?.role === 'SuperAdmin'
                ? 'Register hotel properties, switch between units or ALL portfolio view, and manage per-unit JSON backups.'
                : `Manage property details and isolated JSON backups for your assigned hotel unit (${activeUnit.code}).`}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={onOpenPropertyManagement}
              className="w-full px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs border border-teal-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-teal-700" />
              <span>{currentUser?.role === 'SuperAdmin' ? 'Manage Properties & Units' : `Manage Unit ${activeUnit.code}`}</span>
            </button>
          </div>
        </div>

        {/* Identity & Access Provisioning Plane */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-amber-500" />
                <span>Identity Provisioning</span>
              </span>
              <span className="text-[10px] font-mono text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full font-bold border border-amber-200">
                {roleTemplates.filter((t) => t.isActive).length} Templates
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Manage property role preset templates, staff credentials, and enforce single-unit property isolation.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={() => setIsUserManagementOpen(true)}
              className="w-full px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs border border-amber-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-amber-600" />
              <span>Identity &amp; Access Plane</span>
            </button>
          </div>
        </div>

        {/* Operational Audit Log */}
        <div className="bg-white border border-sky-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Audit Trail &amp; Logs</span>
              </span>
              <span className="text-[10px] font-mono text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full font-bold border border-rose-200">
                Immutable
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Review timestamped audit trails of booking rate revisions, cancellations, and user authentication events.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={onOpenAuditLogs}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              <span>View System Audit Trail</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pitch Sandbox Reset if in SM00 */}
      {activeUnit.isSampleUnit && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-3xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold text-amber-900 text-xs block">
                Reset Sample Unit Pitch Sandbox ({activeUnitCode})
              </span>
              <span className="text-[11px] text-amber-700">
                Permanently purge all pitch test bookings and restore pristine zero-state for client demonstrations.
              </span>
            </div>
          </div>
          {confirmResetSM00 ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  resetSampleUnit();
                  setConfirmResetSM00(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer shadow-xs"
              >
                Confirm Purge SM00
              </button>
              <button
                onClick={() => setConfirmResetSM00(false)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmResetSM00(true)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Pitch</span>
            </button>
          )}
        </div>
      )}

      {/* Shift Register Closing Modal */}
      <NightAuditModal
        isOpen={isNightAuditOpen}
        onClose={() => setIsNightAuditOpen(false)}
      />

      {/* Identity & Access Provisioning Modal */}
      {isUserManagementOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-6xl my-auto animate-scaleIn">
            <UserManagement onClose={() => setIsUserManagementOpen(false)} />
          </div>
        </div>
      )}

      {/* User Profile & Photo Upload Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </div>
  );
};
