import {
  AdditionalMealSession,
  BookedHallSpec,
  BookingStatusTier,
  Enquiry,
  FinalStatus,
  HallAllocationKind,
  HallConflictCheckResult,
  HallConflictDetail,
  PipelineStage,
  SecondaryHallBooking,
  VenueHall,
} from '../types';
import { parseSessionTimeSlot } from './formatters';

export const TURNAROUND_BUFFER_MINUTES = 0;

export interface ExpandedHallWindow {
  eventDate: string;
  hallId: string;
  hallName: string;
  session: string;
  startMinutes: number;
  endMinutes: number;
  turnaroundEndMinutes: number;
  allocationKind: HallAllocationKind;
  sourceHallId: string;
  sourceHallName: string;
  purpose?: string;
}

export interface ConflictCandidateInput {
  id?: string;
  refNo?: string;
  guestName?: string;
  hallId: string;
  hallName?: string;
  eventDate: string;
  session: string;
  hallBookings?: BookedHallSpec[];
  secondaryHalls?: SecondaryHallBooking[];
  additionalSessions?: AdditionalMealSession[];
  status?: PipelineStage | string;
  finalStatus?: FinalStatus | string;
  isFpPublished?: boolean;
  fpReleased?: boolean;
}

export const formatMinutesHHMM = (totalMinutes: number): string => {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 1440) return '24:00';
  const dayOffset = Math.floor(safe / 1440);
  const minsInDay = safe % 1440;
  const hh = Math.floor(minsInDay / 60)
    .toString()
    .padStart(2, '0');
  const mm = (minsInDay % 60).toString().padStart(2, '0');
  return dayOffset > 0 ? `${hh}:${mm} (+${dayOffset}d)` : `${hh}:${mm}`;
};

export const formatOccupiedWindowLabel = (
  startMinutes: number,
  endMinutes: number,
  _turnaroundEndMinutes?: number
): string => {
  return `${formatMinutesHHMM(startMinutes)}–${formatMinutesHHMM(endMinutes)}`;
};

export const isBookingInactive = (
  status?: PipelineStage | string,
  finalStatus?: FinalStatus | string
): boolean => {
  return (
    status === 'Cancelled' ||
    status === 'Postponed' ||
    finalStatus === 'Cancelled' ||
    finalStatus === 'Postponed'
  );
};

export const isBookingConfirmedTier = (
  status?: PipelineStage | string,
  finalStatus?: FinalStatus | string,
  isFpPublished?: boolean,
  fpReleased?: boolean
): boolean => {
  if (isBookingInactive(status, finalStatus)) return false;
  if (isFpPublished || fpReleased) return true;
  return (
    status === 'Confirmed' ||
    status === 'Advance Paid (EXCLUSIVE LOCK)' ||
    status === 'Balance Paid' ||
    status === 'Function Completed' ||
    status === 'Function Completed and Gift Sent' ||
    finalStatus === 'Confirmed' ||
    finalStatus === 'Exclusive Lock' ||
    finalStatus === 'Completed' ||
    finalStatus === 'Archived'
  );
};

export const getBookingStatusTier = (
  status?: PipelineStage | string,
  finalStatus?: FinalStatus | string,
  isFpPublished?: boolean,
  fpReleased?: boolean
): BookingStatusTier => {
  return isBookingConfirmedTier(status, finalStatus, isFpPublished, fpReleased)
    ? 'CONFIRMED'
    : 'TENTATIVE';
};

export const resolveSecondarySession = (
  sh: SecondaryHallBooking,
  primarySession: string
): string => {
  if (sh.timingType === 'custom') {
    if (sh.customTiming && sh.customTiming.includes('-')) return sh.customTiming;
    if (sh.startTime && sh.endTime) return `${sh.startTime}-${sh.endTime}`;
  }
  return sh.session || primarySession;
};

/**
 * Resolves bidirectional parent-child divisible ballroom relationships for a given hall.
 * - If a Sub-Hall is booked, its Combined Parent Ballroom is automatically blocked.
 * - If a Combined Parent Ballroom is booked, all linked Sub-Halls are automatically blocked.
 */
