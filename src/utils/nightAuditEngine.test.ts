import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarDays,
  computeNightAuditDaySummary,
  enumerateElapsedDates,
  evaluateMidnightRollover,
  extractReceiptCalendarDate,
  formatTimeUntilMidnight,
  stripTransactionalBookingData,
} from './nightAuditEngine';
import type { AuditLogEntry, Enquiry, NightAuditRecord, PaymentReceipt, TaxInvoice } from '../types';

const makeReceipt = (overrides: Partial<PaymentReceipt> = {}): PaymentReceipt => ({
  id: 'rcpt-1',
  receiptNo: 'RCPT-001',
  enquiryId: 'enq-1',
  enquiryRefNo: '26110001',
  guestName: 'Karthik Narayanan',
  paymentType: 'Advance',
  amount: 50000,
  settlementMode: 'UPI / QR',
  receivedBy: 'Cashier',
  timestamp: '2026-11-22T10:30:00.000Z',
  ...overrides,
});

const makeEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry => ({
  id: 'enq-1',
  refNo: '26110001',
  enquiryDate: '2026-11-10',
  guestName: 'Karthik Narayanan',
  companyName: 'TCS',
  guestMobileMain: '9840123456',
  eventDate: '2026-11-22',
  hallId: 'hall-1',
  hallName: 'Ballroom 1',
  session: '09:00-18:00',
  eventType: 'Corporate Conference',
  gPax: 150,
  expPax: 160,
  menu: 'Veg',
  rateBillingType: 'F&B Fullstack',
  seatingArrangement: 'Cluster',
  status: 'Confirmed',
  finalStatus: 'Confirmed',
  quotedBaseRate: 2500,
  taxRatePercent: 18,
  finalBillValue: 442500,
  inclusions: [],
  followUps: [],
  ...overrides,
} as Enquiry);

test('extractReceiptCalendarDate resolves explicit date, ISO timestamp, and legacy locale timestamp', () => {
  assert.equal(
    extractReceiptCalendarDate(makeReceipt({ date: '2026-11-22', timestamp: '2026-11-23T01:00:00Z' })),
    '2026-11-22'
  );
  assert.equal(
    extractReceiptCalendarDate(makeReceipt({ date: undefined, timestamp: '2026-11-22T14:15:00.000Z' })),
    '2026-11-22'
  );
  assert.equal(
    extractReceiptCalendarDate(
      makeReceipt({ date: undefined, timestamp: 'Nov 22, 2026 11:00:00' })
    ),
    '2026-11-22'
  );
});

test('computeNightAuditDaySummary buckets all payment modes accurately and filters by date', () => {
  const receipts: PaymentReceipt[] = [
    makeReceipt({ id: 'r1', amount: 25000, settlementMode: 'Cash', date: '2026-11-22' }),
    makeReceipt({ id: 'r2', amount: 40000, settlementMode: 'UPI / QR', timestamp: '2026-11-22T09:00:00Z' }),
    makeReceipt({ id: 'r3', amount: 60000, settlementMode: 'Credit Card', date: '2026-11-22' }),
    makeReceipt({ id: 'r4', amount: 100000, settlementMode: 'Direct Bank Transfer (NEFT/RTGS)', date: '2026-11-22' }),
    makeReceipt({ id: 'r5', amount: 15000, settlementMode: 'Bill to Company (BTC)', date: '2026-11-22' }),
    makeReceipt({ id: 'r6', amount: 99999, settlementMode: 'Cash', date: '2026-11-23' }), // different date
  ];

  const summary = computeNightAuditDaySummary('2026-11-22', receipts, [], []);

  assert.equal(summary.dayReceipts.length, 5);
  assert.equal(summary.cashTotal, 25000);
  assert.equal(summary.upiTotal, 40000);
  assert.equal(summary.cardTotal, 60000);
  assert.equal(summary.bankTotal, 100000);
  assert.equal(summary.btcTotal, 15000);
  assert.equal(summary.totalCollections, 240000);
});

