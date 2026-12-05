import type {
  DepartmentKey,
  HotelUnit,
  PropertyModuleKey,
  UserAccount,
  UserRole,
} from '../types';

export const ALL_PROPERTY_MODULES: PropertyModuleKey[] = [
  'engineering',
  'housekeeping',
  'hrm',
  'finance',
];

export interface PropertyModuleCatalogItem {
  key: PropertyModuleKey;
  label: string;
  shortLabel: string;
  scopeSummary: string;
  description: string;
}

export const PROPERTY_MODULE_CATALOG: PropertyModuleCatalogItem[] = [
  {
    key: 'engineering',
    label: 'Engineering',
    shortLabel: 'Engineering',
    scopeSummary: 'Audio-Visual (AV) & Venue Climate Control',
    description:
      'Controls venue Audio-Visual setups (mics, LED walls, acoustic checks) and HVAC / climate control pre-cooling schedules.',
  },
  {
    key: 'housekeeping',
    label: 'Housekeeping',
    shortLabel: 'Housekeeping',
    scopeSummary: 'Flowers, Linen/Laundry & Washroom Cleaning',
    description:
      'Coordinates banquet floral arrangements, linen & laundry stock readiness, and washroom / venue cleaning crews.',
  },
  {
    key: 'hrm',
    label: 'HRM',
    shortLabel: 'HRM',
    scopeSummary: 'Leaves, Weekly Offs, Attendance & Payroll',
    description:
      'Manages staff leaves, weekly offs, shift attendance tracking, banquet duty rosters, and payroll readiness.',
  },
  {
    key: 'finance',
    label: 'Finance',
    shortLabel: 'Finance',
    scopeSummary: 'Bank Reconciliation Statement (BRS) Verification',
    description:
      'Verifies Bank Reconciliation Statements (BRS), ensuring daily banquet sales figures and settlement collections match bank statements.',
  },
];

export const PROTECTED_CORPORATE_UNIT_CODE = 'IN00';

/**
 * Normalizes a module array to unique valid PropertyModuleKey entries in canonical order.
 */
export function normalizeModuleList(modules: PropertyModuleKey[] | undefined | null): PropertyModuleKey[] {
  if (!Array.isArray(modules)) return [];
  const validSet = new Set<PropertyModuleKey>(ALL_PROPERTY_MODULES);
  const seen = new Set<PropertyModuleKey>();
  for (const item of modules) {
    if (validSet.has(item)) {
      seen.add(item);
    }
  }
  return ALL_PROPERTY_MODULES.filter((k) => seen.has(k));
}

/**
 * Returns the enabled add-on modules for a hotel property.
 * - Legacy properties without an explicit `enabledModules` property default to all 4 modules.
 * - Consolidated Corporate ALL view enables all 4 modules for SuperAdmin inspection.
 * - Properties with an explicit array (including `[]` for Core Banquets only) are respected strictly.
 */
export function getPropertyEnabledModules(
  unit?: Pick<HotelUnit, 'code' | 'enabledModules'> | null
): PropertyModuleKey[] {
  if (!unit) return [...ALL_PROPERTY_MODULES];
  if ((unit.code || '').trim().toUpperCase() === 'ALL') {
    return [...ALL_PROPERTY_MODULES];
  }
  if (!Array.isArray(unit.enabledModules)) {
    return [...ALL_PROPERTY_MODULES];
  }
  return normalizeModuleList(unit.enabledModules);
}

/**
 * True when a property has been deactivated into SuperAdmin read-only archive mode.
 */
export function isPropertyReadOnlyArchive(
  unit?: Pick<HotelUnit, 'code' | 'status'> | null
): boolean {
  if (!unit) return false;
  if ((unit.code || '').trim().toUpperCase() === 'ALL') return false;
  return unit.status === 'Inactive';
}

/**
 * Protects Corporate HQ (IN00) and virtual ALL view from being deactivated.
 */
export function canDeactivateProperty(unitCode: string): boolean {
  const norm = (unitCode || '').trim().toUpperCase();
  if (!norm || norm === 'ALL' || norm === PROTECTED_CORPORATE_UNIT_CODE) {
    return false;
  }
  return true;
}

/**
 * Evaluates whether a user may log into a target property unit.
 * - Non-SuperAdmin staff are blocked whenever their property is Inactive (deactivated).
 * - SuperAdmin retains read-only archive access to inspect Inactive properties.
 */
