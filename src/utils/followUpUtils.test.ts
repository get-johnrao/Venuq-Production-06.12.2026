import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendImmutableFollowUpEntry,
  buildFollowUpSyncPayload,
  getActiveNextFollowUpDate,
  getFollowUpDueState,
  hydrateChronologicalFollowUps,
} from './followUpUtils';
import type { Enquiry, FollowUpItem } from '../types';

test('appendImmutableFollowUpEntry stamps timestamp, staff name, and isLocked: true and rejects invalid inputs', () => {
  const actor = { name: 'Priya Sharma', designation: 'Senior Sales Manager', role: 'Editor' as const };

  const blankRemark = appendImmutableFollowUpEntry(
    [],
    {
      remark: '   ',
      channel: 'Phone Call',
      clientResponse: 'Interested - Reviewing Quote',
      nextFollowUpDate: '2026-11-23',
    },
    actor
  );
  assert.equal(blankRemark.ok, false);

  const missingNextDate = appendImmutableFollowUpEntry(
    [],
    {
      remark: 'Shared Gold Buffet brochure.',
      channel: 'WhatsApp',
      clientResponse: 'Interested - Reviewing Quote',
      nextFollowUpDate: '',
      noFurtherFollowUp: false,
    },
    actor
  );
  assert.equal(missingNextDate.ok, false);

  const first = appendImmutableFollowUpEntry(
    [],
    {
      remark: 'Discussed Ballroom 2 availability and vegetarian starter preferences.',
      channel: 'Phone Call',
      clientResponse: 'Interested - Reviewing Quote',
      nextFollowUpDate: '2026-11-23',
    },
    actor,
    '2026-11-20T10:30:00.000Z'
  );
  assert.equal(first.ok, true);
  if (!first.ok) return;

  assert.equal(first.entry.index, 1);
  assert.equal(first.entry.isLocked, true);
  assert.equal(first.entry.loggedBy, 'Priya Sharma');
  assert.equal(first.entry.loggedAt, '2026-11-20T10:30:00.000Z');
  assert.equal(first.entry.channel, 'Phone Call');
  assert.equal(first.entry.nextFollowUpDate, '2026-11-23');
  assert.equal(first.nextList.length, 1);
});

test('Multi-cycle progression advances active nextFollowUpDate and clears stale overdue dates', () => {
  const actor = { name: 'Arjun Menon', role: 'Admin' as const };
  let list: FollowUpItem[] = [];

  const step1 = appendImmutableFollowUpEntry(
    list,
    {
      remark: 'Initial call: client requested Proforma for 200 Pax.',
      channel: 'Phone Call',
      clientResponse: 'Interested - Reviewing Quote',
      nextFollowUpDate: '2026-11-22',
    },
    actor,
    '2026-11-20T09:00:00.000Z'
  );
  assert.equal(step1.ok, true);
  if (!step1.ok) return;
  list = step1.nextList;

  // On 2026-11-22, log second set of remarks and schedule 2026-11-26
  const step2 = appendImmutableFollowUpEntry(
    list,
    {
      remark: 'Client visited hall with family, requested minor rate revision.',
      channel: 'Site Visit',
      clientResponse: 'Requested Rate Revision',
      nextFollowUpDate: '2026-11-26',
    },
    actor,
    '2026-11-22T14:15:00.000Z'
  );
  assert.equal(step2.ok, true);
  if (!step2.ok) return;
  list = step2.nextList;

  const synced = buildFollowUpSyncPayload(list, false, step2.nextFollowUpDate);
  assert.equal(synced.nextFollowUpDate, '2026-11-26');
  assert.equal(synced.followUp1Date, '2026-11-26');
  assert.equal(synced.followUp2Date, '');
  assert.equal(synced.followUp3Date, '');
  assert.equal(getActiveNextFollowUpDate(synced), '2026-11-26');

  // Verify on 2026-11-23 that the booking is UPCOMING (not falsely overdue from old 2026-11-22 date!)
  const stateOn23 = getFollowUpDueState(getActiveNextFollowUpDate(synced), '2026-11-23', false);
  assert.equal(stateOn23.status, 'UPCOMING');
  assert.equal(stateOn23.daysDelta, 3);

  // Close follow-up cycle on Step 3
  const step3 = appendImmutableFollowUpEntry(
    list,
    {
      remark: 'Advance cheque collected; no further follow-up required.',
      channel: 'WhatsApp',
      clientResponse: 'Ready to Pay Advance',
      nextFollowUpDate: '',
      noFurtherFollowUp: true,
    },
    actor,
    '2026-11-26T11:00:00.000Z'
  );
  assert.equal(step3.ok, true);
  if (!step3.ok) return;

  const closedPayload = buildFollowUpSyncPayload(step3.nextList, true, '');
  assert.equal(closedPayload.noFollowUpRequired, true);
  assert.equal(getActiveNextFollowUpDate(closedPayload), '');
  assert.equal(getFollowUpDueState('', '2026-11-27', true).status, 'CLOSED');
});

test('getFollowUpDueState accurately classifies OVERDUE, DUE_TODAY, UPCOMING, CLOSED, and UNSCHEDULED', () => {
  assert.equal(getFollowUpDueState('2026-11-18', '2026-11-20', false).status, 'OVERDUE');
  assert.equal(getFollowUpDueState('2026-11-18', '2026-11-20', false).label, 'Overdue by 2 days');
  assert.equal(getFollowUpDueState('2026-11-20', '2026-11-20', false).status, 'DUE_TODAY');
  assert.equal(getFollowUpDueState('2026-11-21', '2026-11-20', false).label, 'Scheduled in 1 day');
  assert.equal(getFollowUpDueState('', '2026-11-20', false).status, 'UNSCHEDULED');
  assert.equal(getFollowUpDueState('2026-11-18', '2026-11-20', true).status, 'CLOSED');
});

test('hydrateChronologicalFollowUps migrates legacy followUp1/2/3 fields into locked timeline entries', () => {
  const legacy: Partial<Enquiry> = {
    enquiryDate: '2026-11-15',
    accountHandler: 'Meera Iyer',
    followUp1Date: '2026-11-18',
    remarks1: 'Sent initial Silver package quote.',
    followUp2Date: '2026-11-21',
    remarks2: 'Client asked for live counter add-on.',
  };

  const hydrated = hydrateChronologicalFollowUps(legacy);
  assert.equal(hydrated.length, 2);
  assert.equal(hydrated[0].index, 1);
  assert.equal(hydrated[0].isLocked, true);
  assert.equal(hydrated[0].nextFollowUpDate, '2026-11-18');
  assert.equal(hydrated[1].index, 2);
  assert.equal(hydrated[1].nextFollowUpDate, '2026-11-21');
  assert.equal(hydrated[1].loggedBy, 'Meera Iyer');
});
