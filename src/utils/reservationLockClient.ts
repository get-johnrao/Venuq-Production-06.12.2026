import { Enquiry, HallAllocationKind, UserAccount, VenueHall } from '../types';
import {
  ConflictCandidateInput,
  expandBookingHallAllocations,
  getBookingStatusTier,
  isBookingInactive,
} from './conflictEngine';

export interface ServerSlotLockWindow {
  eventDate?: string;
  hallId: string;
  hallName: string;
  startMinutes: number;
  endMinutes: number;
  turnaroundEndMinutes: number;
  allocationKind: HallAllocationKind;
  sourceHallName: string;
}

export interface ServerSlotLockPayload {
  bookingId: string;
  refNo: string;
  guestName: string;
  eventDate: string;
  status: string;
  tier: 'CONFIRMED' | 'TENTATIVE';
  windows: ServerSlotLockWindow[];
}

export interface ServerLockConflictInfo {
  blockingEnquiryId: string;
  blockingRefNo: string;
  blockingGuestName: string;
  blockingStatus: string;
  blockingTier: 'CONFIRMED' | 'TENTATIVE';
  conflictingHallId: string;
  conflictingHallName: string;
  relationshipReason: string;
  occupiedWindowLabel: string;
  isTurnaroundOnlyOverlap: boolean;
  message: string;
}

export interface ServerLockResult {
  ok: boolean;
  conflict?: ServerLockConflictInfo;
  tentativeWarning?: ServerLockConflictInfo;
  error?: string;
  offlineFallback?: boolean;
}

interface LocalReservationRecord extends ServerSlotLockPayload {
  updatedAt: number;
  lockedByUser?: string;
}

const LOCAL_LOCKS_PREFIX = 'venuq_local_v1_reservation_locks_';
const memoryFallbackLocks = new Map<string, Map<string, LocalReservationRecord>>();

const getLocksStorageKey = (unitCode: string): string =>
  `${LOCAL_LOCKS_PREFIX}${unitCode.trim().toUpperCase()}`;

const readUnitLockMap = (unitCode: string): Map<string, LocalReservationRecord> => {
  const code = unitCode.trim().toUpperCase();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(getLocksStorageKey(code));
      if (raw) {
        const parsed = JSON.parse(raw) as LocalReservationRecord[];
        if (Array.isArray(parsed)) {
          const map = new Map<string, LocalReservationRecord>();
          for (const rec of parsed) {
            if (rec && rec.bookingId && rec.eventDate && Array.isArray(rec.windows)) {
              map.set(rec.bookingId, rec);
            }
          }
          memoryFallbackLocks.set(code, map);
          return map;
        }
      }
    } catch {
      // Fall through to in-memory map on corrupted localStorage payload
    }
  }
  let mem = memoryFallbackLocks.get(code);
  if (!mem) {
    mem = new Map<string, LocalReservationRecord>();
    memoryFallbackLocks.set(code, mem);
  }
  return mem;
};

const writeUnitLockMap = (unitCode: string, map: Map<string, LocalReservationRecord>): void => {
  const code = unitCode.trim().toUpperCase();
  memoryFallbackLocks.set(code, map);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        getLocksStorageKey(code),
        JSON.stringify(Array.from(map.values()))
      );
    } catch {
      // Ignore storage quota errors; in-memory lock map remains active for session
    }
  }
};

