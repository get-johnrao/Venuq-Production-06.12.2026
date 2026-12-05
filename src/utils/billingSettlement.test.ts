import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySettlementToTaxInvoice,
  buildAvailablePaymentModes,
  classifyPaymentModeBucket,
  evaluateReinstateBookingEligibility,
  evaluateVoidTaxInvoiceEligibility,
  formatPendingBalanceCta,
  getBookingFinancialSnapshot,
  getLatestFinalTaxInvoice,
  getPaymentCollectionContext,
  getVoidedFinalTaxInvoices,
  hasFinalTaxInvoiceRaised,
  modeRequiresTransactionRef,
  summarizeCashierShiftReceipts,
} from './billingSettlement';
import type { Enquiry, HallConflictCheckResult, PaymentReceipt, TaxInvoice, UserAccount } from '../types';

const makeEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry =>
  ({
    id: 'enq-1',
    refNo: '26110001',
    unitCode: 'IN00',
    enquiryDate: '2026-11-26',
    guestName: 'Aravind Shankara',
    guestMobileMain: '9876543210',
    eventType: 'Wedding Reception',
    eventDate: '2026-12-02',
    hallId: 'hall-1',
    hallName: 'Sapphire Banquet Suite',
    session: '04:00-14:00',
    gPax: 120,
    status: 'Confirmed',
    finalStatus: 'Confirmed',
    quotedBaseRate: 2807,
    finalBillValue: 397471,
    advancePaidAmount: 200000,
    balanceDueAmount: 197471,
    isFpPublished: true,
    ...overrides,
  }) as Enquiry;

const makeTaxInvoice = (overrides: Partial<TaxInvoice> = {}): TaxInvoice => ({
  id: 'inv-1',
  unitCode: 'IN00',
  invoiceNo: 'INV-IN00-2026-0001',
  invoiceType: 'Tax Invoice',
  enquiryId: 'enq-1',
  enquiryRefNo: '26110001',
  guestName: 'Aravind Shankara',
  billingAddress: 'Chennai',
  invoiceDate: '2026-11-26',
  dueDate: '2026-11-26',
  lineItems: [],
  subtotal: 336840,
  cgstRate: 9,
  cgstAmount: 30316,
  sgstRate: 9,
  sgstAmount: 30315,
  totalAmount: 397471,
  advanceAdjusted: 200000,
  netPayable: 197471,
  status: 'Issued',
  generatedBy: 'VenuQ Corporate Admin',
  ...overrides,
});

test('zero-balance pre-invoice booking (100%+ paid) hides payment CTAs and reports Paid in Full + Excess Credit', () => {
  const fullPaidPreInvoice = makeEnquiry({
    finalBillValue: 397471,
    advancePaidAmount: 516712,
    balanceDueAmount: 0,
    invoices: [],
    finalInvoiceGeneratedAt: undefined,
  });

  assert.equal(hasFinalTaxInvoiceRaised(fullPaidPreInvoice), false);

  const snapshot = getBookingFinancialSnapshot(fullPaidPreInvoice);
  assert.equal(snapshot.totalBilled, 397471);
  assert.equal(snapshot.totalPaid, 516712);
  assert.equal(snapshot.balanceDue, 0);
  assert.equal(snapshot.excessCredit, 119241);
  assert.equal(snapshot.isPaidInFull, true);

  const ctx = getPaymentCollectionContext(fullPaidPreInvoice);
  assert.equal(ctx.canCollect, false);
  assert.equal(ctx.isPaidInFull, true);
  assert.equal(ctx.excessCredit, 119241);
  assert.equal(ctx.isPostInvoiceSettlement, false);
  assert.equal(ctx.actionLabel, 'Collect Advance');
  assert.equal(ctx.actionLabelWithBalance, 'Paid in Full');
  assert.equal(ctx.modalTitle, 'Record Advance & Deposit');
  assert.equal(ctx.allowedPaymentTypes.includes('Final Settlement'), false);
});

