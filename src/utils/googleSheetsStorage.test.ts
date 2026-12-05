import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SHEET_TABS,
  UnitSheetPayload,
  buildMonthlyRolloverCarryForward,
  computeSyncBackoffDelayMs,
  deserializeUnitFromSheetRows,
  evaluateMonthlyRolloverNeed,
  evaluatePropertyTrialStatus,
  extractSpreadsheetId,
  formatDateDDMMYYYY,
  getMonthlySheetTitle,
  getNextYearMonth,
  getYearlySheetTitle,
  serializeUnitTabValues,
  shouldApplyRemoteSnapshot,
} from './googleSheetsStorage';
import { buildHardenedAppsScriptTemplate } from './appsScriptBridgeTemplate';
import {
  DEFAULT_BEO_PRESETS,
  DEFAULT_BILLING_TARIFF_RULES,
  DEFAULT_DROPDOWN_CLASSIFICATIONS,
  DEFAULT_ERP_MASTERS,
  DEFAULT_MENU_COURSES_MASTER,
  DEFAULT_QUOTATION_SETTINGS,
  DEFAULT_SESSION_SLOTS_CONFIG,
  DEFAULT_STARTUP_IMAGE,
  INITIAL_CASHIER_INVOICE_SERIES,
  INITIAL_CORPORATE_CLIENTS,
  INITIAL_EVENT_TYPES_MASTER,
  INITIAL_HOTEL_UNITS,
  INITIAL_INCLUSIONS_MASTER,
  INITIAL_KEY_ACCOUNT_MANAGERS,
  INITIAL_LEAD_SOURCES_MASTER,
  INITIAL_MENU_PACKAGES,
  INITIAL_ROLE_TEMPLATES,
  INITIAL_SETTLEMENT_MODES,
  INITIAL_VENUES,
  getPersonalizedProformaSettings,
} from '../data/initialData';
import { Enquiry, PropertySheetConfig, SheetTabName } from '../types';

const makeEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry => ({
  id: 'enq-1',
  unitCode: 'TN01',
  refNo: 'BQ-2026-001',
  enquiryDate: '2026-11-10',
  createdAt: '2026-11-10T10:00:00.000Z',
  updatedAt: '2026-11-10T10:00:00.000Z',
  createdBy: 'Salesmgr1',
  updatedBy: 'Salesmgr1',
  guestName: 'Arjun Mehta',
  companyName: 'Mehta Holdings',
  guestMobileMain: '9840100001',
  accountHandler: 'Sales Manager',
  boardToRead: 'Mehta Wedding',
  seatingArrangement: 'Cluster',
  businessSource: 'Walkin',
  eventType: 'Wedding',
  eventDate: '2026-12-15',
  hallId: INITIAL_VENUES[0].id,
  hallName: INITIAL_VENUES[0].name,
  session: '09:00-18:00',
  gPax: 250,
  rateBillingType: 'F&B Fullstack',
  menu: 'Veg',
  menuCategory: 'Veg',
  inclusions: [],
  finalBillValue: 375000,
  advanceAmount: 100000,
  balanceAmount: 275000,
  status: 'Confirmed',
  finalStatus: 'Confirmed',
  ...overrides,
});

