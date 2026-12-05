import test from 'node:test';
import assert from 'node:assert/strict';
import type { Enquiry, VenueHall } from '../types';
import {
  evaluateBookingSLA,
  formatCompactCountdownBadge,
  formatCountdownToStart,
  SLA_DEADLINE_HOURS,
} from './slaEngine';
import {
  evaluateBookingConflicts,
  formatOccupiedWindowLabel,
  TURNAROUND_BUFFER_MINUTES,
} from './conflictEngine';

const makeEnquiry = (overrides: Partial<Enquiry> = {}): Enquiry => ({
  id: 'enq-1',
  refNo: '26110001',
  enquiryDate: '2026-11-01',
  guestName: 'Arjun Mehta',
  guestMobileMain: '9840012345',
  guestMobileBackup: '',
  email: 'arjun@example.com',
  companyName: 'Apex Corp',
  hallId: 'hall-grand',
  hallName: 'Grand Ballroom',
  eventDate: '2026-11-30',
  session: '09:00-15:00',
  eventType: 'Corporate Conference',
  seatingArrangement: 'Theatre',
  expPax: 220,
  gPax: 200,
  menu: 'Gold Package',
  quotedBaseRate: 1500,
  finalBillValue: 354000,
  advanceAmount: 100000,
  advancePaidAmount: 100000,
  status: 'Confirmed',
  finalStatus: 'Confirmed',
  isFpPublished: false,
  fpReleased: false,
  ...overrides,
} as Enquiry);

const sampleVenues: VenueHall[] = [
  {
    id: 'hall-grand',
    name: 'Grand Ballroom',
    maxCapacity: 500,
    defaultMg: 100,
    areaSqFt: 6000,
    floor: '1st Floor',
    status: 'Active',
    layouts: {},
    childHallIds: ['hall-a', 'hall-b'],
  },
  {
    id: 'hall-a',
    name: 'Ballroom A',
    maxCapacity: 250,
    defaultMg: 50,
    areaSqFt: 3000,
    floor: '1st Floor',
    status: 'Active',
    layouts: {},
    parentHallId: 'hall-grand',
  },
  {
    id: 'hall-b',
    name: 'Ballroom B',
    maxCapacity: 250,
    defaultMg: 50,
    areaSqFt: 3000,
    floor: '1st Floor',
    status: 'Active',
    layouts: {},
    parentHallId: 'hall-grand',
  },
];

test('SLA Countdown treats 72 hours before event start as 0-hour deadline and counts down in days until <= 72h', () => {
  assert.equal(SLA_DEADLINE_HOURS, 72);

  // Event starts 2026-11-30 09:00 -> 72h deadline is 2026-11-27 09:00
  const booking = makeEnquiry({ eventDate: '2026-11-30', session: '09:00-15:00' });

  // 10 days before event (240h) => 168h before 72h cutoff => exactly 7 Days
  const tenDaysBefore = new Date(2026, 10, 20, 9, 0, 0);
  const snap10d = evaluateBookingSLA(booking, tenDaysBefore);
  assert.equal(snap10d.isWithin72Hours, false);
  assert.equal(snap10d.daysToDeadline, 7);
  assert.equal(snap10d.countdownLabel, '7 Days to 72h Cutoff');
  assert.equal(snap10d.compactBadgeLabel, '7d');

  // 4 days before event (96h) => 24h before 72h cutoff => 1 Day
  const fourDaysBefore = new Date(2026, 10, 26, 9, 0, 0);
  const snap4d = evaluateBookingSLA(booking, fourDaysBefore);
  assert.equal(snap4d.isWithin72Hours, false);
  assert.equal(snap4d.daysToDeadline, 1);
  assert.equal(snap4d.countdownLabel, '1 Day to 72h Cutoff');
  assert.equal(snap4d.compactBadgeLabel, '1d');

  // 74 hours before event => 2h before 72h cutoff => still 1 Day (not inside 72h window yet)
  const seventyFourHoursBefore = new Date(2026, 10, 27, 7, 0, 0);
  const snap74h = evaluateBookingSLA(booking, seventyFourHoursBefore);
  assert.equal(snap74h.isWithin72Hours, false);
  assert.equal(snap74h.daysToDeadline, 1);
  assert.equal(snap74h.countdownLabel, '1 Day to 72h Cutoff');
});

