import type { Enquiry, FollowUpChannel, FollowUpItem, UserAccount } from '../types';

export const FOLLOW_UP_CHANNELS: FollowUpChannel[] = [
  'Phone Call',
  'WhatsApp',
  'Email',
  'Site Visit',
];

export const FOLLOW_UP_CLIENT_RESPONSES: string[] = [
  'Interested - Reviewing Quote',
  'Requested Rate Revision',
  'Awaiting Family / Mgmt Approval',
  'Site Visit Scheduled',
  'Ready to Pay Advance',
  'No Response / Callback Requested',
  'Postponed / On Hold',
];

export interface AppendFollowUpInput {
  remark: string;
  channel: FollowUpChannel;
  clientResponse: string;
  nextFollowUpDate: string; // YYYY-MM-DD or '' if closing follow-up cycle
  noFurtherFollowUp?: boolean;
}

export interface FollowUpDueState {
  status: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'CLOSED' | 'UNSCHEDULED';
  label: string;
  daysDelta: number;
}

/**
 * Hydrates a clean chronological follow-up log from modern followUps or legacy followUp1/2/3 fields.
 */
export function hydrateChronologicalFollowUps(enquiry?: Partial<Enquiry> | null): FollowUpItem[] {
  if (!enquiry) return [];

  if (Array.isArray(enquiry.followUps) && enquiry.followUps.length > 0) {
    return enquiry.followUps
      .filter(fu => Boolean((fu.remark && fu.remark.trim()) || fu.isLocked || fu.loggedAt))
      .map((fu, idx) => ({
        ...fu,
        id: fu.id || `fu-${idx + 1}`,
        index: idx + 1,
        date: fu.date || '',
        remark: (fu.remark || '').trim(),
        nextFollowUpDate: fu.nextFollowUpDate ?? (fu.isLocked ? '' : fu.date || ''),
        isLocked: fu.isLocked ?? Boolean(fu.loggedAt || (fu.remark && fu.remark.trim())),
      }));
  }

  const migrated: FollowUpItem[] = [];
  const legacyPairs: Array<{ date?: string; remark?: string }> = [
    { date: enquiry.followUp1Date, remark: enquiry.remarks1 },
    { date: enquiry.followUp2Date, remark: enquiry.remarks2 },
    { date: enquiry.followUp3Date, remark: enquiry.remarks3 },
  ];

  legacyPairs.forEach((pair, idx) => {
    const cleanRemark = (pair.remark || '').trim();
    if (!cleanRemark) return;
    migrated.push({
      id: `fu-legacy-${idx + 1}`,
      index: migrated.length + 1,
      date: enquiry.enquiryDate || pair.date || '',
      remark: cleanRemark,
      nextFollowUpDate: pair.date || '',
      loggedBy: enquiry.accountHandler || enquiry.createdBy || 'Sales Team',
      isLocked: true,
    });
  });

  // If enquiry has initial remarks & a legacy followUp1Date but zero milestone remarks, preserve Entry #1
  if (migrated.length === 0 && (enquiry.remarks?.trim() || enquiry.followUp1Date)) {
    const cleanInit = (enquiry.remarks || '').trim();
    if (cleanInit) {
      migrated.push({
        id: 'fu-initial-1',
        index: 1,
        date: enquiry.enquiryDate || '',
        remark: cleanInit,
        channel: 'Phone Call',
        clientResponse: 'Interested - Reviewing Quote',
        nextFollowUpDate: enquiry.noFollowUpRequired ? '' : enquiry.followUp1Date || '',
        loggedAt: enquiry.createdAt,
        loggedBy: enquiry.accountHandler || enquiry.createdBy || 'Sales Desk',
        isLocked: true,
      });
    }
  }

  return migrated;
}

/**
 * Resolves the single authoritative active Next Follow-Up Date (YYYY-MM-DD) for an enquiry.
 * Returns '' when follow-up is closed / disabled.
 */
export function getActiveNextFollowUpDate(
  enquiry?: Partial<Enquiry> | null
): string {
  if (!enquiry || enquiry.noFollowUpRequired) return '';

  if (enquiry.nextFollowUpDate !== undefined) {
    return enquiry.nextFollowUpDate || '';
  }

  if (Array.isArray(enquiry.followUps) && enquiry.followUps.length > 0) {
    const last = enquiry.followUps[enquiry.followUps.length - 1];
    if (last.nextFollowUpDate !== undefined) {
      return last.nextFollowUpDate || '';
    }
    if (last.date) return last.date;
  }

  return enquiry.followUp3Date || enquiry.followUp2Date || enquiry.followUp1Date || '';
}

