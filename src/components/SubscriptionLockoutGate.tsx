import React from 'react';
import {
  AlertTriangle,
  Clock,
  Lock,
  LogOut,
  Phone,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import type {
  HotelUnit,
  LicensedWorkspaceModuleKey,
  PropertySubscriptionRecord,
  UserRole,
} from '../types';
import type {
  ModuleLicenseEvaluation,
  PropertyLicenseEvaluation,
} from '../utils/propertyLicensing';
import { computeInvoiceLedgerSummary } from '../utils/propertyLicensing';
import { formatINR } from '../utils/formatters';

const SUPERADMIN_HELPLINE_DISPLAY = '+91 82497 70898';
const SUPERADMIN_HELPLINE_HREF = 'tel:+918249770898';
const SUPERADMIN_WHATSAPP_HREF =
  'https://wa.me/918249770898?text=Hello%20HotQube%20SuperAdmin%2C%20please%20assist%20with%20our%20VenuQ%20property%20subscription%20renewal.';

function formatIsoDateTime(iso?: string): string {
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

interface SubscriptionCountdownBannerProps {
  evaluation: PropertyLicenseEvaluation;
  activeModuleKey?: LicensedWorkspaceModuleKey;
  userRole?: UserRole;
  onOpenSettings?: () => void;
}

/**
 * Quiet-by-default expiry banner:
 * - Renders NOTHING when > 72 hours remain (honoring "Always show remaining days in Settings without banners").
 * - Renders live countdown strip ONLY during the final 72-hour warning window or Grace Period (default 48h, extensible by SuperAdmin).
 */
export const SubscriptionCountdownBanner: React.FC<SubscriptionCountdownBannerProps> = ({
  evaluation,
  activeModuleKey,
  userRole,
  onOpenSettings,
}) => {
  if (userRole === 'SuperAdmin') return null;

  const propEval = evaluation.property;
  const activeModEval = activeModuleKey ? evaluation.modules[activeModuleKey] : undefined;

  // Determine highest-urgency active countdown to display
  const showPropertyGrace = propEval.status === 'grace_period';
  const showPropertyWarning = propEval.status === 'warning_72h';
  const showModuleGrace = !showPropertyGrace && activeModEval?.status === 'grace_period';
  const showModuleWarning =
    !showPropertyGrace && !showPropertyWarning && !showModuleGrace && activeModEval?.status === 'warning_72h';

  if (!showPropertyGrace && !showPropertyWarning && !showModuleGrace && !showModuleWarning) {
    return null;
  }

  const isGrace = showPropertyGrace || showModuleGrace;
  const targetLabel =
    showModuleGrace || showModuleWarning
      ? `${activeModEval?.label} Module`
      : 'Property Subscription';
  const countdownText =
    showPropertyGrace || showPropertyWarning
      ? propEval.countdownText
      : activeModEval?.countdownText || '00h 00m';
  const deadlineText = isGrace
    ? formatIsoDateTime(
        showPropertyGrace ? propEval.graceEndsAt : activeModEval?.graceEndsAt
      )
    : formatIsoDateTime(
        showPropertyWarning ? propEval.deadlineAt : activeModEval?.deadlineAt
      );

  return (
    <div
      data-testid={isGrace ? 'subscription-grace-banner' : 'subscription-72h-warning-banner'}
      className={`border-b px-4 py-2 text-xs shrink-0 ${
        isGrace
          ? 'bg-rose-50 border-rose-200 text-rose-950'
          : 'bg-amber-50 border-amber-200 text-amber-950'
      }`}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {isGrace ? (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span className="font-bold">
            {isGrace
              ? `${targetLabel} Grace Period Active`
              : `${targetLabel} Expiring Within 72 Hours`}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums font-extrabold">
            {countdownText} remaining
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-700">
            {isGrace ? `Lockout at ${deadlineText}` : `Deadline: ${deadlineText}`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {userRole === 'Admin' && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              View License &amp; Invoices
            </button>
          )}
          <a
            href={SUPERADMIN_HELPLINE_HREF}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
              isGrace
                ? 'bg-rose-700 hover:bg-rose-800 text-white'
                : 'bg-amber-700 hover:bg-amber-800 text-white'
            }`}
          >
            <Phone className="w-3.5 h-3.5 shrink-0" />
            <span>Call {SUPERADMIN_HELPLINE_DISPLAY}</span>
          </a>
        </div>
      </div>
    </div>
  );
};

interface PropertyLockoutScreenProps {
  unit: HotelUnit;
  subscription: PropertySubscriptionRecord;
  evaluation: PropertyLicenseEvaluation;
  userRole?: UserRole;
  onLogout: () => void;
}

export const PropertyLockoutScreen: React.FC<PropertyLockoutScreenProps> = ({
  unit,
  subscription,
  evaluation,
  userRole,
  onLogout,
}) => {
  const invoiceSummary = computeInvoiceLedgerSummary(subscription.invoices);
  const propEval = evaluation.property;

  return (
    <div
      data-testid="property-lockout-screen"
      className="min-h-screen w-full bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-xl bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-rose-400">
                Workspace Access Suspended
              </p>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                {unit.name} ({unit.code})
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold text-slate-950">
              {propEval.isManualLock
                ? 'This property workspace has been locked by the SuperAdmin.'
                : 'Your VenuQ subscription period and grace window have expired.'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              All operational records, bookings, and master configurations remain safely preserved. Access can only be reopened by the HotQube SuperAdmin once your renewal or grace extension is approved.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-y border-slate-200 py-4">
            <div className="space-y-0.5">
              <span className="text-slate-500 font-medium">Subscription Deadline</span>
              <p className="font-mono tabular-nums font-bold text-slate-900">
                {formatIsoDateTime(propEval.deadlineAt)}
              </p>
            </div>
            <div className="space-y-0.5">
              <span className="text-slate-500 font-medium">
                Grace Window ({propEval.graceHours}h) Ended
              </span>
              <p className="font-mono tabular-nums font-bold text-rose-700">
                {formatIsoDateTime(propEval.graceEndsAt)}
              </p>
            </div>
            {propEval.isManualLock && subscription.manualLockReason && (
              <div className="sm:col-span-2 pt-2 border-t border-slate-100 space-y-0.5">
                <span className="text-slate-500 font-medium">SuperAdmin Note</span>
                <p className="text-slate-800 font-semibold">{subscription.manualLockReason}</p>
              </div>
            )}
          </div>

          {userRole === 'Admin' && invoiceSummary.invoiceCount > 0 && (
            <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
              <div>
                <span className="text-slate-500 block">Total Invoiced</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                  {formatINR(invoiceSummary.totalInvoiced)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Total Paid</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700 text-sm">
                  {formatINR(invoiceSummary.totalPaid)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Balance Due</span>
                <span className="font-mono tabular-nums font-bold text-rose-700 text-sm">
                  {formatINR(invoiceSummary.totalBalance)}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <a
              href={SUPERADMIN_HELPLINE_HREF}
              className="flex-1 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>Call SuperAdmin · {SUPERADMIN_HELPLINE_DISPLAY}</span>
            </a>
            <a
              href={SUPERADMIN_WHATSAPP_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-bold inline-flex items-center justify-center transition-colors whitespace-nowrap"
            >
              WhatsApp Support
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ModuleLockoutGateProps {
  moduleEval: ModuleLicenseEvaluation;
  unitName: string;
  userRole?: UserRole;
  onOpenSettings?: () => void;
  onSelectFallbackModule?: () => void;
}

export const ModuleLockoutGate: React.FC<ModuleLockoutGateProps> = ({
  moduleEval,
  unitName,
  userRole,
  onOpenSettings,
  onSelectFallbackModule,
}) => {
  return (
    <div
      data-testid={`module-lockout-gate-${moduleEval.moduleKey}`}
      className="max-w-2xl mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
    >
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-rose-700">
            Module Access Locked · {unitName}
          </p>
          <h2 className="text-xl font-extrabold text-slate-950">
            {moduleEval.label} module access has expired or been locked
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {!moduleEval.enabled
              ? `The ${moduleEval.label} workspace module is currently disabled for your property by the SuperAdmin.`
              : moduleEval.isManualLock
                ? `The ${moduleEval.label} module has been manually locked by the SuperAdmin.`
                : `Your usage period and ${moduleEval.graceHours}-hour grace window for the ${moduleEval.label} module ended on ${formatIsoDateTime(moduleEval.graceEndsAt)}.`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-y border-slate-200 py-3.5">
        <div>
          <span className="text-slate-500">Module Deadline</span>
          <p className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
            {formatIsoDateTime(moduleEval.deadlineAt)}
          </p>
        </div>
        <div>
          <span className="text-slate-500">Status</span>
          <p className="font-bold text-rose-700 mt-0.5 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{moduleEval.shortRemainingText}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href={SUPERADMIN_HELPLINE_HREF}
          className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Phone className="w-4 h-4 shrink-0" />
          <span>Contact SuperAdmin · {SUPERADMIN_HELPLINE_DISPLAY}</span>
        </a>
        {userRole === 'Admin' && onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-4 h-4 text-slate-600" />
            <span>Open Settings &amp; Billing</span>
          </button>
        )}
        {onSelectFallbackModule && (
          <button
            type="button"
            onClick={onSelectFallbackModule}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Switch to Available Module
          </button>
        )}
      </div>
    </div>
  );
};
