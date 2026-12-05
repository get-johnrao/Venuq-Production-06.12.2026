import type {
  Enquiry,
  HallConflictCheckResult,
  PaymentReceipt,
  SettlementModeMaster,
  TaxInvoice,
  UserAccount,
} from '../types';
import { extractReceiptCalendarDate } from './nightAuditEngine';
import { formatINR } from './formatters';
import { canUserReinstateBooking, canUserVoidTaxInvoice } from './rbacPolicy';

export const STANDARD_PAYMENT_MODES: string[] = [
  'Cash',
  'UPI',
  'NEFT / RTGS',
  'Card',
  'Cheque',
];

export interface BookingFinancialSnapshot {
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  excessCredit: number;
  isPaidInFull: boolean;
}

export interface PaymentCollectionContext {
  hasFinalTaxInvoice: boolean;
  latestTaxInvoice?: TaxInvoice;
  isPostInvoiceSettlement: boolean;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  excessCredit: number;
  isPaidInFull: boolean;
  /** Strictly true ONLY when balanceDue > 0. Zero-balance bookings hide payment CTAs completely. */
  canCollect: boolean;
  actionLabel: 'Collect Advance' | 'Collect Balance';
  actionLabelWithBalance: string;
  ledgerButtonLabel: string;
  modalTitle: 'Record Advance & Deposit' | 'Record Final Settlement';
  defaultPaymentType: 'Advance' | 'Part Payment' | 'Final Settlement';
  allowedPaymentTypes: Array<'Advance' | 'Part Payment' | 'Security Deposit' | 'Final Settlement'>;
}

export interface CashierShiftSummary {
  todayReceipts: PaymentReceipt[];
  receiptCount: number;
  cashTotal: number;
  upiCardTotal: number;
  bankOtherTotal: number;
  btcTotal: number;
  advanceTotal: number;
  settlementTotal: number;
  settlementCount: number;
  advanceCount: number;
  totalCollectedToday: number;
  totalPendingBalance: number;
  pendingCount: number;
  activeEnquiriesWithBalance: Enquiry[];
}

export interface VoidTaxInvoiceEligibility {
  allowed: boolean;
  reason?: string;
}

export interface ReinstateBookingEligibility {
  allowed: boolean;
  reason?: string;
  targetStatus?: 'Confirmed' | 'Tentative';
}

/**
 * Returns the latest active (non-Void) Final GST Tax Invoice (`invoiceType === 'Tax Invoice'`)
 * for an enquiry, checking both the global `allInvoices` list and `enquiry.invoices`.
 */
export function getLatestFinalTaxInvoice(
  enquiry?: Enquiry | null,
  allInvoices?: TaxInvoice[]
): TaxInvoice | undefined {
  if (!enquiry) return undefined;
  const fromGlobal = (allInvoices || []).filter(
    (inv) =>
      inv.invoiceType === 'Tax Invoice' &&
      inv.status !== 'Void' &&
      (inv.enquiryId === enquiry.id || (enquiry.refNo && inv.enquiryRefNo === enquiry.refNo))
  );
  if (fromGlobal.length > 0) return fromGlobal[0];

  const fromEnquiry = (enquiry.invoices || []).filter(
    (inv) => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void'
  );
  if (fromEnquiry.length > 0) return fromEnquiry[0];

  return undefined;
}

/**
 * Returns all voided Final GST Tax Invoices for GST audit visibility.
 */
export function getVoidedFinalTaxInvoices(
  enquiry?: Enquiry | null,
  allInvoices?: TaxInvoice[]
): TaxInvoice[] {
  if (!enquiry) return [];
  const seen = new Set<string>();
  const merged: TaxInvoice[] = [];
  const pushIfVoid = (inv: TaxInvoice) => {
    if (inv.invoiceType !== 'Tax Invoice' || inv.status !== 'Void') return;
    if (seen.has(inv.id)) return;
    seen.add(inv.id);
    merged.push(inv);
  };
  (allInvoices || [])
    .filter((inv) => inv.enquiryId === enquiry.id || (enquiry.refNo && inv.enquiryRefNo === enquiry.refNo))
    .forEach(pushIfVoid);
  (enquiry.invoices || []).forEach(pushIfVoid);
  return merged;
}

/**
 * Checks whether an active (non-Void) Final GST Tax Invoice is currently raised for a booking.
 */
