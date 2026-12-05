import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Edit2,
  Lock,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { CleanSlateVaultModal } from './CleanSlateVaultModal';
import { useBEMS } from '../context/BEMSContext';
import { useToast } from '../context/ToastContext';
import type {
  LicenseAccessStatus,
  LicensedWorkspaceModuleKey,
  PropertyBillingInvoice,
  PropertyBillingInvoiceStatus,
  PropertyBillingPaymentMode,
} from '../types';
import {
  ALL_LICENSED_MODULE_KEYS,
  DAY_MS,
  HOUR_MS,
  LICENSED_MODULE_CATALOG,
  computeInvoiceLedgerSummary,
  deriveInvoiceStatus,
  evaluatePropertyLicense,
} from '../utils/propertyLicensing';
import { formatINR } from '../utils/formatters';

type ConsoleTab = 'licensing' | 'invoices' | 'audits';

const PAYMENT_MODES: PropertyBillingPaymentMode[] = [
  'UPI',
  'NEFT/RTGS',
  'Bank Transfer',
  'Card',
  'Cheque',
  'Cash',
];

function toDateTimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatReadableDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getStatusVisual(status: LicenseAccessStatus): {
  label: string;
  textClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'perpetual':
      return { label: 'Perpetual', textClass: 'text-emerald-700', Icon: ShieldCheck };
    case 'active':
      return { label: 'Active', textClass: 'text-emerald-700', Icon: CheckCircle2 };
    case 'warning_72h':
      return { label: 'Warning (<72h)', textClass: 'text-amber-700', Icon: Clock };
    case 'grace_period':
      return { label: 'Grace Period', textClass: 'text-rose-700', Icon: AlertTriangle };
    case 'locked':
    default:
      return { label: 'Locked', textClass: 'text-rose-700', Icon: Lock };
  }
}

