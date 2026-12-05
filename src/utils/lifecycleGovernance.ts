import type { Enquiry, UserAccount } from '../types';
import { parseBookingEventTimes } from './slaEngine';

export type LifecycleStageCode =
  | 'STAGE_0_DRAFT'
  | 'STAGE_1_PROFORMA'
  | 'STAGE_2A_COLLECT_ADVANCE'
  | 'STAGE_2B_VERIFY_ADVANCE'
  | 'STAGE_3_PUBLISH_FP'
  | 'STAGE_4_FINAL_INVOICE'
  | 'STAGE_5_CLOSED';

export type PrimaryLifecycleActionKey =
  | 'save_enquiry'
  | 'send_proforma'
  | 'collect_advance'
  | 'verify_advance'
  | 'publish_fp'
  | 'generate_final_invoice'
  | 'event_closed';

export type ReprintDocumentType =
  | 'ENQUIRY_SUMMARY'
  | 'PROFORMA_INVOICE'
  | 'ADVANCE_RECEIPT'
  | 'PUBLISHED_FP'
  | 'FINAL_TAX_INVOICE';

export interface PrimaryLifecycleActionSpec {
  stage: LifecycleStageCode;
  stageNumber: 0 | 1 | 2 | 3 | 4 | 5;
  actionKey: PrimaryLifecycleActionKey;
  label: string;
  enabled: boolean;
  disabledTooltip?: string;
  authorizedRoleLabel: string;
  tone: 'teal' | 'sky' | 'emerald' | 'amber' | 'indigo' | 'slate';
  isSuperAdminOverride?: boolean;
  requiresEarlyInvoiceOverride?: boolean;
}

export interface FinalInvoiceEligibility {
  eligible: boolean;
  requiresEarlyOverride: boolean;
  isFpPublished: boolean;
  hasFunctionStarted: boolean;
  eventStart: Date | null;
  eventStartDisplay: string;
  scheduledStartLabel: string;
  blockReason?: string;
  reason?: string;
}

export interface ReprintHistoryItem {
  id: ReprintDocumentType;
  label: string;
  stageRequired: 1 | 2 | 3 | 4 | 5;
  subtitle: string;
}

export interface CompletedReprintMenuState {
  disabled: boolean;
  disabledTooltip?: string;
  items: ReprintHistoryItem[];
}

const BANQUET_MANAGER_PATTERN = /\b(banquet\s*manager|banquet\s*mgr|banquet_mgr|tpl-banquet-mgr)\b/i;

/**
 * Tier 1 SuperAdmin (Exclusive Universal Functional Override across unsealed dates inside any specific unit).
 */
export function isSuperAdminUser(
  user?: Pick<UserAccount, 'role'> | null
): boolean {
  if (!user) return false;
  return user.role === 'SuperAdmin';
}

/**
 * Tier 1 (SuperAdmin) & Tier 2 (Admin — GM & IT_OPS):
 * High-level system governance and emergency overrides.
 * Note: Only Tier 1 SuperAdmin holds universal override across specialist lifecycle gates.
 */
export function isTier1OrTier2Governance(
  user?: Pick<UserAccount, 'role' | 'department'> | null
): boolean {
  if (!user) return false;
  return user.role === 'SuperAdmin' || user.role === 'Admin';
}

/**
 * Tier 3 Banquet Manager (Editor with Banquet Manager designation/template).
 */
export function isTier3BanquetManager(
  user?: Pick<
    UserAccount,
    'role' | 'department' | 'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
  > | null
): boolean {
  if (!user || user.role !== 'Editor') return false;
  const descriptor = [
    user.designation || '',
    user.roleTemplateName || '',
    user.roleTemplateId || '',
    user.username || '',
    user.name || '',
  ].join(' ');
  return BANQUET_MANAGER_PATTERN.test(descriptor);
}

/**
 * Tier 3 Sales Manager / Banquet Sales Executive (Editor who is NOT Banquet Manager).
 */
