import type {
  LicenseAccessStatus,
  LicensedWorkspaceModuleKey,
  ModuleUsageLicense,
  PropertyBillingInvoice,
  PropertyBillingInvoiceStatus,
  PropertySubscriptionRecord,
  UserRole,
} from '../types';
import { PROTECTED_CORPORATE_UNIT_CODE } from './saasEntitlements';

export const WARNING_WINDOW_HOURS = 72;
export const DEFAULT_GRACE_HOURS = 48;
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export interface LicensedModuleDescriptor {
  key: LicensedWorkspaceModuleKey;
  label: string;
  group: 'Core Workspace' | 'ERP Module';
  description: string;
}

export const LICENSED_MODULE_CATALOG: LicensedModuleDescriptor[] = [
  {
    key: 'analytics',
    label: 'Dashboard',
    group: 'Core Workspace',
    description: 'Executive sales pipeline, priority follow-ups & cashier shift desk.',
  },
  {
    key: 'availability',
    label: 'Calendar',
    group: 'Core Workspace',
    description: 'Monthly Muhurtham calendar & 24-hour banquet hall timeline.',
  },
  {
    key: 'reports',
    label: 'Reports',
    group: 'Core Workspace',
    description: 'Banquet business intelligence, conversion ratios & revenue exports.',
  },
  {
    key: 'engineering',
    label: 'Engineering',
    group: 'ERP Module',
    description: 'Audio-Visual setups, technical checks & HVAC pre-cooling schedules.',
  },
  {
    key: 'housekeeping',
    label: 'Housekeeping',
    group: 'ERP Module',
    description: 'Floral setups, linen stock & venue cleaning readiness.',
  },
  {
    key: 'hrm',
    label: 'HRM',
    group: 'ERP Module',
    description: 'Banquet staff attendance, leaves, duty rosters & payroll prep.',
  },
  {
    key: 'finance',
    label: 'Finance',
    group: 'ERP Module',
    description: 'Bank Reconciliation Statement (BRS) & daily settlement verification.',
  },
];

export const ALL_LICENSED_MODULE_KEYS: LicensedWorkspaceModuleKey[] = LICENSED_MODULE_CATALOG.map(
  (m) => m.key
);

export interface TimeWindowEvaluation {
  status: LicenseAccessStatus;
  isBlocked: boolean;
  isWarning72h: boolean;
  isGracePeriod: boolean;
  isPerpetual: boolean;
  isManualLock: boolean;
  remainingMs: number; // > 0 before deadline
  graceRemainingMs: number; // > 0 during grace period
  deadlineAt: string;
  graceEndsAt: string;
  graceHours: number;
  countdownText: string; // e.g., "47h 18m" or "31h 05m"
  shortRemainingText: string; // e.g., "42d 06h left" or "Perpetual" or "Locked"
}

export interface ModuleLicenseEvaluation extends TimeWindowEvaluation {
  moduleKey: LicensedWorkspaceModuleKey;
  label: string;
  group: 'Core Workspace' | 'ERP Module';
  enabled: boolean;
  mode: 'inherit' | 'custom';
  enforcedLocked: boolean;
}

export interface PropertyLicenseEvaluation {
  unitCode: string;
  property: TimeWindowEvaluation;
  enforcedPropertyLocked: boolean; // Always false for SuperAdmin
  modules: Record<LicensedWorkspaceModuleKey, ModuleLicenseEvaluation>;
  activeWarningModules: ModuleLicenseEvaluation[];
  activeGraceModules: ModuleLicenseEvaluation[];
  lockedModules: ModuleLicenseEvaluation[];
}

export interface InvoiceLedgerSummary {
  totalInvoiced: number;
  totalPaid: number;
  totalBalance: number;
  invoiceCount: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  overdueCount: number;
}

/**
 * Formats a positive millisecond duration into tabular-friendly compact text.
 * - >= 72 hours: "Xd XXh"
 * - < 72 hours: "XXh XXm"
 */
