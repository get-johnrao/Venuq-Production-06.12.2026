import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_LICENSED_MODULE_KEYS,
  canManagePropertyLicensing,
  canViewInternalAudits,
  canViewPropertySubscriptionSettings,
  computeInvoiceLedgerSummary,
  createDefaultPropertySubscription,
  DEFAULT_GRACE_HOURS,
  deriveInvoiceStatus,
  evaluatePropertyLicense,
  evaluateTimeWindow,
  formatCountdownDuration,
  getSanitizedSubscriptionForRole,
  HOUR_MS,
  WARNING_WINDOW_HOURS,
} from './propertyLicensing';

const BASE_NOW = new Date('2026-11-27T12:00:00.000Z');

test('evaluates Active (>72h), Warning (<=72h), Grace (0..48h), and Hard Lockout (>48h) accurately', () => {
  assert.equal(WARNING_WINDOW_HOURS, 72);
  assert.equal(DEFAULT_GRACE_HOURS, 48);

  // 1. Active: 100 hours remaining
  const activeEval = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() + 100 * HOUR_MS).toISOString(),
    graceHours: 48,
    nowDate: BASE_NOW,
  });
  assert.equal(activeEval.status, 'active');
  assert.equal(activeEval.isBlocked, false);
  assert.equal(activeEval.isWarning72h, false);
  assert.equal(activeEval.isGracePeriod, false);

  // 2. 72-Hour Countdown Warning: exactly 72h remaining and 12h remaining
  const warnBoundary = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() + 72 * HOUR_MS).toISOString(),
    graceHours: 48,
    nowDate: BASE_NOW,
  });
  assert.equal(warnBoundary.status, 'warning_72h');
  assert.equal(warnBoundary.isWarning72h, true);
  assert.equal(warnBoundary.isBlocked, false);

  const warnMid = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() + 12.5 * HOUR_MS).toISOString(),
    graceHours: 48,
    nowDate: BASE_NOW,
  });
  assert.equal(warnMid.status, 'warning_72h');
  assert.equal(warnMid.countdownText, '12h 30m');

  // 3. Default 48-Hour Grace Period: 10 hours past deadline -> 38h grace left
  const graceEval = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() - 10 * HOUR_MS).toISOString(),
    graceHours: 48,
    nowDate: BASE_NOW,
  });
  assert.equal(graceEval.status, 'grace_period');
  assert.equal(graceEval.isGracePeriod, true);
  assert.equal(graceEval.isBlocked, false);
  assert.equal(graceEval.countdownText, '38h 00m');

  // 4. Hard Lockout: 49 hours past deadline with default 48h grace
  const lockedEval = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() - 49 * HOUR_MS).toISOString(),
    graceHours: 48,
    nowDate: BASE_NOW,
  });
  assert.equal(lockedEval.status, 'locked');
  assert.equal(lockedEval.isBlocked, true);

  // 5. SuperAdmin extends Grace Period by +48h (total 96h) -> immediately lifts lockout!
  const extendedGraceEval = evaluateTimeWindow({
    expiresAt: new Date(BASE_NOW.getTime() - 49 * HOUR_MS).toISOString(),
    graceHours: 96,
    nowDate: BASE_NOW,
  });
  assert.equal(extendedGraceEval.status, 'grace_period');
  assert.equal(extendedGraceEval.isBlocked, false);
  assert.equal(extendedGraceEval.countdownText, '47h 00m');
});

test('SuperAdmin is never locked out while Property Admin and Staff are strictly enforced', () => {
  const sub = createDefaultPropertySubscription('TN01', BASE_NOW);
  sub.expiresAt = new Date(BASE_NOW.getTime() - 72 * HOUR_MS).toISOString(); // 24h past 48h grace

  const adminEval = evaluatePropertyLicense(sub, 'Admin', BASE_NOW);
  assert.equal(adminEval.property.status, 'locked');
  assert.equal(adminEval.enforcedPropertyLocked, true);

  const editorEval = evaluatePropertyLicense(sub, 'Editor', BASE_NOW);
  assert.equal(editorEval.enforcedPropertyLocked, true);

  const superEval = evaluatePropertyLicense(sub, 'SuperAdmin', BASE_NOW);
  assert.equal(superEval.property.status, 'locked');
  assert.equal(superEval.enforcedPropertyLocked, false);
});