test('pre-invoice booking with pending balance displays live pending balance on Collect Advance CTA', () => {
  const pendingPreInvoice = makeEnquiry({
    finalBillValue: 397471,
    advancePaidAmount: 200000,
    balanceDueAmount: 197471,
    invoices: [],
    finalInvoiceGeneratedAt: undefined,
  });

  const ctx = getPaymentCollectionContext(pendingPreInvoice);
  assert.equal(ctx.canCollect, true);
  assert.equal(ctx.isPaidInFull, false);
  assert.equal(ctx.balanceDue, 197471);
  assert.equal(ctx.actionLabel, 'Collect Advance');
  assert.equal(ctx.actionLabelWithBalance, 'Collect Advance · Bal ₹1,97,471');
  assert.equal(ctx.defaultPaymentType, 'Part Payment');
  assert.equal(formatPendingBalanceCta(false, 282610), 'Collect Advance · Bal ₹2,82,610');
  assert.equal(formatPendingBalanceCta(true, 282610), 'Collect Balance · ₹2,82,610');
  assert.equal(formatPendingBalanceCta(true, 0), 'Paid in Full');
});

test('Proforma invoice alone does NOT switch booking into Final Settlement mode', () => {
  const withProformaOnly = makeEnquiry({
    invoices: [makeTaxInvoice({ invoiceType: 'Proforma', invoiceNo: 'PRO-IN00-2026-0001' })],
    finalInvoiceGeneratedAt: undefined,
  });

  assert.equal(hasFinalTaxInvoiceRaised(withProformaOnly), false);
  const ctx = getPaymentCollectionContext(withProformaOnly);
  assert.equal(ctx.canCollect, true);
  assert.equal(ctx.actionLabel, 'Collect Advance');
  assert.equal(ctx.isPostInvoiceSettlement, false);
});

test('raising Final GST Tax Invoice switches pending balance to Collect Balance and hides CTA when Paid in Full', () => {
  const taxInv = makeTaxInvoice({
    totalAmount: 397471,
    advanceAdjusted: 200000,
    netPayable: 197471,
  });
  const postInvoiceEnquiry = makeEnquiry({
    finalBillValue: 397471,
    advancePaidAmount: 200000,
    balanceDueAmount: 197471,
    invoices: [taxInv],
    finalInvoiceGeneratedAt: '2026-11-26T10:00:00.000Z',
  });

  assert.equal(hasFinalTaxInvoiceRaised(postInvoiceEnquiry), true);
  assert.equal(getLatestFinalTaxInvoice(postInvoiceEnquiry)?.invoiceNo, 'INV-IN00-2026-0001');

  const ctx = getPaymentCollectionContext(postInvoiceEnquiry);
  assert.equal(ctx.canCollect, true);
  assert.equal(ctx.isPostInvoiceSettlement, true);
  assert.equal(ctx.actionLabel, 'Collect Balance');
  assert.equal(ctx.actionLabelWithBalance, 'Collect Balance · ₹1,97,471');
  assert.equal(ctx.ledgerButtonLabel, 'Collect Balance · ₹1,97,471');
  assert.equal(ctx.modalTitle, 'Record Final Settlement');
  assert.equal(ctx.defaultPaymentType, 'Final Settlement');
  assert.deepEqual(ctx.allowedPaymentTypes, ['Final Settlement']);

  const settledTaxInv = makeTaxInvoice({
    totalAmount: 397471,
    advanceAdjusted: 397471,
    netPayable: 0,
    status: 'Settled',
  });
  const settledEnquiry = makeEnquiry({
    finalBillValue: 397471,
    advancePaidAmount: 397471,
    balanceDueAmount: 0,
    invoices: [settledTaxInv],
    finalInvoiceGeneratedAt: '2026-11-26T10:00:00.000Z',
  });
  const settledCtx = getPaymentCollectionContext(settledEnquiry);
  assert.equal(settledCtx.canCollect, false);
  assert.equal(settledCtx.isPaidInFull, true);
  assert.equal(settledCtx.actionLabelWithBalance, 'Paid in Full');
});