export const SuperAdminBillingConsole: React.FC<{ initialUnitCode?: string }> = ({ initialUnitCode }) => {
  const {
    currentUser,
    units,
    activeUnitCode,
    propertySubscriptions,
    slaClockNow,
    updatePropertySubscriptionAccess,
    extendPropertyGracePeriod,
    updateModuleUsageLicense,
    upsertPropertyBillingInvoice,
    deletePropertyBillingInvoice,
    upsertPropertyInternalAudit,
    deletePropertyInternalAudit,
  } = useBEMS();
  const { showToast } = useToast();

  const [selectedUnitCode, setSelectedUnitCode] = useState<string>(() => {
    const nonCorporate = units.find((u) => u.code.toUpperCase() !== 'IN00');
    const initial =
      activeUnitCode && activeUnitCode.toUpperCase() !== 'ALL'
        ? activeUnitCode.toUpperCase()
        : nonCorporate?.code.toUpperCase() || units[0]?.code.toUpperCase() || 'IN00';
    return initialUnitCode || initial;
  });
  const [activeTab, setActiveTab] = useState<ConsoleTab>('licensing');

  // Grace period custom extension input
  const [customGraceHours, setCustomGraceHours] = useState('24');
  const [graceReason, setGraceReason] = useState('');
  const [lockReasonInput, setLockReasonInput] = useState('');

  // Collapsed-by-default Advanced Maintenance drawer & password-protected Clean-Slate Vault modal
  const [isMaintenanceDrawerOpen, setIsMaintenanceDrawerOpen] = useState(false);
  const [isCleanSlateVaultOpen, setIsCleanSlateVaultOpen] = useState(false);

  // Invoice Ledger form state
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [billingPeriodLabel, setBillingPeriodLabel] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [amountInvoiced, setAmountInvoiced] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<PropertyBillingPaymentMode>('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [invoiceStatus, setInvoiceStatus] = useState<PropertyBillingInvoiceStatus>('Paid');
  const [invoiceRemarks, setInvoiceRemarks] = useState('');
  const [invoiceModules, setInvoiceModules] = useState<LicensedWorkspaceModuleKey[]>([
    ...ALL_LICENSED_MODULE_KEYS,
  ]);
  const [invoiceFilter, setInvoiceFilter] = useState<'All' | PropertyBillingInvoiceStatus>('All');

  // Internal Audits Conducted (SuperAdmin ONLY — simple Date + Text Box)
  const [editingAuditId, setEditingAuditId] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [auditNotes, setAuditNotes] = useState('');

  // STRICT VISIBILITY ISOLATION: Completely hidden from Tiers 2–5
  if (currentUser?.role !== 'SuperAdmin') {
    return null;
  }

  const resolvedUnitCode = useMemo(() => {
    if (units.some((u) => u.code.toUpperCase() === selectedUnitCode)) {
      return selectedUnitCode;
    }
    return units[0]?.code.toUpperCase() || 'IN00';
  }, [units, selectedUnitCode]);

  const selectedUnit = useMemo(
    () => units.find((u) => u.code.toUpperCase() === resolvedUnitCode) || units[0],
    [units, resolvedUnitCode]
  );

  const selectedSub = propertySubscriptions[resolvedUnitCode];
  const selectedEval = useMemo(
    () => (selectedSub ? evaluatePropertyLicense(selectedSub, 'Admin', slaClockNow) : null),
    [selectedSub, slaClockNow]
  );

  const invoiceSummary = useMemo(
    () => computeInvoiceLedgerSummary(selectedSub?.invoices || []),
    [selectedSub?.invoices]
  );

  const filteredInvoices = useMemo(() => {
    const list = selectedSub?.invoices || [];
    if (invoiceFilter === 'All') return list;
    return list.filter((inv) => inv.status === invoiceFilter);
  }, [selectedSub?.invoices, invoiceFilter]);

  if (!selectedUnit || !selectedSub || !selectedEval) {
    return null;
  }

  const propEval = selectedEval.property;
  const propVisual = getStatusVisual(propEval.status);
  const PropIcon = propVisual.Icon;

  const handleQuickExtendProperty = (days: number) => {
    const baseMs = Math.max(Date.now(), Date.parse(selectedSub.expiresAt) || Date.now());
    const nextIso = new Date(baseMs + days * DAY_MS).toISOString();
    const res = updatePropertySubscriptionAccess(resolvedUnitCode, {
      expiresAt: nextIso,
      isPerpetual: false,
      manualLock: false,
    });
    showToast(res.message, res.success ? 'success' : 'error');
  };

  const handleSetPropertyPresetWindow = (hoursFromNow: number, label: string) => {
    const nextIso = new Date(Date.now() + hoursFromNow * HOUR_MS).toISOString();
    const res = updatePropertySubscriptionAccess(resolvedUnitCode, {
      expiresAt: nextIso,
      isPerpetual: false,
      manualLock: false,
    });
    showToast(`${label} applied to ${resolvedUnitCode}.`, res.success ? 'success' : 'error');
  };

  const handleExtendGrace = (hours: number) => {
    const res = extendPropertyGracePeriod(resolvedUnitCode, hours, graceReason);
    if (res.success) {
      setGraceReason('');
    }
    showToast(res.message, res.success ? 'success' : 'error');
  };

  const handleTogglePropertyLock = () => {
    const nextLocked = !selectedSub.manualLock;
    const res = updatePropertySubscriptionAccess(resolvedUnitCode, {
      manualLock: nextLocked,
      manualLockReason: nextLocked ? lockReasonInput.trim() || 'Locked by SuperAdmin' : undefined,
    });
    if (res.success) {
      setLockReasonInput('');
    }
    showToast(res.message, res.success ? (nextLocked ? 'warning' : 'success') : 'error');
  };

  const resetInvoiceForm = () => {
    setEditingInvoiceId(null);
    setInvoiceNo(`VQ-${resolvedUnitCode}-${new Date().getFullYear()}-${String((selectedSub.invoices.length || 0) + 1).padStart(3, '0')}`);
    setBillingPeriodLabel('');
    const today = new Date().toISOString().split('T')[0];
    setInvoiceDate(today);
    setDueDate(today);
    setAmountInvoiced('');
    setAmountPaid('');
    setPaymentDate(today);
    setPaymentMode('UPI');
    setTransactionRef('');
    setInvoiceStatus('Paid');
    setInvoiceRemarks('');
    setInvoiceModules([...ALL_LICENSED_MODULE_KEYS]);
  };

  const openNewInvoiceForm = () => {
    resetInvoiceForm();
    setShowInvoiceForm(true);
  };

  const openEditInvoiceForm = (inv: PropertyBillingInvoice) => {
    setEditingInvoiceId(inv.id);
    setInvoiceNo(inv.invoiceNo);
    setBillingPeriodLabel(inv.billingPeriodLabel);
    setInvoiceDate(inv.invoiceDate);
    setDueDate(inv.dueDate || inv.invoiceDate);
    setAmountInvoiced(String(inv.amountInvoiced));
    setAmountPaid(String(inv.amountPaid));
    setPaymentDate(inv.paymentDate || '');
    setPaymentMode(inv.paymentMode || 'UPI');
    setTransactionRef(inv.transactionRef || '');
    setInvoiceStatus(inv.status);
    setInvoiceRemarks(inv.remarks || '');
    setInvoiceModules(
      inv.modulesCovered.length > 0 ? inv.modulesCovered : [...ALL_LICENSED_MODULE_KEYS]
    );
    setShowInvoiceForm(true);
  };

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const invoicedNum = Number(amountInvoiced) || 0;
    const paidNum = Number(amountPaid) || 0;
    const computedStatus = deriveInvoiceStatus(invoicedNum, paidNum, dueDate);
    const res = upsertPropertyBillingInvoice(resolvedUnitCode, {
      id: editingInvoiceId || undefined,
      invoiceNo,
      billingPeriodLabel,
      modulesCovered: invoiceModules,
      invoiceDate,
      dueDate: dueDate || undefined,
      amountInvoiced: invoicedNum,
      amountPaid: paidNum,
      paymentDate: paidNum > 0 ? paymentDate || invoiceDate : undefined,
      paymentMode: paidNum > 0 ? paymentMode : undefined,
      transactionRef,
      status: invoiceStatus || computedStatus,
      remarks: invoiceRemarks,
    });
    showToast(res.message, res.success ? 'success' : 'error');
    if (res.success) {
      setShowInvoiceForm(false);
      setEditingInvoiceId(null);
    }
  };

  const handleSaveAuditNote = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertPropertyInternalAudit(resolvedUnitCode, {
      id: editingAuditId || undefined,
      auditDate,
      notes: auditNotes,
    });
    showToast(res.message, res.success ? 'success' : 'error');
    if (res.success) {
      setEditingAuditId(null);
      setAuditNotes('');
      setAuditDate(new Date().toISOString().split('T')[0]);
    }
  };

  return (
    <section
      data-testid="superadmin-billing-console"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
    >
      {/* Top Console Header */}
      <div className="px-6 py-4 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-teal-400">
            SuperAdmin Exclusive · Multi-Property Licensing, Billing &amp; Internal Audits
          </p>
          <h2 className="text-lg font-extrabold tracking-tight text-white mt-0.5">
            Property Access Control, Invoice Ledger &amp; Audit Tracker
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
          <span>{units.length} Properties</span>
          <span aria-hidden="true">·</span>
          <span>7 Independently Licensed Modules</span>
        </div>
      </div>

      {/* Property Selector Strip */}
      <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
        {units.map((unit) => {
          const code = unit.code.toUpperCase();
          const sub = propertySubscriptions[code];
          const ev = sub ? evaluatePropertyLicense(sub, 'Admin', slaClockNow) : null;
          const active = code === resolvedUnitCode;
          const statusColor =
            ev?.property.status === 'locked' || ev?.property.status === 'grace_period'
              ? 'text-rose-600'
              : ev?.property.status === 'warning_72h'
                ? 'text-amber-600'
                : 'text-emerald-700';

          return (
            <button
              key={code}
              type="button"
              data-testid={`billing-unit-tab-${code}`}
              onClick={() => {
                setSelectedUnitCode(code);
                setShowInvoiceForm(false);
                setEditingAuditId(null);
              }}
              className={`px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-slate-950 text-white border-slate-950'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Building2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`} />
                <span className="font-mono font-bold text-xs">{code}</span>
                <span className={`text-xs font-semibold truncate max-w-[140px] ${active ? 'text-white' : 'text-slate-900'}`}>
                  {unit.name}
                </span>
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${active ? 'text-teal-300' : statusColor}`}>
                {ev?.property.shortRemainingText || 'Active'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Property Bar & Sub-Navigation Tabs */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-slate-950">
              {selectedUnit.name} ({resolvedUnitCode})
            </h3>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className={`text-xs font-bold inline-flex items-center gap-1 ${propVisual.textClass}`}>
              <PropIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{propVisual.label}</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="text-xs font-mono tabular-nums font-bold text-slate-700">
              {propEval.shortRemainingText}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Deadline: <span className="font-mono tabular-nums text-slate-700">{propEval.isPerpetual ? 'Perpetual' : formatReadableDateTime(propEval.deadlineAt)}</span>
            {' · '}Grace Window: <span className="font-mono tabular-nums font-semibold text-slate-700">{propEval.graceHours}h</span>
            {' · '}Balance Due: <span className="font-mono tabular-nums font-semibold text-slate-900">{formatINR(invoiceSummary.totalBalance)}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              { id: 'licensing', label: 'Access & 7 Modules', icon: CalendarClock },
              { id: 'invoices', label: `Invoice Ledger (${selectedSub.invoices.length})`, icon: Receipt },
              { id: 'audits', label: `Internal Audits (${selectedSub.internalAudits.length})`, icon: ClipboardCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`billing-subtab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MASTER ACCESS, GRACE PERIOD & 7-MODULE INDEPENDENT PERIODS */}
      {activeTab === 'licensing' && (
        <div className="p-6 space-y-6">
          {/* Master Property Access + Grace Extension Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-6 border-b border-slate-200">
            {/* Master Deadline & Quick Extensions */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-950">
                  Master Property Usage Period
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedSub.isPerpetual)}
                    onChange={(e) => {
                      const res = updatePropertySubscriptionAccess(resolvedUnitCode, {
                        isPerpetual: e.target.checked,
                        manualLock: false,
                      });
                      showToast(res.message, 'success');
                    }}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>Perpetual Access (No Expiry)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Access Expiry Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    disabled={Boolean(selectedSub.isPerpetual)}
                    value={toDateTimeLocalValue(selectedSub.expiresAt)}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const parsed = new Date(e.target.value);
                      if (Number.isNaN(parsed.getTime())) return;
                      const res = updatePropertySubscriptionAccess(resolvedUnitCode, {
                        expiresAt: parsed.toISOString(),
                        isPerpetual: false,
                      });
                      showToast(res.message, res.success ? 'success' : 'error');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <span className="block text-xs font-semibold text-slate-600 mb-1">
                    Quick Extend Subscription
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { days: 30, label: '+30d' },
                      { days: 90, label: '+90d' },
                      { days: 180, label: '+180d' },
                      { days: 365, label: '+1 Yr' },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => handleQuickExtendProperty(opt.days)}
                        className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-teal-700 text-white text-xs font-bold font-mono cursor-pointer transition-colors"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manual Lock / Reopen Control */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="text"
                  value={lockReasonInput}
                  onChange={(e) => setLockReasonInput(e.target.value)}
                  placeholder="Optional lock note (e.g. Pending renewal confirmation)"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
                <button
                  type="button"
                  data-testid="toggle-property-lock-btn"
                  onClick={handleTogglePropertyLock}
                  className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    selectedSub.manualLock
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'bg-rose-700 hover:bg-rose-800 text-white'
                  }`}
                >
                  {selectedSub.manualLock ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reopen Property Access</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Lock Property Immediately</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Grace Period Control (Default 48h, Extensible by SuperAdmin) */}
            <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-950">
                  Grace Period Control
                </h4>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-700">
                  Current: {selectedSub.graceHours}h (Default 48h)
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                After the 72-hour warning expires, properties enter a {selectedSub.graceHours}-hour grace window before hard lockout. Extending grace hours immediately lifts an expired lockout.
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                {[24, 48, 72].map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    data-testid={`extend-grace-${hrs}h-btn`}
                    onClick={() => handleExtendGrace(hrs)}
                    className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 text-xs font-bold font-mono cursor-pointer"
                  >
                    +{hrs}h Grace
                  </button>
                ))}
                <div className="flex items-center gap-1 ml-auto">
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={customGraceHours}
                    onChange={(e) => setCustomGraceHours(e.target.value)}
                    aria-label="Custom grace hours"
                    className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleExtendGrace(Number(customGraceHours) || 24)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Add Hrs
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={graceReason}
                onChange={(e) => setGraceReason(e.target.value)}
                placeholder="Optional grace extension reason..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
              />

              {/* Quick Test / Window Shortcuts for SuperAdmin */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
                <span className="font-semibold">Quick Set:</span>
                <button
                  type="button"
                  onClick={() => handleSetPropertyPresetWindow(48, '48h Warning Window')}
                  className="underline hover:text-amber-700 cursor-pointer"
                >
                  48h Left (Warning)
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleSetPropertyPresetWindow(-12, 'Grace Period (36h left)')}
                  className="underline hover:text-rose-700 cursor-pointer"
                >
                  Start Grace Now
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleSetPropertyPresetWindow(-(selectedSub.graceHours + 2), 'Expired Lockout')}
                  className="underline hover:text-rose-800 cursor-pointer"
                >
                  Expire Now
                </button>
              </div>
            </div>
          </div>

          {/* 7-Module Independent Usage Period Matrix */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-950">
                  Individual Module Usage Periods (All 7 Workspace Tabs)
                </h4>
                <p className="text-xs text-slate-500">
                  Set independent expiry dates or locks for Dashboard, Calendar, Reports, Engineering, Housekeeping, HRM, and Finance.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Workspace Module</th>
                    <th className="py-2.5 px-3">Enabled</th>
                    <th className="py-2.5 px-3">Period Mode</th>
                    <th className="py-2.5 px-3">Expiry Deadline</th>
                    <th className="py-2.5 px-3">Status &amp; Time Left</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {LICENSED_MODULE_CATALOG.map((mod) => {
                    const cfg = selectedSub.modules[mod.key];
                    const ev = selectedEval.modules[mod.key];
                    const vis = getStatusVisual(ev.status);
                    const ModIcon = vis.Icon;

                    return (
                      <tr
                        key={mod.key}
                        data-testid={`module-license-row-${mod.key}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{mod.label}</div>
                          <div className="text-[11px] text-slate-500">{mod.group}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={cfg.enabled}
                              onChange={(e) => {
                                const res = updateModuleUsageLicense(resolvedUnitCode, mod.key, {
                                  enabled: e.target.checked,
                                });
                                showToast(res.message, 'success');
                              }}
                              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                            />
                            <span>{cfg.enabled ? 'On' : 'Off'}</span>
                          </label>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <select
                            aria-label={`${mod.label} period mode`}
                            value={cfg.mode}
                            onChange={(e) => {
                              const mode = e.target.value as 'inherit' | 'custom';
                              const res = updateModuleUsageLicense(resolvedUnitCode, mod.key, {
                                mode,
                                expiresAt:
                                  mode === 'custom'
                                    ? cfg.expiresAt || new Date(Date.now() + 30 * DAY_MS).toISOString()
                                    : undefined,
                              });
                              showToast(res.message, 'success');
                            }}
                            className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                          >
                            <option value="inherit">Inherit Property</option>
                            <option value="custom">Custom Period</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {cfg.mode === 'custom' ? (
                            <input
                              type="datetime-local"
                              aria-label={`${mod.label} custom expiry`}
                              value={toDateTimeLocalValue(cfg.expiresAt)}
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const parsed = new Date(e.target.value);
                                if (Number.isNaN(parsed.getTime())) return;
                                const res = updateModuleUsageLicense(resolvedUnitCode, mod.key, {
                                  mode: 'custom',
                                  expiresAt: parsed.toISOString(),
                                  manualLock: false,
                                });
                                showToast(res.message, 'success');
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-300 font-mono text-[11px] text-slate-900"
                            />
                          ) : (
                            <span className="font-mono tabular-nums text-slate-500">
                              {propEval.isPerpetual ? 'Perpetual' : formatReadableDateTime(propEval.deadlineAt)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className={`font-bold inline-flex items-center gap-1 ${vis.textClass}`}>
                            <ModIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{ev.shortRemainingText}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const baseMs = Math.max(
                                  Date.now(),
                                  Date.parse(cfg.expiresAt || selectedSub.expiresAt) || Date.now()
                                );
                                const res = updateModuleUsageLicense(resolvedUnitCode, mod.key, {
                                  enabled: true,
                                  mode: 'custom',
                                  expiresAt: new Date(baseMs + 30 * DAY_MS).toISOString(),
                                  manualLock: false,
                                });
                                showToast(res.message, 'success');
                              }}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-mono font-bold text-[11px] cursor-pointer"
                            >
                              +30d
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextLock = !cfg.manualLock;
                                const res = updateModuleUsageLicense(resolvedUnitCode, mod.key, {
                                  manualLock: nextLock,
                                });
                                showToast(res.message, nextLock ? 'warning' : 'success');
                              }}
                              className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                                cfg.manualLock
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                              }`}
                            >
                              {cfg.manualLock ? 'Unlock' : 'Lock'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FULL INVOICE & PAYMENT LEDGER (REFLECTED READ-ONLY TO PROPERTY ADMIN) */}
      {activeTab === 'invoices' && (
        <div className="p-6 space-y-5">
          {/* Summary Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="px-4 py-3">
              <span className="text-xs text-slate-500">Total Invoiced</span>
              <p className="text-lg font-extrabold font-mono tabular-nums text-slate-950">
                {formatINR(invoiceSummary.totalInvoiced)}
              </p>
            </div>
            <div className="px-4 py-3">
              <span className="text-xs text-slate-500">Total Payment Received</span>
              <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-700">
                {formatINR(invoiceSummary.totalPaid)}
              </p>
            </div>
            <div className="px-4 py-3">
              <span className="text-xs text-slate-500">Outstanding Balance</span>
              <p
                className={`text-lg font-extrabold font-mono tabular-nums ${
                  invoiceSummary.totalBalance > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {formatINR(invoiceSummary.totalBalance)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['All', 'Paid', 'Partial', 'Pending', 'Overdue'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setInvoiceFilter(status)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    invoiceFilter === status
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="record-invoice-btn"
              onClick={openNewInvoiceForm}
              className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Record Invoice / Payment</span>
            </button>
          </div>

          <p className="text-xs text-slate-500">
            All invoice entries recorded here automatically reflect read-only inside the <strong>{selectedUnit.name}</strong> Admin Settings menu.
          </p>

          {showInvoiceForm && (
            <form
              onSubmit={handleSaveInvoice}
              data-testid="invoice-ledger-form"
              className="p-4 rounded-xl border border-slate-300 bg-slate-50/70 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-950">
                  {editingInvoiceId ? 'Edit Subscription Invoice' : 'New Subscription Invoice & Payment'}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowInvoiceForm(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invoice Number *</label>
                  <input
                    type="text"
                    required
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    placeholder="VQ-TN01-2026-002"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Billing Period *</label>
                  <input
                    type="text"
                    required
                    value={billingPeriodLabel}
                    onChange={(e) => setBillingPeriodLabel(e.target.value)}
                    placeholder="Dec 2026 – Feb 2027 (Quarterly)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount Invoiced (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={amountInvoiced}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAmountInvoiced(val);
                      setInvoiceStatus(
                        deriveInvoiceStatus(Number(val) || 0, Number(amountPaid) || 0, dueDate)
                      );
                    }}
                    placeholder="15000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Received (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={amountPaid}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAmountPaid(val);
                      setInvoiceStatus(
                        deriveInvoiceStatus(Number(amountInvoiced) || 0, Number(val) || 0, dueDate)
                      );
                    }}
                    placeholder="15000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PropertyBillingPaymentMode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UTR / Receipt Ref</label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="UTR / NEFT / Receipt #"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invoice Status</label>
                  <select
                    value={invoiceStatus}
                    onChange={(e) => setInvoiceStatus(e.target.value as PropertyBillingInvoiceStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Partial">Partial</option>
                    <option value="Pending">Pending</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Remarks (Visible to Property Admin)</label>
                  <input
                    type="text"
                    value={invoiceRemarks}
                    onChange={(e) => setInvoiceRemarks(e.target.value)}
                    placeholder="e.g. Received via ICICI Bank NEFT; renewed for 90 days"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInvoiceForm(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-invoice-btn"
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                >
                  {editingInvoiceId ? 'Update Invoice' : 'Save Invoice Entry'}
                </button>
              </div>
            </form>
          )}

          {filteredInvoices.length === 0 ? (
            <div className="py-8 text-center border border-slate-200 rounded-xl bg-slate-50/50 space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                No invoices recorded for {selectedUnit.name} yet.
              </p>
              <button
                type="button"
                onClick={openNewInvoiceForm}
                className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                Log First Invoice
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Billing Period</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Invoiced</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3">Mode / Ref</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((inv) => {
                    const balance = Math.max(0, inv.amountInvoiced - inv.amountPaid);
                    const statusColor =
                      inv.status === 'Paid'
                        ? 'text-emerald-700'
                        : inv.status === 'Partial'
                          ? 'text-amber-700'
                          : 'text-rose-700';
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {inv.invoiceNo}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{inv.billingPeriodLabel}</div>
                          {inv.remarks && (
                            <div className="text-[11px] text-slate-500">{inv.remarks}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {inv.invoiceDate}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatINR(inv.amountInvoiced)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                          {formatINR(inv.amountPaid)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatINR(balance)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {inv.paymentMode || '—'}
                          {inv.transactionRef && (
                            <span className="block font-mono text-[11px] text-slate-500">
                              {inv.transactionRef}
                            </span>
                          )}
                        </td>
                        <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${statusColor}`}>
                          {inv.status}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditInvoiceForm(inv)}
                              aria-label={`Edit invoice ${inv.invoiceNo}`}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = deletePropertyBillingInvoice(resolvedUnitCode, inv.id);
                                showToast(res.message, 'info');
                              }}
                              aria-label={`Delete invoice ${inv.invoiceNo}`}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INTERNAL AUDITS CONDUCTED (SUPERADMIN-ONLY SIMPLE TEXT BOXES WITH DATE) */}
      {activeTab === 'audits' && (
        <div data-testid="superadmin-internal-audits-tab" className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h4 className="text-sm font-bold text-slate-950">
                Internal Audits Conducted · {selectedUnit.name} ({resolvedUnitCode})
              </h4>
              <p className="text-xs text-slate-500">
                Strictly internal and visible ONLY to the SuperAdmin — completely hidden from Property Admins and staff.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-teal-700" />
              <span>Private to SuperAdmin</span>
            </span>
          </div>

          {/* Simple Date + Text Box Composer */}
          <form
            onSubmit={handleSaveAuditNote}
            data-testid="internal-audit-form"
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start bg-slate-50 border border-slate-200 rounded-xl p-4"
          >
            <div className="md:col-span-3">
              <label
                htmlFor="superadmin-audit-date"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Audit Date *
              </label>
              <input
                id="superadmin-audit-date"
                type="date"
                required
                value={auditDate}
                onChange={(e) => setAuditDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
              />
            </div>

            <div className="md:col-span-7">
              <label
                htmlFor="superadmin-audit-notes"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Audit Findings &amp; Internal Notes *
              </label>
              <textarea
                id="superadmin-audit-notes"
                rows={2}
                required
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="e.g. Monthly quality audit completed — checked staff readiness, follow-up response quality, and cashier reconciliation."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 resize-y"
              />
            </div>

            <div className="md:col-span-2 flex flex-col gap-1.5 md:pt-5">
              <button
                type="submit"
                data-testid="save-internal-audit-btn"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-950 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                {editingAuditId ? 'Update Note' : 'Save Audit'}
              </button>
              {editingAuditId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAuditId(null);
                    setAuditNotes('');
                    setAuditDate(new Date().toISOString().split('T')[0]);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* Chronological List of Simple Date + Note Rows */}
          {selectedSub.internalAudits.length === 0 ? (
            <div className="py-8 text-center border border-slate-200 rounded-xl bg-slate-50/40">
              <p className="text-sm font-semibold text-slate-700">
                No internal audits logged for {selectedUnit.name} yet.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Use the date and text box above to record monthly hospitality audits and staff follow-up reviews.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
              {selectedSub.internalAudits.map((entry) => (
                <div
                  key={entry.id}
                  data-testid={`internal-audit-row-${entry.id}`}
                  className="px-4 py-3 flex items-start justify-between gap-4 hover:bg-slate-50/60"
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-bold text-teal-800 shrink-0">
                      {entry.auditDate}
                    </span>
                    <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {entry.notes}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAuditId(entry.id);
                        setAuditDate(entry.auditDate);
                        setAuditNotes(entry.notes);
                      }}
                      aria-label={`Edit audit note from ${entry.auditDate}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = deletePropertyInternalAudit(resolvedUnitCode, entry.id);
                        showToast(res.message, 'info');
                      }}
                      aria-label={`Delete audit note from ${entry.auditDate}`}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsed-by-Default SuperAdmin Advanced Maintenance Drawer (Hidden Clean-Slate Vault Entry) */}
      <div className="border-t border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={() => setIsMaintenanceDrawerOpen((prev) => !prev)}
          data-testid="advanced-maintenance-drawer-toggle"
          className="w-full px-6 py-2.5 flex items-center justify-between text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {isMaintenanceDrawerOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <span>Advanced Maintenance</span>
          </span>
          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>Password Protected</span>
          </span>
        </button>

        {isMaintenanceDrawerOpen && (
          <div
            className="px-6 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            data-testid="advanced-maintenance-drawer-body"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-900">
                Clean-Slate Booking Data Vault (Individual or Multi-Property)
              </p>
              <p className="text-[11px] text-slate-600 max-w-2xl">
                Requires SuperAdmin password verification and typed Unit Code confirmation. Purges only transactional booking records for selected unit(s) while preserving all other properties, Banquet Masters, Users, Billing/Invoices, and Audits.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCleanSlateVaultOpen(true)}
              data-testid="open-clean-slate-vault-btn"
              className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Open Clean-Slate Data Vault</span>
            </button>
          </div>
        )}
      </div>

      <CleanSlateVaultModal
        isOpen={isCleanSlateVaultOpen}
        defaultUnitCode={resolvedUnitCode}
        onClose={() => setIsCleanSlateVaultOpen(false)}
      />
    </section>
  );
};