const makePayload = (enquiries: Enquiry[]): UnitSheetPayload => {
  const unit = INITIAL_HOTEL_UNITS[1];
  const cfg: PropertySheetConfig = {
    unitCode: unit.code,
    activeYearMonth: '2026-11',
    activeSpreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890',
    activeSpreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890/edit',
    activeSpreadsheetTitle: 'VenuQ - TN01 Grand Horizon - 2026-11',
    autoRolloverOnFirst: true,
    assignedBy: 'John',
    assignedAt: '2026-11-01T00:00:00.000Z',
    monthlyArchive: [
      {
        yearMonth: '2026-11',
        spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890',
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890/edit',
        title: 'VenuQ - TN01 Grand Horizon - 2026-11',
        createdAt: '2026-11-01T00:00:00.000Z',
        createdBy: 'John',
        status: 'Active',
      },
    ],
  };

  return {
    unit,
    sheetConfig: cfg,
    venues: INITIAL_VENUES,
    enquiries,
    paymentReceipts: [
      {
        id: 'rcpt-1',
        unitCode: unit.code,
        receiptNo: 'RCPT-001',
        enquiryId: 'enq-future',
        enquiryRefNo: 'BQ-2026-002',
        guestName: 'Future Client',
        paymentType: 'Advance',
        amount: 50000,
        settlementMode: 'UPI',
        timestamp: '2026-11-12T10:00:00.000Z',
        receivedBy: 'Accounts',
      },
      {
        id: 'rcpt-old',
        unitCode: unit.code,
        receiptNo: 'RCPT-002',
        enquiryId: 'enq-past-closed',
        enquiryRefNo: 'BQ-2026-003',
        guestName: 'Closed Client',
        paymentType: 'Final Settlement',
        amount: 200000,
        settlementMode: 'NEFT',
        timestamp: '2026-11-05T10:00:00.000Z',
        receivedBy: 'Accounts',
      },
    ],
    taxInvoices: [],
    cashierTallies: [],
    nightAuditRecords: [],
    auditLogs: [],
    chatMessages: [],
    menuPackages: INITIAL_MENU_PACKAGES,
    menuCoursesMaster: DEFAULT_MENU_COURSES_MASTER,
    inclusionsMaster: INITIAL_INCLUSIONS_MASTER,
    eventTypesMaster: INITIAL_EVENT_TYPES_MASTER,
    corporateClients: INITIAL_CORPORATE_CLIENTS,
    leadSourcesMaster: INITIAL_LEAD_SOURCES_MASTER,
    accountHandlers: INITIAL_KEY_ACCOUNT_MANAGERS,
    settlementModesMaster: INITIAL_SETTLEMENT_MODES,
    cashierInvoiceSeriesMaster: INITIAL_CASHIER_INVOICE_SERIES,
    quotationSettings: DEFAULT_QUOTATION_SETTINGS,
    proformaSettings: getPersonalizedProformaSettings(unit),
    startupImage: DEFAULT_STARTUP_IMAGE,
    sessionSlotsConfig: DEFAULT_SESSION_SLOTS_CONFIG,
    dropdownClassifications: DEFAULT_DROPDOWN_CLASSIFICATIONS,
    billingTariffRules: DEFAULT_BILLING_TARIFF_RULES,
    beoPresets: DEFAULT_BEO_PRESETS,
    muhurthamDates: [],
    erpMasters: DEFAULT_ERP_MASTERS,
    unitUsers: [
      {
        id: 'u-1',
        username: 'Salesmgr1',
        password: 'SHOULD_NEVER_BE_SERIALIZED',
        passwordHash: 'sha256:abcdef',
        role: 'Editor',
        name: 'Sales Manager',
        assignedUnitCode: unit.code,
      },
    ],
    roleTemplates: INITIAL_ROLE_TEMPLATES,
  };
};

test('extractSpreadsheetId parses standard URLs, query links, and raw IDs', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_09/edit#gid=0'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz_09'
  );
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/u/0/d/1XyZ-1234567890_abcDE/view'),
    '1XyZ-1234567890_abcDE'
  );
  assert.equal(
    extractSpreadsheetId('1AbCdEfGhIjKlMnOpQrStUvWxYz_09'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz_09'
  );
  assert.equal(extractSpreadsheetId('not a valid link!!'), null);
});

test('getNextYearMonth and getMonthlySheetTitle format cleanly across year boundary', () => {
  assert.equal(getNextYearMonth('2026-11'), '2026-12');
  assert.equal(getNextYearMonth('2026-12'), '2027-01');
  assert.equal(
    getMonthlySheetTitle('tn01', 'Grand Horizon Hotel', '2027-01'),
    'VenuQ - TN01 Grand Horizon Hotel - 2027-01'
  );
});

test('evaluateMonthlyRolloverNeed detects ROLLOVER_DUE on 1st of new month and PRE_ROLLOVER_WINDOW in last 3 days', () => {
  const cfg: PropertySheetConfig = {
    unitCode: 'TN01',
    activeYearMonth: '2026-11',
    activeSpreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz_09',
    activeSpreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_09/edit',
    activeSpreadsheetTitle: 'VenuQ - TN01 - 2026-11',
    autoRolloverOnFirst: true,
    assignedBy: 'John',
    assignedAt: '2026-11-01T00:00:00.000Z',
    monthlyArchive: [],
  };

  // Mid-month: current
  const mid = evaluateMonthlyRolloverNeed(cfg, new Date(2026, 10, 15, 10, 0)); // Nov 15
  assert.equal(mid.status, 'CURRENT');
  assert.equal(mid.targetYearMonth, '2026-12');

  // Nov 29 (2 days until Dec 1): pre-rollover window
  const pre = evaluateMonthlyRolloverNeed(cfg, new Date(2026, 10, 29, 10, 0));
  assert.equal(pre.status, 'PRE_ROLLOVER_WINDOW');
  assert.equal(pre.targetYearMonth, '2026-12');

  // Dec 1: rollover due!
  const due = evaluateMonthlyRolloverNeed(cfg, new Date(2026, 11, 1, 0, 5));
  assert.equal(due.status, 'ROLLOVER_DUE');
  assert.equal(due.targetYearMonth, '2026-12');
  assert.equal(due.daysUntilFirst, 0);
});

