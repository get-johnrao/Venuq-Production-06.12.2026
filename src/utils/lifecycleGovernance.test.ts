import test from 'node:test';
import assert from 'node:assert/strict';
import type { Enquiry, UserAccount } from '../types';
import {
  calculateSuggestedExpectedPax,
  canDownloadCommercialPdf,
  canEditAccountHandlerField,
  canEditPreFpBooking,
  evaluateFinalInvoiceEligibility,
  getCompletedReprintItems,
  getMinimumGuaranteeWarning,
  getPrimaryLifecycleAction,
  isAccountsManager,
  isAssignedBookingOwner,
  isStrictViewOnlyShiftPlanner,
  isSuperAdminUser,
  isTier1OrTier2Governance,
  isTier3BanquetManager,
  isTier3SalesManager,
  resolveBookingLifecycleStage,
} from './lifecycleGovernance';

const superAdmin: UserAccount = {
  id: 'u-t1',
  username: 'john',
  name: 'John (SuperAdmin)',
  role: 'SuperAdmin',
  department: 'CONSULTANT',
  assignedUnitCode: 'IN00',
};

const gmAdmin: UserAccount = {
  id: 'u-t2',
  username: 'gm_chennai',
  name: 'Rajesh GM',
  role: 'Admin',
  department: 'MANAGEMENT',
  designation: 'General Manager',
  assignedUnitCode: 'TN01',
};

const salesMgrOwner: UserAccount = {
  id: 'u-sales-1',
  username: 'priya_sales',
  name: 'Priya Nair',
  role: 'Editor',
  department: 'BANQUET_SALES',
  designation: 'Sales Manager',
  roleTemplateId: 'tpl-sales-mgr',
  roleTemplateName: 'Sales Manager (Unit Head)',
  assignedUnitCode: 'TN01',
};

const salesMgrOther: UserAccount = {
  id: 'u-sales-2',
  username: 'karthik_sales',
  name: 'Karthik Rajan',
  role: 'Editor',
  department: 'BANQUET_SALES',
  designation: 'Sales Manager',
  roleTemplateId: 'tpl-sales-mgr',
  assignedUnitCode: 'TN01',
};

const banquetMgr: UserAccount = {
  id: 'u-bm-1',
  username: 'arun_banquet',
  name: 'Arun Kumar',
  role: 'Editor',
  department: 'BANQUET_SALES',
  designation: 'Banquet Manager',
  roleTemplateId: 'tpl-banquet-mgr',
  roleTemplateName: 'Banquet Manager',
  assignedUnitCode: 'TN01',
};

const accountsMgr: UserAccount = {
  id: 'u-acc-1',
  username: 'meena_accounts',
  name: 'Meena Subramanian',
  role: 'Commenter',
  department: 'ACCOUNTS',
  designation: 'Accounts Manager',
  assignedUnitCode: 'TN01',
};

const kitchenChef: UserAccount = {
  id: 'u-kit-1',
  username: 'chef_ravi',
  name: 'Chef Ravi',
  role: 'Collaborator',
  department: 'KITCHEN_PRODUCTION',
  designation: 'Executive Chef',
  assignedUnitCode: 'TN01',
};

const frontOffice: UserAccount = {
  id: 'u-fo-1',
  username: 'fo_divya',
  name: 'Divya FO',
  role: 'Commenter',
  department: 'FRONT_OFFICE',
  designation: 'Front Office Executive',
  assignedUnitCode: 'TN01',
};

const baseEnquiry: Enquiry = {
  id: 'enq-100',
  refNo: '26110001',
  enquiryDate: '2026-11-19',
  guestName: 'Arjun Mehta',
  companyName: 'Mehta Textiles',
  businessSource: 'Sales Team',
  accountHandler: 'Priya Nair',
  accountHandlerId: 'u-sales-1',
  eventDate: '2026-12-10',
  eventType: 'Wedding Reception',
  boardToRead: 'Mehta Royal Reception',
  hallId: 'hall-1',
  hallName: 'Grand Ballroom',
  seatingArrangement: 'Cluster',
  gPax: 100,
  session: '17:00-23:00',
  menu: 'Veg',
  rateBillingType: 'F&B Fullstack',
  inclusions: [],
  status: 'Portfolio Created',
  finalStatus: 'Tentative',
  createdAt: '2026-11-19T00:00:00Z',
  updatedAt: '2026-11-19T00:00:00Z',
  createdBy: 'priya_sales',
  updatedBy: 'priya_sales',
};