export function isTier3SalesManager(
  user?: Pick<
    UserAccount,
    'role' | 'department' | 'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
  > | null
): boolean {
  if (!user || user.role !== 'Editor') return false;
  return !isTier3BanquetManager(user);
}

/**
 * Tier 3 daily operators (Sales Manager & Banquet Manager).
 */
export function isTier3DailyOperator(
  user?:
    | (Pick<UserAccount, 'role' | 'department'> &
        Partial<
          Pick<
            UserAccount,
            'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
          >
        >)
    | null
): boolean {
  if (!user) return false;
  return user.role === 'Editor';
}

/**
 * Tier 4 Financial Verification: Accounts Manager (ACCOUNTS_MGR).
 */
export function isAccountsManager(
  user?: Pick<UserAccount, 'role' | 'department' | 'roleTemplateId' | 'roleTemplateName' | 'designation'> | null
): boolean {
  if (!user) return false;
  if (user.role === 'Commenter' && user.department === 'ACCOUNTS') return true;
  if (user.role === 'Commenter' && /accounts/i.test(`${user.roleTemplateName || ''} ${user.designation || ''}`)) {
    return true;
  }
  return false;
}

/**
 * Strict View-Only Shift Planning Mode:
 * Kitchen, Housekeeping, Engineering, Front Office, Security, F&B Service floor staff,
 * and all non-commercial department staff.
 */
export function isStrictViewOnlyShiftPlanner(
  user?:
    | (Pick<UserAccount, 'role' | 'department'> &
        Partial<
          Pick<
            UserAccount,
            'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
          >
        >)
    | null
): boolean {
  if (!user) return true;
  if (isTier1OrTier2Governance(user)) return false;
  if (isTier3DailyOperator(user)) return false;
  if (isAccountsManager(user)) return false;
  return true;
}

/**
 * Commercial roles authorized to Download PDF and view full financial + client contact details:
 * Tier 1 SuperAdmin, Tier 2 Admin, Tier 3 Sales Manager & Banquet Manager, and Accounts Manager.
 */
export function canDownloadCommercialPdf(
  user?:
    | (Pick<UserAccount, 'role' | 'department'> &
        Partial<
          Pick<
            UserAccount,
            'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
          >
        >)
    | null
): boolean {
  return Boolean(user) && !isStrictViewOnlyShiftPlanner(user);
}

/**
 * Whether a user can reassign the Account Handler dropdown prior to Publish FP.
 * Authorized: Sales Manager (Tier 3) and Admin / SuperAdmin (Tier 1 & 2) before Publish FP.
 */
export function canEditAccountHandlerField(
  user: Pick<
    UserAccount,
    'role' | 'department' | 'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
  > | null | undefined,
  isFpPublished: boolean
): boolean {
  if (!user || isFpPublished) return false;
  return isTier3SalesManager(user) || isTier1OrTier2Governance(user);
}

/**
 * Whether the logged-in user can use the morphing Edit <-> Save Changes toggle on an existing
 * pre-FP booking in the Booking Workspace.
 * Authorized: Tier 1 SuperAdmin, Tier 2 Admin, and Tier 3 Sales / Banquet Managers (with unit edit scope).
 * Restricted: Accounts Manager (financial verification only) and Strict View-Only Shift Planners.
 */
export function canEditPreFpBooking(
  user:
    | (Pick<UserAccount, 'role' | 'department'> &
        Partial<
          Pick<
            UserAccount,
            'designation' | 'roleTemplateName' | 'roleTemplateId' | 'username' | 'name'
          >
        >)
    | null
    | undefined,
  enquiry: Enquiry | null | undefined,
  options: {
    canEditUnit: boolean;
    isFrozen?: boolean;
    isPastEvent?: boolean;
  }
): boolean {
  if (!user || !enquiry || !enquiry.id) return false;
  if (!options.canEditUnit || options.isFrozen || options.isPastEvent) return false;
  const isPublished = Boolean(
    enquiry.isFpPublished || enquiry.fpReleased || enquiry.finalStatus === 'Published'
  );
  if (isPublished) return false;
  if (enquiry.finalStatus === 'Closed' || enquiry.finalInvoiceGeneratedAt) return false;
  return isTier1OrTier2Governance(user) || isTier3DailyOperator(user);
}