test('computeNightAuditDaySummary identifies confirmed events pending final GST Tax Invoice accurately', () => {
  const enquiries: Enquiry[] = [
    makeEnquiry({ id: 'e1', refNo: '26110001', status: 'Confirmed', finalStatus: 'Confirmed' }), // pending invoice
    makeEnquiry({
      id: 'e2',
      refNo: '26110002',
      status: 'Function Completed',
      finalStatus: 'Closed',
      finalInvoiceGeneratedAt: '2026-11-22T20:00:00Z',
    }), // invoiced via timestamp
    makeEnquiry({ id: 'e3', refNo: '26110003', status: 'Confirmed', finalStatus: 'Published' }), // invoiced via taxInvoices array
    makeEnquiry({ id: 'e4', refNo: '26110004', status: 'Quote Shared', finalStatus: 'Tentative' }), // tentative -> excluded
  ];

  const taxInvoices: TaxInvoice[] = [
    {
      id: 'inv-1',
      invoiceNo: 'INV-TN01-2026-0001',
      invoiceType: 'Tax Invoice',
      enquiryId: 'e3',
      enquiryRefNo: '26110003',
      guestName: 'Client 3',
      billingAddress: 'Chennai',
      invoiceDate: '2026-11-22',
      dueDate: '2026-11-22',
      lineItems: [],
      subtotal: 100000,
      cgstRate: 9,
      cgstAmount: 9000,
      sgstRate: 9,
      sgstAmount: 9000,
      totalAmount: 118000,
      advanceAdjusted: 0,
      netPayable: 118000,
      status: 'Issued',
      generatedBy: 'Banquet Mgr',
    },
  ];

  const summary = computeNightAuditDaySummary('2026-11-22', [], enquiries, taxInvoices);

  assert.equal(summary.dayEnquiries.length, 4);
  assert.equal(summary.pendingInvoicedEnquiries.length, 1);
  assert.equal(summary.pendingInvoicedEnquiries[0].refNo, '26110001');
});

test('single-day Midnight rollover seals 5-mode collections and advances activeBusinessDate', () => {
  const receipts: PaymentReceipt[] = [
    makeReceipt({ id: 'r1', amount: 30000, settlementMode: 'Cash', date: '2026-11-24' }),
    makeReceipt({ id: 'r2', amount: 75000, settlementMode: 'UPI / QR', date: '2026-11-24' }),
  ];

  const result = evaluateMidnightRollover({
    unitCode: 'TN01',
    activeBusinessDate: '2026-11-24',
    todayDateStr: '2026-11-25',
    existingRecords: [],
    receipts,
    enquiries: [],
    taxInvoices: [],
    nowIso: '2026-11-25T00:00:01.000Z',
    isCatchUp: false,
  });

  assert.equal(result.didRollover, true);
  assert.equal(result.nextBusinessDate, '2026-11-25');
  assert.equal(result.mode, 'AUTO_MIDNIGHT');
  assert.deepEqual(result.sealedDates, ['2026-11-24']);
  assert.equal(result.newRecords.length, 1);

  const sealed = result.newRecords[0];
  assert.equal(sealed.unitCode, 'TN01');
  assert.equal(sealed.date, '2026-11-24');
  assert.equal(sealed.executionMode, 'AUTO_MIDNIGHT');
  assert.equal(sealed.cashTotal, 30000);
  assert.equal(sealed.upiTotal, 75000);
  assert.equal(sealed.totalCollections, 105000);
  assert.equal(sealed.generatedNextBusinessDate, '2026-11-25');
  assert.equal(sealed.pendingInvoiceCount, 0);
});

