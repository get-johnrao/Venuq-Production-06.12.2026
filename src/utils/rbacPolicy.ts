import {
  DEPARTMENT_PRESETS,
  DepartmentAcknowledgementsMap,
  DepartmentKey,
  Enquiry,
  FPDeptAckKey,
  UserAccessRights,
  UserAccount,
  UserRole,
} from '../types';
import {
  isStrictViewOnlyShiftPlanner,
  canDownloadCommercialPdf,
} from './lifecycleGovernance';

export { isStrictViewOnlyShiftPlanner, canDownloadCommercialPdf };

export const ROLE_TIER_NUMBER: Record<UserRole, 1 | 2 | 3 | 4 | 5> = {
  SuperAdmin: 1,
  Admin: 2,
  Editor: 3,
  Commenter: 4,
  Collaborator: 5,
};

export const ROLE_TIER_BADGE: Record<UserRole, string> = {
  SuperAdmin: 'T1 · SuperAdmin',
  Admin: 'T2 · Admin',
  Editor: 'T3 · Editor',
  Commenter: 'T4 · Commenter',
  Collaborator: 'T5 · Collaborator',
};

export const ROLE_TIER_SUMMARY: Record<UserRole, string> = {
  SuperAdmin: 'Global system access, cross-property governance & master overrides',
  Admin: 'Property unit administration, local staff provisioning & master config',
  Editor: 'Lead pipelines, bookings, calendar events, quotations & client records',
  Commenter: 'Live guest arrivals, accounts billing logs & event security coordination',
  Collaborator: 'Published FP execution read access & floor setup / cleaning acknowledgments',
};

export const FP_ACK_DEPARTMENTS: ReadonlyArray<{
  key: FPDeptAckKey;
  label: string;
  shortLabel: string;
  deptKey: DepartmentKey;
  hodTitle: string;
}> = [
  {
    key: 'engineering',
    label: 'Engineering',
    shortLabel: 'Engineering',
    deptKey: 'ENGINEERING',
    hodTitle: 'Engineering HOD / Chief Engineer',
  },
  {
    key: 'housekeeping',
    label: 'Housekeeping',
    shortLabel: 'Housekeeping',
    deptKey: 'HOUSEKEEPING',
    hodTitle: 'Housekeeping Manager / Executive Housekeeper',
  },
  {
    key: 'service',
    label: 'F&B Service Manager',
    shortLabel: 'F&B Service',
    deptKey: 'FB_SERVICE',
    hodTitle: 'F&B Service Manager / Banquet Captain',
  },
  {
    key: 'kitchen',
    label: 'Food Production',
    shortLabel: 'Food Production',
    deptKey: 'KITCHEN_PRODUCTION',
    hodTitle: 'Executive Chef / Food Production HOD',
  },
  {
    key: 'frontOffice',
    label: 'Front Office',
    shortLabel: 'Front Office',
    deptKey: 'FRONT_OFFICE',
    hodTitle: 'Front Office Manager / Duty Manager',
  },
];

export const createEmptyFPAcks = (): Record<FPDeptAckKey, { acknowledged: boolean }> => ({
  engineering: { acknowledged: false },
  housekeeping: { acknowledged: false },
  service: { acknowledged: false },
  kitchen: { acknowledged: false },
  frontOffice: { acknowledged: false },
});

export const mapDepartmentToFPAckKey = (dept?: DepartmentKey): FPDeptAckKey | null => {
  switch (dept) {
    case 'ENGINEERING':
      return 'engineering';
    case 'HOUSEKEEPING':
      return 'housekeeping';
    case 'FB_SERVICE':
      return 'service';
    case 'KITCHEN_PRODUCTION':
      return 'kitchen';
    case 'FRONT_OFFICE':
      return 'frontOffice';
    default:
      return null;
  }
};

const MANAGER_TITLE_PATTERN =
  /\b(hod|head|manager|mgr|executive chef|sous chef|head chef|chef|team leader|lead|leader|captain|supervisor|director|gm|general manager|it ops)\b/i;

/**
 * Determines whether a user ID holds HOD / Manager-level authority.
 * Combines explicit `isManagerLevel` flag set in Staff Management with role & title matching.
 * SuperAdmin and Admin (GM / IT_OPS) are always Manager-level.
 */
export const isManagerLevelUser = (
  user?: Pick<
    UserAccount,
    'role' | 'department' | 'designation' | 'roleTemplateName' | 'isManagerLevel'
  > | null
): boolean => {
  if (!user) return false;
  if (user.role === 'SuperAdmin' || user.role === 'Admin') return true;
  if (typeof user.isManagerLevel === 'boolean') return user.isManagerLevel;
  if (user.role === 'Editor') return true;
  if (user.department === 'ACCOUNTS') return true;
  const titleText = `${user.designation || ''} ${user.roleTemplateName || ''}`;
  return MANAGER_TITLE_PATTERN.test(titleText);
};

export const isAdminOverrideActor = (
  user?: Pick<UserAccount, 'role' | 'department'> | null
): boolean => {
  if (!user) return false;
  return user.role === 'SuperAdmin' || user.role === 'Admin';
};