test('Role classifiers strictly separate T1/T2 governance, T3 Sales vs Banquet Manager, Accounts, and View-Only Shift Planners', () => {
  assert.equal(isTier1OrTier2Governance(superAdmin), true);
  assert.equal(isTier1OrTier2Governance(gmAdmin), true);
  assert.equal(isTier3SalesManager(salesMgrOwner), true);
  assert.equal(isTier3BanquetManager(salesMgrOwner), false);
  assert.equal(isTier3BanquetManager(banquetMgr), true);
  assert.equal(isTier3SalesManager(banquetMgr), false);
  assert.equal(isAccountsManager(accountsMgr), true);
  assert.equal(isStrictViewOnlyShiftPlanner(kitchenChef), true);
  assert.equal(isStrictViewOnlyShiftPlanner(frontOffice), true);
  assert.equal(isStrictViewOnlyShiftPlanner(accountsMgr), false);
  assert.equal(canDownloadCommercialPdf(kitchenChef), false);
  assert.equal(canDownloadCommercialPdf(frontOffice), false);
  assert.equal(canDownloadCommercialPdf(salesMgrOwner), true);
  assert.equal(canDownloadCommercialPdf(banquetMgr), true);
  assert.equal(canDownloadCommercialPdf(accountsMgr), true);
  assert.equal(canDownloadCommercialPdf(gmAdmin), true);
});

test('Dynamic +10% Suggested Expected Pax and non-blocking MG warning behave accurately', () => {
  assert.equal(calculateSuggestedExpectedPax(100), 110);
  assert.equal(calculateSuggestedExpectedPax(45), 50);
  assert.equal(calculateSuggestedExpectedPax(0), 0);

  assert.equal(
    getMinimumGuaranteeWarning(45, 100),
    "Note: Entered Pax is below the hall's Minimum Guarantee of 100 Pax"
  );
  assert.equal(getMinimumGuaranteeWarning(100, 100), null);
  assert.equal(getMinimumGuaranteeWarning(150, 100), null);
  assert.equal(getMinimumGuaranteeWarning(0, 100), null);
});