test('voided Final Tax Invoices are excluded from active invoice lookup and retained in voided audit list', () => {
  const voidedInv = makeTaxInvoice({
    status: 'Void',
    voidReason: 'Wrong GSTIN on original billing',
    voidedBy: 'Unit Admin',
    voidedAt: '2026-11-27T12:00:00.000Z',
  });
  const bookingWithVoidedBill = makeEnquiry({
    invoices: [voidedInv],
    finalInvoiceGeneratedAt: '2026-11-26T10:00:00.000Z',
  });

  assert.equal(getLatestFinalTaxInvoice(bookingWithVoidedBill), undefined);
  assert.equal(hasFinalTaxInvoiceRaised(bookingWithVoidedBill), false);
  assert.equal(getVoidedFinalTaxInvoices(bookingWithVoidedBill).length, 1);
  assert.equal(getVoidedFinalTaxInvoices(bookingWithVoidedBill)[0].voidReason, 'Wrong GSTIN on original billing');
});

const baseRights = {
  canApproveRates: false,
  canOverrideNightAudit: false,
  canViewFinancials: true,
  canPublishFP: false,
  canVoidTaxInvoice: false,
  canReinstateBooking: false,
};

test('evaluateVoidTaxInvoiceEligibility enforces management-delegated RBAC, Night Audit lock, and mandatory reason', () => {
  const activeInv = makeTaxInvoice();
  const standardEditor: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Editor',
    rights: { ...baseRights, canVoidTaxInvoice: false },
  };
  const delegatedEditor: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Editor',
    rights: { ...baseRights, canVoidTaxInvoice: true, canOverrideNightAudit: false },
  };
  const delegatedWithAuditOverride: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Editor',
    rights: { ...baseRights, canVoidTaxInvoice: true, canOverrideNightAudit: true },
  };
  const unitAdmin: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Admin',
  };

  // Unauthorized Editor blocked
  assert.equal(evaluateVoidTaxInvoiceEligibility(activeInv, standardEditor, { reason: 'Wrong GSTIN' }).allowed, false);

  // Management-delegated Editor allowed with valid reason
  assert.equal(
    evaluateVoidTaxInvoiceEligibility(activeInv, delegatedEditor, { reason: 'Client requested corporate GSTIN revision' }).allowed,
    true
  );

  // Unit Admin allowed by default
  assert.equal(
    evaluateVoidTaxInvoiceEligibility(activeInv, unitAdmin, { reason: 'Duplicate billing error' }).allowed,
    true
  );

  // Short/empty reason blocked
  assert.equal(evaluateVoidTaxInvoiceEligibility(activeInv, delegatedEditor, { reason: 'err' }).allowed, false);

  // Night Audit lock blocks without override, allows with override
  assert.equal(
    evaluateVoidTaxInvoiceEligibility(activeInv, delegatedEditor, {
      isDateLockedByNightAudit: true,
      reason: 'Post-audit GST correction',
    }).allowed,
    false
  );
  assert.equal(
    evaluateVoidTaxInvoiceEligibility(activeInv, delegatedWithAuditOverride, {
      isDateLockedByNightAudit: true,
      reason: 'Post-audit GST correction',
    }).allowed,
    true
  );

  // Already voided invoice rejected
  assert.equal(
    evaluateVoidTaxInvoiceEligibility(makeTaxInvoice({ status: 'Void' }), unitAdmin, { reason: 'Retry void' }).allowed,
    false
  );
});

