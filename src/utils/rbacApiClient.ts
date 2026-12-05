import {
  DepartmentKey,
  ExecutionStageStatus,
  OperationalLogCategory,
  UserAccessRights,
  UserAccount,
  UserRole,
} from '../types';
import {
  ROLE_TIER_NUMBER,
  canViewFinancialData,
  getBaselineRoleForDepartment,
  getDefaultRightsForDepartment,
} from './rbacPolicy';

export interface RbacApiResponse<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  error?: string;
  data?: T;
}

export interface ValidateStaffServerResult {
  ok: boolean;
  role: UserRole;
  department: DepartmentKey;
  isTierOverridden: boolean;
  rights: UserAccessRights;
}

const VALID_DEPARTMENTS: ReadonlySet<DepartmentKey> = new Set([
  'CONSULTANT',
  'MANAGEMENT',
  'IT_OPS',
  'BANQUET_SALES',
  'FRONT_OFFICE',
  'STORES',
  'ACCOUNTS',
  'SECURITY_PARKING',
  'KITCHEN_PRODUCTION',
  'FB_SERVICE',
  'HOUSEKEEPING',
  'ENGINEERING',
]);

const canActorEditUnitLocal = (actor: UserAccount | null, rawUnitCode: string): boolean => {
  if (!actor) return false;
  const code = (rawUnitCode || '').trim().toUpperCase();
  if (!code || code === 'ALL') return false;
  if (actor.role === 'SuperAdmin') return true;
  const assigned = (actor.assignedUnitCode || '').trim().toUpperCase();
  if (!assigned || assigned === 'ALL') return false;
  return assigned === code;
};

const checkTierAndUnit = (
  actor: UserAccount | null,
  unitCode: string,
  maxAllowedTier: 1 | 2 | 3 | 4 | 5
): RbacApiResponse | null => {
  if (!actor) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required: missing active staff role context.',
    };
  }
  const tier = ROLE_TIER_NUMBER[actor.role];
  if (tier > maxAllowedTier) {
    return {
      ok: false,
      status: 403,
      error: `Tier ${tier} (${actor.role}) is not permitted to perform this operation (requires Tier 1–${maxAllowedTier}).`,
    };
  }
  const normalizedCode = (unitCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}$/.test(normalizedCode)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid property unit code "${normalizedCode}".`,
    };
  }
  if (!canActorEditUnitLocal(actor, normalizedCode)) {
    return {
      ok: false,
      status: 403,
      error: `View-Only Property Access: ${actor.role} (@${actor.username}) does not have edit authority on unit ${normalizedCode}.`,
    };
  }
  return null;
};

/**
 * Pure standalone client-side RBAC validation for Staff creation & role elevation.
 * Zero external server or network calls.
 */
export const validateStaffMutationOnServer = async (
  actor: UserAccount | null,
  payload: {
    department: DepartmentKey;
    role?: UserRole;
    existingTargetRole?: UserRole;
    rights?: Partial<UserAccessRights>;
    assignedUnitCode: string;
  }
): Promise<RbacApiResponse<ValidateStaffServerResult>> => {
  if (!actor) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required: missing active staff role context.',
    };
  }
  const actorTier = ROLE_TIER_NUMBER[actor.role];
  if (actorTier > 2) {
    return {
      ok: false,
      status: 403,
      error: `Tier ${actorTier} (${actor.role}) is not permitted to manage staff accounts (requires Tier 1–2).`,
    };
  }

  const deptKey = payload.department;
  if (!VALID_DEPARTMENTS.has(deptKey)) {
    return {
      ok: false,
      status: 400,
      error: `Unknown department preset "${deptKey}".`,
    };
  }
  if (deptKey === 'STORES') {
    return {
      ok: false,
      status: 400,
      error: 'The Stores & Inventory department is currently deactivated.',
    };
  }

  const baselineRole = getBaselineRoleForDepartment(deptKey);
  const requestedRole: UserRole = payload.role || baselineRole;
  if (!(requestedRole in ROLE_TIER_NUMBER)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid target role "${requestedRole}".`,
    };
  }

  const targetUnit = (payload.assignedUnitCode || actor.assignedUnitCode || '').toUpperCase();
  if (actor.role !== 'SuperAdmin') {
    if (targetUnit === 'ALL' || !canActorEditUnitLocal(actor, targetUnit)) {
      return {
        ok: false,
        status: 403,
        error: `Strict Tenant Isolation: Unit Admin (@${actor.username}) may only manage staff within unit ${actor.assignedUnitCode}.`,
      };
    }
  }

  // Enforce Tier 2 Admin Manual Elevation Ceiling: strictly up to Tier 3 (Editor)
  if (actor.role === 'Admin') {
    if (
      payload.existingTargetRole === 'SuperAdmin' ||
      payload.existingTargetRole === 'Admin'
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Tier 2 Admins cannot modify SuperAdmin or fellow Admin accounts.',
      };
    }
    if (requestedRole === 'SuperAdmin' || requestedRole === 'Admin') {
      return {
        ok: false,
        status: 403,
        error:
          'Tier 2 Admins may manually elevate staff up to Tier 3 (Editor) only. Admin and SuperAdmin roles require SuperAdmin.',
      };
    }
    if (deptKey === 'CONSULTANT' || deptKey === 'MANAGEMENT' || deptKey === 'IT_OPS') {
      return {
        ok: false,
        status: 403,
        error: `Department "${deptKey}" maps to Tier 1/2 executive governance and can only be assigned by SuperAdmin.`,
      };
    }
  }

  const defaults = getDefaultRightsForDepartment(requestedRole, deptKey);
  const incomingRights = payload.rights || {};
  const normalizedRights: UserAccessRights = {
    canApproveRates:
      actor.role === 'SuperAdmin'
        ? Boolean(incomingRights.canApproveRates ?? defaults.canApproveRates)
        : false,
    canOverrideNightAudit:
      actor.role === 'SuperAdmin' && requestedRole === 'SuperAdmin'
        ? Boolean(incomingRights.canOverrideNightAudit ?? true)
        : false,
    canViewFinancials:
      requestedRole === 'Collaborator'
        ? false
        : incomingRights.canViewFinancials !== undefined
        ? Boolean(incomingRights.canViewFinancials)
        : defaults.canViewFinancials,
    canPublishFP:
      ROLE_TIER_NUMBER[requestedRole] <= 3
        ? Boolean(incomingRights.canPublishFP ?? defaults.canPublishFP)
        : false,
    canVoidTaxInvoice:
      actor.role === 'SuperAdmin' || actor.role === 'Admin'
        ? incomingRights.canVoidTaxInvoice !== undefined
          ? Boolean(incomingRights.canVoidTaxInvoice)
          : Boolean(defaults.canVoidTaxInvoice)
        : false,
    canReinstateBooking:
      actor.role === 'SuperAdmin' || actor.role === 'Admin'
        ? incomingRights.canReinstateBooking !== undefined
          ? Boolean(incomingRights.canReinstateBooking)
          : Boolean(defaults.canReinstateBooking)
        : false,
  };

  return {
    ok: true,
    status: 200,
    data: {
      ok: true,
      role: requestedRole,
      department: deptKey,
      isTierOverridden: requestedRole !== baselineRole,
      rights: normalizedRights,
    },
  };
};