test('Stage 0 -> Stage 5 sequential progression enforces strict specialist role gates with exclusive SuperAdmin universal override', () => {
  assert.equal(isSuperAdminUser(superAdmin), true);
  assert.equal(isSuperAdminUser(gmAdmin), false);

  // Stage 0: Unsaved draft -> Save Enquiry (T3 Sales & Banquet Manager, plus SuperAdmin override; Tier 2 Admin blocked)
  assert.equal(getPrimaryLifecycleAction(null, salesMgrOwner).label, 'Save Enquiry');
  assert.equal(getPrimaryLifecycleAction(null, salesMgrOwner).enabled, true);
  assert.equal(getPrimaryLifecycleAction(null, salesMgrOwner).isSuperAdminOverride, false);
  assert.equal(getPrimaryLifecycleAction(null, banquetMgr).enabled, true);
  assert.equal(getPrimaryLifecycleAction(null, superAdmin).enabled, true);
  assert.equal(getPrimaryLifecycleAction(null, superAdmin).isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(null, gmAdmin).enabled, false);
  assert.equal(getPrimaryLifecycleAction(null, accountsMgr).enabled, false);
  assert.equal(getPrimaryLifecycleAction(null, kitchenChef).enabled, false);

  // Stage 1: Saved Tentative -> Send Proforma (T3 + SuperAdmin override; Tier 2 Admin blocked)
  assert.equal(resolveBookingLifecycleStage(baseEnquiry), 'STAGE_1_PROFORMA');
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, salesMgrOwner).label, 'Send Proforma');
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, salesMgrOwner).enabled, true);
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, banquetMgr).enabled, true);
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, superAdmin).enabled, true);
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, superAdmin).isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(baseEnquiry, gmAdmin).enabled, false);

  // Stage 2a: Proforma Sent -> Collect Advance (T3 + SuperAdmin override; Tier 2 Admin & Accounts blocked)
  const afterProforma: Enquiry = {
    ...baseEnquiry,
    proformaSentAt: '2026-11-19T10:00:00Z',
    proformaSentBy: 'Priya Nair',
    status: 'Quote Shared',
  };
  assert.equal(resolveBookingLifecycleStage(afterProforma), 'STAGE_2A_COLLECT_ADVANCE');
  assert.equal(getPrimaryLifecycleAction(afterProforma, salesMgrOwner).label, 'Collect Advance');
  assert.equal(getPrimaryLifecycleAction(afterProforma, salesMgrOwner).enabled, true);
  assert.equal(getPrimaryLifecycleAction(afterProforma, banquetMgr).enabled, true);
  assert.equal(getPrimaryLifecycleAction(afterProforma, superAdmin).enabled, true);
  assert.equal(getPrimaryLifecycleAction(afterProforma, superAdmin).isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(afterProforma, gmAdmin).enabled, false);
  assert.equal(getPrimaryLifecycleAction(afterProforma, accountsMgr).enabled, false);

  // Stage 2b: Advance Posted (Pending Accounts Verification) -> Verify Advance Receipt (ACCOUNTS_MGR + SuperAdmin override)
  const pendingVerify: Enquiry = {
    ...afterProforma,
    advancePaidAmount: 50000,
    advanceVerificationStatus: 'Pending Accounts Verification',
    finalStatus: 'Tentative',
  };
  assert.equal(resolveBookingLifecycleStage(pendingVerify), 'STAGE_2B_VERIFY_ADVANCE');
  const salesVerifyBtn = getPrimaryLifecycleAction(pendingVerify, salesMgrOwner);
  assert.equal(salesVerifyBtn.label, 'BRS Pending');
  assert.equal(salesVerifyBtn.enabled, false);
  assert.equal(salesVerifyBtn.disabledTooltip, 'Awaiting Accounts Manager receipt verification');

  const accountsVerifyBtn = getPrimaryLifecycleAction(pendingVerify, accountsMgr);
  assert.equal(accountsVerifyBtn.label, 'Verify Adv. Payment');
  assert.equal(accountsVerifyBtn.enabled, true);
  assert.equal(accountsVerifyBtn.isSuperAdminOverride, false);

  const superAdminVerifyBtn = getPrimaryLifecycleAction(pendingVerify, superAdmin);
  assert.equal(superAdminVerifyBtn.label, 'Verify Adv. Payment');
  assert.equal(superAdminVerifyBtn.enabled, true);
  assert.equal(superAdminVerifyBtn.isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(pendingVerify, gmAdmin).enabled, false);
  assert.equal(getPrimaryLifecycleAction(pendingVerify, gmAdmin).label, 'BRS Pending');

  // Stage 3: Confirmed (Advance Verified) -> Publish FP (Assigned Booking Owner + SuperAdmin override)
  const confirmedBooking: Enquiry = {
    ...pendingVerify,
    advanceVerificationStatus: 'Verified',
    advanceVerifiedAt: '2026-11-19T11:00:00Z',
    advanceVerifiedBy: 'Meena Subramanian',
    status: 'Confirmed',
    finalStatus: 'Confirmed',
  };
  assert.equal(resolveBookingLifecycleStage(confirmedBooking), 'STAGE_3_PUBLISH_FP');
  assert.equal(isAssignedBookingOwner(salesMgrOwner, confirmedBooking), true);
  assert.equal(isAssignedBookingOwner(salesMgrOther, confirmedBooking), false);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, salesMgrOwner).label, 'Publish FP');
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, salesMgrOwner).enabled, true);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, salesMgrOwner).isSuperAdminOverride, false);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, superAdmin).enabled, true);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, superAdmin).isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, salesMgrOther).enabled, false);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, banquetMgr).enabled, false);
  assert.equal(getPrimaryLifecycleAction(confirmedBooking, gmAdmin).enabled, false);

  // Stage 4: Published FP -> Generate Final Invoice (Published FP + Function Started gate, with Tier 1 SuperAdmin override)
  const publishedBooking: Enquiry = {
    ...confirmedBooking,
    isFpPublished: true,
    fpReleased: true,
    finalStatus: 'Published',
  };
  assert.equal(resolveBookingLifecycleStage(publishedBooking), 'STAGE_4_FINAL_INVOICE');

  // Before function start (2026-12-10 17:00): Banquet Manager blocked, Tier 1 SuperAdmin allowed with override
  const beforeStart = new Date(2026, 11, 10, 16, 59, 0);
  const bmBeforeStart = getPrimaryLifecycleAction(publishedBooking, banquetMgr, beforeStart);
  assert.equal(bmBeforeStart.label, 'Generate Final Invoice');
  assert.equal(bmBeforeStart.enabled, false);
  assert.ok(bmBeforeStart.disabledTooltip?.includes('after the function starts'));

  const saBeforeStart = getPrimaryLifecycleAction(publishedBooking, superAdmin, beforeStart);
  assert.equal(saBeforeStart.enabled, true);
  assert.equal(saBeforeStart.isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, salesMgrOwner, beforeStart).enabled, false);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, accountsMgr, beforeStart).enabled, false);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, gmAdmin, beforeStart).enabled, false);

  // At/after function start (2026-12-10 17:00): Banquet Manager unlocked cleanly
  const afterStart = new Date(2026, 11, 10, 17, 0, 0);
  const bmAfterStart = getPrimaryLifecycleAction(publishedBooking, banquetMgr, afterStart);
  assert.equal(bmAfterStart.label, 'Generate Final Invoice');
  assert.equal(bmAfterStart.enabled, true);
  assert.equal(bmAfterStart.isSuperAdminOverride, false);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, superAdmin, afterStart).enabled, true);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, superAdmin, afterStart).isSuperAdminOverride, true);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, salesMgrOwner, afterStart).enabled, false);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, accountsMgr, afterStart).enabled, false);
  assert.equal(getPrimaryLifecycleAction(publishedBooking, gmAdmin, afterStart).enabled, false);

  // Account Handler field editable by Sales Manager & Admin before Publish FP, hard-locked after
  assert.equal(canEditAccountHandlerField(salesMgrOwner, false), true);
  assert.equal(canEditAccountHandlerField(gmAdmin, false), true);
  assert.equal(canEditAccountHandlerField(salesMgrOwner, true), false);
  assert.equal(canEditAccountHandlerField(gmAdmin, true), false);

  // Stage 5: Event Closed -> Disabled for all roles (including SuperAdmin)
  const closedBooking: Enquiry = {
    ...publishedBooking,
    finalInvoiceGeneratedAt: '2026-12-10T23:30:00Z',
    status: 'Function Completed',
    finalStatus: 'Closed',
    turnaroundBlockActive: false,
    turnaroundBlockMinutes: 0,
  };
  assert.equal(resolveBookingLifecycleStage(closedBooking), 'STAGE_5_CLOSED');
  assert.equal(getPrimaryLifecycleAction(closedBooking, banquetMgr).label, 'Event Closed');
  assert.equal(getPrimaryLifecycleAction(closedBooking, banquetMgr).enabled, false);
  assert.equal(getPrimaryLifecycleAction(closedBooking, superAdmin).enabled, false);
});