export const getLinkedPartitionRelations = (
  hallId: string,
  venues: VenueHall[]
): {
  parentHall?: VenueHall;
  childHalls: VenueHall[];
} => {
  const venue = venues.find((v) => v.id === hallId);

  const parentHall = venue?.parentHallId
    ? venues.find((v) => v.id === venue.parentHallId && v.id !== hallId)
    : venues.find((v) => v.id !== hallId && Array.isArray(v.childHallIds) && v.childHallIds.includes(hallId));

  const childMap = new Map<string, VenueHall>();
  if (venue?.childHallIds && venue.childHallIds.length > 0) {
    venue.childHallIds.forEach((cid) => {
      if (cid === hallId) return;
      const child = venues.find((v) => v.id === cid);
      if (child) childMap.set(child.id, child);
    });
  }
  venues.forEach((v) => {
    if (v.id !== hallId && v.parentHallId === hallId) {
      childMap.set(v.id, v);
    }
  });

  return {
    parentHall,
    childHalls: Array.from(childMap.values()),
  };
};

/**
 * Expands a booking into every physical & divisible hall time window it occupies,
 * enforcing exact hall & linked partition availability (0-minute turnaround gap).
 */
export const expandBookingHallAllocations = (
  candidate: ConflictCandidateInput,
  venues: VenueHall[]
): ExpandedHallWindow[] => {
  const windows: ExpandedHallWindow[] = [];
  const seenKeys = new Set<string>();

  const pushWindow = (w: ExpandedHallWindow) => {
    const key = `${w.eventDate}::${w.hallId}::${w.startMinutes}::${w.endMinutes}::${w.allocationKind}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    windows.push(w);
  };

  const addHallAndPartitions = (
    targetDate: string,
    targetHallId: string,
    fallbackHallName: string,
    sessionStr: string,
    baseKind: 'PRIMARY' | 'ADDITIONAL' | 'ADDITIONAL_SESSION',
    purpose?: string
  ) => {
    if (!targetHallId || !targetDate) return;
    const venue = venues.find((v) => v.id === targetHallId);
    const hallName = venue?.name || fallbackHallName || targetHallId;
    const slot = parseSessionTimeSlot(sessionStr);
    const startMinutes = slot.startMinutes;
    const endMinutes = Math.max(slot.startMinutes + 30, slot.endMinutes);
    const turnaroundEndMinutes = endMinutes + TURNAROUND_BUFFER_MINUTES;

    pushWindow({
      eventDate: targetDate,
      hallId: targetHallId,
      hallName,
      session: slot.formatted || sessionStr,
      startMinutes,
      endMinutes,
      turnaroundEndMinutes,
      allocationKind: baseKind,
      sourceHallId: targetHallId,
      sourceHallName: hallName,
      purpose,
    });

    const { parentHall, childHalls } = getLinkedPartitionRelations(targetHallId, venues);

    // Booking a Child Sub-Hall blocks its Combined Parent Ballroom
    if (parentHall) {
      pushWindow({
        eventDate: targetDate,
        hallId: parentHall.id,
        hallName: parentHall.name,
        session: slot.formatted || sessionStr,
        startMinutes,
        endMinutes,
        turnaroundEndMinutes,
        allocationKind: 'LINKED_PARENT',
        sourceHallId: targetHallId,
        sourceHallName: hallName,
        purpose: `Linked Sub-Hall (${hallName})`,
      });
    }

    // Booking a Combined Parent Ballroom blocks all Linked Sub-Halls
    childHalls.forEach((child) => {
      pushWindow({
        eventDate: targetDate,
        hallId: child.id,
        hallName: child.name,
        session: slot.formatted || sessionStr,
        startMinutes,
        endMinutes,
        turnaroundEndMinutes,
        allocationKind: 'LINKED_CHILD',
        sourceHallId: targetHallId,
        sourceHallName: hallName,
        purpose: `Combined Ballroom (${hallName})`,
      });
    });
  };

  // 1. Primary Hall + its linked partitions
  addHallAndPartitions(
    candidate.eventDate,
    candidate.hallId,
    candidate.hallName || '',
    candidate.session,
    'PRIMARY'
  );

  // 2. Additional Halls + their linked partitions
  (candidate.secondaryHalls || []).forEach((sh) => {
    if (!sh.hallId) return;
    const secSession = resolveSecondarySession(sh, candidate.session);
    addHallAndPartitions(
      candidate.eventDate,
      sh.hallId,
      sh.hallName || '',
      secSession,
      'ADDITIONAL',
      sh.purpose
    );
  });

  // 3. Multi-day Additional Meal Sessions + their linked partitions
  (candidate.additionalSessions || []).forEach((ms) => {
    if (!ms.hallId) return;
    const msDate = ms.eventDate || candidate.eventDate;
    const msSlot =
      ms.startTime && ms.endTime ? `${ms.startTime}-${ms.endTime}` : candidate.session;
    addHallAndPartitions(
      msDate,
      ms.hallId,
      ms.hallName || '',
      msSlot,
      'ADDITIONAL_SESSION',
      ms.sessionName || 'Additional Meal Session'
    );
  });

  // 4. Stacked Hall Cards (Hall #2+) + each hall's nested auxiliary spaces and meal sessions
  (candidate.hallBookings || []).slice(1).forEach((hb, idx) => {
    if (!hb.hallId) return;
    const hbDate = hb.eventDate || candidate.eventDate;
    const hbSession = hb.session || candidate.session;
    addHallAndPartitions(
      hbDate,
      hb.hallId,
      hb.hallName || '',
      hbSession,
      'ADDITIONAL',
      `Hall #${idx + 2} (${hb.rateBillingType || 'Banquet Hall'})`
    );

    (hb.secondaryHalls || []).forEach((sh) => {
      if (!sh.hallId) return;
      const secSession = resolveSecondarySession(sh, hbSession);
      addHallAndPartitions(
        sh.eventDate || hbDate,
        sh.hallId,
        sh.hallName || '',
        secSession,
        'ADDITIONAL',
        sh.purpose || `Auxiliary (${hb.hallName})`
      );
    });

    (hb.additionalSessions || []).forEach((ms) => {
      if (!ms.hallId) return;
      const msDate = ms.eventDate || hbDate;
      const msSlot =
        ms.startTime && ms.endTime ? `${ms.startTime}-${ms.endTime}` : hbSession;
      addHallAndPartitions(
        msDate,
        ms.hallId,
        ms.hallName || '',
        msSlot,
        'ADDITIONAL_SESSION',
        ms.sessionName || `Meal Session (${hb.hallName})`
      );
    });
  });

  return windows;
};