/**
 * Checks whether the logged-in user is the assigned Booking Owner (Sales Manager / Account Handler)
 * authorized to click Publish FP (Stage 3 -> Stage 4).
 */
export function isAssignedBookingOwner(
  user: Pick<
    UserAccount,
    'id' | 'uid' | 'username' | 'name' | 'role' | 'department' | 'designation' | 'roleTemplateName' | 'roleTemplateId'
  > | null | undefined,
  enquiry: Pick<Enquiry, 'accountHandlerId' | 'accountHandler' | 'firstContactPerson'> | null | undefined
): boolean {
  if (!user || !enquiry) return false;
  // Must be Tier 3 Sales Manager (Booking Owner)
  if (!isTier3SalesManager(user)) return false;

  const ownerId = (enquiry.accountHandlerId || '').trim().toLowerCase();
  const ownerName = (enquiry.accountHandler || enquiry.firstContactPerson || '').trim().toLowerCase();

  const userIds = [user.id, user.uid, user.username]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const userName = (user.name || '').trim().toLowerCase();
  const userUsername = (user.username || '').trim().toLowerCase();

  if (ownerId && userIds.includes(ownerId)) return true;
  if (ownerName && (ownerName === userName || ownerName === userUsername)) return true;
  // Match when owner label includes the user's display name (e.g. "Priya Nair (Sales Manager)")
  if (ownerName && userName && (ownerName.includes(userName) || userName.includes(ownerName))) {
    return true;
  }
  return false;
}

/**
 * Dynamic +10% Suggested Expected Pax placeholder helper (never auto-saved).
 */
export function calculateSuggestedExpectedPax(gPax: number): number {
  const clean = Math.max(0, Math.round(Number(gPax) || 0));
  return Math.round(clean * 1.1);
}

/**
 * Non-blocking Minimum Guarantee (MG) warning evaluated on blur or save.
 * Returns null if gPax meets/exceeds MG or is empty/zero.
 */
export function getMinimumGuaranteeWarning(gPax: number, layoutMG: number): string | null {
  const cleanPax = Math.max(0, Number(gPax) || 0);
  const cleanMG = Math.max(0, Number(layoutMG) || 0);
  if (cleanPax > 0 && cleanMG > 0 && cleanPax < cleanMG) {
    return `Note: Entered Pax is below the hall's Minimum Guarantee of ${cleanMG} Pax`;
  }
  return null;
}

/**
 * Resolves the exact sequential lifecycle stage of a booking record.
 */