const formatLocalHHMM = (totalMinutes: number): string => {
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

const describeLocalRelation = (
  cand: ServerSlotLockWindow,
  exist: ServerSlotLockWindow,
  isTurnaroundOnly: boolean
): string => {
  const parts: string[] = [];
  if (cand.allocationKind === 'LINKED_PARENT' || exist.allocationKind === 'LINKED_PARENT') {
    parts.push('Linked Combined Ballroom Partition');
  } else if (cand.allocationKind === 'LINKED_CHILD' || exist.allocationKind === 'LINKED_CHILD') {
    parts.push('Linked Divisible Sub-Hall Partition');
  } else if (cand.allocationKind === 'ADDITIONAL_SESSION' || exist.allocationKind === 'ADDITIONAL_SESSION') {
    parts.push('Additional Meal Session Hall');
  } else if (cand.allocationKind === 'ADDITIONAL' || exist.allocationKind === 'ADDITIONAL') {
    parts.push('Additional Hall');
  } else {
    parts.push('Primary Hall');
  }
  return parts.join(' · ');
};

const toLocalSlotPayload = (
  candidate: ConflictCandidateInput & { bookingId: string; refNo: string; guestName: string },
  venues: VenueHall[]
): ServerSlotLockPayload => {
  const expanded = expandBookingHallAllocations(candidate, venues);
  const tier = getBookingStatusTier(
    candidate.status,
    candidate.finalStatus,
    candidate.isFpPublished,
    candidate.fpReleased
  );
  return {
    bookingId: candidate.bookingId,
    refNo: candidate.refNo,
    guestName: candidate.guestName,
    eventDate: candidate.eventDate,
    status: String(candidate.status || 'Portfolio Created'),
    tier,
    windows: expanded.map((w) => ({
      eventDate: w.eventDate || candidate.eventDate,
      hallId: w.hallId,
      hallName: w.hallName,
      startMinutes: w.startMinutes,
      endMinutes: w.endMinutes,
      turnaroundEndMinutes: w.turnaroundEndMinutes,
      allocationKind: w.allocationKind,
      sourceHallName: w.sourceHallName,
    })),
  };
};

/**
 * Synchronizes active unit bookings into the browser localStorage reservation lock registry.
 * 100% offline standalone — zero network/API calls.
 */
export async function syncUnitReservationsToServer(
  unitCode: string,
  actor: UserAccount | null | undefined,
  enquiries: Enquiry[],
  venues: VenueHall[]
): Promise<void> {
  if (!actor || !unitCode || unitCode.toUpperCase() === 'ALL') return;

  const nowMs = Date.now();
  const nextMap = new Map<string, LocalReservationRecord>();

  enquiries
    .filter((e) => !isBookingInactive(e.status, e.finalStatus) && e.hallId && e.eventDate && e.session)
    .forEach((e) => {
      const payload = toLocalSlotPayload(
        {
          ...e,
          bookingId: e.id,
          refNo: e.refNo,
          guestName: e.guestName,
        },
        venues
      );
      if (payload.windows.length > 0) {
        nextMap.set(e.id, {
          ...payload,
          updatedAt: nowMs,
          lockedByUser: actor.username,
        });
      }
    });

  writeUnitLockMap(unitCode, nextMap);
}

/**
 * Atomically checks for overlapping hall/partition/turnaround conflicts against localStorage
 * and acquires the slot reservation lock if clear. Zero network calls.
 */
export async function acquireServerSlotLock(
  unitCode: string,
  actor: UserAccount | null | undefined,
  candidate: ConflictCandidateInput & { bookingId: string; refNo: string; guestName: string },
  venues: VenueHall[]
): Promise<ServerLockResult> {
  if (!actor || !unitCode || unitCode.toUpperCase() === 'ALL') {
    return { ok: true };
  }

  if (isBookingInactive(candidate.status, candidate.finalStatus)) {
    await releaseServerSlotLock(unitCode, actor, candidate.bookingId);
    return { ok: true };
  }

  const payload = toLocalSlotPayload(candidate, venues);
  if (!payload.bookingId || !payload.eventDate || payload.windows.length === 0) {
    return { ok: true };
  }

  const candidateTier: 'CONFIRMED' | 'TENTATIVE' =
    payload.tier === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE';
  const candidateWindows: ServerSlotLockWindow[] = payload.windows.map((w) => {
    const start = Number(w.startMinutes) || 0;
    const end = Math.max(start + 30, Number(w.endMinutes) || start + 60);
    return {
      eventDate: w.eventDate || payload.eventDate,
      hallId: String(w.hallId),
      hallName: String(w.hallName || w.hallId),
      startMinutes: start,
      endMinutes: end,
      turnaroundEndMinutes: end,
      allocationKind: w.allocationKind || 'PRIMARY',
      sourceHallName: String(w.sourceHallName || w.hallName || w.hallId),
    };
  });

  const map = readUnitLockMap(unitCode);
  let firstTentativeWarning: ServerLockConflictInfo | undefined;

  for (const existing of map.values()) {
    if (existing.bookingId === payload.bookingId) continue;

    for (const candWin of candidateWindows) {
      const candDate = candWin.eventDate || payload.eventDate;
      for (const existWin of existing.windows) {
        const existDate = existWin.eventDate || existing.eventDate;
        if (candDate !== existDate) continue;
        if (candWin.hallId !== existWin.hallId) continue;

        // Exact interval overlap check (0-minute gap: back-to-back bookings allowed)
        const directOverlap =
          Math.max(candWin.startMinutes, existWin.startMinutes) <
          Math.min(candWin.endMinutes, existWin.endMinutes);

        if (!directOverlap) continue;

        const isTurnaroundOnly = false;
        const relationshipReason = describeLocalRelation(candWin, existWin, isTurnaroundOnly);
        const occupiedWindowLabel = `${formatLocalHHMM(existWin.startMinutes)}–${formatLocalHHMM(existWin.endMinutes)}`;

        const isHardBlock = existing.tier === 'CONFIRMED' || candidateTier === 'CONFIRMED';

        const partitionNote =
          existWin.allocationKind === 'LINKED_PARENT' || existWin.allocationKind === 'LINKED_CHILD'
            ? ` (linked via ${existWin.sourceHallName})`
            : candWin.allocationKind === 'LINKED_PARENT' || candWin.allocationKind === 'LINKED_CHILD'
            ? ` (linked with ${candWin.sourceHallName})`
            : '';

        const conflictPayload: ServerLockConflictInfo = {
          blockingEnquiryId: existing.bookingId,
          blockingRefNo: existing.refNo,
          blockingGuestName: existing.guestName,
          blockingStatus: existing.status,
          blockingTier: existing.tier,
          conflictingHallId: candWin.hallId,
          conflictingHallName: candWin.hallName,
          relationshipReason,
          occupiedWindowLabel,
          isTurnaroundOnlyOverlap: isTurnaroundOnly,
          message: isHardBlock
            ? `Slot Lock Rejected on ${candWin.hallName}${partitionNote}: Booking Ref #${existing.refNo} (${existing.guestName} · ${existing.status}) already holds ${occupiedWindowLabel}.`
            : `Tentative hold active on ${candWin.hallName}${partitionNote}: Ref #${existing.refNo} (${existing.guestName}) holds ${occupiedWindowLabel}. Saving as Waitlisted Tentative.`,
        };

        if (isHardBlock) {
          return {
            ok: false,
            conflict: conflictPayload,
            error: conflictPayload.message,
          };
        } else if (!firstTentativeWarning) {
          firstTentativeWarning = conflictPayload;
        }
      }
    }
  }

  // Commit slot lock to localStorage
  map.set(payload.bookingId, {
    bookingId: payload.bookingId,
    refNo: String(payload.refNo || 'PENDING'),
    guestName: String(payload.guestName || 'Guest'),
    eventDate: payload.eventDate,
    status: String(payload.status || 'Portfolio Created'),
    tier: candidateTier,
    windows: candidateWindows,
    updatedAt: Date.now(),
    lockedByUser: actor.username,
  });
  writeUnitLockMap(unitCode, map);

  return {
    ok: true,
    tentativeWarning: firstTentativeWarning,
  };
}

/**
 * Releases a slot reservation lock in localStorage when a booking is Cancelled, Postponed, or Deleted.
 */
export async function releaseServerSlotLock(
  unitCode: string,
  actor: UserAccount | null | undefined,
  bookingId: string
): Promise<void> {
  if (!actor || !unitCode || !bookingId || unitCode.toUpperCase() === 'ALL') return;
  const map = readUnitLockMap(unitCode);
  if (map.delete(bookingId)) {
    writeUnitLockMap(unitCode, map);
  }
}