export function formatCountdownDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.floor(safeMs / (60 * 1000));
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (totalHours >= 72) {
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;
    return `${days}d ${String(remHours).padStart(2, '0')}h`;
  }
  return `${String(totalHours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

export function createDefaultModulesRecord(): Record<
  LicensedWorkspaceModuleKey,
  ModuleUsageLicense
> {
  const record = {} as Record<LicensedWorkspaceModuleKey, ModuleUsageLicense>;
  for (const key of ALL_LICENSED_MODULE_KEYS) {
    record[key] = {
      enabled: true,
      mode: 'inherit',
      graceHours: DEFAULT_GRACE_HOURS,
      manualLock: false,
    };
  }
  return record;
}

export function createDefaultPropertySubscription(
  unitCode: string,
  nowDate: Date = new Date()
): PropertySubscriptionRecord {
  const normCode = (unitCode || '').trim().toUpperCase();
  const isCorporateHq = normCode === PROTECTED_CORPORATE_UNIT_CODE || normCode === 'ALL';
  const startIso = nowDate.toISOString();
  const expiryMs = isCorporateHq
    ? nowDate.getTime() + 3650 * DAY_MS
    : nowDate.getTime() + 90 * DAY_MS;
  const expiresAt = new Date(expiryMs).toISOString();
  const todayStr = startIso.split('T')[0];

  const defaultInvoices: PropertyBillingInvoice[] = isCorporateHq
    ? []
    : [
        {
          id: `inv-init-${normCode.toLowerCase()}`,
          invoiceNo: `VQ-${normCode}-2026-001`,
          billingPeriodLabel: 'Quarterly License (90 Days)',
          modulesCovered: [...ALL_LICENSED_MODULE_KEYS],
          invoiceDate: todayStr,
          dueDate: todayStr,
          amountInvoiced: 0,
          amountPaid: 0,
          paymentDate: todayStr,
          paymentMode: 'Bank Transfer',
          transactionRef: 'ONBOARDING-ACTIVE',
          status: 'Paid',
          remarks: 'Initial property onboarding license activated by SuperAdmin.',
          createdBy: 'VenuQ Corporate Admin',
          updatedAt: startIso,
        },
      ];

  return {
    unitCode: normCode,
    isPerpetual: isCorporateHq,
    startDate: startIso,
    expiresAt,
    graceHours: DEFAULT_GRACE_HOURS,
    graceExtensionHistory: [],
    manualLock: false,
    modules: createDefaultModulesRecord(),
    invoices: defaultInvoices,
    internalAudits: [],
    updatedAt: startIso,
  };
}

/**
 * Ensures any legacy or partial subscription record has all 7 workspace modules normalized.
 */
export function normalizePropertySubscription(
  unitCode: string,
  existing?: Partial<PropertySubscriptionRecord> | null,
  nowDate: Date = new Date()
): PropertySubscriptionRecord {
  const base = createDefaultPropertySubscription(unitCode, nowDate);
  if (!existing) return base;

  const normalizedModules = createDefaultModulesRecord();
  for (const key of ALL_LICENSED_MODULE_KEYS) {
    const src = existing.modules?.[key];
    if (src) {
      normalizedModules[key] = {
        enabled: typeof src.enabled === 'boolean' ? src.enabled : true,
        mode: src.mode === 'custom' ? 'custom' : 'inherit',
        expiresAt: src.expiresAt,
        graceHours:
          typeof src.graceHours === 'number' && Number.isFinite(src.graceHours) && src.graceHours >= 0
            ? src.graceHours
            : DEFAULT_GRACE_HOURS,
        manualLock: Boolean(src.manualLock),
      };
    }
  }

  return {
    ...base,
    ...existing,
    unitCode: base.unitCode,
    isPerpetual:
      typeof existing.isPerpetual === 'boolean' ? existing.isPerpetual : base.isPerpetual,
    graceHours:
      typeof existing.graceHours === 'number' &&
      Number.isFinite(existing.graceHours) &&
      existing.graceHours >= 0
        ? existing.graceHours
        : DEFAULT_GRACE_HOURS,
    graceExtensionHistory: Array.isArray(existing.graceExtensionHistory)
      ? existing.graceExtensionHistory
      : [],
    manualLock: Boolean(existing.manualLock),
    modules: normalizedModules,
    invoices: Array.isArray(existing.invoices) ? existing.invoices : base.invoices,
    internalAudits: Array.isArray(existing.internalAudits) ? existing.internalAudits : [],
  };
}

/**
 * Deterministic 4-state time evaluator:
 * 1. manualLock -> 'locked'
 * 2. isPerpetual -> 'perpetual'
 * 3. remainingMs > 72h -> 'active'
 * 4. 0 < remainingMs <= 72h -> 'warning_72h'
 * 5. remainingMs <= 0 && graceRemainingMs > 0 -> 'grace_period'
 * 6. graceRemainingMs <= 0 -> 'locked'
 */
export function evaluateTimeWindow(params: {
  expiresAt: string;
  graceHours: number;
  manualLock?: boolean;
  isPerpetual?: boolean;
  nowDate?: Date;
}): TimeWindowEvaluation {
  const nowMs = (params.nowDate || new Date()).getTime();
  const safeGraceHours = Math.max(0, Number.isFinite(params.graceHours) ? params.graceHours : DEFAULT_GRACE_HOURS);
  const parsedExpiryMs = Date.parse(params.expiresAt);
  const deadlineMs = Number.isFinite(parsedExpiryMs) ? parsedExpiryMs : nowMs;
  const graceEndsMs = deadlineMs + safeGraceHours * HOUR_MS;
  const deadlineAt = new Date(deadlineMs).toISOString();
  const graceEndsAt = new Date(graceEndsMs).toISOString();

  if (params.manualLock) {
    return {
      status: 'locked',
      isBlocked: true,
      isWarning72h: false,
      isGracePeriod: false,
      isPerpetual: false,
      isManualLock: true,
      remainingMs: Math.max(0, deadlineMs - nowMs),
      graceRemainingMs: 0,
      deadlineAt,
      graceEndsAt,
      graceHours: safeGraceHours,
      countdownText: '00h 00m',
      shortRemainingText: 'Locked by SuperAdmin',
    };
  }

  if (params.isPerpetual) {
    return {
      status: 'perpetual',
      isBlocked: false,
      isWarning72h: false,
      isGracePeriod: false,
      isPerpetual: true,
      isManualLock: false,
      remainingMs: Number.MAX_SAFE_INTEGER,
      graceRemainingMs: 0,
      deadlineAt,
      graceEndsAt,
      graceHours: safeGraceHours,
      countdownText: 'Unlimited',
      shortRemainingText: 'Perpetual Access',
    };
  }

  const remainingMs = deadlineMs - nowMs;
  if (remainingMs > WARNING_WINDOW_HOURS * HOUR_MS) {
    const formatted = formatCountdownDuration(remainingMs);
    return {
      status: 'active',
      isBlocked: false,
      isWarning72h: false,
      isGracePeriod: false,
      isPerpetual: false,
      isManualLock: false,
      remainingMs,
      graceRemainingMs: safeGraceHours * HOUR_MS,
      deadlineAt,
      graceEndsAt,
      graceHours: safeGraceHours,
      countdownText: formatted,
      shortRemainingText: `${formatted} left`,
    };
  }

  if (remainingMs > 0) {
    const formatted = formatCountdownDuration(remainingMs);
    return {
      status: 'warning_72h',
      isBlocked: false,
      isWarning72h: true,
      isGracePeriod: false,
      isPerpetual: false,
      isManualLock: false,
      remainingMs,
      graceRemainingMs: safeGraceHours * HOUR_MS,
      deadlineAt,
      graceEndsAt,
      graceHours: safeGraceHours,
      countdownText: formatted,
      shortRemainingText: `${formatted} left`,
    };
  }

  const graceRemainingMs = graceEndsMs - nowMs;
  if (graceRemainingMs > 0) {
    const formatted = formatCountdownDuration(graceRemainingMs);
    return {
      status: 'grace_period',
      isBlocked: false,
      isWarning72h: false,
      isGracePeriod: true,
      isPerpetual: false,
      isManualLock: false,
      remainingMs: 0,
      graceRemainingMs,
      deadlineAt,
      graceEndsAt,
      graceHours: safeGraceHours,
      countdownText: formatted,
      shortRemainingText: `Grace: ${formatted} left`,
    };
  }

  return {
    status: 'locked',
    isBlocked: true,
    isWarning72h: false,
    isGracePeriod: false,
    isPerpetual: false,
    isManualLock: false,
    remainingMs: 0,
    graceRemainingMs: 0,
    deadlineAt,
    graceEndsAt,
    graceHours: safeGraceHours,
    countdownText: '00h 00m',
    shortRemainingText: 'Expired · Locked',
  };
}

/**
 * Evaluates both property-level and per-module subscription states.
 * SuperAdmin is NEVER blocked so they can inspect, extend, or reopen any property.
 */
export function evaluatePropertyLicense(
  record: PropertySubscriptionRecord,
  userRole: UserRole | undefined | null,
  nowDate: Date = new Date()
): PropertyLicenseEvaluation {
  const isSuperAdmin = userRole === 'SuperAdmin';
  const propertyEval = evaluateTimeWindow({
    expiresAt: record.expiresAt,
    graceHours: record.graceHours,
    manualLock: record.manualLock,
    isPerpetual: record.isPerpetual,
    nowDate,
  });

  const enforcedPropertyLocked = propertyEval.isBlocked && !isSuperAdmin;
  const modules = {} as Record<LicensedWorkspaceModuleKey, ModuleLicenseEvaluation>;
  const activeWarningModules: ModuleLicenseEvaluation[] = [];
  const activeGraceModules: ModuleLicenseEvaluation[] = [];
  const lockedModules: ModuleLicenseEvaluation[] = [];

  for (const desc of LICENSED_MODULE_CATALOG) {
    const modCfg = record.modules[desc.key] || {
      enabled: true,
      mode: 'inherit' as const,
      graceHours: DEFAULT_GRACE_HOURS,
      manualLock: false,
    };

    let modWindow: TimeWindowEvaluation;
    if (!modCfg.enabled || modCfg.manualLock) {
      modWindow = evaluateTimeWindow({
        expiresAt: modCfg.mode === 'custom' && modCfg.expiresAt ? modCfg.expiresAt : record.expiresAt,
        graceHours:
          modCfg.mode === 'custom' && typeof modCfg.graceHours === 'number'
            ? modCfg.graceHours
            : record.graceHours,
        manualLock: true,
        isPerpetual: false,
        nowDate,
      });
      if (!modCfg.enabled) {
        modWindow.shortRemainingText = 'Disabled by SuperAdmin';
      }
    } else if (modCfg.mode === 'custom' && modCfg.expiresAt) {
      modWindow = evaluateTimeWindow({
        expiresAt: modCfg.expiresAt,
        graceHours:
          typeof modCfg.graceHours === 'number' ? modCfg.graceHours : DEFAULT_GRACE_HOURS,
        manualLock: false,
        isPerpetual: false,
        nowDate,
      });
    } else {
      modWindow = { ...propertyEval };
    }

    const isModuleLockedRaw = propertyEval.isBlocked || modWindow.isBlocked;
    const evaluation: ModuleLicenseEvaluation = {
      ...modWindow,
      moduleKey: desc.key,
      label: desc.label,
      group: desc.group,
      enabled: modCfg.enabled,
      mode: modCfg.mode,
      enforcedLocked: isModuleLockedRaw && !isSuperAdmin,
    };

    modules[desc.key] = evaluation;
    if (evaluation.status === 'warning_72h') activeWarningModules.push(evaluation);
    if (evaluation.status === 'grace_period') activeGraceModules.push(evaluation);
    if (evaluation.isBlocked) lockedModules.push(evaluation);
  }

  return {
    unitCode: record.unitCode,
    property: propertyEval,
    enforcedPropertyLocked,
    modules,
    activeWarningModules,
    activeGraceModules,
    lockedModules,
  };
}

export function deriveInvoiceStatus(
  amountInvoiced: number,
  amountPaid: number,
  dueDate?: string,
  todayDateStr: string = new Date().toISOString().split('T')[0]
): PropertyBillingInvoiceStatus {
  const invoiced = Math.max(0, Number(amountInvoiced) || 0);
  const paid = Math.max(0, Number(amountPaid) || 0);

  if (invoiced === 0) return 'Paid';
  if (paid >= invoiced) return 'Paid';
  if (paid > 0) return 'Partial';
  if (dueDate && dueDate < todayDateStr) return 'Overdue';
  return 'Pending';
}

export function computeInvoiceLedgerSummary(
  invoices: PropertyBillingInvoice[]
): InvoiceLedgerSummary {
  let totalInvoiced = 0;
  let totalPaid = 0;
  let paidCount = 0;
  let partialCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  for (const inv of invoices) {
    const invoiced = Math.max(0, Number(inv.amountInvoiced) || 0);
    const paid = Math.max(0, Number(inv.amountPaid) || 0);
    totalInvoiced += invoiced;
    totalPaid += paid;
    if (inv.status === 'Paid') paidCount += 1;
    else if (inv.status === 'Partial') partialCount += 1;
    else if (inv.status === 'Overdue') overdueCount += 1;
    else pendingCount += 1;
  }

  return {
    totalInvoiced,
    totalPaid,
    totalBalance: Math.max(0, totalInvoiced - totalPaid),
    invoiceCount: invoices.length,
    paidCount,
    partialCount,
    pendingCount,
    overdueCount,
  };
}

export function canManagePropertyLicensing(role?: UserRole | null): boolean {
  return role === 'SuperAdmin';
}

export function canViewInternalAudits(role?: UserRole | null): boolean {
  return role === 'SuperAdmin';
}

export function canViewPropertySubscriptionSettings(role?: UserRole | null): boolean {
  return role === 'SuperAdmin' || role === 'Admin';
}

/**
 * Defense-in-depth data sanitizer:
 * Property Admins receive the full reflected Invoice Ledger for their property,
 * while Internal Audits Conducted are strictly stripped for every non-SuperAdmin role.
 */
export function getSanitizedSubscriptionForRole(
  record: PropertySubscriptionRecord,
  role?: UserRole | null
): PropertySubscriptionRecord {
  if (role === 'SuperAdmin') {
    return record;
  }
  return {
    ...record,
    internalAudits: [],
  };
}

export function isLicensedWorkspaceModuleKey(value: string): value is LicensedWorkspaceModuleKey {
  return (ALL_LICENSED_MODULE_KEYS as string[]).includes(value);
}
