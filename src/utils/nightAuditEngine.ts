import type {
  AuditLogEntry,
  Enquiry,
  NightAuditExecutionMode,
  NightAuditRecord,
  PaymentReceipt,
  PendingAuditInvoiceItem,
  TaxInvoice,
} from '../types';

export interface NightAuditDaySummary {
  date: string;
  dayReceipts: PaymentReceipt[];
  dayEnquiries: Enquiry[];
  pendingInvoicedEnquiries: Enquiry[];
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  bankTotal: number;
  btcTotal: number;
  totalCollections: number;
}

export interface MidnightRolloverInput {
  unitCode: string;
  activeBusinessDate?: string;
  todayDateStr: string;
  existingRecords: NightAuditRecord[];
  receipts: PaymentReceipt[];
  enquiries: Enquiry[];
  taxInvoices?: TaxInvoice[];
  nowIso?: string;
  isCatchUp?: boolean;
}

export interface MidnightRolloverResult {
  didRollover: boolean;
  newRecords: NightAuditRecord[];
  updatedRecords: NightAuditRecord[];
  nextBusinessDate: string;
  sealedDates: string[];
  totalPendingInvoicesFlagged: number;
  mode: 'AUTO_MIDNIGHT' | 'AUTO_CATCHUP';
}

export function formatLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidIsoDateStr(value: string | undefined | null): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/**
 * Adds or subtracts calendar days from a canonical YYYY-MM-DD date string
 * using local noon arithmetic to stay immune to DST boundary shifts.
 */