export function resolveBookingLifecycleStage(enquiry?: Enquiry | null): LifecycleStageCode {
  if (!enquiry || !enquiry.id) {
    return 'STAGE_0_DRAFT';
  }

  const hasFinalTaxInvoice = Boolean(
    enquiry.finalInvoiceGeneratedAt ||
      enquiry.finalStatus === 'Closed' ||
      enquiry.status === 'Function Completed' ||
      enquiry.status === 'Function Completed and Gift Sent' ||
      (enquiry.invoices || []).some(
        (inv) => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void'
      )
  );
  if (hasFinalTaxInvoice) {
    return 'STAGE_5_CLOSED';
  }

  const isPublished = Boolean(
    enquiry.isFpPublished || enquiry.fpReleased || enquiry.finalStatus === 'Published'
  );
  if (isPublished) {
    return 'STAGE_4_FINAL_INVOICE';
  }

  const hasVerifiedAdvance = Boolean(
    enquiry.advanceVerificationStatus === 'Verified' ||
      enquiry.advanceVerifiedAt ||
      enquiry.btcAuthorized ||
      (enquiry.advanceVerificationStatus !== 'Pending Accounts Verification' &&
        (enquiry.status === 'Confirmed' ||
          enquiry.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
          enquiry.status === 'Balance Paid' ||
          enquiry.finalStatus === 'Confirmed' ||
          enquiry.finalStatus === 'Exclusive Lock'))
  );
  if (hasVerifiedAdvance) {
    return 'STAGE_3_PUBLISH_FP';
  }

  const hasPendingAdvance = Boolean(
    enquiry.advanceVerificationStatus === 'Pending Accounts Verification' ||
      (enquiry.paymentReceipts && enquiry.paymentReceipts.length > 0) ||
      (enquiry.advancePaidAmount && enquiry.advancePaidAmount > 0) ||
      (enquiry.advanceAmount && enquiry.advanceAmount > 0)
  );
  if (hasPendingAdvance) {
    return 'STAGE_2B_VERIFY_ADVANCE';
  }

  const hasProformaSent = Boolean(
    enquiry.proformaSentAt ||
      enquiry.status === 'Quote Shared' ||
      enquiry.status === 'Negotiation' ||
      (enquiry.quotationSendHistory && enquiry.quotationSendHistory.length > 0) ||
      (enquiry.invoices || []).some((inv) => inv.invoiceType === 'Proforma')
  );
  if (hasProformaSent) {
    return 'STAGE_2A_COLLECT_ADVANCE';
  }

  return 'STAGE_1_PROFORMA';
}

/**
 * Formats an event start Date cleanly for user-facing lock notices (e.g., "25 Nov 2026 at 18:00").
 */
const formatEventStartForNotice = (eventStart: Date): string => {
  try {
    const datePart = eventStart.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const hh = String(eventStart.getHours()).padStart(2, '0');
    const mm = String(eventStart.getMinutes()).padStart(2, '0');
    return `${datePart} at ${hh}:${mm}`;
  } catch {
    return eventStart.toISOString();
  }
};

/**
 * Platform-wide Final GST Tax Invoice eligibility gate:
 * 1. Function Prospectus (FP) MUST be Published (all roles, including SuperAdmin).
 * 2. Scheduled function MUST have started (now >= eventStart) for Banquet Manager & standard roles.
 * 3. Tier 1 SuperAdmin may override before function start with explicit confirmation (requiresEarlyOverride: true).
 */