const describeConflictRelation = (
  candWin: ExpandedHallWindow,
  existWin: ExpandedHallWindow,
  _isTurnaroundOnlyOverlap: boolean
): string => {
  const parts: string[] = [];
  if (candWin.allocationKind === 'LINKED_PARENT' || existWin.allocationKind === 'LINKED_PARENT') {
    parts.push('Linked Combined Ballroom Partition');
  } else if (candWin.allocationKind === 'LINKED_CHILD' || existWin.allocationKind === 'LINKED_CHILD') {
    parts.push('Linked Divisible Sub-Hall Partition');
  } else if (candWin.allocationKind === 'ADDITIONAL_SESSION' || existWin.allocationKind === 'ADDITIONAL_SESSION') {
    parts.push('Additional Meal Session Venue');
  } else if (candWin.allocationKind === 'ADDITIONAL' || existWin.allocationKind === 'ADDITIONAL') {
    parts.push('Additional Hall');
  } else {
    parts.push('Primary Hall');
  }

  return parts.join(' · ');
};

/**
 * Evaluates all hall and divisible partition conflicts for a candidate booking.
 *
 * Confirmed Business Policy:
 * - Confirmed / Exclusive Lock / Published existing booking => HARD BLOCKS all overlapping bookings (Confirmed or Tentative).
 * - Tentative existing hold => HARD BLOCKS Confirmed / Exclusive Lock / Published bookings;
 *   allows another Tentative booking strictly as a Waitlisted Tentative entry with clear advisory.
 * - Zero turnaround buffer (0-minute gap): exact back-to-back bookings are permitted on Primary, Additional, and Linked Partition halls.
 */
