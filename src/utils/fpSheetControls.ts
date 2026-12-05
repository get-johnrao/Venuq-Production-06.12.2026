import type { Enquiry } from '../types';

export interface FPReleaseGateResult {
  canReleaseFP: boolean;
  isAdvancePaidOrConfirmed: boolean;
  isBtcAuthorized: boolean;
  lockedReason: string;
}

export type FPPublishActionMode =
  | 'published'
  | 'ready'
  | 'locked_release_gate'
  | 'hidden';

export interface FPPublishActionState {
  mode: FPPublishActionMode;
  label: string;
  tooltip: string;
}

export type FPHeaderExportMode = 'dropdown' | 'print_only';

export interface FPUnifiedStatusSummary {
  primaryLabel: string;
  secondaryNote: string;
  tone: 'sky' | 'amber' | 'slate' | 'emerald';
  showReleaseGateNote: boolean;
  releaseGateShortLabel: string;
}

export const FP_RELEASE_GATE_LOCKED_REASON =
  'Official FP release requires Advance Payment posting or Bill to Company (BTC) Credit Authorization.';

/**
 * Evaluates whether the Inter-Department Release Gate is satisfied on the live enquiry.
 */
export function evaluateFPReleaseGate(enquiry: Enquiry): FPReleaseGateResult {
  const isAdvancePaidOrConfirmed = Boolean(
    (enquiry.advancePaidAmount && enquiry.advancePaidAmount > 0) ||
      (enquiry.paymentReceipts && enquiry.paymentReceipts.length > 0) ||
      enquiry.status === 'Confirmed' ||
      enquiry.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
      enquiry.finalStatus === 'Confirmed' ||
      enquiry.finalStatus === 'Exclusive Lock'
  );
  const isBtcAuthorized = Boolean(enquiry.btcAuthorized);
  const canReleaseFP = isAdvancePaidOrConfirmed || isBtcAuthorized;

  return {
    canReleaseFP,
    isAdvancePaidOrConfirmed,
    isBtcAuthorized,
    lockedReason: canReleaseFP ? '' : FP_RELEASE_GATE_LOCKED_REASON,
  };
}

/**
 * Resolves the single bottom-footer Publish FP button state so it never contradicts
 * the Inter-Department Release Gate status.
 */
export function resolveFPPublishActionState(params: {
  isAlreadyPublished: boolean;
  canPublishAsOwner: boolean;
  canReleaseFP: boolean;
  lockedReason?: string;
  publishedBy?: string;
}): FPPublishActionState {
  const { isAlreadyPublished, canPublishAsOwner, canReleaseFP, lockedReason, publishedBy } = params;

  if (isAlreadyPublished) {
    return {
      mode: 'published',
      label: 'FP Published',
      tooltip: `Function Prospectus officially published${publishedBy ? ` by ${publishedBy}` : ''}.`,
    };
  }

  if (!canPublishAsOwner) {
    return {
      mode: 'hidden',
      label: '',
      tooltip: '',
    };
  }

  if (!canReleaseFP) {
    return {
      mode: 'locked_release_gate',
      label: 'Publish FP',
      tooltip: lockedReason || FP_RELEASE_GATE_LOCKED_REASON,
    };
  }

  return {
    mode: 'ready',
    label: 'Publish FP',
    tooltip: 'Officially publish Function Prospectus to all hotel departments on the Master Calendar.',
  };
}

/**
 * Determines whether the top header shows the compact Export dropdown (PDF + Print)
 * or collapses cleanly to a single Print button for view-only roles without PDF rights.
 */
export function resolveFPHeaderExportMode(allowDownloadPdf: boolean): FPHeaderExportMode {
  return allowDownloadPdf ? 'dropdown' : 'print_only';
}

/**
 * Merges the Operational Freeze Window countdown and Inter-Department Release Gate
 * into a single concise status strip descriptor.
 */
export function buildFPUnifiedStatusSummary(params: {
  isAlreadyPublished: boolean;
  isWithinFreezeWindow: boolean;
  isPastEvent: boolean;
  diffHours: number;
  freezeHoursPrior: number;
  eventDate: string;
  canReleaseFP: boolean;
}): FPUnifiedStatusSummary {
  const {
    isAlreadyPublished,
    isWithinFreezeWindow,
    isPastEvent,
    diffHours,
    freezeHoursPrior,
    eventDate,
    canReleaseFP,
  } = params;

  let primaryLabel: string;
  if (isAlreadyPublished) {
    const windowText =
      diffHours > 72
        ? `${Math.ceil((diffHours - 72) / 24)} ${Math.ceil((diffHours - 72) / 24) === 1 ? 'Day' : 'Days'} to 72h Cutoff`
        : diffHours > 0
        ? `${diffHours}h remaining`
        : 'Event Day';
    primaryLabel = `Published FP Active on Master Calendar (${windowText})`;
  } else if (isWithinFreezeWindow) {
    primaryLabel = `${freezeHoursPrior}-Hour Operational Window Active (${diffHours > 0 ? `${diffHours}h remaining` : 'Today'} to function)`;
  } else if (isPastEvent) {
    primaryLabel = `Event Completed (${eventDate})`;
  } else if (diffHours > 72) {
    const days = Math.ceil((diffHours - 72) / 24);
    primaryLabel = `${days} ${days === 1 ? 'Day' : 'Days'} to 72-Hour Operational Cutoff`;
  } else {
    primaryLabel = `Operational Readiness Window (${diffHours}h remaining to event start)`;
  }

  const showReleaseGateNote = !isAlreadyPublished && !canReleaseFP;
  const secondaryNote = isAlreadyPublished
    ? 'Post-publish edits require Admin override with a recorded revision reason.'
    : showReleaseGateNote
    ? 'Draft mode — Advance Payment or BTC authorization required before official release.'
    : 'Must be published ahead of the 24-hour operational escalation cutoff.';

  const tone: FPUnifiedStatusSummary['tone'] = isAlreadyPublished
    ? 'sky'
    : isWithinFreezeWindow || showReleaseGateNote
    ? 'amber'
    : isPastEvent
    ? 'slate'
    : 'emerald';

  return {
    primaryLabel,
    secondaryNote,
    tone,
    showReleaseGateNote,
    releaseGateShortLabel: showReleaseGateNote ? 'Release Gate Locked · Draft' : '',
  };
}