export function hasFinalTaxInvoiceRaised(
  enquiry?: Enquiry | null,
  allInvoices?: TaxInvoice[]
): boolean {
  if (!enquiry) return false;
  if (getLatestFinalTaxInvoice(enquiry, allInvoices)) return true;
  if (!enquiry.finalInvoiceGeneratedAt) return false;
  // If invoices exist and ALL tax invoices are Void, do not treat as active final invoice.
  const anyTaxInvoices = [
    ...(allInvoices || []).filter(
      (inv) =>
        inv.invoiceType === 'Tax Invoice' &&
        (inv.enquiryId === enquiry.id || (enquiry.refNo && inv.enquiryRefNo === enquiry.refNo))
    ),
    ...(enquiry.invoices || []).filter((inv) => inv.invoiceType === 'Tax Invoice'),
  ];
  if (anyTaxInvoices.length > 0 && anyTaxInvoices.every((inv) => inv.status === 'Void')) {
    return false;
  }
  return true;
}

/**
 * Computes the single authoritative financial snapshot for a booking across workspace,
 * payment studio, and invoice views.
 */
export function getBookingFinancialSnapshot(
  enquiry?: Enquiry | null,
  allInvoices?: TaxInvoice[],
  liveBillOverride?: number
): BookingFinancialSnapshot {
  if (!enquiry) {
    return {
      totalBilled: Math.max(0, Math.round(liveBillOverride || 0)),
      totalPaid: 0,
      balanceDue: Math.max(0, Math.round(liveBillOverride || 0)),
      excessCredit: 0,
      isPaidInFull: false,
    };
  }

  const latestTaxInvoice = getLatestFinalTaxInvoice(enquiry, allInvoices);
  const rawTotal =
    typeof liveBillOverride === 'number' && liveBillOverride > 0
      ? liveBillOverride
      : latestTaxInvoice?.totalAmount ??
        enquiry.finalBillValue ??
        (enquiry.quotedBaseRate || 0) * (enquiry.gPax || 0);

  const totalBilled = Math.max(0, Math.round(Number(rawTotal) || 0));
  const recordedPaid = Math.max(
    0,
    Math.round(Number(enquiry.advancePaidAmount ?? enquiry.advanceAmount ?? 0) || 0)
  );
  const invoiceAdjusted = latestTaxInvoice
    ? Math.max(0, Math.round(Number(latestTaxInvoice.advanceAdjusted || 0)))
    : 0;
  const totalPaid = Math.max(recordedPaid, invoiceAdjusted);

  const balanceDue = latestTaxInvoice
    ? Math.max(0, Math.min(Math.round(latestTaxInvoice.netPayable), Math.max(0, totalBilled - totalPaid)))
    : Math.max(0, totalBilled - totalPaid);

  const excessCredit = Math.max(0, totalPaid - totalBilled);
  const isPaidInFull = totalBilled > 0 && balanceDue <= 0;

  return {
    totalBilled,
    totalPaid,
    balanceDue,
    excessCredit,
    isPaidInFull,
  };
}

/**
 * Formats the pending balance directly onto the Collect Advance / Collect Balance button label.
 */
export function formatPendingBalanceCta(
  isPostInvoiceSettlement: boolean,
  balanceDue: number,
  formatAmount: (val?: number) => string = formatINR
): string {
  const cleanBalance = Math.max(0, Math.round(Number(balanceDue) || 0));
  if (cleanBalance <= 0) return 'Paid in Full';
  return isPostInvoiceSettlement
    ? `Collect Balance · ${formatAmount(cleanBalance)}`
    : `Collect Advance · Bal ${formatAmount(cleanBalance)}`;
}

/**
 * Resolves the payment collection workflow state for a booking:
 * - Zero-balance financial rule: when balanceDue <= 0, `canCollect` is strictly FALSE
 *   and payment buttons / final settlement forms are completely hidden.
 * - When balanceDue > 0: surfaces the pending balance directly on the button label.
 */
export function getPaymentCollectionContext(
  enquiry?: Enquiry | null,
  allInvoices?: TaxInvoice[],
  liveBillOverride?: number
): PaymentCollectionContext {
  const latestTaxInvoice = getLatestFinalTaxInvoice(enquiry, allInvoices);
  const raised = hasFinalTaxInvoiceRaised(enquiry, allInvoices);
  const snapshot = getBookingFinancialSnapshot(enquiry, allInvoices, liveBillOverride);
  const isCancelled = enquiry?.status === 'Cancelled' || enquiry?.finalStatus === 'Cancelled';
  const canCollect = !isCancelled && snapshot.balanceDue > 0;

  if (raised) {
    const labelWithBal = formatPendingBalanceCta(true, snapshot.balanceDue);
    return {
      hasFinalTaxInvoice: true,
      latestTaxInvoice,
      isPostInvoiceSettlement: true,
      ...snapshot,
      canCollect,
      actionLabel: 'Collect Balance',
      actionLabelWithBalance: labelWithBal,
      ledgerButtonLabel: labelWithBal,
      modalTitle: 'Record Final Settlement',
      defaultPaymentType: 'Final Settlement',
      allowedPaymentTypes: ['Final Settlement'],
    };
  }

  const labelWithBal = formatPendingBalanceCta(false, snapshot.balanceDue);
  return {
    hasFinalTaxInvoice: false,
    latestTaxInvoice: undefined,
    isPostInvoiceSettlement: false,
    ...snapshot,
    canCollect,
    actionLabel: 'Collect Advance',
    actionLabelWithBalance: labelWithBal,
    ledgerButtonLabel: labelWithBal,
    modalTitle: 'Record Advance & Deposit',
    defaultPaymentType: snapshot.totalPaid > 0 ? 'Part Payment' : 'Advance',
    allowedPaymentTypes: ['Advance', 'Part Payment', 'Security Deposit'],
  };
}