/**
 * Evaluates whether the active next follow-up date is Overdue, Due Today, Upcoming, Closed, or Unscheduled.
 */
export function getFollowUpDueState(
  nextDate: string | undefined,
  todayStr: string,
  noFollowUpRequired?: boolean
): FollowUpDueState {
  if (noFollowUpRequired) {
    return { status: 'CLOSED', label: 'No Follow-Up Required', daysDelta: 0 };
  }
  const cleanDate = (nextDate || '').trim();
  if (!cleanDate) {
    return { status: 'UNSCHEDULED', label: 'No Next Follow-Up Scheduled', daysDelta: 0 };
  }

  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const targetMs = new Date(`${cleanDate}T00:00:00`).getTime();
  const diffDays = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      status: 'OVERDUE',
      label: `Overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`,
      daysDelta: diffDays,
    };
  }
  if (diffDays === 0) {
    return { status: 'DUE_TODAY', label: 'Due Today', daysDelta: 0 };
  }
  return {
    status: 'UPCOMING',
    label: `Scheduled in ${diffDays} day${diffDays === 1 ? '' : 's'}`,
    daysDelta: diffDays,
  };
}

/**
 * Appends a new immutable, timestamped, staff-attributed FollowUpItem to the chronological list.
 */
export function appendImmutableFollowUpEntry(
  existingList: FollowUpItem[],
  input: AppendFollowUpInput,
  actor?: Partial<UserAccount> | null,
  nowIso: string = new Date().toISOString()
): { ok: true; nextList: FollowUpItem[]; entry: FollowUpItem; nextFollowUpDate: string } | { ok: false; error: string } {
  const cleanRemark = (input.remark || '').trim();
  if (!cleanRemark) {
    return { ok: false, error: 'Please enter follow-up remarks before logging.' };
  }

  const resolvedNextDate = input.noFurtherFollowUp ? '' : (input.nextFollowUpDate || '').trim();
  if (!input.noFurtherFollowUp && !resolvedNextDate) {
    return {
      ok: false,
      error: 'Please select the Next Follow-Up Date or mark No Further Follow-Up Required.',
    };
  }

  const loggedDate = nowIso.slice(0, 10);
  const entry: FollowUpItem = {
    id: `fu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    index: existingList.length + 1,
    date: loggedDate,
    remark: cleanRemark,
    channel: input.channel,
    clientResponse: input.clientResponse,
    nextFollowUpDate: resolvedNextDate,
    loggedAt: nowIso,
    loggedBy: actor?.name || actor?.username || 'Banquet Sales Staff',
    loggedByRole: actor?.designation || actor?.role || 'Sales',
    isLocked: true,
  };

  return {
    ok: true,
    nextList: [...existingList, entry],
    entry,
    nextFollowUpDate: resolvedNextDate,
  };
}

/**
 * Produces synchronized modern + legacy follow-up fields for persisting onto Enquiry
 * so Dashboard alerts, Follow-Up Command Center, CSV exports, and PDFs stay aligned.
 */
export function buildFollowUpSyncPayload(
  followUps: FollowUpItem[],
  noFollowUpRequired: boolean,
  explicitNextDate?: string
): Pick<
  Enquiry,
  | 'followUps'
  | 'nextFollowUpDate'
  | 'followUp1Date'
  | 'followUp2Date'
  | 'followUp3Date'
  | 'remarks1'
  | 'remarks2'
  | 'remarks3'
  | 'noFollowUpRequired'
> {
  const cleanList = followUps.map((item, idx) => ({
    ...item,
    index: idx + 1,
    remark: (item.remark || '').trim(),
  }));

  const latest = cleanList[cleanList.length - 1];
  const activeNextDate = noFollowUpRequired
    ? ''
    : (explicitNextDate !== undefined
        ? explicitNextDate
        : latest?.nextFollowUpDate ?? '') || '';

  return {
    followUps: cleanList,
    nextFollowUpDate: activeNextDate,
    // Keep followUp1Date aligned with activeNextDate for legacy views & clear stale followUp2/3 dates
    followUp1Date: activeNextDate,
    followUp2Date: '',
    followUp3Date: '',
    remarks1: cleanList[0]?.remark || '',
    remarks2: cleanList[1]?.remark || '',
    remarks3: cleanList[2]?.remark || '',
    noFollowUpRequired,
  };
}

export function formatFollowUpTimestamp(isoOrDate?: string): string {
  if (!isoOrDate) return '-';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  if (isoOrDate.length <= 10) {
    return parsed.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
