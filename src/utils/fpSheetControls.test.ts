import test from 'node:test';
import assert from 'node:assert/strict';
import type { Enquiry } from '../types';
import {
  buildFPUnifiedStatusSummary,
  evaluateFPReleaseGate,
  FP_RELEASE_GATE_LOCKED_REASON,
  resolveFPHeaderExportMode,
  resolveFPPublishActionState,
} from './fpSheetControls';

const makeEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry => ({
  id: 'enq-fp-1',
  unitCode: 'TN01',
  refNo: '26120001',
  enquiryDate: '2026-12-01',
  guestName: 'Meera Krishnan',
  companyName: 'Private Patron',
  businessSource: 'Direct Walk-in',
  accountHandler: 'VenuQ Corporate Admin',
  eventDate: '2026-12-03',
  eventType: 'Wedding Reception',
  boardToRead: 'Meera Reception',
  hallId: 'hall-grand',
  hallName: 'Grand Showcase Ballroom',
  seatingArrangement: 'Theatre',
  gPax: 350,
  session: '06:00-15:00',
  menu: 'Veg',
  rateBillingType: 'F&B Fullstack',
  quotedBaseRate: 3500,
  taxRatePercent: 18,
  inclusions: [],
  status: 'Quote Shared',
  finalStatus: 'Tentative',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  createdBy: 'admin',
  updatedBy: 'admin',
  ...overrides,
});

test('evaluateFPReleaseGate locks unreleased draft without advance or BTC and unlocks on advance or BTC', () => {
  const locked = evaluateFPReleaseGate(makeEnquiry());
  assert.equal(locked.canReleaseFP, false);
  assert.equal(locked.lockedReason, FP_RELEASE_GATE_LOCKED_REASON);

  const paid = evaluateFPReleaseGate(makeEnquiry({ advancePaidAmount: 50000 }));
  assert.equal(paid.canReleaseFP, true);
  assert.equal(paid.isAdvancePaidOrConfirmed, true);
  assert.equal(paid.lockedReason, '');

  const btc = evaluateFPReleaseGate(makeEnquiry({ btcAuthorized: true }));
  assert.equal(btc.canReleaseFP, true);
  assert.equal(btc.isBtcAuthorized, true);

  const confirmed = evaluateFPReleaseGate(makeEnquiry({ finalStatus: 'Confirmed' }));
  assert.equal(confirmed.canReleaseFP, true);
});

test('resolveFPPublishActionState keeps Publish FP visible with locked tooltip when release gate is locked', () => {
  const lockedState = resolveFPPublishActionState({
    isAlreadyPublished: false,
    canPublishAsOwner: true,
    canReleaseFP: false,
    lockedReason: FP_RELEASE_GATE_LOCKED_REASON,
  });
  assert.equal(lockedState.mode, 'locked_release_gate');
  assert.equal(lockedState.label, 'Publish FP');
  assert.equal(lockedState.tooltip, FP_RELEASE_GATE_LOCKED_REASON);

  const readyState = resolveFPPublishActionState({
    isAlreadyPublished: false,
    canPublishAsOwner: true,
    canReleaseFP: true,
  });
  assert.equal(readyState.mode, 'ready');
  assert.equal(readyState.label, 'Publish FP');

  const publishedState = resolveFPPublishActionState({
    isAlreadyPublished: true,
    canPublishAsOwner: false,
    canReleaseFP: false,
    publishedBy: 'Priya Nair',
  });
  assert.equal(publishedState.mode, 'published');
  assert.ok(publishedState.tooltip.includes('Priya Nair'));

  const hiddenState = resolveFPPublishActionState({
    isAlreadyPublished: false,
    canPublishAsOwner: false,
    canReleaseFP: true,
  });
  assert.equal(hiddenState.mode, 'hidden');
});

test('resolveFPHeaderExportMode returns dropdown when PDF allowed and print_only otherwise', () => {
  assert.equal(resolveFPHeaderExportMode(true), 'dropdown');
  assert.equal(resolveFPHeaderExportMode(false), 'print_only');
});

test('buildFPUnifiedStatusSummary merges freeze window and release gate into a single strip summary', () => {
  const draftLocked = buildFPUnifiedStatusSummary({
    isAlreadyPublished: false,
    isWithinFreezeWindow: true,
    isPastEvent: false,
    diffHours: 29,
    freezeHoursPrior: 48,
    eventDate: '2026-12-03',
    canReleaseFP: false,
  });
  assert.equal(draftLocked.tone, 'amber');
  assert.equal(draftLocked.showReleaseGateNote, true);
  assert.ok(draftLocked.primaryLabel.includes('48-Hour Operational Window Active (29h remaining'));
  assert.ok(draftLocked.secondaryNote.includes('Advance Payment or BTC'));

  const draftReady = buildFPUnifiedStatusSummary({
    isAlreadyPublished: false,
    isWithinFreezeWindow: false,
    isPastEvent: false,
    diffHours: 120,
    freezeHoursPrior: 48,
    eventDate: '2026-12-10',
    canReleaseFP: true,
  });
  assert.equal(draftReady.tone, 'emerald');
  assert.equal(draftReady.showReleaseGateNote, false);

  const published = buildFPUnifiedStatusSummary({
    isAlreadyPublished: true,
    isWithinFreezeWindow: true,
    isPastEvent: false,
    diffHours: 20,
    freezeHoursPrior: 48,
    eventDate: '2026-12-03',
    canReleaseFP: true,
  });
  assert.equal(published.tone, 'sky');
  assert.equal(published.showReleaseGateNote, false);
});