export const evaluateBookingConflicts = (
  candidate: ConflictCandidateInput,
  enquiries: Enquiry[],
  venues: VenueHall[]
): HallConflictCheckResult => {
  if (!candidate.hallId || !candidate.eventDate || !candidate.session || isBookingInactive(candidate.status, candidate.finalStatus)) {
    return {
      hasHardConflict: false,
      hasExclusiveLock: false,
      hasTentativeOverlap: false,
      shouldWaitlistTentative: false,
      lockedBy: undefined,
      tentativeHolds: [],
      hardConflicts: [],
      tentativeAdvisories: [],
      allConflicts: [],
    };
  }

  const candidateTier = getBookingStatusTier(
    candidate.status,
    candidate.finalStatus,
    candidate.isFpPublished,
    candidate.fpReleased
  );
  const candidateWindows = expandBookingHallAllocations(candidate, venues);
  const candidateDateSet = new Set(candidateWindows.map((w) => w.eventDate).filter(Boolean));

  const overlappingDateActive = enquiries.filter((e) => {
    if (candidate.id && e.id === candidate.id) return false;
    if (isBookingInactive(e.status, e.finalStatus)) return false;
    if (candidateDateSet.has(e.eventDate)) return true;
    if (
      Array.isArray(e.additionalSessions) &&
      e.additionalSessions.some((ms) => candidateDateSet.has(ms.eventDate || e.eventDate))
    ) {
      return true;
    }
    if (
      Array.isArray(e.hallBookings) &&
      e.hallBookings.some(
        (hb) =>
          candidateDateSet.has(hb.eventDate || e.eventDate) ||
          (hb.additionalSessions || []).some((ms) => candidateDateSet.has(ms.eventDate || hb.eventDate || e.eventDate))
      )
    ) {
      return true;
    }
    return false;
  });

  const hardConflicts: HallConflictDetail[] = [];
  const tentativeAdvisories: HallConflictDetail[] = [];
  const lockedByEnquiries = new Map<string, Enquiry>();
  const tentativeHoldEnquiries = new Map<string, Enquiry>();
  const seenPairs = new Set<string>();

  overlappingDateActive.forEach((existing) => {
    const existingTier = getBookingStatusTier(
      existing.status,
      existing.finalStatus,
      existing.isFpPublished,
      existing.fpReleased
    );
    const existingWindows = expandBookingHallAllocations(existing, venues);

    candidateWindows.forEach((candWin) => {
      existingWindows.forEach((existWin) => {
        if (candWin.eventDate !== existWin.eventDate) return;
        if (candWin.hallId !== existWin.hallId) return;

        // Exact event-interval overlap check (0-minute turnaround gap: exact back-to-back bookings allowed)
        const directEventOverlap =
          Math.max(candWin.startMinutes, existWin.startMinutes) <
          Math.min(candWin.endMinutes, existWin.endMinutes);

        if (!directEventOverlap) return;

        const pairKey = `${existing.id}::${candWin.eventDate}::${candWin.hallId}::${candWin.startMinutes}`;
        if (seenPairs.has(pairKey)) return;
        seenPairs.add(pairKey);

        const isTurnaroundOnlyOverlap = false;

        // Hard-block rules:
        // 1. Existing booking is Confirmed/Locked/Published => ALWAYS hard-block.
        // 2. Existing booking is Tentative AND candidate is Confirmed/Locked/Published => HARD-BLOCK.
        // 3. Existing booking is Tentative AND candidate is Tentative => Allow as Waitlisted Tentative.
        const isHardBlock = existingTier === 'CONFIRMED' || candidateTier === 'CONFIRMED';

        const relationshipReason = describeConflictRelation(candWin, existWin, isTurnaroundOnlyOverlap);
        const occupiedWindowLabel = formatOccupiedWindowLabel(
          existWin.startMinutes,
          existWin.endMinutes,
          existWin.endMinutes
        );

        const partitionSourceNote =
          existWin.allocationKind === 'LINKED_PARENT' || existWin.allocationKind === 'LINKED_CHILD'
            ? ` (linked via ${existWin.sourceHallName})`
            : candWin.allocationKind === 'LINKED_PARENT' || candWin.allocationKind === 'LINKED_CHILD'
            ? ` (linked with ${candWin.sourceHallName})`
            : '';

        const dateNote =
          candWin.eventDate !== candidate.eventDate ? ` on ${candWin.eventDate}` : '';
        const sessionLabelNote =
          existWin.allocationKind === 'ADDITIONAL_SESSION' && existWin.purpose
            ? ` · ${existWin.purpose}`
            : '';
        const statusTag = existingTier === 'CONFIRMED' ? existing.status : `Tentative Hold (${existing.status})`;

        const message = isHardBlock
          ? `Slot conflict on ${candWin.hallName}${dateNote}${partitionSourceNote}: Ref #${existing.refNo} (${existing.guestName}${sessionLabelNote} · ${statusTag}) occupies ${occupiedWindowLabel}.`
          : `Tentative hold active on ${candWin.hallName}${dateNote}${partitionSourceNote}: Ref #${existing.refNo} (${existing.guestName}${sessionLabelNote} · ${existing.status}) holds ${occupiedWindowLabel}. Saving as Tentative will mark this enquiry as Waitlisted.`;

        const detail: HallConflictDetail = {
          id: `${existing.id}-${candWin.eventDate}-${candWin.hallId}-${existWin.startMinutes}`,
          blockingEnquiryId: existing.id,
          blockingRefNo: existing.refNo,
          blockingGuestName: existing.guestName,
          blockingStatus: existing.status,
          blockingTier: existingTier,
          conflictingDate: candWin.eventDate,
          conflictingHallId: candWin.hallId,
          conflictingHallName: candWin.hallName,
          candidateAllocationKind: candWin.allocationKind,
          existingAllocationKind: existWin.allocationKind,
          isTurnaroundOnlyOverlap,
          isHardBlock,
          relationshipReason,
          existingStartMinutes: existWin.startMinutes,
          existingEndMinutes: existWin.endMinutes,
          existingTurnaroundEndMinutes: existWin.endMinutes,
          occupiedWindowLabel,
          message,
        };

        if (isHardBlock) {
          hardConflicts.push(detail);
          if (existingTier === 'CONFIRMED') {
            lockedByEnquiries.set(existing.id, existing);
          } else {
            tentativeHoldEnquiries.set(existing.id, existing);
          }
        } else {
          tentativeAdvisories.push(detail);
          tentativeHoldEnquiries.set(existing.id, existing);
        }
      });
    });
  });

  const allConflicts = [...hardConflicts, ...tentativeAdvisories];
  const lockedByList = Array.from(lockedByEnquiries.values());
  const tentativeHolds = Array.from(tentativeHoldEnquiries.values());

  return {
    hasHardConflict: hardConflicts.length > 0,
    hasExclusiveLock: lockedByList.length > 0,
    hasTentativeOverlap: tentativeHolds.length > 0,
    shouldWaitlistTentative:
      hardConflicts.length === 0 && candidateTier === 'TENTATIVE' && tentativeAdvisories.length > 0,
    lockedBy: lockedByList[0],
    tentativeHolds,
    hardConflicts,
    tentativeAdvisories,
    allConflicts,
    primaryErrorMessage: hardConflicts[0]?.message,
  };
};