export function evaluatePropertyLoginAccess(
  user: Pick<UserAccount, 'role' | 'assignedUnitCode'>,
  unit?: Pick<HotelUnit, 'code' | 'name' | 'status'> | null
): { allowed: boolean; reason?: string; isReadOnlyArchive: boolean } {
  const isArchived = isPropertyReadOnlyArchive(unit);
  if (!isArchived) {
    return { allowed: true, isReadOnlyArchive: false };
  }
  if (user.role === 'SuperAdmin') {
    return { allowed: true, isReadOnlyArchive: true };
  }
  const unitLabel = unit?.name ? `${unit.name} (${unit.code})` : unit?.code || 'This property';
  return {
    allowed: false,
    isReadOnlyArchive: true,
    reason: `${unitLabel} is currently deactivated. Staff logins are suspended — please contact your Unit Admin.`,
  };
}

/**
 * Computes sensible default module hats for legacy accounts or newly selected departments
 * when no explicit multi-hat `assignedModules` selection has been saved yet.
 */
export function getDefaultAssignedModulesForDepartment(
  department?: DepartmentKey,
  role?: UserRole,
  propertyEnabledModules: PropertyModuleKey[] = ALL_PROPERTY_MODULES
): PropertyModuleKey[] {
  const enabled = normalizeModuleList(propertyEnabledModules);
  if (role === 'SuperAdmin' || role === 'Admin') {
    return enabled;
  }

  let defaults: PropertyModuleKey[] = [];
  switch (department) {
    case 'ACCOUNTS':
      defaults = ['finance'];
      break;
    case 'ENGINEERING':
      defaults = ['engineering'];
      break;
    case 'HOUSEKEEPING':
      defaults = ['housekeeping'];
      break;
    case 'MANAGEMENT':
    case 'CONSULTANT':
    case 'IT_OPS':
      defaults = [...ALL_PROPERTY_MODULES];
      break;
    case 'BANQUET_SALES':
    case 'FB_SERVICE':
      defaults = ['engineering', 'housekeeping'];
      break;
    default:
      defaults = [];
      break;
  }

  return defaults.filter((m) => enabled.includes(m));
}

/**
 * Prunes any assigned module hats that are no longer enabled on the property.
 */
export function pruneAssignedModulesForProperty(
  assignedModules: PropertyModuleKey[] | undefined | null,
  propertyEnabledModules: PropertyModuleKey[]
): PropertyModuleKey[] {
  const enabledSet = new Set(normalizeModuleList(propertyEnabledModules));
  return normalizeModuleList(assignedModules).filter((m) => enabledSet.has(m));
}

/**
 * Resolves the effective operational modules a user can access within a specific property.
 * Always computes: Property Enabled Modules ∩ User Module Hats.
 * - SuperAdmin and Unit Admin can view all modules enabled on the property.
 * - Managers/Supervisors/Staff with explicit `assignedModules` get strictly the intersection
 *   with `propertyEnabledModules`, enabling lean multi-hat ownership or single-department scope.
 */
export function getUserEffectiveAssignedModules(
  user: Pick<UserAccount, 'role' | 'department' | 'assignedModules' | 'rights'> | null | undefined,
  unit?: Pick<HotelUnit, 'code' | 'enabledModules'> | null
): PropertyModuleKey[] {
  if (!user) return [];
  const propertyModules = getPropertyEnabledModules(unit);

  if (user.role === 'SuperAdmin' || user.role === 'Admin') {
    return propertyModules;
  }

  if (Array.isArray(user.assignedModules)) {
    return pruneAssignedModulesForProperty(user.assignedModules, propertyModules);
  }

  // Backward-compatible legacy fallback when `assignedModules` is unset
  const fallback = getDefaultAssignedModulesForDepartment(
    user.department,
    user.role,
    propertyModules
  );
  if (
    user.rights?.canViewFinancials &&
    propertyModules.includes('finance') &&
    !fallback.includes('finance')
  ) {
    return normalizeModuleList([...fallback, 'finance']);
  }
  return fallback;
}

/**
 * Authoritative access check for whether a user may open/see a given SaaS operational module.
 */
export function canUserAccessPropertyModule(
  user: Pick<UserAccount, 'role' | 'department' | 'assignedModules' | 'rights'> | null | undefined,
  unit: Pick<HotelUnit, 'code' | 'enabledModules'> | null | undefined,
  moduleKey: PropertyModuleKey
): boolean {
  if (!user) return false;
  const effective = getUserEffectiveAssignedModules(user, unit);
  return effective.includes(moduleKey);
}

/**
 * Formats a concise human-readable module summary string for Property Registry cards.
 */
export function formatPropertyModulesSummary(
  unit?: Pick<HotelUnit, 'code' | 'enabledModules'> | null
): string {
  const enabled = getPropertyEnabledModules(unit);
  if (enabled.length === 0) {
    return 'Core Banquets Only';
  }
  const labels = PROPERTY_MODULE_CATALOG.filter((m) => enabled.includes(m.key)).map(
    (m) => m.shortLabel
  );
  return `${labels.length} Add-On${labels.length === 1 ? '' : 's'} (${labels.join(', ')})`;
}