export function evaluateFinalInvoiceEligibility(
  enquiry: Enquiry | null | undefined,
  user: UserAccount | null | undefined,
  now: Date = new Date()
): FinalInvoiceEligibility {
  if (!enquiry) {
    const msg = 'Save the booking record before raising a Final GST Tax Invoice.';
    return {
      eligible: false,
      requiresEarlyOverride: false,
      isFpPublished: false,
      hasFunctionStarted: false,
      eventStart: null,
      eventStartDisplay: '',
      scheduledStartLabel: '',
      blockReason: msg,
      reason: msg,
    };
  }

  const isFpPublished = Boolean(
    enquiry.isFpPublished ||
      enquiry.fpReleased ||
      enquiry.finalStatus === 'Published' ||
      enquiry.finalStatus === 'Closed' ||
      (enquiry.fpSendHistory && enquiry.fpSendHistory.length > 0) ||
      (enquiry.beoSendHistory && enquiry.beoSendHistory.length > 0)
  );

  const { eventStart } = parseBookingEventTimes(enquiry);
  const eventStartDisplay = formatEventStartForNotice(eventStart);
  const hasFunctionStarted = Boolean(
    now.getTime() >= eventStart.getTime() ||
      enquiry.status === 'Function Completed' ||
      enquiry.status === 'Function Completed and Gift Sent' ||
      enquiry.finalStatus === 'Completed' ||
      enquiry.finalStatus === 'Closed'
  );

  const isSuperAdmin = isSuperAdminUser(user);
  const isBanquetMgr = isTier3BanquetManager(user);

  if (!isFpPublished) {
    const msg =
      'Final Invoice can only be raised after the Function Prospectus (FP) is published and the function has started.';
    return {
      eligible: false,
      requiresEarlyOverride: false,
      isFpPublished: false,
      hasFunctionStarted,
      eventStart,
      eventStartDisplay,
      scheduledStartLabel: eventStartDisplay,
      blockReason: msg,
      reason: msg,
    };
  }

  if (!isSuperAdmin && !isBanquetMgr) {
    const msg = hasFunctionStarted
      ? 'Authorized exclusively for Tier 3 Banquet Manager.'
      : `Final Invoice unlocks for Tier 3 Banquet Manager once the function starts (${eventStartDisplay}).`;
    return {
      eligible: false,
      requiresEarlyOverride: false,
      isFpPublished: true,
      hasFunctionStarted,
      eventStart,
      eventStartDisplay,
      scheduledStartLabel: eventStartDisplay,
      blockReason: msg,
      reason: msg,
    };
  }

  if (!hasFunctionStarted) {
    if (isSuperAdmin) {
      const overrideMsg = `Scheduled function has not started yet (${eventStartDisplay}). Tier 1 SuperAdmin early-invoice override requires explicit confirmation and audit reason.`;
      return {
        eligible: true,
        requiresEarlyOverride: true,
        isFpPublished: true,
        hasFunctionStarted: false,
        eventStart,
        eventStartDisplay,
        scheduledStartLabel: eventStartDisplay,
        reason: overrideMsg,
      };
    }

    const msg = `Final Invoice can only be raised after the function starts (${eventStartDisplay}).`;
    return {
      eligible: false,
      requiresEarlyOverride: false,
      isFpPublished: true,
      hasFunctionStarted: false,
      eventStart,
      eventStartDisplay,
      scheduledStartLabel: eventStartDisplay,
      blockReason: msg,
      reason: msg,
    };
  }

  return {
    eligible: true,
    requiresEarlyOverride: false,
    isFpPublished: true,
    hasFunctionStarted: true,
    eventStart,
    eventStartDisplay,
    scheduledStartLabel: eventStartDisplay,
  };
}

/**
 * Computes the exact 75% Primary Action Segment state, label, enablement, and role-gated tooltip.
 */