test('buildMonthlyRolloverCarryForward carries future, open, and unpaid bookings while archiving settled past bookings', () => {
  const futureEnq = makeEnquiry({
    id: 'enq-future',
    refNo: 'BQ-2026-002',
    eventDate: '2026-12-20',
    status: 'Confirmed',
    balanceAmount: 100000,
  });
  const pastUnpaidEnq = makeEnquiry({
    id: 'enq-past-unpaid',
    refNo: 'BQ-2026-004',
    eventDate: '2026-11-18',
    status: 'Function Completed',
    finalStatus: 'Completed',
    balanceAmount: 25000,
  });
  const pastClosedEnq = makeEnquiry({
    id: 'enq-past-closed',
    refNo: 'BQ-2026-003',
    eventDate: '2026-11-05',
    status: 'Function Completed',
    finalStatus: 'Completed',
    balanceAmount: 0,
  });

  const payload = makePayload([futureEnq, pastUnpaidEnq, pastClosedEnq]);
  const res = buildMonthlyRolloverCarryForward(payload, '2026-12', 'John');

  assert.equal(res.carriedEnquiriesCount, 2);
  assert.equal(res.archivedEnquiriesCount, 1);
  assert.deepEqual(
    res.nextPayload.enquiries.map((e) => e.id),
    ['enq-future', 'enq-past-unpaid']
  );
  // Only receipt linked to carried enquiry moves forward
  assert.deepEqual(
    res.nextPayload.paymentReceipts.map((r) => r.id),
    ['rcpt-1']
  );
  // All venues & masters stay 100% intact
  assert.equal(res.nextPayload.venues.length, payload.venues.length);
  assert.equal(res.nextPayload.auditLogs.length, 1);
});

test('13-tab serializer & deserializer round-trips losslessly and strips plaintext passwords', () => {
  const payload = makePayload([makeEnquiry()]);
  const rowsByTab: Partial<Record<SheetTabName, string[][]>> = {};
  for (const tab of ALL_SHEET_TABS) {
    rowsByTab[tab] = serializeUnitTabValues(tab, payload);
  }

  // Ensure plaintext password is NEVER serialized in UnitStaff
  const staffSerialized = JSON.stringify(rowsByTab.UnitStaff);
  assert.equal(staffSerialized.includes('SHOULD_NEVER_BE_SERIALIZED'), false);

  const hydrated = deserializeUnitFromSheetRows(
    rowsByTab,
    payload.sheetConfig.activeSpreadsheetTitle,
    ALL_SHEET_TABS
  );

  assert.equal(hydrated.enquiries?.length, 1);
  assert.equal(hydrated.enquiries?.[0].refNo, 'BQ-2026-001');
  assert.equal(hydrated.venues?.length, INITIAL_VENUES.length);
  assert.equal(hydrated.menuPackages?.length, INITIAL_MENU_PACKAGES.length);
  assert.equal(hydrated.sheetConfig?.activeYearMonth, '2026-11');
  assert.equal(hydrated.unitUsers?.[0].username, 'Salesmgr1');
  assert.equal(hydrated.unitUsers?.[0].password, undefined);
});

test('formatDateDDMMYYYY and getYearlySheetTitle format <Property Name> DD.MM.YYYY cleanly', () => {
  assert.equal(formatDateDDMMYYYY('2026-11-22'), '22.11.2026');
  assert.equal(formatDateDDMMYYYY(new Date(2027, 0, 5)), '05.01.2027');
  assert.equal(
    getYearlySheetTitle('VenuQ Corporate HQ', '2026-11-22'),
    'VenuQ Corporate HQ 22.11.2026'
  );
  assert.equal(
    getYearlySheetTitle('  Grand   Horizon Hotel  ', '2026-04-01'),
    'Grand Horizon Hotel 01.04.2026'
  );
});