/**
 * Evaluates whether a user may void a Final GST Tax Invoice, enforcing:
 * 1. Management-delegated `canVoidTaxInvoice` permission
 * 2. Active non-void Final Tax Invoice
 * 3. Night Audit lock protection (unless user also holds `canOverrideNightAudit`)
 * 4. Mandatory non-empty reason
 */
export function evaluateVoidTaxInvoiceEligibility(
  invoice: TaxInvoice | null | undefined,
  user: Pick<UserAccount, 'role' | 'rights'> | null | undefined,
  options: { isDateLockedByNightAudit?: boolean; reason?: string } = {}
): VoidTaxInvoiceEligibility {
  if (!user || !canUserVoidTaxInvoice(user)) {
    return {
      allowed: false,
      reason: 'Not authorized to void tax invoices. Ask Management (Admin / SuperAdmin) to grant Void Tax Invoice permission.',
    };
  }
  if (!invoice) {
    return { allowed: false, reason: 'No active Final Tax Invoice found to void.' };
  }
  if (invoice.invoiceType !== 'Tax Invoice') {
    return { allowed: false, reason: 'Only Final GST Tax Invoices can be voided.' };
  }
  if (invoice.status === 'Void') {
    return { allowed: false, reason: `Invoice #${invoice.invoiceNo} is already marked Void.` };
  }
  if (options.isDateLockedByNightAudit && !user.rights?.canOverrideNightAudit) {
    return {
      allowed: false,
      reason: `Invoice date (${invoice.invoiceDate}) is sealed by Night Audit. Night Audit Override authority is required to void this bill.`,
    };
  }
  if (options.reason !== undefined && options.reason.trim().length < 5) {
    return {
      allowed: false,
      reason: 'A clear mandatory reason (at least 5 characters) is required to void a Tax Invoice.',
    };
  }
  return { allowed: true };
}

/**
 * Evaluates whether a cancelled booking can be reinstated, enforcing:
 * 1. Management-delegated `canReinstateBooking` permission
 * 2. Booking must currently be Cancelled
 * 3. Live hall/date/session hard conflict check (blocks double-booking)
 * 4. Mandatory non-empty reason
 */
export function evaluateReinstateBookingEligibility(
  enquiry: Enquiry | null | undefined,
  user: Pick<UserAccount, 'role' | 'rights'> | null | undefined,
  conflictCheck?: HallConflictCheckResult | null,
  reason?: string
): ReinstateBookingEligibility {
  if (!user || !canUserReinstateBooking(user)) {
    return {
      allowed: false,
      reason: 'Not authorized to reinstate bookings. Ask Management (Admin / SuperAdmin) to grant Reinstate Cancelled Booking permission.',
    };
  }
  if (!enquiry) {
    return { allowed: false, reason: 'Booking record not found.' };
  }
  const isCancelled = enquiry.status === 'Cancelled' || enquiry.finalStatus === 'Cancelled';
  if (!isCancelled) {
    return { allowed: false, reason: 'Only Cancelled bookings can be reinstated.' };
  }
  if (conflictCheck && (conflictCheck.hasHardConflict || conflictCheck.hasExclusiveLock)) {
    return {
      allowed: false,
      reason:
        conflictCheck.primaryErrorMessage ||
        `Cannot reinstate: ${enquiry.hallName} on ${enquiry.eventDate} (${enquiry.session}) is now occupied by another confirmed/locked booking.`,
    };
  }
  if (reason !== undefined && reason.trim().length < 5) {
    return {
      allowed: false,
      reason: 'A clear mandatory reason (at least 5 characters) is required to reinstate a cancelled booking.',
    };
  }
  const hasVerifiedAdvance = Boolean(
    enquiry.advanceVerificationStatus === 'Verified' ||
      enquiry.advanceVerifiedAt ||
      enquiry.btcAuthorized ||
      (enquiry.paymentReceipts || []).some((r) => r.verificationStatus === 'Verified')
  );
  return {
    allowed: true,
    targetStatus: hasVerifiedAdvance ? 'Confirmed' : 'Tentative',
  };
}