export function getPrimaryLifecycleAction(
  enquiry: Enquiry | null | undefined,
  user: UserAccount | null | undefined,
  now: Date = new Date()
): PrimaryLifecycleActionSpec {
  const stage = resolveBookingLifecycleStage(enquiry);
  const isSuperAdmin = isSuperAdminUser(user);
  const isT3Operator = isTier3DailyOperator(user);
  const isAccounts = isAccountsManager(user);
  const isBanquetMgr = isTier3BanquetManager(user);
  const isOwner = isAssignedBookingOwner(user, enquiry);

  switch (stage) {
    case 'STAGE_0_DRAFT': {
      const enabled = isSuperAdmin || isT3Operator;
      return {
        stage,
        stageNumber: 0,
        actionKey: 'save_enquiry',
        label: 'Save Enquiry',
        enabled,
        disabledTooltip: enabled
          ? undefined
          : 'Authorized exclusively for Tier 3 Sales Manager or Banquet Manager.',
        authorizedRoleLabel: 'Tier 3 Sales Manager / Banquet Manager',
        tone: 'teal',
        isSuperAdminOverride: isSuperAdmin && !isT3Operator,
      };
    }

    case 'STAGE_1_PROFORMA': {
      const enabled = isSuperAdmin || isT3Operator;
      return {
        stage,
        stageNumber: 1,
        actionKey: 'send_proforma',
        label: 'Send Proforma',
        enabled,
        disabledTooltip: enabled
          ? undefined
          : 'Authorized exclusively for Tier 3 Sales Manager or Banquet Manager.',
        authorizedRoleLabel: 'Tier 3 Sales Manager / Banquet Manager',
        tone: 'sky',
        isSuperAdminOverride: isSuperAdmin && !isT3Operator,
      };
    }

    case 'STAGE_2A_COLLECT_ADVANCE': {
      const enabled = isSuperAdmin || isT3Operator;
      return {
        stage,
        stageNumber: 2,
        actionKey: 'collect_advance',
        label: 'Collect Advance',
        enabled,
        disabledTooltip: enabled
          ? undefined
          : 'Authorized exclusively for Tier 3 Sales Manager or Banquet Manager.',
        authorizedRoleLabel: 'Tier 3 Sales Manager / Banquet Manager',
        tone: 'emerald',
        isSuperAdminOverride: isSuperAdmin && !isT3Operator,
      };
    }

    case 'STAGE_2B_VERIFY_ADVANCE': {
      const enabled = isSuperAdmin || isAccounts;
      return {
        stage,
        stageNumber: 2,
        actionKey: 'verify_advance',
        label: enabled ? 'Verify Adv. Payment' : 'BRS Pending',
        enabled,
        disabledTooltip: enabled
          ? undefined
          : 'Awaiting Accounts Manager receipt verification',
        authorizedRoleLabel: 'Accounts Manager (ACCOUNTS_MGR)',
        tone: 'amber',
        isSuperAdminOverride: isSuperAdmin && !isAccounts,
      };
    }

    case 'STAGE_3_PUBLISH_FP': {
      const enabled = isSuperAdmin || isOwner;
      return {
        stage,
        stageNumber: 3,
        actionKey: 'publish_fp',
        label: 'Publish FP',
        enabled,
        disabledTooltip: enabled
          ? undefined
          : `Authorized exclusively for the assigned Booking Owner (${
              enquiry?.accountHandler || 'Sales Manager'
            }).`,
        authorizedRoleLabel: 'Tier 3 Booking Owner (Sales Manager / Account Handler)',
        tone: 'indigo',
        isSuperAdminOverride: isSuperAdmin && !isOwner,
      };
    }

    case 'STAGE_4_FINAL_INVOICE': {
      const eligibility = evaluateFinalInvoiceEligibility(enquiry, user, now);
      return {
        stage,
        stageNumber: 4,
        actionKey: 'generate_final_invoice',
        label: 'Generate Final Invoice',
        enabled: eligibility.eligible,
        disabledTooltip: eligibility.eligible ? undefined : eligibility.blockReason,
        authorizedRoleLabel: 'Tier 3 Banquet Manager (After Function Start)',
        tone: eligibility.requiresEarlyOverride ? 'amber' : 'teal',
        isSuperAdminOverride: (isSuperAdmin && !isBanquetMgr) || eligibility.requiresEarlyOverride,
        requiresEarlyInvoiceOverride: eligibility.requiresEarlyOverride,
      };
    }

    case 'STAGE_5_CLOSED':
    default:
      return {
        stage: 'STAGE_5_CLOSED',
        stageNumber: 5,
        actionKey: 'event_closed',
        label: 'Event Closed',
        enabled: false,
        disabledTooltip: 'Event closed — Final GST Tax Invoice generated.',
        authorizedRoleLabel: 'Closed',
        tone: 'slate',
        isSuperAdminOverride: false,
      };
  }
}

/**
 * Computes the Right 25% Nested History & Reprint Dropdown items strictly from completed stages.
 */