test('evaluatePropertyTrialStatus tracks 30-day Google Sheet trial and 1-year sheet expiration accurately', () => {
  const cfg: Partial<PropertySheetConfig> = {
    unitCode: 'TN01',
    storageMode: 'GOOGLE_SHEET_TRIAL',
    trialStartDate: '2026-11-01',
    sheetYearStartDate: '2026-11-01',
  };

  // Day 15 of 30: reminder not due yet
  const day15 = evaluatePropertyTrialStatus('Grand Horizon Hotel', cfg, new Date(2026, 10, 16, 10, 0));
  assert.equal(day15.daysElapsed, 15);
  assert.equal(day15.daysRemaining, 15);
  assert.equal(day15.isTrialComplete, false);
  assert.equal(day15.firebaseReminderDue, false);
  assert.equal(day15.yearlySheetName, 'Grand Horizon Hotel 01.11.2026');
  assert.equal(day15.sheetExpiresOn, '2027-11-01');
  assert.equal(day15.isYearExpired, false);

  // Day 30+: manual Firebase reminder becomes due
  const day31 = evaluatePropertyTrialStatus('Grand Horizon Hotel', cfg, new Date(2026, 11, 2, 10, 0));
  assert.equal(day31.daysElapsed, 31);
  assert.equal(day31.daysRemaining, 0);
  assert.equal(day31.isTrialComplete, true);
  assert.equal(day31.firebaseReminderDue, true);

  // Once marked FIREBASE_PRIMARY, reminder stops firing
  const migrated = evaluatePropertyTrialStatus(
    'Grand Horizon Hotel',
    { ...cfg, storageMode: 'FIREBASE_PRIMARY' },
    new Date(2026, 11, 2, 10, 0)
  );
  assert.equal(migrated.firebaseReminderDue, false);

  // 1-year expiry check
  const expired = evaluatePropertyTrialStatus('Grand Horizon Hotel', cfg, new Date(2027, 10, 1, 0, 5));
  assert.equal(expired.isYearExpired, true);
});

test('shouldApplyRemoteSnapshot guards against clobbering dirty local tabs or newer local edits', () => {
  assert.equal(
    shouldApplyRemoteSnapshot('2026-11-22T10:00:00.000Z', '2026-11-22T10:05:00.000Z', true),
    false
  );
  assert.equal(
    shouldApplyRemoteSnapshot('2026-11-22T10:05:00.000Z', '2026-11-22T10:00:00.000Z', false),
    false
  );
  assert.equal(
    shouldApplyRemoteSnapshot('2026-11-22T10:05:00.000Z', '2026-11-22T10:05:00.000Z', false),
    false
  );
  assert.equal(
    shouldApplyRemoteSnapshot('2026-11-22T10:00:00.000Z', '2026-11-22T10:05:00.000Z', false),
    true
  );
  assert.equal(shouldApplyRemoteSnapshot(undefined, '2026-11-22T10:05:00.000Z', false), true);
  assert.equal(shouldApplyRemoteSnapshot('2026-11-22T10:00:00.000Z', undefined, false), false);
});

test('computeSyncBackoffDelayMs applies capped exponential backoff on repeated failures', () => {
  assert.equal(computeSyncBackoffDelayMs(0), 0);
  assert.equal(computeSyncBackoffDelayMs(1), 10000);
  assert.equal(computeSyncBackoffDelayMs(2), 20000);
  assert.equal(computeSyncBackoffDelayMs(3), 40000);
  assert.equal(computeSyncBackoffDelayMs(4), 80000);
  assert.equal(computeSyncBackoffDelayMs(5), 160000);
  assert.equal(computeSyncBackoffDelayMs(8), 160000);
});

test('buildHardenedAppsScriptTemplate embeds shared secret verification, script lock, all 13 tabs, and valid single-line paste-safe JS', () => {
  const secret = 'test-bridge-secret-12345';
  const script = buildHardenedAppsScriptTemplate(secret);
  assert.equal(script.includes('\n'), false, 'Script must be single-line to prevent mobile Monaco paste corruption');
  assert.equal(script.includes('/*'), false, 'Script must not contain block comments');
  assert.doesNotThrow(() => new Function(script), 'Generated Apps Script must parse with zero JS syntax errors');
  assert.ok(script.includes(secret));
  assert.ok(script.includes('function doGet('));
  assert.ok(script.includes('function doPost('));
  assert.ok(script.includes('LockService.getScriptLock()'));
  assert.ok(script.includes('ensureYearlySheet'));
  assert.ok(script.includes('readTabs'));
  assert.ok(script.includes('writeTabs'));
  for (const tab of ALL_SHEET_TABS) {
    assert.ok(script.includes(`"${tab}"`), `Missing tab ${tab} in Apps Script template`);
  }
});