test('Right 25% Completed History & Reprint dropdown filters strictly by stage and View-Only Shift Planning rules', () => {
  // Unsaved draft -> disabled with exact tooltip
  const draftMenu = getCompletedReprintItems(null, salesMgrOwner);
  assert.equal(draftMenu.disabled, true);
  assert.equal(draftMenu.disabledTooltip, 'No completed actions to reprint yet');
  assert.equal(draftMenu.items.length, 0);

  // Stage 1 -> only Enquiry Summary
  const stage1Menu = getCompletedReprintItems(baseEnquiry, salesMgrOwner);
  assert.equal(stage1Menu.disabled, false);
  assert.deepEqual(
    stage1Menu.items.map((i) => i.label),
    ['Reprint Enquiry Summary']
  );

  // Stage 5 Closed -> all 5 completed items for commercial role
  const closedBooking: Enquiry = {
    ...baseEnquiry,
    proformaSentAt: '2026-11-19T10:00:00Z',
    advancePaidAmount: 50000,
    advanceVerificationStatus: 'Verified',
    isFpPublished: true,
    finalInvoiceGeneratedAt: '2026-12-10T23:30:00Z',
    finalStatus: 'Closed',
  };
  const stage5Commercial = getCompletedReprintItems(closedBooking, banquetMgr);
  assert.deepEqual(
    stage5Commercial.items.map((i) => i.label),
    [
      'Reprint Enquiry Summary',
      'Reprint Proforma Invoice',
      'Reprint Advance Payment Receipt',
      'Reprint Published Function Prospectus',
      'Reprint Final GST Tax Invoice',
    ]
  );

  // Strict View-Only Shift Planner (Kitchen Chef / Front Office) sees ONLY Reprint Published Function Prospectus
  const stage5ShiftPlanner = getCompletedReprintItems(closedBooking, kitchenChef);
  assert.equal(stage5ShiftPlanner.disabled, false);
  assert.deepEqual(
    stage5ShiftPlanner.items.map((i) => i.label),
    ['Reprint Published Function Prospectus']
  );

  // Before Publish FP, Shift Planner has zero reprint actions available
  const prePublishShiftPlanner = getCompletedReprintItems(baseEnquiry, frontOffice);
  assert.equal(prePublishShiftPlanner.disabled, true);
  assert.equal(prePublishShiftPlanner.items.length, 0);
});