test('multi-day overnight catch-up seals each elapsed unsealed date chronologically without duplicates', () => {
  const alreadySealed: NightAuditRecord = {
    id: 'audit-IN00-2026-11-22',
    unitCode: 'IN00',
    date: '2026-11-22',
    auditedAt: '2026-11-23T00:00:02.000Z',
    auditedBy: 'SYSTEM_MIDNIGHT_AUDIT',
    auditedByName: 'Auto Midnight Audit (00:00)',
    executionMode: 'AUTO_MIDNIGHT',
    totalCollections: 10000,
    cashTotal: 10000,
    upiTotal: 0,
    cardTotal: 0,
    bankTotal: 0,
    btcTotal: 0,
    eventsCount: 0,
    receiptsCount: 1,
    pendingInvoiceCount: 0,
    pendingInvoiceItems: [],
    generatedNextBusinessDate: '2026-11-23',
  };

  const result = evaluateMidnightRollover({
    unitCode: 'IN00',
    activeBusinessDate: '2026-11-21',
    todayDateStr: '2026-11-24',
    existingRecords: [alreadySealed],
    receipts: [
      makeReceipt({ id: 'r21', amount: 12000, settlementMode: 'Cash', date: '2026-11-21' }),
      makeReceipt({ id: 'r23', amount: 45000, settlementMode: 'Credit Card', date: '2026-11-23' }),
    ],
    enquiries: [],
    taxInvoices: [],
    nowIso: '2026-11-24T08:15:00.000Z',
    isCatchUp: true,
  });

  assert.equal(result.didRollover, true);
  assert.equal(result.mode, 'AUTO_CATCHUP');
  assert.equal(result.nextBusinessDate, '2026-11-24');
  // 2026-11-22 was already sealed -> only 2026-11-21 and 2026-11-23 are newly sealed
  assert.deepEqual(result.sealedDates, ['2026-11-21', '2026-11-23']);
  assert.equal(result.updatedRecords.length, 3);
  assert.equal(result.newRecords[0].executionMode, 'AUTO_CATCHUP');
  assert.equal(result.newRecords[0].totalCollections, 12000);
  assert.equal(result.newRecords[1].totalCollections, 45000);
});

test('uninvoiced confirmed functions do not block Midnight seal and are recorded as morning Finance flags', () => {
  const enquiries: Enquiry[] = [
    makeEnquiry({
      id: 'enq-uninv-1',
      refNo: '26110091',
      guestName: 'Meera Sundaram',
      hallName: 'Ballroom 2',
      eventDate: '2026-11-23',
      status: 'Confirmed',
      finalStatus: 'Confirmed',
      finalBillValue: 325000,
    }),
    makeEnquiry({
      id: 'enq-inv-2',
      refNo: '26110092',
      guestName: 'Arjun Mehta',
      hallName: 'Ballroom 1',
      eventDate: '2026-11-23',
      status: 'Function Completed',
      finalStatus: 'Closed',
      finalBillValue: 210000,
      finalInvoiceGeneratedAt: '2026-11-23T21:30:00.000Z',
    }),
    makeEnquiry({
      id: 'enq-tent-3',
      refNo: '26110093',
      guestName: 'Tentative Prospect',
      hallName: 'Senator Hall',
      eventDate: '2026-11-23',
      status: 'Quote Shared',
      finalStatus: 'Tentative',
      finalBillValue: 95000,
    }),
  ];

  const result = evaluateMidnightRollover({
    unitCode: 'TN01',
    activeBusinessDate: '2026-11-23',
    todayDateStr: '2026-11-24',
    existingRecords: [],
    receipts: [],
    enquiries,
    taxInvoices: [],
    nowIso: '2026-11-24T00:00:01.000Z',
    isCatchUp: false,
  });

  assert.equal(result.didRollover, true);
  assert.equal(result.nextBusinessDate, '2026-11-24');
  assert.equal(result.totalPendingInvoicesFlagged, 1);
  assert.equal(result.newRecords[0].pendingInvoiceCount, 1);
  assert.deepEqual(result.newRecords[0].pendingInvoiceItems, [
    {
      enquiryId: 'enq-uninv-1',
      refNo: '26110091',
      guestName: 'Meera Sundaram',
      hallName: 'Ballroom 2',
      estimatedTotal: 325000,
    },
  ]);
});