test('SLA Countdown switches automatically to live hours/minutes and active milestones once <= 72 hours remain', () => {
  const booking = makeEnquiry({
    eventDate: '2026-11-30',
    session: '09:00-15:00',
    status: 'Confirmed',
    isFpPublished: false,
  });

  // Exactly 72h 00m before event -> enters 72h operational window
  const at72h = new Date(2026, 10, 27, 9, 0, 0);
  const snap72h = evaluateBookingSLA(booking, at72h);
  assert.equal(snap72h.isWithin72Hours, true);
  assert.equal(snap72h.daysToDeadline, 0);
  assert.equal(snap72h.countdownLabel, '72h 00m left');
  assert.equal(snap72h.compactBadgeLabel, '72h 00m');

  // 23h 15m before event, Confirmed & Un-Published -> triggers 24h Escalation with live HHh MMm
  const at23h15m = new Date(2026, 10, 29, 9, 45, 0);
  const snapEsc = evaluateBookingSLA(booking, at23h15m);
  assert.equal(snapEsc.isWithin72Hours, true);
  assert.equal(snapEsc.isUnpublishedEscalated, true);
  assert.equal(snapEsc.countdownLabel, '23h 15m left');
  assert.equal(snapEsc.activeTriggeredCheckpoints.some((c) => c.shortTag === '24h ESC'), true);

  // Format helper checks for live & completed states
  assert.equal(formatCountdownToStart(0, true, false), 'LIVE NOW');
  assert.equal(formatCompactCountdownBadge(0, true, false), 'LIVE');
  assert.equal(formatCountdownToStart(-100, false, true), 'Completed');
  assert.equal(formatCompactCountdownBadge(-100, false, true), '');
});

test('Turnaround buffer is completely removed (0-minute gap): exact back-to-back bookings succeed with zero conflict', () => {
  assert.equal(TURNAROUND_BUFFER_MINUTES, 0);
  assert.equal(formatOccupiedWindowLabel(540, 900), '09:00–15:00');

  const morningConfirmed = makeEnquiry({
    id: 'enq-morning',
    refNo: '26110010',
    hallId: 'hall-a',
    hallName: 'Ballroom A',
    eventDate: '2026-12-05',
    session: '09:00-15:00',
    status: 'Confirmed',
  });

  // Back-to-back booking starting at exact 15:00 on SAME hall -> ALLOWED (zero conflict)
  const afternoonSameHall = evaluateBookingConflicts(
    {
      id: 'enq-afternoon',
      hallId: 'hall-a',
      hallName: 'Ballroom A',
      eventDate: '2026-12-05',
      session: '15:00-21:00',
      status: 'Confirmed',
    },
    [morningConfirmed],
    sampleVenues
  );
  assert.equal(afternoonSameHall.hasHardConflict, false);
  assert.equal(afternoonSameHall.allConflicts.length, 0);

  // Back-to-back booking starting at exact 15:00 on LINKED PARENT hall -> ALLOWED (zero conflict)
  const afternoonParentHall = evaluateBookingConflicts(
    {
      id: 'enq-afternoon-parent',
      hallId: 'hall-grand',
      hallName: 'Grand Ballroom',
      eventDate: '2026-12-05',
      session: '15:00-21:00',
      status: 'Confirmed',
    },
    [morningConfirmed],
    sampleVenues
  );
  assert.equal(afternoonParentHall.hasHardConflict, false);

  // True 1-minute overlap (14:59-21:00) on Linked Parent hall -> STILL HARD-BLOCKED cleanly
  const trueOverlapParent = evaluateBookingConflicts(
    {
      id: 'enq-overlap-parent',
      hallId: 'hall-grand',
      hallName: 'Grand Ballroom',
      eventDate: '2026-12-05',
      session: '14:59-21:00',
      status: 'Confirmed',
    },
    [morningConfirmed],
    sampleVenues
  );
  assert.equal(trueOverlapParent.hasHardConflict, true);
  assert.equal(trueOverlapParent.hardConflicts[0].isTurnaroundOnlyOverlap, false);
  assert.equal(trueOverlapParent.primaryErrorMessage?.includes('turnaround'), false);
});