test('evaluateReinstateBookingEligibility enforces delegated RBAC, conflict check, mandatory reason, and smart status restore', () => {
  const cancelledVerified = makeEnquiry({
    status: 'Cancelled',
    finalStatus: 'Cancelled',
    advanceVerificationStatus: 'Verified',
  });
  const cancelledUnverified = makeEnquiry({
    status: 'Cancelled',
    finalStatus: 'Cancelled',
    advanceVerificationStatus: 'None',
  });

  const standardEditor: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Editor',
    rights: { ...baseRights, canReinstateBooking: false },
  };
  const delegatedEditor: Pick<UserAccount, 'role' | 'rights'> = {
    role: 'Editor',
    rights: { ...baseRights, canReinstateBooking: true },
  };

  const clearConflict: HallConflictCheckResult = {
    hasHardConflict: false,
    hasExclusiveLock: false,
    hasTentativeOverlap: false,
    shouldWaitlistTentative: false,
    tentativeHolds: [],
    hardConflicts: [],
    tentativeAdvisories: [],
    allConflicts: [],
  };
  const blockedConflict: HallConflictCheckResult = {
    hasHardConflict: true,
    hasExclusiveLock: true,
    hasTentativeOverlap: false,
    shouldWaitlistTentative: false,
    tentativeHolds: [],
    hardConflicts: [],
    tentativeAdvisories: [],
    allConflicts: [],
    primaryErrorMessage: 'Hall already booked by another Confirmed event.',
  };

  // Unauthorized blocked
  assert.equal(
    evaluateReinstateBookingEligibility(cancelledVerified, standardEditor, clearConflict, 'Guest resumed event').allowed,
    false
  );

  // Non-cancelled booking blocked
  assert.equal(
    evaluateReinstateBookingEligibility(makeEnquiry({ status: 'Confirmed', finalStatus: 'Confirmed' }), delegatedEditor, clearConflict, 'Guest resumed event').allowed,
    false
  );

  // Hard hall conflict blocked
  const conflictRes = evaluateReinstateBookingEligibility(
    cancelledVerified,
    delegatedEditor,
    blockedConflict,
    'Guest resumed event'
  );
  assert.equal(conflictRes.allowed, false);
  assert.ok(conflictRes.reason?.includes('Hall already booked'));

  // Short reason blocked
  assert.equal(
    evaluateReinstateBookingEligibility(cancelledVerified, delegatedEditor, clearConflict, 'ok').allowed,
    false
  );

  // Verified advance restores to Confirmed; unverified restores to Tentative
  const verifiedRes = evaluateReinstateBookingEligibility(
    cancelledVerified,
    delegatedEditor,
    clearConflict,
    'Client cancelled by mistake and reconfirmed'
  );
  assert.equal(verifiedRes.allowed, true);
  assert.equal(verifiedRes.targetStatus, 'Confirmed');

  const unverifiedRes = evaluateReinstateBookingEligibility(
    cancelledUnverified,
    delegatedEditor,
    clearConflict,
    'Client wants to re-open tentative quote'
  );
  assert.equal(unverifiedRes.allowed, true);
  assert.equal(unverifiedRes.targetStatus, 'Tentative');
});

test('applySettlementToTaxInvoice updates advanceAdjusted, netPayable, and status cleanly', () => {
  const inv = makeTaxInvoice({ totalAmount: 400000, advanceAdjusted: 150000, netPayable: 250000, status: 'Issued' });

  const partial = applySettlementToTaxInvoice(inv, 100000);
  assert.equal(partial.advanceAdjusted, 250000);
  assert.equal(partial.netPayable, 150000);
  assert.equal(partial.status, 'Issued');

  const full = applySettlementToTaxInvoice(partial, 150000);
  assert.equal(full.advanceAdjusted, 400000);
  assert.equal(full.netPayable, 0);
  assert.equal(full.status, 'Settled');
});