export const validatePipelineMutationOnServer = async (
  actor: UserAccount | null,
  unitCode: string,
  action: 'CREATE' | 'UPDATE' | 'STAGE_TRANSITION' | 'PUBLISH_FP' | 'DELETE',
  enquiryId?: string
): Promise<RbacApiResponse> => {
  const maxTier = action === 'DELETE' ? 2 : 3;
  const err = checkTierAndUnit(actor, unitCode, maxTier);
  if (err) return err;
  return {
    ok: true,
    status: 200,
    data: {
      action,
      enquiryId,
      unitCode: unitCode.toUpperCase(),
      role: actor?.role,
    },
  };
};

export const validateOperationalLogOnServer = async (
  actor: UserAccount | null,
  unitCode: string,
  enquiryId: string,
  payload: {
    category: OperationalLogCategory;
    title: string;
    status: string;
  }
): Promise<RbacApiResponse> => {
  const err = checkTierAndUnit(actor, unitCode, 3);
  if (err) return err;

  const allowedCategories: OperationalLogCategory[] = ['GUEST_ARRIVAL', 'BILLING_INPUT'];
  if (!allowedCategories.includes(payload.category)) {
    return {
      ok: false,
      status: 400,
      error: `Operational log category "${payload.category}" is deactivated or invalid.`,
    };
  }
  if (!payload.title || payload.title.trim().length < 2) {
    return {
      ok: false,
      status: 400,
      error: 'Operational log entry title is required.',
    };
  }
  if (payload.category === 'BILLING_INPUT' && !canViewFinancialData(actor)) {
    return {
      ok: false,
      status: 403,
      error:
        'Billing Input logs are restricted to Accounts (with financial access) or Tier 1–3 roles.',
    };
  }

  return {
    ok: true,
    status: 200,
    data: { enquiryId, category: payload.category },
  };
};

export const validateExecutionStatusOnServer = async (
  actor: UserAccount | null,
  unitCode: string,
  enquiryId: string,
  payload: {
    area: string;
    status: ExecutionStageStatus;
    notes?: string;
  }
): Promise<RbacApiResponse> => {
  const err = checkTierAndUnit(actor, unitCode, 3);
  if (err) return err;

  const allowedAreas = [
    'hallSetup',
    'roomCleaning',
    'kitchenProduction',
    'fbService',
    'engineeringAv',
  ];
  const allowedStatuses: ExecutionStageStatus[] = ['Pending', 'In Progress', 'Completed'];
  if (!allowedAreas.includes(payload.area)) {
    return { ok: false, status: 400, error: `Invalid execution area "${payload.area}".` };
  }
  if (!allowedStatuses.includes(payload.status)) {
    return { ok: false, status: 400, error: `Invalid execution status "${payload.status}".` };
  }

  return {
    ok: true,
    status: 200,
    data: { enquiryId, area: payload.area, status: payload.status },
  };
};

export const validateFinancialMutationOnServer = async (
  actor: UserAccount | null,
  unitCode: string,
  action: 'PAYMENT_RECEIPT' | 'TAX_INVOICE' | 'CASHIER_TALLY' | 'BTC_AUTHORIZE'
): Promise<RbacApiResponse> => {
  const err = checkTierAndUnit(actor, unitCode, 4);
  if (err) return err;

  if (!canViewFinancialData(actor)) {
    return {
      ok: false,
      status: 403,
      error: `Commercial financial mutations require Tier 1–3 or Accounts financial access (active role: ${actor?.role} / ${actor?.department || 'N/A'}).`,
    };
  }

  return {
    ok: true,
    status: 200,
    data: { action, role: actor?.role },
  };
};

export const validateMasterMutationOnServer = async (
  actor: UserAccount | null,
  unitCode: string,
  masterKey: string
): Promise<RbacApiResponse> => {
  const err = checkTierAndUnit(actor, unitCode, 2);
  if (err) return err;

  return {
    ok: true,
    status: 200,
    data: { masterKey, role: actor?.role },
  };
};