test('Multi-day Additional Meal Sessions block selected food-service hall & linked partitions on Day 2+ and prevent double-booking', () => {
  // Existing confirmed 2-day conference: Primary in Ballroom A on Dec 10, plus Day 2 Breakfast in Ballroom B on Dec 11 08:00-10:00
  const multiDayConference = makeEnquiry({
    id: 'enq-conf',
    refNo: '26120001',
    hallId: 'hall-a',
    hallName: 'Ballroom A',
    eventDate: '2026-12-10',
    session: '09:00-18:00',
    status: 'Confirmed',
    additionalSessions: [
      {
        id: 'ms-day2-bf',
        sessionName: 'Day 2 Executive Breakfast',
        eventDate: '2026-12-11',
        startTime: '08:00',
        endTime: '10:00',
        hallId: 'hall-b',
        hallName: 'Ballroom B',
        paxCount: 120,
        menuCategory: 'Veg Only',
        billingMode: 'Per Plate',
        publishedRate: 500,
        discountPercent: 0,
        negotiatedRate: 500,
        taxRatePercent: 18,
      },
    ],
  });

  // 1. Another booking trying to book Ballroom B on Dec 11 08:30-11:00 -> HARD CONFLICT
  const directDay2Clash = evaluateBookingConflicts(
    {
      id: 'enq-other-1',
      hallId: 'hall-b',
      hallName: 'Ballroom B',
      eventDate: '2026-12-11',
      session: '08:30-11:00',
      status: 'Confirmed',
    },
    [multiDayConference],
    sampleVenues
  );
  assert.equal(directDay2Clash.hasHardConflict, true);
  assert.equal(directDay2Clash.hardConflicts[0].conflictingDate, '2026-12-11');

  // 2. Another booking trying to book Combined Grand Ballroom (parent of Ballroom B) on Dec 11 09:00-12:00 -> HARD CONFLICT via linked partition
  const partitionDay2Clash = evaluateBookingConflicts(
    {
      id: 'enq-other-2',
      hallId: 'hall-grand',
      hallName: 'Grand Ballroom',
      eventDate: '2026-12-11',
      session: '09:00-12:00',
      status: 'Confirmed',
    },
    [multiDayConference],
    sampleVenues
  );
  assert.equal(partitionDay2Clash.hasHardConflict, true);
  assert.equal(partitionDay2Clash.hardConflicts[0].conflictingDate, '2026-12-11');
  assert.ok(
    partitionDay2Clash.hardConflicts[0].existingAllocationKind === 'LINKED_PARENT' ||
      partitionDay2Clash.hardConflicts[0].candidateAllocationKind === 'LINKED_CHILD'
  );

  // 3. Another booking on Dec 11 in Ballroom B starting right at 10:00-14:00 (after breakfast ends) -> ZERO CONFLICT
  const nonOverlappingAfterBreakfast = evaluateBookingConflicts(
    {
      id: 'enq-other-3',
      hallId: 'hall-b',
      hallName: 'Ballroom B',
      eventDate: '2026-12-11',
      session: '10:00-14:00',
      status: 'Confirmed',
    },
    [multiDayConference],
    sampleVenues
  );
  assert.equal(nonOverlappingAfterBreakfast.hasHardConflict, false);

  // 4. Editing the SAME booking (multiDayConference) does not self-conflict with its own Additional Session
  const selfEditCheck = evaluateBookingConflicts(
    {
      id: 'enq-conf',
      hallId: 'hall-a',
      hallName: 'Ballroom A',
      eventDate: '2026-12-10',
      session: '09:00-18:00',
      additionalSessions: multiDayConference.additionalSessions,
      status: 'Confirmed',
    },
    [multiDayConference],
    sampleVenues
  );
  assert.equal(selfEditCheck.hasHardConflict, false);
});