export interface IntraEnquiryHallConflict {
  hallSpecIdA: string;
  hallSpecIdB: string;
  conflictingHallName: string;
  eventDate: string;
  message: string;
}

/**
 * Detects overlapping physical halls (or linked divisible partitions) between
 * two stacked Hall Cards within the same enquiry so users get immediate inline feedback.
 */
export const evaluateIntraEnquiryHallConflicts = (
  hallBookings: BookedHallSpec[],
  venues: VenueHall[]
): IntraEnquiryHallConflict[] => {
  if (!hallBookings || hallBookings.length < 2) return [];
  const conflicts: IntraEnquiryHallConflict[] = [];
  const seen = new Set<string>();

  const expandedPerCard = hallBookings.map((hb, idx) => ({
    spec: hb,
    label: `Hall #${idx + 1} (${hb.hallName})`,
    windows: expandBookingHallAllocations(
      {
        hallId: hb.hallId,
        hallName: hb.hallName,
        eventDate: hb.eventDate,
        session: hb.session,
        secondaryHalls: hb.secondaryHalls,
        additionalSessions: hb.additionalSessions,
      },
      venues
    ),
  }));

  for (let i = 0; i < expandedPerCard.length; i++) {
    for (let j = i + 1; j < expandedPerCard.length; j++) {
      const cardA = expandedPerCard[i];
      const cardB = expandedPerCard[j];
      for (const winA of cardA.windows) {
        for (const winB of cardB.windows) {
          if (winA.eventDate !== winB.eventDate) continue;
          if (winA.hallId !== winB.hallId) continue;
          const overlaps =
            Math.max(winA.startMinutes, winB.startMinutes) <
            Math.min(winA.endMinutes, winB.endMinutes);
          if (!overlaps) continue;
          const key = `${cardA.spec.id}::${cardB.spec.id}::${winA.eventDate}::${winA.hallId}`;
          if (seen.has(key)) continue;
          seen.add(key);
          conflicts.push({
            hallSpecIdA: cardA.spec.id,
            hallSpecIdB: cardB.spec.id,
            conflictingHallName: winA.hallName,
            eventDate: winA.eventDate,
            message: `Overlap within this enquiry: ${cardA.label} and ${cardB.label} both use ${winA.hallName} on ${winA.eventDate} (${formatOccupiedWindowLabel(winA.startMinutes, winA.endMinutes)}).`,
          });
        }
      }
    }
  }

  return conflicts;
};