test('evaluateMidnightRollover is idempotent when re-run on the same active calendar date', () => {
  const firstRun = evaluateMidnightRollover({
    unitCode: 'SM00',
    activeBusinessDate: '2026-11-23',
    todayDateStr: '2026-11-24',
    existingRecords: [],
    receipts: [],
    enquiries: [],
    taxInvoices: [],
  });

  const secondRun = evaluateMidnightRollover({
    unitCode: 'SM00',
    activeBusinessDate: firstRun.nextBusinessDate,
    todayDateStr: '2026-11-24',
    existingRecords: firstRun.updatedRecords,
    receipts: [],
    enquiries: [],
    taxInvoices: [],
  });

  assert.equal(firstRun.didRollover, true);
  assert.equal(secondRun.didRollover, false);
  assert.equal(secondRun.newRecords.length, 0);
  assert.equal(secondRun.updatedRecords.length, 1);
  assert.equal(secondRun.nextBusinessDate, '2026-11-24');
});

test('stripTransactionalBookingData clears all transactional booking records while preserving Masters', () => {
  const authLog: AuditLogEntry = {
    id: 'a-auth',
    systemTimestamp: '2026-11-24T01:00:00Z',
    refNo: 'AUTH',
    userId: 'John',
    fieldModified: 'USERNAME_PASSWORD_LOGIN',
    previousValue: 'John',
    newValue: 'AUTHENTICATED',
    actionType: 'UPDATE',
  };
  const bookingLog: AuditLogEntry = {
    id: 'a-book',
    systemTimestamp: '2026-11-23T12:00:00Z',
    refNo: '26110001',
    userId: 'John',
    fieldModified: 'Enquiry Created',
    previousValue: 'NONE',
    newValue: 'Confirmed',
    actionType: 'CREATE',
  };

  const snapshot = {
    venues: [{ id: 'hall-1', name: 'Ballroom 1' }],
    menuPackages: [{ id: 'pkg-1', name: 'Gold Veg' }],
    inclusionsMaster: [{ id: 'inc-1', name: 'LED Wall' }],
    enquiries: [makeEnquiry()],
    paymentReceipts: [makeReceipt()],
    taxInvoices: [{ id: 'inv-1' } as TaxInvoice],
    cashierTallies: [{ id: 'tally-1' }],
    nightAuditRecords: [{ id: 'na-1', date: '2026-11-23' } as NightAuditRecord],
    auditLogs: [authLog, bookingLog],
    activeBusinessDate: '2026-11-20',
  };

  const cleaned = stripTransactionalBookingData(snapshot, '2026-11-24');

  assert.equal(cleaned.enquiries?.length, 0);
  assert.equal(cleaned.paymentReceipts?.length, 0);
  assert.equal(cleaned.taxInvoices?.length, 0);
  assert.equal(cleaned.cashierTallies?.length, 0);
  assert.equal(cleaned.nightAuditRecords?.length, 0);
  assert.equal(cleaned.auditLogs?.length, 1);
  assert.equal(cleaned.auditLogs?.[0].id, 'a-auth');
  assert.equal(cleaned.activeBusinessDate, '2026-11-24');
  // Masters preserved 100%
  assert.equal(cleaned.venues.length, 1);
  assert.equal(cleaned.menuPackages.length, 1);
  assert.equal(cleaned.inclusionsMaster.length, 1);
});

test('calendar date utilities and Midnight countdown format cleanly', () => {
  assert.equal(addCalendarDays('2026-11-30', 1), '2026-12-01');
  assert.deepEqual(enumerateElapsedDates('2026-11-22', '2026-11-25'), [
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
  ]);
  const countdown = formatTimeUntilMidnight(new Date(2026, 10, 24, 23, 59, 45, 0));
  assert.equal(countdown, '00:00:15');
});