/**
 * Merges standard payment modes with any active master settlement modes without duplicates.
 */
export function buildAvailablePaymentModes(
  masterModes?: SettlementModeMaster[]
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const pushUnique = (label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  STANDARD_PAYMENT_MODES.forEach(pushUnique);
  (masterModes || [])
    .filter((m) => m.isActive)
    .forEach((m) => pushUnique(m.name));

  return result;
}

/**
 * Returns true if the settlement mode requires a Transaction Reference / UTR / Cheque No.
 */
export function modeRequiresTransactionRef(mode: string): boolean {
  const normalized = (mode || '').trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === 'cash' || normalized.startsWith('cash ')) return false;
  return true;
}

/**
 * Applies a post-invoice settlement payment immutably onto a TaxInvoice record.
 */
export function applySettlementToTaxInvoice(
  invoice: TaxInvoice,
  amountPaid: number
): TaxInvoice {
  const cleanAmt = Math.max(0, Math.round(Number(amountPaid) || 0));
  if (cleanAmt <= 0) return invoice;
  const nextAdjusted = Math.round((invoice.advanceAdjusted || 0) + cleanAmt);
  const nextNetPayable = Math.max(0, Math.round((invoice.totalAmount || 0) - nextAdjusted));
  return {
    ...invoice,
    advanceAdjusted: nextAdjusted,
    netPayable: nextNetPayable,
    status: nextNetPayable <= 0 ? 'Settled' : 'Issued',
  };
}

export type PaymentModeBucket = 'cash' | 'upiCard' | 'bankOther' | 'btc';

/**
 * Classifies any payment mode label into the Cashier & Shift Desk reconciliation bucket.
 */
export function classifyPaymentModeBucket(mode: string | undefined | null): PaymentModeBucket {
  const normalized = (mode || '').trim().toLowerCase();
  if (normalized.includes('cash')) return 'cash';
  if (normalized.includes('btc') || normalized.includes('bill to company')) return 'btc';
  if (
    normalized.includes('upi') ||
    normalized.includes('card') ||
    normalized.includes('qr') ||
    normalized.includes('pos')
  ) {
    return 'upiCard';
  }
  return 'bankOther';
}

/**
 * Computes the complete Cashier & Shift Desk daily reconciliation summary across
 * both Advance receipts and Final Settlement receipts for a target YYYY-MM-DD business date.
 */
export function summarizeCashierShiftReceipts(
  paymentReceipts: PaymentReceipt[],
  enquiries: Enquiry[],
  targetDateStr: string
): CashierShiftSummary {
  const cleanDate = (targetDateStr || '').trim().slice(0, 10);
  const todayReceipts = (paymentReceipts || []).filter((r) => {
    if (!r) return false;
    return extractReceiptCalendarDate(r) === cleanDate;
  });

  let cashTotal = 0;
  let upiCardTotal = 0;
  let bankOtherTotal = 0;
  let btcTotal = 0;
  let advanceTotal = 0;
  let settlementTotal = 0;
  let advanceCount = 0;
  let settlementCount = 0;

  todayReceipts.forEach((r) => {
    const amt = Number(r.amount || 0);
    const bucket = classifyPaymentModeBucket(r.settlementMode);
    if (bucket === 'cash') cashTotal += amt;
    else if (bucket === 'upiCard') upiCardTotal += amt;
    else if (bucket === 'btc') btcTotal += amt;
    else bankOtherTotal += amt;

    if ((r.paymentType || '').toLowerCase().includes('settlement')) {
      settlementTotal += amt;
      settlementCount += 1;
    } else {
      advanceTotal += amt;
      advanceCount += 1;
    }
  });

  const totalCollectedToday = cashTotal + upiCardTotal + bankOtherTotal + btcTotal;

  const activeEnquiriesWithBalance = (enquiries || []).filter((e) => {
    if (e.status === 'Cancelled' || e.finalStatus === 'Cancelled') return false;
    const bal = typeof e.balanceDueAmount === 'number' ? e.balanceDueAmount : 0;
    return bal > 0;
  });

  const totalPendingBalance = activeEnquiriesWithBalance.reduce(
    (sum, e) => sum + (e.balanceDueAmount || 0),
    0
  );

  return {
    todayReceipts,
    receiptCount: todayReceipts.length,
    cashTotal,
    upiCardTotal,
    bankOtherTotal,
    btcTotal,
    advanceTotal,
    settlementTotal,
    settlementCount,
    advanceCount,
    totalCollectedToday,
    totalPendingBalance,
    pendingCount: activeEnquiriesWithBalance.length,
    activeEnquiriesWithBalance,
  };
}