/**
 * Reconciles bidirectional parentHallId <-> childHallIds links across a unit's venues
 * whenever an Admin creates, edits, or deletes a hall in Venue Hall Master.
 */
export const reconcilePartitionLinksOnVenues = (
  venues: VenueHall[],
  savedVenue: VenueHall,
  isDelete: boolean = false
): VenueHall[] => {
  const targetId = savedVenue.id;

  // Normalize savedVenue so it cannot be both a parent and a child, nor link to itself
  const cleanChildIds = isDelete
    ? []
    : Array.from(new Set((savedVenue.childHallIds || []).filter((id) => id && id !== targetId)));
  const cleanParentId =
    isDelete || cleanChildIds.length > 0
      ? undefined
      : savedVenue.parentHallId && savedVenue.parentHallId !== targetId
      ? savedVenue.parentHallId
      : undefined;

  const baseList = isDelete
    ? venues.filter((v) => v.id !== targetId)
    : venues.some((v) => v.id === targetId)
    ? venues.map((v) =>
        v.id === targetId
          ? {
              ...savedVenue,
              parentHallId: cleanParentId,
              childHallIds: cleanChildIds.length > 0 ? cleanChildIds : undefined,
            }
          : v
      )
    : [
        ...venues,
        {
          ...savedVenue,
          parentHallId: cleanParentId,
          childHallIds: cleanChildIds.length > 0 ? cleanChildIds : undefined,
        },
      ];

  return baseList.map((hall) => {
    if (hall.id === targetId) return hall;

    let nextParentId = hall.parentHallId;
    let nextChildIds = Array.isArray(hall.childHallIds) ? [...hall.childHallIds] : [];

    // 1. If savedVenue is deleted or no longer lists this hall as a child, clear stale parentHallId
    if (nextParentId === targetId && !cleanChildIds.includes(hall.id)) {
      nextParentId = undefined;
    }

    // 2. If savedVenue IS a Parent listing this hall as a child, attach parentHallId & ensure child has no children of its own
    if (cleanChildIds.includes(hall.id)) {
      nextParentId = targetId;
      nextChildIds = [];
    }

    // 3. Remove targetId from other halls' childHallIds unless this hall is targetId's chosen parent
    if (hall.id === cleanParentId) {
      if (!nextChildIds.includes(targetId)) {
        nextChildIds.push(targetId);
      }
      // A parent cannot itself be a child
      nextParentId = undefined;
    } else if (nextChildIds.includes(targetId)) {
      nextChildIds = nextChildIds.filter((cid) => cid !== targetId);
    }

    return {
      ...hall,
      parentHallId: nextParentId || undefined,
      childHallIds: nextChildIds.length > 0 ? Array.from(new Set(nextChildIds)) : undefined,
    };
  });
};