export function getCompletedReprintItems(
  enquiry: Enquiry | null | undefined,
  user: UserAccount | null | undefined
): CompletedReprintMenuState {
  const stage = resolveBookingLifecycleStage(enquiry);

  if (stage === 'STAGE_0_DRAFT' || !enquiry) {
    return {
      disabled: true,
      disabledTooltip: 'No completed actions to reprint yet',
      items: [],
    };
  }

  const isShiftPlanner = isStrictViewOnlyShiftPlanner(user);
  const completed: ReprintHistoryItem[] = [];

  const hasSaved = Boolean(enquiry.id);
  const hasProforma = Boolean(
    enquiry.proformaSentAt ||
      stage === 'STAGE_2A_COLLECT_ADVANCE' ||
      stage === 'STAGE_2B_VERIFY_ADVANCE' ||
      stage === 'STAGE_3_PUBLISH_FP' ||
      stage === 'STAGE_4_FINAL_INVOICE' ||
      stage === 'STAGE_5_CLOSED'
  );
  const hasAdvanceReceipt = Boolean(
    (enquiry.paymentReceipts && enquiry.paymentReceipts.length > 0) ||
      (enquiry.advancePaidAmount && enquiry.advancePaidAmount > 0) ||
      stage === 'STAGE_2B_VERIFY_ADVANCE' ||
      stage === 'STAGE_3_PUBLISH_FP' ||
      stage === 'STAGE_4_FINAL_INVOICE' ||
      stage === 'STAGE_5_CLOSED'
  );
  const hasPublishedFP = Boolean(
    enquiry.isFpPublished ||
      enquiry.fpReleased ||
      stage === 'STAGE_4_FINAL_INVOICE' ||
      stage === 'STAGE_5_CLOSED'
  );
  const hasFinalInvoice = Boolean(
    enquiry.finalInvoiceGeneratedAt ||
      stage === 'STAGE_5_CLOSED' ||
      (enquiry.invoices || []).some(
        (inv) => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void'
      )
  );

  if (isShiftPlanner) {
    if (!hasPublishedFP) {
      return {
        disabled: true,
        disabledTooltip: 'No completed actions to reprint yet',
        items: [],
      };
    }
    return {
      disabled: false,
      items: [
        {
          id: 'PUBLISHED_FP',
          label: 'Reprint Published Function Prospectus',
          stageRequired: 4,
          subtitle: 'View-Only / Print-Only Shift Plan (Financials & Client Contact REDACTED)',
        },
      ],
    };
  }

  if (hasSaved) {
    completed.push({
      id: 'ENQUIRY_SUMMARY',
      label: 'Reprint Enquiry Summary',
      stageRequired: 1,
      subtitle: 'Stage 1 · Venue Showcase Kit & Digital Brochure',
    });
  }
  if (hasProforma) {
    const revCount = enquiry.proformaRevisions?.length || 0;
    const latestVer =
      revCount > 0
        ? Math.max(...(enquiry.proformaRevisions || []).map((r) => r.version))
        : 1;
    completed.push({
      id: 'PROFORMA_INVOICE',
      label: 'Reprint Proforma Invoice',
      stageRequired: 2,
      subtitle:
        revCount > 1
          ? `Stage 2 · Commercial Proforma (v${latestVer} · ${revCount} versions archived)`
          : `Stage 2 · Commercial Proforma quotation (v${latestVer})`,
    });
  }
  if (hasAdvanceReceipt) {
    completed.push({
      id: 'ADVANCE_RECEIPT',
      label: 'Reprint Advance Payment Receipt',
      stageRequired: 3,
      subtitle:
        enquiry.advanceVerificationStatus === 'Verified'
          ? 'Stage 3 · Verified advance deposit receipt'
          : 'Stage 3 · Advance deposit receipt (Pending Accounts Verification)',
    });
  }
  if (hasPublishedFP) {
    completed.push({
      id: 'PUBLISHED_FP',
      label: 'Reprint Published Function Prospectus',
      stageRequired: 4,
      subtitle: 'Stage 4 · Official Published Function Prospectus (Culinary & F&B Service)',
    });
  }
  if (hasFinalInvoice) {
    completed.push({
      id: 'FINAL_TAX_INVOICE',
      label: 'Reprint Final GST Tax Invoice',
      stageRequired: 5,
      subtitle: 'Stage 5 · Closed post-event GST Tax Invoice',
    });
  }

  return {
    disabled: completed.length === 0,
    disabledTooltip: completed.length === 0 ? 'No completed actions to reprint yet' : undefined,
    items: completed,
  };
}
