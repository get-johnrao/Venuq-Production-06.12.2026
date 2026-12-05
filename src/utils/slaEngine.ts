import { DepartmentKey, Enquiry, UserAccount } from '../types';
import { getFPAckSummary, isManagerLevelUser, mapDepartmentToFPAckKey } from './rbacPolicy';

export type SLACheckpointId =
  | 'T_72H'
  | 'T_24H_ESCALATION'
  | 'T_4H'
  | 'T_2H'
  | 'T_30M';

export type SLACheckpointState = 'upcoming' | 'active' | 'cleared' | 'escalated' | 'elapsed';

export interface SLACheckpointEvaluation {
  id: SLACheckpointId;
  offsetLabel: string; // e.g., 'T-72 Hours', 'T-24 Hours Escalation'
  shortTag: string; // e.g., 'T-72h', 'T-24h ESC', 'T-4h', 'T-2h', 'T-30m'
  title: string;
  description: string;
  targetDepartments: DepartmentKey[];
  targetAudienceLabel: string;
  triggerBeforeMinutes: number;
  state: SLACheckpointState;
  severity: 'info' | 'warning' | 'critical';
  isTriggeredNow: boolean;
}

export const SLA_DEADLINE_HOURS = 72;
export const SLA_DEADLINE_MINUTES = SLA_DEADLINE_HOURS * 60;

export interface BookingSLASnapshot {
  eventStart: Date;
  eventEnd: Date;
  slaDeadlineAt: Date;
  minutesToStart: number;
  hoursToStart: number;
  minutesToDeadline: number;
  daysToDeadline: number;
  isWithin72Hours: boolean;
  countdownLabel: string;
  compactBadgeLabel: string;
  isLive: boolean;
  isCompleted: boolean;
  isCancelled: boolean;
  isConfirmed: boolean;
  isPublished: boolean;
  hasDepositCleared: boolean;
  isUnpublishedEscalated: boolean;
  checkpoints: SLACheckpointEvaluation[];
  activeTriggeredCheckpoints: SLACheckpointEvaluation[];
}

export interface ManagerAlertItem {
  id: string;
  category: 'FP_REACK' | 'SLA_ESCALATION' | 'SLA_REMINDER';
  severity: 'critical' | 'warning' | 'info';
  badgeLabel: string;
  title: string;
  detail: string;
  countdownLabel: string;
  enquiry: Enquiry;
  targetDepartments: DepartmentKey[];
  sortWeight: number;
  minutesToStart: number;
}

const CANCELLED_STATUSES = new Set(['Cancelled', 'Postponed', 'Lost']);
const CONFIRMED_STATUSES = new Set([
  'Confirmed',
  'Advance Paid (EXCLUSIVE LOCK)',
  'Balance Paid',
  'Function Completed',
  'Function Completed and Gift Sent',
]);

export const isBookingConfirmed = (enquiry: Enquiry): boolean => {
  return (
    CONFIRMED_STATUSES.has(enquiry.status) ||
    enquiry.finalStatus === 'Confirmed' ||
    enquiry.finalStatus === 'Exclusive Lock' ||
    enquiry.finalStatus === 'Completed'
  );
};

export const isBookingCancelled = (enquiry: Enquiry): boolean => {
  return CANCELLED_STATUSES.has(enquiry.status) || enquiry.finalStatus === 'Cancelled';
};

/**
 * Parses booking start & end timestamps from `eventDate` (YYYY-MM-DD) and `session` (e.g., "09:00-18:00").
 */
export const parseBookingEventTimes = (
  enquiry: Pick<Enquiry, 'eventDate' | 'session'>
): { eventStart: Date; eventEnd: Date } => {
  const datePart = enquiry.eventDate || new Date().toISOString().split('T')[0];
  const [yStr, mStr, dStr] = datePart.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = (Number(mStr) || 1) - 1;
  const day = Number(dStr) || 1;

  let startHour = 9;
  let startMin = 0;
  let endHour = 18;
  let endMin = 0;

  const session = (enquiry.session || '').trim();
  const timeMatch = session.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–to]+\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i
  );
  if (timeMatch) {
    let sh = Math.min(23, Math.max(0, Number(timeMatch[1])));
    const sm = Math.min(59, Math.max(0, Number(timeMatch[2])));
    const startMeridiem = (timeMatch[3] || '').toUpperCase();
    if (startMeridiem === 'PM' && sh < 12) sh += 12;
    if (startMeridiem === 'AM' && sh === 12) sh = 0;

    let eh = Math.min(23, Math.max(0, Number(timeMatch[4])));
    const em = Math.min(59, Math.max(0, Number(timeMatch[5])));
    const endMeridiem = (timeMatch[6] || '').toUpperCase();
    if (endMeridiem === 'PM' && eh < 12) eh += 12;
    if (endMeridiem === 'AM' && eh === 12) eh = 0;

    startHour = sh;
    startMin = sm;
    endHour = eh;
    endMin = em;
  } else if (/evening|dinner|night/i.test(session)) {
    startHour = 17;
    endHour = 23;
  } else if (/afternoon|lunch/i.test(session)) {
    startHour = 13;
    endHour = 19;
  } else if (/morning|breakfast/i.test(session)) {
    startHour = 7;
    endHour = 12;
  }

  const eventStart = new Date(year, month, day, startHour, startMin, 0, 0);
  const eventEnd = new Date(year, month, day, endHour, endMin, 0, 0);
  if (eventEnd <= eventStart) {
    eventEnd.setHours(eventStart.getHours() + 4);
  }

  return { eventStart, eventEnd };
};