export function addCalendarDays(dateStr: string, deltaDays: number): string {
  if (!isValidIsoDateStr(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDateStr(dt);
}

/**
 * Enumerates all YYYY-MM-DD dates from startDate (inclusive) up to endDateExclusive (exclusive)
 * in chronological ascending order, capped safely to prevent runaway loops on corrupted dates.
 */
export function enumerateElapsedDates(
  startDate: string,
  endDateExclusive: string,
  maxDays = 90
): string[] {
  if (!isValidIsoDateStr(startDate) || !isValidIsoDateStr(endDateExclusive)) {
    return [];
  }
  if (startDate >= endDateExclusive) {
    return [];
  }
  const dates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor < endDateExclusive && guard < maxDays) {
    dates.push(cursor);
    cursor = addCalendarDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

/**
 * Computes HH:MM:SS countdown remaining until the next local 00:00:00 Midnight boundary.
 */
export function formatTimeUntilMidnight(now: Date = new Date()): string {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.ceil((nextMidnight.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Extracts the canonical YYYY-MM-DD calendar date from a PaymentReceipt,
 * handling explicit `date`, ISO `timestamp`, locale strings, or legacy `receivedAt`.
 */
export function extractReceiptCalendarDate(
  receipt: PaymentReceipt & { receivedAt?: string }
): string {
  if (receipt.date && /^\d{4}-\d{2}-\d{2}/.test(receipt.date.trim())) {
    return receipt.date.trim().slice(0, 10);
  }
  const rawTs = receipt.timestamp || receipt.receivedAt;
  if (rawTs) {
    const trimmed = rawTs.trim();
    const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return formatLocalDateStr(parsed);
    }
  }
  return '';
}

const CONFIRMED_AUDIT_STAGES = new Set([
  'Confirmed',
  'Advance Paid (EXCLUSIVE LOCK)',
  'Balance Paid',
  'Function Completed',
]);

/**
 * Computes the complete Night Audit day collection summary and pending GST invoice list
 * for a single hotel property and YYYY-MM-DD date.
 */
export function computeNightAuditDaySummary(
  date: string,
  receipts: PaymentReceipt[],
  enquiries: Enquiry[],
  taxInvoices: TaxInvoice[] = []
): NightAuditDaySummary {
  const cleanDate = (date || '').trim().slice(0, 10);
  const dayReceipts = (receipts || []).filter(
    (r) => extractReceiptCalendarDate(r) === cleanDate
  );
  const dayEnquiries = (enquiries || []).filter((e) => e.eventDate === cleanDate);

  const pendingInvoicedEnquiries = dayEnquiries.filter((e) => {
    const isConfirmed =
      CONFIRMED_AUDIT_STAGES.has(e.status) ||
      e.finalStatus === 'Confirmed' ||
      e.finalStatus === 'Published' ||
      e.finalStatus === 'Completed';
    if (!isConfirmed) return false;

    const hasInvoice =
      Boolean(e.finalInvoiceGeneratedAt) ||
      (e.invoices || []).some((inv) => inv.invoiceType === 'Tax Invoice') ||
      (taxInvoices || []).some(
        (inv) =>
          inv.invoiceType === 'Tax Invoice' &&
          (inv.enquiryRefNo === e.refNo || inv.enquiryId === e.id)
      );
    return !hasInvoice;
  });

  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  let bankTotal = 0;
  let btcTotal = 0;

  for (const r of dayReceipts) {
    const mode = (r.settlementMode || '').toLowerCase();
    const amt = Number(r.amount) || 0;
    if (mode.includes('cash')) {
      cashTotal += amt;
    } else if (mode.includes('upi') || mode.includes('qr')) {
      upiTotal += amt;
    } else if (mode.includes('card')) {
      cardTotal += amt;
    } else if (
      mode.includes('bank') ||
      mode.includes('neft') ||
      mode.includes('rtgs') ||
      mode.includes('imps') ||
      mode.includes('cheque')
    ) {
      bankTotal += amt;
    } else {
      btcTotal += amt;
    }
  }

  return {
    date: cleanDate,
    dayReceipts,
    dayEnquiries,
    pendingInvoicedEnquiries,
    cashTotal,
    upiTotal,
    cardTotal,
    bankTotal,
    btcTotal,
    totalCollections: cashTotal + upiTotal + cardTotal + bankTotal + btcTotal,
  };
}

/**
 * Estimates billed value for a confirmed enquiry pending Final GST Tax Invoicing.
 */
export function computePendingInvoiceEstimatedTotal(enquiry: Enquiry): number {
  if (typeof enquiry.finalBillValue === 'number' && enquiry.finalBillValue > 0) {
    return Math.round(enquiry.finalBillValue);
  }
  const baseRate = Number(enquiry.quotedBaseRate) || 0;
  const pax = Number(enquiry.gPax) || 0;
  const isHallRent =
    (enquiry.rateBillingType || '').toLowerCase().includes('hall') ||
    (enquiry.menu || '').toLowerCase().includes('hall rent');
  const subtotal = isHallRent ? baseRate : baseRate * pax;
  const taxPct = Number(enquiry.taxRatePercent ?? 18);
  const taxAmt = enquiry.isAllInclusiveRate ? 0 : (subtotal * taxPct) / 100;
  return Math.max(0, Math.round(subtotal + taxAmt));
}

/**
 * Builds an immutable snapshot array of confirmed functions missing a Final GST Tax Invoice.
 */
export function extractPendingInvoiceItems(enquiries: Enquiry[]): PendingAuditInvoiceItem[] {
  return (enquiries || []).map((e) => ({
    enquiryId: e.id,
    refNo: e.refNo || 'N/A',
    guestName: e.guestName || 'Guest',
    hallName: e.hallName || 'Banquet Hall',
    estimatedTotal: computePendingInvoiceEstimatedTotal(e),
  }));
}

/**
 * Builds an immutable NightAuditRecord with execution mode, 5-mode cashier tallies,
 * pending GST invoice review flags, and generated next calendar Business Date.
 */
export function buildNightAuditRecord(params: {
  unitCode: string;
  date: string;
  summary: NightAuditDaySummary;
  executionMode: NightAuditExecutionMode;
  auditedBy: string;
  auditedByName: string;
  auditedAtIso?: string;
  notes?: string;
  generatedNextBusinessDate?: string;
}): NightAuditRecord {
  const cleanUnit = (params.unitCode || 'IN00').trim().toUpperCase();
  const cleanDate = params.date.trim().slice(0, 10);
  const pendingItems = extractPendingInvoiceItems(params.summary.pendingInvoicedEnquiries);
  const nextBusinessDate = params.generatedNextBusinessDate || addCalendarDays(cleanDate, 1);

  const defaultNote =
    params.executionMode === 'AUTO_MIDNIGHT'
      ? pendingItems.length > 0
        ? `Auto-sealed at 00:00 Midnight for ${cleanUnit}. ${pendingItems.length} confirmed function(s) flagged for morning Finance GST invoicing. Next Business Date ${nextBusinessDate} opened.`
        : `Auto-sealed at 00:00 Midnight for ${cleanUnit}. Day register balanced and Business Date rolled forward to ${nextBusinessDate}.`
      : params.executionMode === 'AUTO_CATCHUP'
      ? pendingItems.length > 0
        ? `Auto-sealed on session catch-up for ${cleanUnit}. ${pendingItems.length} confirmed function(s) flagged for morning Finance GST invoicing. Rolled forward to ${nextBusinessDate}.`
        : `Auto-sealed on session catch-up for ${cleanUnit}. Day ledger reconciled and rolled forward to ${nextBusinessDate}.`
      : `Night Audit sealed and verified for Unit ${cleanUnit}.`;

  return {
    id: `audit-${cleanUnit}-${cleanDate}`,
    unitCode: cleanUnit,
    date: cleanDate,
    auditedAt: params.auditedAtIso || new Date().toISOString(),
    auditedBy: params.auditedBy,
    auditedByName: params.auditedByName,
    executionMode: params.executionMode,
    totalCollections: params.summary.totalCollections,
    cashTotal: params.summary.cashTotal,
    upiTotal: params.summary.upiTotal,
    cardTotal: params.summary.cardTotal,
    bankTotal: params.summary.bankTotal,
    btcTotal: params.summary.btcTotal,
    eventsCount: params.summary.dayEnquiries.length,
    receiptsCount: params.summary.dayReceipts.length,
    pendingInvoiceCount: pendingItems.length,
    pendingInvoiceItems: pendingItems,
    generatedNextBusinessDate: nextBusinessDate,
    notes: (params.notes || '').trim() || defaultNote,
  };
}

/**
 * Pure Autonomous Business Date & Midnight Night Audit Rollover Engine.
 * Evaluates whether a hotel property's activeBusinessDate is behind todayDateStr.
 * Seals every elapsed unsealed date in chronological order without blocking on
 * uninvoiced confirmed functions (flagging them on the audit certificate instead),
 * and advances activeBusinessDate to todayDateStr.
 * Fully idempotent: running repeatedly on the same calendar day produces zero duplicate seals.
 */
export function evaluateMidnightRollover(
  input: MidnightRolloverInput
): MidnightRolloverResult {
  const unitCode = (input.unitCode || 'IN00').trim().toUpperCase();
  const todayDateStr = input.todayDateStr.trim().slice(0, 10);
  const currentActive = isValidIsoDateStr(input.activeBusinessDate)
    ? input.activeBusinessDate.trim().slice(0, 10)
    : todayDateStr;

  const existingRecords = Array.isArray(input.existingRecords) ? input.existingRecords : [];

  // Already on today or ahead: no rollover needed
  if (currentActive >= todayDateStr) {
    return {
      didRollover: false,
      newRecords: [],
      updatedRecords: existingRecords,
      nextBusinessDate: currentActive,
      sealedDates: [],
      totalPendingInvoicesFlagged: 0,
      mode: input.isCatchUp ? 'AUTO_CATCHUP' : 'AUTO_MIDNIGHT',
    };
  }

  const elapsedDates = enumerateElapsedDates(currentActive, todayDateStr);
  const existingByDate = new Set(existingRecords.map((r) => r.date));
  const nowIso = input.nowIso || new Date().toISOString();
  const executionMode: 'AUTO_MIDNIGHT' | 'AUTO_CATCHUP' =
    input.isCatchUp || elapsedDates.length > 1 ? 'AUTO_CATCHUP' : 'AUTO_MIDNIGHT';

  const newRecords: NightAuditRecord[] = [];
  let totalPendingInvoicesFlagged = 0;

  for (const dateToSeal of elapsedDates) {
    if (existingByDate.has(dateToSeal)) {
      continue;
    }
    const summary = computeNightAuditDaySummary(
      dateToSeal,
      input.receipts || [],
      input.enquiries || [],
      input.taxInvoices || []
    );
    const nextCalendarDate = addCalendarDays(dateToSeal, 1);
    const record = buildNightAuditRecord({
      unitCode,
      date: dateToSeal,
      summary,
      executionMode,
      auditedBy: 'SYSTEM_MIDNIGHT_AUDIT',
      auditedByName:
        executionMode === 'AUTO_CATCHUP'
          ? 'Auto Midnight Audit (Catch-Up)'
          : 'Auto Midnight Audit (00:00)',
      auditedAtIso: nowIso,
      generatedNextBusinessDate: nextCalendarDate,
    });
    newRecords.push(record);
    existingByDate.add(dateToSeal);
    totalPendingInvoicesFlagged += record.pendingInvoiceCount || 0;
  }

  // Sort combined records newest date first
  const updatedRecords = [...newRecords, ...existingRecords].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return {
    didRollover: true,
    newRecords,
    updatedRecords,
    nextBusinessDate: todayDateStr,
    sealedDates: newRecords.map((r) => r.date),
    totalPendingInvoicesFlagged,
    mode: executionMode,
  };
}

const SYSTEM_NON_BOOKING_AUDIT_REFS = new Set([
  'AUTH',
  'UNIT_MANAGEMENT',
  'USER_MANAGEMENT',
  'ROLE_TEMPLATES',
  'STORAGE_BRIDGE',
  'SYSTEM',
  'MASTERS',
]);

/**
 * Filters out transactional booking audit logs while preserving system/auth/unit/master logs.
 */
export function filterOutBookingAuditLogs(logs: AuditLogEntry[] = []): AuditLogEntry[] {
  return (logs || []).filter((log) => {
    const ref = (log.refNo || '').trim().toUpperCase();
    const field = (log.fieldModified || '').toLowerCase();
    if (field.includes('night audit') || field.includes('rollover') || field.includes('payment') || field.includes('invoice') || field.includes('receipt')) {
      return false;
    }
    if (SYSTEM_NON_BOOKING_AUDIT_REFS.has(ref)) {
      return true;
    }
    return false;
  });
}

/**
 * Pure helper for Scoped Transactional Purge (Clean-Slate Booking Reset).
 * Clears enquiries, paymentReceipts, taxInvoices, cashierTallies, nightAuditRecords,
 * and booking-related auditLogs while preserving 100% of Banquet Masters, Venues,
 * Menus, Inclusions, Tariff Rules, Quotation/Proforma configs, and sets activeBusinessDate to today.
 */
export function stripTransactionalBookingData<
  T extends {
    enquiries?: Enquiry[];
    paymentReceipts?: PaymentReceipt[];
    taxInvoices?: TaxInvoice[];
    cashierTallies?: unknown[];
    nightAuditRecords?: NightAuditRecord[];
    auditLogs?: AuditLogEntry[];
    activeBusinessDate?: string;
  }
>(snapshot: T, todayDateStr: string): T {
  return {
    ...snapshot,
    enquiries: [],
    paymentReceipts: [],
    taxInvoices: [],
    cashierTallies: [],
    nightAuditRecords: [],
    auditLogs: filterOutBookingAuditLogs(snapshot.auditLogs),
    activeBusinessDate: todayDateStr,
  };
}