export const canUserAcknowledgeDepartment = (
  user:
    | Pick<
        UserAccount,
        'role' | 'department' | 'designation' | 'roleTemplateName' | 'isManagerLevel'
      >
    | null
    | undefined,
  deptKey: FPDeptAckKey,
  reAckRequired: boolean
): boolean => {
  if (!user) return false;
  if (isStrictViewOnlyShiftPlanner(user)) return false;
  const isMgr = isManagerLevelUser(user);
  const userAckKey = mapDepartmentToFPAckKey(user.department);

  if (reAckRequired) {
    // Post-publish edit rule: ONLY HOD / Manager-level user IDs may click Approve / Re-Acknowledge
    if (!isMgr) return false;
    if (user.role === 'SuperAdmin' || user.role === 'Admin') return true;
    return userAckKey === deptKey;
  }

  // Commercial / management tiers can confirm departmental acknowledgment when applicable
  if (user.role === 'SuperAdmin' || user.role === 'Admin' || user.role === 'Editor') return true;
  return userAckKey === deptKey;
};

export const getFPAckSummary = (enquiry: Enquiry) => {
  const isPublished = Boolean(enquiry.isFpPublished || enquiry.fpReleased);
  const reAckRequired = false;
  const rawAcks: DepartmentAcknowledgementsMap =
    enquiry.fpDetails?.departmentAcknowledgements ||
    enquiry.beoDetails?.departmentAcknowledgements ||
    {};

  const items = FP_ACK_DEPARTMENTS.map((dept) => {
    const rec = rawAcks[dept.key];
    return {
      ...dept,
      acknowledged: Boolean(rec?.acknowledged),
      at: rec?.at,
      by: rec?.by,
      byRole: rec?.byRole,
      approvedAsManager: Boolean(rec?.approvedAsManager),
    };
  });

  const acknowledgedCount = items.filter((i) => i.acknowledged).length;
  const totalCount = FP_ACK_DEPARTMENTS.length;
  const pendingDepts = items.filter((i) => !i.acknowledged);
  const isAllAcked = isPublished;

  return {
    isPublished,
    reAckRequired,
    items,
    acknowledgedCount,
    totalCount,
    pendingDepts,
    isAllAcked,
  };
};

export const getBaselineRoleForDepartment = (dept: DepartmentKey): UserRole => {
  return DEPARTMENT_PRESETS[dept]?.role || 'Editor';
};

export const getDefaultRightsForDepartment = (
  role: UserRole,
  dept?: DepartmentKey
): UserAccessRights => {
  const isFinancialRole =
    role === 'SuperAdmin' ||
    role === 'Admin' ||
    role === 'Editor' ||
    (role === 'Commenter' && dept === 'ACCOUNTS');

  return {
    canApproveRates: role === 'SuperAdmin' || role === 'Admin',
    canOverrideNightAudit: false,
    canViewFinancials: isFinancialRole,
    canPublishFP: role === 'SuperAdmin' || role === 'Admin' || role === 'Editor',
    canVoidTaxInvoice: role === 'SuperAdmin' || role === 'Admin',
    canReinstateBooking: role === 'SuperAdmin' || role === 'Admin',
  };
};

export const getAssignableRolesForActor = (actorRole?: UserRole): UserRole[] => {
  if (actorRole === 'SuperAdmin') {
    return ['SuperAdmin', 'Admin', 'Editor', 'Commenter', 'Collaborator'];
  }
  if (actorRole === 'Admin') {
    // Tier 2 Admin manual elevation ceiling: up to Tier 3 (Editor) only
    return ['Editor', 'Commenter', 'Collaborator'];
  }
  return [];
};

export const getAssignableDepartmentsForActor = (actorRole?: UserRole): DepartmentKey[] => {
  // Deactivated departments (STORES) are hidden from active provisioning
  const activeDepts = (Object.keys(DEPARTMENT_PRESETS) as DepartmentKey[]).filter(
    (key) => key !== 'STORES'
  );
  if (actorRole === 'SuperAdmin') {
    return activeDepts;
  }
  if (actorRole === 'Admin') {
    return activeDepts.filter((key) => {
      const baseRole = DEPARTMENT_PRESETS[key].role;
      return baseRole === 'Editor' || baseRole === 'Commenter' || baseRole === 'Collaborator';
    });
  }
  return [];
};

export const canActorAssignRole = (
  actorRole: UserRole | undefined,
  targetRole: UserRole
): boolean => {
  return getAssignableRolesForActor(actorRole).includes(targetRole);
};

export const canActorManageStaffTarget = (
  actorRole: UserRole | undefined,
  targetRole: UserRole | undefined
): boolean => {
  if (!actorRole || !targetRole) return false;
  if (actorRole === 'SuperAdmin') return true;
  if (actorRole === 'Admin') {
    return (
      targetRole === 'Editor' ||
      targetRole === 'Commenter' ||
      targetRole === 'Collaborator'
    );
  }
  return false;
};