export const formatCountdownToStart = (minutesToStart: number, isLive: boolean, isCompleted: boolean): string => {
  if (isCompleted) return 'Completed';
  if (isLive) return 'LIVE NOW';
  if (minutesToStart <= 0) return 'Starting';

  // Count 72 hours prior to event start as the 0-hour deadline until entering the 72h window
  if (minutesToStart > SLA_DEADLINE_MINUTES) {
    const minutesToDeadline = minutesToStart - SLA_DEADLINE_MINUTES;
    const daysToDeadline = Math.ceil(minutesToDeadline / (60 * 24));
    return daysToDeadline === 1 ? '1 Day to 72h Cutoff' : `${daysToDeadline} Days to 72h Cutoff`;
  }

  const totalMins = Math.ceil(minutesToStart);
  const totalHours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${String(totalHours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m left`;
};

export const formatCompactCountdownBadge = (minutesToStart: number, isLive: boolean, isCompleted: boolean): string => {
  if (isCompleted) return '';
  if (isLive) return 'LIVE';
  if (minutesToStart <= 0) return 'NOW';

  if (minutesToStart > SLA_DEADLINE_MINUTES) {
    const minutesToDeadline = minutesToStart - SLA_DEADLINE_MINUTES;
    const daysToDeadline = Math.ceil(minutesToDeadline / (60 * 24));
    return `${daysToDeadline}d`;
  }

  const totalMins = Math.ceil(minutesToStart);
  const totalHours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${String(totalHours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
};

/**
 * Evaluates all automated SLA countdown timers & escalation rules for a single booking relative to `now`.
 * - Outside 72 hours: counts down in Days treating 72 hours before event start as the 0-hour deadline.
 * - Inside 72 hours: switches automatically to live hours/minutes countdown with active milestones.
 */
export const evaluateBookingSLA = (enquiry: Enquiry, now: Date = new Date()): BookingSLASnapshot => {
  const { eventStart, eventEnd } = parseBookingEventTimes(enquiry);
  const slaDeadlineAt = new Date(eventStart.getTime() - SLA_DEADLINE_MINUTES * 60000);
  const diffMs = eventStart.getTime() - now.getTime();
  const minutesToStart = diffMs / 60000;
  const hoursToStart = minutesToStart / 60;
  const minutesToDeadline = Math.max(0, minutesToStart - SLA_DEADLINE_MINUTES);
  const daysToDeadline =
    minutesToStart > SLA_DEADLINE_MINUTES ? Math.ceil((minutesToStart - SLA_DEADLINE_MINUTES) / (60 * 24)) : 0;

  const isCancelled = isBookingCancelled(enquiry);
  const isCompleted = !isCancelled && now.getTime() > eventEnd.getTime();
  const isLive = !isCancelled && now.getTime() >= eventStart.getTime() && now.getTime() <= eventEnd.getTime();
  const isWithin72Hours = !isCancelled && !isCompleted && minutesToStart <= SLA_DEADLINE_MINUTES;
  const isConfirmed = isBookingConfirmed(enquiry);
  const isPublished = Boolean(enquiry.isFpPublished || enquiry.fpReleased);
  const hasDepositCleared = Boolean(
    (enquiry.advancePaidAmount || 0) > 0 ||
      (enquiry.advanceAmount || 0) > 0 ||
      enquiry.btcAuthorized ||
      enquiry.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
      enquiry.status === 'Balance Paid'
  );

  const inPreEventWindow = !isCancelled && !isCompleted;

  // 1. T-72 Hours: Confirm Confirmed status and advance deposit clearance
  const t72Reached = inPreEventWindow && minutesToStart <= 72 * 60 && minutesToStart > 0;
  const t72Cleared = isConfirmed && hasDepositCleared;
  const t72State: SLACheckpointState = isCompleted
    ? 'elapsed'
    : t72Cleared && t72Reached
    ? 'cleared'
    : t72Reached
    ? 'active'
    : t72Cleared
    ? 'cleared'
    : 'upcoming';

  // 2. T-24 Hours Escalation Rule: If Confirmed booking is still NOT Published by T-24h -> escalate to GM & SALES_MGR
  const isUnpublishedEscalated =
    inPreEventWindow &&
    isConfirmed &&
    !isPublished &&
    minutesToStart <= 24 * 60;

  const t24State: SLACheckpointState = isCompleted
    ? 'elapsed'
    : isPublished
    ? 'cleared'
    : isUnpublishedEscalated
    ? 'escalated'
    : 'upcoming';

  // 3. T-4 Hours: Housekeeping (cleaning, flower arrangement, aroma) & F&B Service Team Leader (furniture layout per FP diagram)
  const t4Reached = inPreEventWindow && isPublished && minutesToStart <= 4 * 60 && minutesToStart > -60;
  const t4State: SLACheckpointState = isCompleted
    ? 'elapsed'
    : t4Reached
    ? 'active'
    : 'upcoming';

  // 4. T-2 Hours: Engineering (sound, lighting, HVAC, electrical loads) & IT Ops (activate e-displays and Wi-Fi)
  const t2Reached = inPreEventWindow && isPublished && minutesToStart <= 2 * 60 && minutesToStart > -60;
  const t2State: SLACheckpointState = isCompleted
    ? 'elapsed'
    : t2Reached
    ? 'active'
    : 'upcoming';

  // 5. T-30 Minutes: Kitchen (Food Production) & F&B Service joint taste, line, and allergen verification
  const t30Reached = inPreEventWindow && isPublished && minutesToStart <= 30 && minutesToStart > -30;
  const t30State: SLACheckpointState = isCompleted
    ? 'elapsed'
    : t30Reached
    ? 'active'
    : 'upcoming';

  const checkpoints: SLACheckpointEvaluation[] = [
    {
      id: 'T_72H',
      offsetLabel: '72h Cutoff',
      shortTag: '72h',
      title: 'Confirmed Status & Advance Deposit Clearance',
      description: t72Cleared
        ? 'Booking Confirmed and advance deposit / BTC authorization cleared.'
        : 'Confirm booking Confirmed status and verify advance deposit clearance at the 72-hour cutoff.',
      targetDepartments: ['MANAGEMENT', 'BANQUET_SALES', 'ACCOUNTS'],
      targetAudienceLabel: 'GM · Sales Manager · Accounts Manager',
      triggerBeforeMinutes: 72 * 60,
      state: t72State,
      severity: t72Reached && !t72Cleared ? 'warning' : 'info',
      isTriggeredNow: t72Reached && !t72Cleared,
    },
    {
      id: 'T_24H_ESCALATION',
      offsetLabel: '24h Escalation',
      shortTag: '24h ESC',
      title: 'Un-Published Confirmed Booking Escalation',
      description: isPublished
        ? 'Function Prospectus Published ahead of the 24-hour operational cutoff.'
        : isUnpublishedEscalated
        ? 'ESCALATION: Confirmed booking is still NOT Published within 24 hours of event start — immediate action required by GM (Admin) & SALES_MGR (Editor).'
        : 'Escalates automatically to GM (Admin) & SALES_MGR (Editor) if Confirmed booking remains Un-Published within 24 hours.',
      targetDepartments: ['MANAGEMENT', 'BANQUET_SALES'],
      targetAudienceLabel: 'GM (Admin) · SALES_MGR (Editor)',
      triggerBeforeMinutes: 24 * 60,
      state: t24State,
      severity: isUnpublishedEscalated ? 'critical' : 'info',
      isTriggeredNow: isUnpublishedEscalated,
    },
    {
      id: 'T_4H',
      offsetLabel: '4h Prep',
      shortTag: '4h',
      title: 'Hall Preparation, Floral Aroma & Furniture Layout',
      description:
        'Automated reminder: Housekeeping (cleaning, flower arrangement, aroma) & F&B Service Team Leader (furniture layout per FP diagram).',
      targetDepartments: ['HOUSEKEEPING', 'FB_SERVICE'],
      targetAudienceLabel: 'Housekeeping · F&B Service Manager',
      triggerBeforeMinutes: 4 * 60,
      state: t4State,
      severity: t4Reached ? 'warning' : 'info',
      isTriggeredNow: t4Reached,
    },
    {
      id: 'T_2H',
      offsetLabel: '2h AV & IT',
      shortTag: '2h',
      title: 'AV, Lighting, HVAC, Power & IT E-Displays',
      description:
        'Automated reminder: Engineering (sound, lighting, HVAC, electrical loads) & IT Ops (activate e-displays and Wi-Fi).',
      targetDepartments: ['ENGINEERING', 'IT_OPS'],
      targetAudienceLabel: 'Engineering · IT Ops',
      triggerBeforeMinutes: 2 * 60,
      state: t2State,
      severity: t2Reached ? 'warning' : 'info',
      isTriggeredNow: t2Reached,
    },
    {
      id: 'T_30M',
      offsetLabel: '30m Check',
      shortTag: '30m',
      title: 'Joint Taste, Line & Allergen Verification',
      description:
        'Automated reminder: Food Production (Kitchen) & F&B Service joint taste, buffet line, and allergen verification.',
      targetDepartments: ['KITCHEN_PRODUCTION', 'FB_SERVICE'],
      targetAudienceLabel: 'Food Production · F&B Service Manager',
      triggerBeforeMinutes: 30,
      state: t30State,
      severity: t30Reached ? 'critical' : 'info',
      isTriggeredNow: t30Reached,
    },
  ];

  const activeTriggeredCheckpoints = checkpoints.filter((c) => c.isTriggeredNow);

  return {
    eventStart,
    eventEnd,
    slaDeadlineAt,
    minutesToStart,
    hoursToStart,
    minutesToDeadline,
    daysToDeadline,
    isWithin72Hours,
    countdownLabel: formatCountdownToStart(minutesToStart, isLive, isCompleted),
    compactBadgeLabel: formatCompactCountdownBadge(minutesToStart, isLive, isCompleted),
    isLive,
    isCompleted,
    isCancelled,
    isConfirmed,
    isPublished,
    hasDepositCleared,
    isUnpublishedEscalated,
    checkpoints,
    activeTriggeredCheckpoints,
  };
};

const isAlertRelevantToManager = (
  user: UserAccount,
  targetDepartments: DepartmentKey[]
): boolean => {
  if (user.role === 'SuperAdmin' || user.role === 'Admin') return true;
  if (!user.department) return true;
  return targetDepartments.includes(user.department);
};

/**
 * Computes active Manager-only alerts across the current unit's bookings:
 * 1. Post-Publish 'FP Updated — Re-Acknowledgment Required' alerts (HOD / Manager approval pending)
 * 2. T-24 Hours Un-Published Confirmed booking escalations (GM & SALES_MGR)
 * 3. Active automated SLA countdown reminders (T-72h, T-4h, T-2h, T-30m)
 * Returns an empty array for non-Manager user IDs.
 */
export const computeManagerAlertsForUnit = (
  enquiries: Enquiry[],
  currentUser: UserAccount | null | undefined,
  now: Date = new Date()
): ManagerAlertItem[] => {
  if (!currentUser || !isManagerLevelUser(currentUser)) return [];

  const alerts: ManagerAlertItem[] = [];
  const userAckKey = mapDepartmentToFPAckKey(currentUser.department);
  const isExecutiveOverview = currentUser.role === 'SuperAdmin' || currentUser.role === 'Admin';

  enquiries.forEach((enq) => {
    if (isBookingCancelled(enq)) return;
    const sla = evaluateBookingSLA(enq, now);
    if (sla.isCompleted) return;

    // 2. Automated SLA Checkpoints & T-24h Escalation
    sla.activeTriggeredCheckpoints.forEach((cp) => {
      if (!isAlertRelevantToManager(currentUser, cp.targetDepartments)) return;

      const isEscalation = cp.id === 'T_24H_ESCALATION';
      alerts.push({
        id: `sla-${cp.id}-${enq.id}`,
        category: isEscalation ? 'SLA_ESCALATION' : 'SLA_REMINDER',
        severity: cp.severity,
        badgeLabel: cp.shortTag,
        title: isEscalation
          ? `24h Un-Published Escalation (#${enq.refNo})`
          : `${cp.offsetLabel}: ${cp.title} (#${enq.refNo})`,
        detail: `${enq.guestName} · ${enq.hallName} (${enq.eventDate} ${enq.session}) — ${cp.description}`,
        countdownLabel: sla.countdownLabel,
        enquiry: enq,
        targetDepartments: cp.targetDepartments,
        sortWeight: isEscalation ? 1 : cp.severity === 'critical' ? 2 : 3,
        minutesToStart: sla.minutesToStart,
      });
    });
  });

  return alerts.sort((a, b) => {
    if (a.sortWeight !== b.sortWeight) return a.sortWeight - b.sortWeight;
    return a.minutesToStart - b.minutesToStart;
  });
};