test('summarizeCashierShiftReceipts links Final Settlement modes (Cash, UPI, NEFT, Card, Cheque) to Cashier & Shift Desk', () => {
  const receipts: PaymentReceipt[] = [
    {
      id: 'r1',
      receiptNo: 'REC-IN00-2026-0001',
      enquiryId: 'enq-1',
      enquiryRefNo: '26110001',
      guestName: 'Aravind Shankara',
      paymentType: 'Advance',
      amount: 100000,
      settlementMode: 'Cash',
      date: '2026-11-26',
      timestamp: '26 Nov 2026, 10:00 am',
      receivedBy: 'John',
    },
    {
      id: 'r2',
      receiptNo: 'REC-IN00-2026-0002',
      enquiryId: 'enq-1',
      enquiryRefNo: '26110001',
      guestName: 'Aravind Shankara',
      paymentType: 'Final Settlement',
      amount: 120000,
      settlementMode: 'UPI',
      transactionRef: 'UPI-991122',
      date: '2026-11-26',
      timestamp: '26 Nov 2026, 06:00 pm',
      receivedBy: 'John',
    },
    {
      id: 'r3',
      receiptNo: 'REC-IN00-2026-0003',
      enquiryId: 'enq-2',
      enquiryRefNo: '26110002',
      guestName: 'Meenakshi',
      paymentType: 'Final Settlement',
      amount: 80000,
      settlementMode: 'NEFT / RTGS',
      transactionRef: 'UTR-HDFC-4455',
      date: '2026-11-26',
      timestamp: '26 Nov 2026, 07:15 pm',
      receivedBy: 'John',
    },
    {
      id: 'r-old',
      receiptNo: 'REC-IN00-2026-0000',
      enquiryId: 'enq-0',
      enquiryRefNo: '26110000',
      guestName: 'Old Booking',
      paymentType: 'Advance',
      amount: 50000,
      settlementMode: 'Cash',
      date: '2026-11-25',
      timestamp: '25 Nov 2026, 02:00 pm',
      receivedBy: 'John',
    },
  ];

  const summary = summarizeCashierShiftReceipts(
    receipts,
    [makeEnquiry({ balanceDueAmount: 0 }), makeEnquiry({ id: 'enq-3', balanceDueAmount: 45000 })],
    '2026-11-26'
  );

  assert.equal(summary.receiptCount, 3);
  assert.equal(summary.cashTotal, 100000);
  assert.equal(summary.upiCardTotal, 120000);
  assert.equal(summary.bankOtherTotal, 80000);
  assert.equal(summary.totalCollectedToday, 300000);
  assert.equal(summary.advanceTotal, 100000);
  assert.equal(summary.advanceCount, 1);
  assert.equal(summary.settlementTotal, 200000);
  assert.equal(summary.settlementCount, 2);
  assert.equal(summary.totalPendingBalance, 45000);
  assert.equal(summary.pendingCount, 1);
});

test('payment mode helpers classify modes and UTR requirements accurately', () => {
  assert.equal(classifyPaymentModeBucket('Cash'), 'cash');
  assert.equal(classifyPaymentModeBucket('UPI / QR'), 'upiCard');
  assert.equal(classifyPaymentModeBucket('Credit Card'), 'upiCard');
  assert.equal(classifyPaymentModeBucket('NEFT / RTGS'), 'bankOther');
  assert.equal(classifyPaymentModeBucket('Cheque'), 'bankOther');
  assert.equal(classifyPaymentModeBucket('Bill to Company (BTC)'), 'btc');

  assert.equal(modeRequiresTransactionRef('Cash'), false);
  assert.equal(modeRequiresTransactionRef('UPI'), true);
  assert.equal(modeRequiresTransactionRef('NEFT / RTGS'), true);

  const modes = buildAvailablePaymentModes([
    { id: '1', name: 'Cash', isActive: true, glCode: '1001' } as any,
    { id: '2', name: 'Bill to Company (BTC)', isActive: true, glCode: '1005' } as any,
    { id: '3', name: 'Disabled Mode', isActive: false, glCode: '1009' } as any,
  ]);
  assert.equal(modes.includes('Cash'), true);
  assert.equal(modes.includes('UPI'), true);
  assert.equal(modes.includes('Bill to Company (BTC)'), true);
  assert.equal(modes.includes('Disabled Mode'), false);
});