export const canAccessSystemConfig = (role?: UserRole): boolean => {
  return role === 'SuperAdmin' || role === 'Admin';
};

export const canEditPipelineAndBookings = (
  role: UserRole | undefined,
  canEditUnit: boolean
): boolean => {
  if (!canEditUnit || !role) return false;
  return role === 'SuperAdmin' || role === 'Admin' || role === 'Editor';
};

export const canDeleteBookings = (
  role: UserRole | undefined,
  canEditUnit: boolean
): boolean => {
  if (!canEditUnit || !role) return false;
  return role === 'SuperAdmin' || role === 'Admin';
};

export const canWriteOperationalLogs = (
  role: UserRole | undefined,
  canEditUnit: boolean
): boolean => {
  if (!canEditUnit || !role) return false;
  // Strict View-Only Shift Planning Mode: non-commercial department managers & floor staff cannot mutate operational logs
  return ROLE_TIER_NUMBER[role] <= 3;
};

export const canUpdateExecutionStatus = (
  role: UserRole | undefined,
  canEditUnit: boolean
): boolean => {
  if (!canEditUnit || !role) return false;
  // Strict View-Only Shift Planning Mode: floor staff and other department managers have zero operational status buttons
  return ROLE_TIER_NUMBER[role] <= 3;
};

export const REDACTED_TEXT = 'REDACTED';

export const canViewFinancialData = (
  user?: Pick<UserAccount, 'role' | 'department' | 'rights'> | null
): boolean => {
  if (!user) return false;
  if (user.role === 'SuperAdmin') return true;
  if (user.role === 'Admin' || user.role === 'Editor') {
    return user.rights ? Boolean(user.rights.canViewFinancials) : true;
  }
  if (user.role === 'Commenter') {
    if (user.department === 'ACCOUNTS') {
      return user.rights ? Boolean(user.rights.canViewFinancials) : true;
    }
    return Boolean(user.rights?.canViewFinancials);
  }
  return false;
};

/**
 * Unified confidentiality check covering BOTH financial rates/totals AND client contact PII
 * (Client Phone, Backup Phone, Email, Billing GSTIN, Billing Address).
 * Allowed: Tier 1 SuperAdmin, Tier 2 Admin (GM, IT_OPS), Tier 3 Editor (SALES_MGR / Sales),
 * and Tier 4 Commenter with Billing Override (ACCOUNTS_MGR).
 * Restricted: Tier 5 Collaborators (KITCHEN, FB_SERVICE, HOUSEKEEPING, ENGINEERING)
 * and Tier 4 non-financial Commenters (FRONT_OFFICE, SECURITY).
 */
export const canViewConfidentialData = (
  user?: Pick<UserAccount, 'role' | 'department' | 'rights'> | null
): boolean => canViewFinancialData(user);

export const isRestrictedOperationalRole = (
  user?: Pick<UserAccount, 'role' | 'department' | 'rights'> | null
): boolean => Boolean(user) && !canViewConfidentialData(user);

export const formatConfidentialText = (
  value: string | undefined | null,
  canViewConfidential: boolean,
  fallback = '—'
): string => {
  if (!canViewConfidential) return REDACTED_TEXT;
  return value && value.trim() ? value : fallback;
};

export const formatConfidentialMoney = (
  amount: number | undefined | null,
  canViewConfidential: boolean,
  formatter: (val?: number) => string
): string => {
  if (!canViewConfidential) return REDACTED_TEXT;
  return formatter(amount ?? 0);
};

export const canManageBillingAndReceipts = (
  user: Pick<UserAccount, 'role' | 'department' | 'rights'> | null | undefined,
  canEditUnit: boolean
): boolean => {
  if (!canEditUnit || !user) return false;
  if (ROLE_TIER_NUMBER[user.role] <= 3) return true;
  if (user.role === 'Commenter' && canViewFinancialData(user)) return true;
  return false;
};

/**
 * Checks whether a staff member has been authorized by Management (SuperAdmin / Unit Admin)
 * to void a Final GST Tax Invoice (requires mandatory audit reason on execution).
 */
export const canUserVoidTaxInvoice = (
  user?: Pick<UserAccount, 'role' | 'rights'> | null
): boolean => {
  if (!user) return false;
  if (typeof user.rights?.canVoidTaxInvoice === 'boolean') {
    return user.rights.canVoidTaxInvoice;
  }
  return user.role === 'SuperAdmin' || user.role === 'Admin';
};

/**
 * Checks whether a staff member has been authorized by Management (SuperAdmin / Unit Admin)
 * to reinstate a Cancelled booking (subject to hall conflict checks & mandatory audit reason).
 */
export const canUserReinstateBooking = (
  user?: Pick<UserAccount, 'role' | 'rights'> | null
): boolean => {
  if (!user) return false;
  if (typeof user.rights?.canReinstateBooking === 'boolean') {
    return user.rights.canReinstateBooking;
  }
  return user.role === 'SuperAdmin' || user.role === 'Admin';
};