test('canEditPreFpBooking authorizes Tier 1 SuperAdmin, Tier 2 Admin, and Tier 3 Sales/Banquet on pre-FP existing bookings only', () => {
  // Draft (unsaved) booking -> returns false (fields are already open for initial intake)
  assert.equal(canEditPreFpBooking(superAdmin, null, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(salesMgrOwner, null, { canEditUnit: true }), false);

  // Existing pre-FP Tentative booking -> SuperAdmin, Admin, Sales Mgr, Banquet Mgr all authorized
  assert.equal(canEditPreFpBooking(superAdmin, baseEnquiry, { canEditUnit: true }), true);
  assert.equal(canEditPreFpBooking(gmAdmin, baseEnquiry, { canEditUnit: true }), true);
  assert.equal(canEditPreFpBooking(salesMgrOwner, baseEnquiry, { canEditUnit: true }), true);
  assert.equal(canEditPreFpBooking(banquetMgr, baseEnquiry, { canEditUnit: true }), true);

  // Accounts Manager & Strict View-Only Shift Planners cannot edit pre-FP bookings
  assert.equal(canEditPreFpBooking(accountsMgr, baseEnquiry, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(kitchenChef, baseEnquiry, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(frontOffice, baseEnquiry, { canEditUnit: true }), false);

  // Unit scope (ALL read-only) / Frozen (Night Audit locked for everyone) / Past event guards
  assert.equal(canEditPreFpBooking(superAdmin, baseEnquiry, { canEditUnit: false }), false);
  assert.equal(canEditPreFpBooking(salesMgrOwner, baseEnquiry, { canEditUnit: false }), false);
  assert.equal(canEditPreFpBooking(superAdmin, baseEnquiry, { canEditUnit: true, isFrozen: true }), false);
  assert.equal(canEditPreFpBooking(gmAdmin, baseEnquiry, { canEditUnit: true, isPastEvent: true }), false);

  // Published FP & Closed bookings -> returns false (hard-locked; governed by emergency override)
  const publishedFp: Enquiry = { ...baseEnquiry, isFpPublished: true, finalStatus: 'Published' };
  const closedEnq: Enquiry = { ...publishedFp, finalInvoiceGeneratedAt: '2026-12-10T23:30:00Z', finalStatus: 'Closed' };
  assert.equal(canEditPreFpBooking(superAdmin, publishedFp, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(gmAdmin, publishedFp, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(salesMgrOwner, publishedFp, { canEditUnit: true }), false);
  assert.equal(canEditPreFpBooking(superAdmin, closedEnq, { canEditUnit: true }), false);
});

test('evaluateFinalInvoiceEligibility enforces Published FP + Function Started across 24h, AM/PM, and named slots with Tier 1 SuperAdmin override', () => {
  // 1. Unpublished FP -> blocked for EVERYONE (including Tier 1 SuperAdmin), even after event start time
  const afterEventTime = new Date(2026, 11, 10, 19, 0, 0);
  const unpubBm = evaluateFinalInvoiceEligibility(baseEnquiry, banquetMgr, afterEventTime);
  assert.equal(unpubBm.eligible, false);
  assert.equal(unpubBm.isFpPublished, false);
  assert.equal(unpubBm.requiresEarlyOverride, false);

  const unpubSa = evaluateFinalInvoiceEligibility(baseEnquiry, superAdmin, afterEventTime);
  assert.equal(unpubSa.eligible, false);
  assert.equal(unpubSa.isFpPublished, false);
  assert.equal(unpubSa.requiresEarlyOverride, false);

  // 2. Published FP + 24h slot (17:00-23:00): blocked before 17:00 for Banquet Manager, override allowed for SuperAdmin
  const published24h: Enquiry = {
    ...baseEnquiry,
    isFpPublished: true,
    fpReleased: true,
    finalStatus: 'Published',
    session: '17:00-23:00',
  };
  const at1659 = new Date(2026, 11, 10, 16, 59, 0);
  const bmBefore = evaluateFinalInvoiceEligibility(published24h, banquetMgr, at1659);
  assert.equal(bmBefore.eligible, false);
  assert.equal(bmBefore.hasFunctionStarted, false);
  assert.equal(bmBefore.requiresEarlyOverride, false);
  assert.ok(bmBefore.eventStartDisplay.includes('17:00'));

  const saBefore = evaluateFinalInvoiceEligibility(published24h, superAdmin, at1659);
  assert.equal(saBefore.eligible, true);
  assert.equal(saBefore.hasFunctionStarted, false);
  assert.equal(saBefore.requiresEarlyOverride, true);

  // At 17:00: unlocked cleanly for Banquet Manager with zero override needed
  const at1700 = new Date(2026, 11, 10, 17, 0, 0);
  const bmAtStart = evaluateFinalInvoiceEligibility(published24h, banquetMgr, at1700);
  assert.equal(bmAtStart.eligible, true);
  assert.equal(bmAtStart.hasFunctionStarted, true);
  assert.equal(bmAtStart.requiresEarlyOverride, false);

  // 3. 12-hour AM/PM slot ("06:30 PM - 10:30 PM")
  const published12h: Enquiry = {
    ...published24h,
    session: '06:30 PM - 10:30 PM',
  };
  assert.equal(
    evaluateFinalInvoiceEligibility(published12h, banquetMgr, new Date(2026, 11, 10, 18, 29, 0)).eligible,
    false
  );
  assert.equal(
    evaluateFinalInvoiceEligibility(published12h, banquetMgr, new Date(2026, 11, 10, 18, 30, 0)).eligible,
    true
  );

  // 4. Named slot ("Lunch" -> starts 13:00 in slaEngine)
  const publishedLunch: Enquiry = {
    ...published24h,
    session: 'Lunch',
  };
  assert.equal(
    evaluateFinalInvoiceEligibility(publishedLunch, banquetMgr, new Date(2026, 11, 10, 12, 59, 0)).eligible,
    false
  );
  assert.equal(
    evaluateFinalInvoiceEligibility(publishedLunch, banquetMgr, new Date(2026, 11, 10, 13, 0, 0)).eligible,
    true
  );
});

test('voiding the Final GST Tax Invoice unlocks stage back to STAGE_4_FINAL_INVOICE and hides active final invoice reprint', () => {
  const bookingWithVoidedInvoice: Enquiry = {
    ...baseEnquiry,
    proformaSentAt: '2026-11-19T10:00:00Z',
    advancePaidAmount: 50000,
    advanceVerificationStatus: 'Verified',
    isFpPublished: true,
    fpReleased: true,
    status: 'Confirmed',
    finalStatus: 'Published',
    finalInvoiceGeneratedAt: undefined,
    invoices: [
      {
        id: 'inv-void-1',
        unitCode: 'TN01',
        invoiceNo: 'INV-TN01-2026-0001',
        invoiceType: 'Tax Invoice',
        enquiryId: baseEnquiry.id,
        enquiryRefNo: baseEnquiry.refNo,
        guestName: baseEnquiry.guestName,
        billingAddress: 'Chennai',
        invoiceDate: '2026-12-10',
        dueDate: '2026-12-10',
        lineItems: [],
        subtotal: 100000,
        cgstRate: 9,
        cgstAmount: 9000,
        sgstRate: 9,
        sgstAmount: 9000,
        totalAmount: 118000,
        advanceAdjusted: 50000,
        netPayable: 68000,
        status: 'Void',
        voidReason: 'Billing correction required',
        voidedBy: 'Rajesh GM',
        voidedAt: '2026-12-10T20:00:00Z',
        generatedBy: 'Arun Kumar',
      },
    ],
  };

  assert.equal(resolveBookingLifecycleStage(bookingWithVoidedInvoice), 'STAGE_4_FINAL_INVOICE');
  const reprints = getCompletedReprintItems(bookingWithVoidedInvoice, banquetMgr);
  assert.equal(
    reprints.items.some((item) => item.id === 'FINAL_TAX_INVOICE'),
    false
  );
});
