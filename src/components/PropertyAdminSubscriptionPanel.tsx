import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Phone,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { useBEMS } from '../context/BEMSContext';
import type { LicenseAccessStatus, PropertyBillingInvoiceStatus } from '../types';
import {
  LICENSED_MODULE_CATALOG,
  computeInvoiceLedgerSummary,
} from '../utils/propertyLicensing';
import { formatINR } from '../utils/formatters';

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getStatusMeta(status: LicenseAccessStatus): {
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
      return { label: 'Expiring Soon (<72h)', textClass: 'text-amber-700', Icon: Clock };
    case 'grace_period':
      return { label: 'Grace Period', textClass: 'text-rose-700', Icon: AlertTriangle };
    case 'locked':
    default:
      return { label: 'Locked', textClass: 'text-rose-700', Icon: Lock };
  }
}

/**
 * Property Admin Subscription & Reflected Invoice Ledger Panel inside Settings Menu.
 * - Shows exact remaining time for Property Access and every one of the 7 workspace modules.
 * - Shows the reflected Full Invoice & Payment Received Ledger for THIS individual property (read-only).
 * - STRICTLY NEVER renders or accesses SuperAdmin Internal Audits Conducted.
 */
export const PropertyAdminSubscriptionPanel: React.FC = () => {
  const {
    currentUser,
    activeUnit,
    activeUnitSubscription,
    activeUnitLicenseEval,
  } = useBEMS();

  const [invoiceFilter, setInvoiceFilter] = useState<'All' | PropertyBillingInvoiceStatus>('All');

  const invoices = activeUnitSubscription.invoices || [];
  const invoiceSummary = useMemo(() => computeInvoiceLedgerSummary(invoices), [invoices]);
  const filteredInvoices = useMemo(() => {
    if (invoiceFilter === 'All') return invoices;
    return invoices.filter((inv) => inv.status === invoiceFilter);
  }, [invoices, invoiceFilter]);

  // Visible strictly to Property Admins (Tier 2). SuperAdmin uses the full SuperAdminBillingConsole above.
  if (currentUser?.role !== 'Admin') {
    return null;
  }

  const propEval = activeUnitLicenseEval.property;
  const propMeta = getStatusMeta(propEval.status);
  const PropIcon = propMeta.Icon;

  return (
    <section
      data-testid="property-admin-subscription-panel"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
    >
      {/* Header Row */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
        <div>
          <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Subscription Validity &amp; Billing Ledger · {activeUnit.name}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live remaining usage period for your property and individual modules, plus your official invoice &amp; payment history.
          </p>
        </div>

        <a
          href="tel:+918249770898"
          className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Phone className="w-3.5 h-3.5 shrink-0" />
          <span>Renewal Desk · +91 82497 70898</span>
        </a>
      </div>

      {/* Top Key Metrics Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
        <div className="px-5 py-4 space-y-1">
          <span className="text-xs font-medium text-slate-500">Property Access Status</span>
          <div className={`text-sm font-extrabold flex items-center gap-1.5 ${propMeta.textClass}`}>
            <PropIcon className="w-4 h-4 shrink-0" />
            <span>{propMeta.label}</span>
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Unit {activeUnit.code}
          </p>
        </div>

        <div className="px-5 py-4 space-y-1">
          <span className="text-xs font-medium text-slate-500">Time Remaining</span>
          <div className="text-lg font-extrabold font-mono tabular-nums text-slate-950">
            {propEval.shortRemainingText}
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {propEval.isPerpetual ? 'No expiry' : `Deadline: ${formatShortDate(propEval.deadlineAt)}`}
          </p>
        </div>

        <div className="px-5 py-4 space-y-1">
          <span className="text-xs font-medium text-slate-500">Grace Window Protection</span>
          <div className="text-lg font-extrabold font-mono tabular-nums text-slate-950">
            {propEval.graceHours}h
          </div>
          <p className="text-xs text-slate-500">
            72h prior warning · Extensible by SuperAdmin
          </p>
        </div>

        <div className="px-5 py-4 space-y-1">
          <span className="text-xs font-medium text-slate-500">Billing Balance Due</span>
          <div
            className={`text-lg font-extrabold font-mono tabular-nums ${
              invoiceSummary.totalBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {formatINR(invoiceSummary.totalBalance)}
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Paid {formatINR(invoiceSummary.totalPaid)} of {formatINR(invoiceSummary.totalInvoiced)}
          </p>
        </div>
      </div>

      {/* Per-Module Validity Matrix (All 7 Workspace Tabs) */}
      <div className="px-6 py-5 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Workspace Module Validity ({LICENSED_MODULE_CATALOG.length} Modules)
          </h3>
          <span className="text-xs text-slate-500">
            Updated in real time by SuperAdmin
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3.5">Module</th>
                <th className="py-2.5 px-3.5">Category</th>
                <th className="py-2.5 px-3.5">Schedule</th>
                <th className="py-2.5 px-3.5">Valid Until</th>
                <th className="py-2.5 px-3.5">Status</th>
                <th className="py-2.5 px-3.5 text-right">Time Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {LICENSED_MODULE_CATALOG.map((mod) => {
                const ev = activeUnitLicenseEval.modules[mod.key];
                const meta = getStatusMeta(ev.status);
                const ModIcon = meta.Icon;
                return (
                  <tr key={mod.key} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3.5 font-bold text-slate-900 whitespace-nowrap">
                      {mod.label}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">{mod.group}</td>
                    <td className="py-2.5 px-3.5 text-slate-600 whitespace-nowrap">
                      {ev.mode === 'custom' ? 'Custom Module Period' : 'Property License'}
                    </td>
                    <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {ev.isPerpetual ? 'Perpetual' : formatShortDate(ev.deadlineAt)}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 font-bold ${meta.textClass}`}>
                        <ModIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{!ev.enabled ? 'Disabled' : meta.label}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                      {ev.shortRemainingText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reflected Full Invoice & Payment Ledger (Read-Only for Property Admin) */}
      <div className="px-6 py-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-teal-700 shrink-0" />
              <span>Official Invoice &amp; Payment Ledger</span>
            </h3>
            <p className="text-xs text-slate-500">
              Read-only ledger synced directly from HotQube SuperAdmin billing records.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', 'Paid', 'Partial', 'Pending', 'Overdue'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setInvoiceFilter(status)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  invoiceFilter === status
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="py-8 px-4 text-center border border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-sm font-semibold text-slate-700">
              {invoices.length === 0
                ? 'No subscription invoices have been recorded for this property yet.'
                : `No invoices matching "${invoiceFilter}".`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3.5">Invoice #</th>
                  <th className="py-2.5 px-3.5">Billing Period</th>
                  <th className="py-2.5 px-3.5">Invoice Date</th>
                  <th className="py-2.5 px-3.5 text-right">Invoiced</th>
                  <th className="py-2.5 px-3.5 text-right">Received</th>
                  <th className="py-2.5 px-3.5 text-right">Balance</th>
                  <th className="py-2.5 px-3.5">Payment Mode / Ref</th>
                  <th className="py-2.5 px-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => {
                  const balance = Math.max(0, inv.amountInvoiced - inv.amountPaid);
                  const statusTone =
                    inv.status === 'Paid'
                      ? 'text-emerald-700'
                      : inv.status === 'Partial'
                        ? 'text-amber-700'
                        : 'text-rose-700';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {inv.invoiceNo}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        <div className="font-semibold text-slate-900">{inv.billingPeriodLabel}</div>
                        {inv.remarks && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{inv.remarks}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(inv.amountInvoiced)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        {formatINR(inv.amountPaid)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(balance)}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-600 whitespace-nowrap">
                        {inv.paymentMode || '—'}
                        {inv.transactionRef ? (
                          <span className="font-mono text-[11px] text-slate-500 block">
                            {inv.transactionRef}
                          </span>
                        ) : null}
                      </td>
                      <td className={`py-2.5 px-3.5 font-bold whitespace-nowrap ${statusTone}`}>
                        {inv.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