test('every workspace tab supports independent expiry dates, grace periods, and locks', () => {
  assert.deepEqual(ALL_LICENSED_MODULE_KEYS, [
    'analytics',
    'availability',
    'reports',
    'engineering',
    'housekeeping',
    'hrm',
    'finance',
  ]);

  const sub = createDefaultPropertySubscription('TN01', BASE_NOW);
  // Master property is active (90 days), but Reports expired 60h ago (past 48h grace) and Calendar is in 24h warning
  sub.modules.reports = {
    enabled: true,
    mode: 'custom',
    expiresAt: new Date(BASE_NOW.getTime() - 60 * HOUR_MS).toISOString(),
    graceHours: 48,
    manualLock: false,
  };
  sub.modules.availability = {
    enabled: true,
    mode: 'custom',
    expiresAt: new Date(BASE_NOW.getTime() + 24 * HOUR_MS).toISOString(),
    graceHours: 48,
    manualLock: false,
  };

  const adminEval = evaluatePropertyLicense(sub, 'Admin', BASE_NOW);
  assert.equal(adminEval.enforcedPropertyLocked, false);
  assert.equal(adminEval.modules.analytics.enforcedLocked, false);
  assert.equal(adminEval.modules.reports.status, 'locked');
  assert.equal(adminEval.modules.reports.enforcedLocked, true);
  assert.equal(adminEval.modules.availability.status, 'warning_72h');
  assert.equal(adminEval.modules.availability.enforcedLocked, false);
  assert.equal(adminEval.activeWarningModules.length, 1);
  assert.equal(adminEval.lockedModules.length, 1);
});

test('Invoice ledger computes totals and statuses cleanly, and internal audits stay strictly SuperAdmin-only', () => {
  const sub = createDefaultPropertySubscription('TN01', BASE_NOW);
  sub.invoices = [
    {
      id: 'inv-1',
      invoiceNo: 'VQ-TN01-001',
      billingPeriodLabel: 'Q1 2026',
      modulesCovered: ['analytics', 'availability'],
      invoiceDate: '2026-10-01',
      dueDate: '2026-10-10',
      amountInvoiced: 12000,
      amountPaid: 12000,
      paymentDate: '2026-10-05',
      paymentMode: 'UPI',
      transactionRef: 'UTR12345',
      status: deriveInvoiceStatus(12000, 12000, '2026-10-10', '2026-11-27'),
      createdBy: 'VenuQ Corporate Admin',
      updatedAt: BASE_NOW.toISOString(),
    },
    {
      id: 'inv-2',
      invoiceNo: 'VQ-TN01-002',
      billingPeriodLabel: 'Q2 2026',
      modulesCovered: ['analytics', 'availability', 'reports'],
      invoiceDate: '2026-11-01',
      dueDate: '2026-11-15',
      amountInvoiced: 15000,
      amountPaid: 5000,
      paymentDate: '2026-11-05',
      paymentMode: 'NEFT/RTGS',
      transactionRef: 'NEFT8899',
      status: deriveInvoiceStatus(15000, 5000, '2026-11-15', '2026-11-27'),
      createdBy: 'VenuQ Corporate Admin',
      updatedAt: BASE_NOW.toISOString(),
    },
  ];
  sub.internalAudits = [
    {
      id: 'aud-1',
      auditDate: '2026-11-20',
      notes: 'Internal follow-up audit: 2 callbacks overdue; coached sales lead.',
      recordedBy: 'VenuQ Corporate Admin',
      createdAt: BASE_NOW.toISOString(),
      updatedAt: BASE_NOW.toISOString(),
    },
  ];

  const summary = computeInvoiceLedgerSummary(sub.invoices);
  assert.equal(summary.totalInvoiced, 27000);
  assert.equal(summary.totalPaid, 17000);
  assert.equal(summary.totalBalance, 10000);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.partialCount, 1);

  // RBAC isolation checks
  assert.equal(canManagePropertyLicensing('SuperAdmin'), true);
  assert.equal(canManagePropertyLicensing('Admin'), false);
  assert.equal(canViewInternalAudits('SuperAdmin'), true);
  assert.equal(canViewInternalAudits('Admin'), false);
  assert.equal(canViewPropertySubscriptionSettings('Admin'), true);
  assert.equal(canViewPropertySubscriptionSettings('Editor'), false);

  const sanitizedForAdmin = getSanitizedSubscriptionForRole(sub, 'Admin');
  assert.equal(sanitizedForAdmin.invoices.length, 2, 'Admin must see reflected full invoice ledger');
  assert.equal(sanitizedForAdmin.internalAudits.length, 0, 'Admin must NEVER see internal audits');

  const forSuperAdmin = getSanitizedSubscriptionForRole(sub, 'SuperAdmin');
  assert.equal(forSuperAdmin.internalAudits.length, 1);
});

test('formatCountdownDuration renders tabular day/hour and hour/minute formats cleanly', () => {
  assert.equal(formatCountdownDuration(90 * 24 * HOUR_MS), '90d 00h');
  assert.equal(formatCountdownDuration(71 * HOUR_MS + 5 * 60 * 1000), '71h 05m');
  assert.equal(formatCountdownDuration(0), '00h 00m');
});
