import {
  DEPARTMENT_PRESETS,
  DepartmentKey,
  HotelUnit,
  UserAccount,
} from '../types';
import { SUPERADMIN_ROOT_IDENTITY } from './credentialGenerator';

export interface UnitUserGroup {
  unitCode: string;
  unitName: string;
  subtitle?: string;
  status: 'Active' | 'Inactive';
  isActiveUnit: boolean;
  totalUsersInUnit: number;
  users: UserAccount[];
  matchedBySearch: boolean;
}

export interface DepartmentSubGroup {
  id: DepartmentKey;
  label: string;
  totalUsers: number;
  users: UserAccount[];
  matchedBySearch: boolean;
}

export type MainDepartmentGroupId =
  | 'management'
  | 'sales'
  | 'accounts'
  | 'banquet_ops'
  | 'hrm';

export interface DepartmentUserGroup {
  id: MainDepartmentGroupId;
  label: string;
  defaultDept: DepartmentKey;
  isHrmGroup?: boolean;
  totalUsers: number;
  users: UserAccount[];
  subDepartments?: DepartmentSubGroup[];
  matchedBySearch: boolean;
}

export const BANQUET_OPS_SUB_DEPARTMENTS: ReadonlyArray<{
  key: DepartmentKey;
  label: string;
}> = [
  { key: 'FB_SERVICE', label: 'F&B Service' },
  { key: 'KITCHEN_PRODUCTION', label: 'Kitchen & Culinary Production' },
  { key: 'FRONT_OFFICE', label: 'Front Office & Guest Relations' },
  { key: 'SECURITY_PARKING', label: 'Security & Valet Parking' },
  { key: 'ENGINEERING', label: 'Engineering' },
  { key: 'HOUSEKEEPING', label: 'Housekeeping' },
];

const BANQUET_OPS_SUB_DEPT_SET = new Set<DepartmentKey>(
  BANQUET_OPS_SUB_DEPARTMENTS.map((d) => d.key)
);

/**
 * Resolves the canonical Property Unit Code under which a user is grouped.
 * SuperAdmin accounts are always grouped under their home unit (IN00).
 */
export function resolveUserGroupUnitCode(user: UserAccount): string {
  const raw = (user.assignedUnitCode || '').trim().toUpperCase();
  if (user.role === 'SuperAdmin') {
    if (!raw || raw === 'ALL') {
      return SUPERADMIN_ROOT_IDENTITY.homeUnitCode;
    }
    return raw;
  }
  return raw || SUPERADMIN_ROOT_IDENTITY.homeUnitCode;
}

/**
 * Matches a user against the directory search query across:
 * Name, @username, Designation, Unit Code, Department label, and Role.
 */
export function matchesUserDirectoryQuery(
  user: UserAccount,
  rawQuery: string,
  unitName?: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const normalizedQ = q.startsWith('@') ? q.slice(1) : q;
  if (!normalizedQ) return true;

  const deptLabel = user.department
    ? DEPARTMENT_PRESETS[user.department]?.label || user.department
    : '';
  const unitCode = resolveUserGroupUnitCode(user);

  const haystack = [
    user.name,
    user.username,
    `@${user.username}`,
    user.designation || '',
    user.roleTemplateName || '',
    user.employeeCode || '',
    user.phone || '',
    user.shift || '',
    user.isActive === false ? 'suspended inactive' : 'active',
    user.email || '',
    user.role,
    user.department || '',
    deptLabel,
    unitCode,
    unitName || '',
  ]
    .join(' ')
    .toLowerCase();

  return haystack.includes(normalizedQ);
}

/**
 * Groups all visible staff accounts into collapsible per-Hotel/Unit cards for SuperAdmin.
 * - SuperAdmin accounts sit inside their home unit card (IN00).
 * - Units with 0 staff and Archived/Inactive units are preserved so SuperAdmin can onboard staff into them.
 * - When a search query is active, filters users and keeps units that match by user or by unit code/name.
 */
export function groupUsersByPropertyUnit(
  users: UserAccount[],
  units: HotelUnit[],
  activeUnitCode: string,
  searchQuery = ''
): UnitUserGroup[] {
  const normActive = (activeUnitCode || '').trim().toUpperCase();
  const q = searchQuery.trim().toLowerCase();
  const homeCode = SUPERADMIN_ROOT_IDENTITY.homeUnitCode.toUpperCase();

  const unitMap = new Map<
    string,
    {
      unitCode: string;
      unitName: string;
      subtitle?: string;
      status: 'Active' | 'Inactive';
      allUsers: UserAccount[];
    }
  >();

  // Seed all registered units first (preserves 0-staff and Archived units)
  for (const unit of units) {
    const code = (unit.code || '').trim().toUpperCase();
    if (!code || code === 'ALL') continue;
    unitMap.set(code, {
      unitCode: code,
      unitName: unit.name || code,
      subtitle: unit.subtitle,
      status: unit.status === 'Inactive' ? 'Inactive' : 'Active',
      allUsers: [],
    });
  }

  // Distribute users into their resolved unit card
  for (const u of users) {
    const code = resolveUserGroupUnitCode(u);
    if (!unitMap.has(code)) {
      unitMap.set(code, {
        unitCode: code,
        unitName: code === homeCode ? 'VenuQ Corporate HQ' : `Property ${code}`,
        status: 'Active',
        allUsers: [],
      });
    }
    unitMap.get(code)!.allUsers.push(u);
  }

  const groups: UnitUserGroup[] = [];
  for (const entry of unitMap.values()) {
    const unitMatchesQuery =
      Boolean(q) &&
      (entry.unitCode.toLowerCase().includes(q) ||
        entry.unitName.toLowerCase().includes(q));

    const filteredUsers = q
      ? entry.allUsers.filter((u) =>
          matchesUserDirectoryQuery(u, q, entry.unitName)
        )
      : entry.allUsers;

    if (q && filteredUsers.length === 0 && !unitMatchesQuery) {
      continue;
    }

    groups.push({
      unitCode: entry.unitCode,
      unitName: entry.unitName,
      subtitle: entry.subtitle,
      status: entry.status,
      isActiveUnit: entry.unitCode === normActive,
      totalUsersInUnit: entry.allUsers.length,
      users: filteredUsers,
      matchedBySearch: Boolean(q) && (filteredUsers.length > 0 || unitMatchesQuery),
    });
  }

  // Deterministic ordering: Active unit first -> Active units (IN00 first, then alpha) -> Archived units
  groups.sort((a, b) => {
    if (a.isActiveUnit !== b.isActiveUnit) return a.isActiveUnit ? -1 : 1;
    if (a.status !== b.status) return a.status === 'Active' ? -1 : 1;
    if (a.unitCode === homeCode && b.unitCode !== homeCode) return -1;
    if (b.unitCode === homeCode && a.unitCode !== homeCode) return 1;
    return a.unitCode.localeCompare(b.unitCode);
  });

  return groups;
}

/**
 * Determines if a user belongs to the HRM department bucket.
 */
export function isHrmDepartmentUser(user: UserAccount): boolean {
  const hrmRegex = /\bhrm\b|human\s*resource|\bhr\s*(mgr|manager|exec|executive|head|lead|coord)/i;
  if (hrmRegex.test(user.designation || '') || hrmRegex.test(user.roleTemplateName || '')) {
    return true;
  }
  if (
    Array.isArray(user.assignedModules) &&
    user.assignedModules.length === 1 &&
    user.assignedModules[0] === 'hrm'
  ) {
    return true;
  }
  return false;
}

/**
 * Groups a single property's users by Department for Unit Admin (Tier 2):
 * 1. Management & IT Operations (MANAGEMENT, IT_OPS, CONSULTANT)
 * 2. Banquet Sales (BANQUET_SALES)
 * 3. Accounts & Finance (ACCOUNTS)
 * 4. Banquet Operations -> Sub-departments:
 *    - F&B Service (FB_SERVICE)
 *    - Kitchen & Culinary Production (KITCHEN_PRODUCTION)
 *    - Front Office & Guest Relations (FRONT_OFFICE)
 *    - Security & Valet Parking (SECURITY_PARKING)
 *    - Engineering (ENGINEERING)
 *    - Housekeeping (HOUSEKEEPING)
 * 5. HRM
 */
export function groupUnitUsersByDepartment(
  users: UserAccount[],
  searchQuery = ''
): DepartmentUserGroup[] {
  const q = searchQuery.trim().toLowerCase();

  const buckets: Record<Exclude<MainDepartmentGroupId, 'banquet_ops'>, UserAccount[]> = {
    management: [],
    sales: [],
    accounts: [],
    hrm: [],
  };

  const subBuckets = new Map<DepartmentKey, UserAccount[]>();
  for (const sub of BANQUET_OPS_SUB_DEPARTMENTS) {
    subBuckets.set(sub.key, []);
  }

  for (const u of users) {
    if (isHrmDepartmentUser(u)) {
      buckets.hrm.push(u);
      continue;
    }

    const dept = u.department;
    if (dept === 'BANQUET_SALES') {
      buckets.sales.push(u);
    } else if (dept === 'ACCOUNTS') {
      buckets.accounts.push(u);
    } else if (dept === 'MANAGEMENT' || dept === 'IT_OPS' || dept === 'CONSULTANT') {
      buckets.management.push(u);
    } else if (dept && BANQUET_OPS_SUB_DEPT_SET.has(dept)) {
      subBuckets.get(dept)!.push(u);
    } else {
      // Fallback any legacy/unmapped operational staff into F&B Service under Banquet Operations so no user is ever hidden
      subBuckets.get('FB_SERVICE')!.push(u);
    }
  }

  const buildStandardGroup = (
    id: Exclude<MainDepartmentGroupId, 'banquet_ops'>,
    label: string,
    defaultDept: DepartmentKey,
    allUsers: UserAccount[],
    isHrmGroup = false
  ): DepartmentUserGroup | null => {
    const labelMatches = Boolean(q) && label.toLowerCase().includes(q);
    const filtered = q
      ? allUsers.filter((u) => matchesUserDirectoryQuery(u, q))
      : allUsers;

    if (q && filtered.length === 0 && !labelMatches) {
      return null;
    }

    return {
      id,
      label,
      defaultDept,
      isHrmGroup,
      totalUsers: allUsers.length,
      users: filtered,
      matchedBySearch: Boolean(q) && (filtered.length > 0 || labelMatches),
    };
  };

  // Build Banquet Operations parent group + its 6 sub-departments
  const subGroups: DepartmentSubGroup[] = [];
  let banquetOpsTotal = 0;
  const banquetOpsFilteredAll: UserAccount[] = [];
  const parentLabelMatches =
    Boolean(q) && 'banquet operations'.includes(q);

  for (const sub of BANQUET_OPS_SUB_DEPARTMENTS) {
    const rawSubUsers = subBuckets.get(sub.key) || [];
    banquetOpsTotal += rawSubUsers.length;
    const subLabelMatches = Boolean(q) && sub.label.toLowerCase().includes(q);
    const filteredSub = q
      ? rawSubUsers.filter((u) => matchesUserDirectoryQuery(u, q))
      : rawSubUsers;

    if (q && filteredSub.length === 0 && !subLabelMatches && !parentLabelMatches) {
      continue;
    }

    banquetOpsFilteredAll.push(...filteredSub);
    subGroups.push({
      id: sub.key,
      label: sub.label,
      totalUsers: rawSubUsers.length,
      users: filteredSub,
      matchedBySearch: Boolean(q) && (filteredSub.length > 0 || subLabelMatches),
    });
  }

  const result: DepartmentUserGroup[] = [];

  const mgmtGroup = buildStandardGroup(
    'management',
    'Management & IT Operations',
    'MANAGEMENT',
    buckets.management
  );
  if (mgmtGroup) result.push(mgmtGroup);

  const salesGroup = buildStandardGroup(
    'sales',
    'Banquet Sales',
    'BANQUET_SALES',
    buckets.sales
  );
  if (salesGroup) result.push(salesGroup);

  const accountsGroup = buildStandardGroup(
    'accounts',
    'Accounts & Finance',
    'ACCOUNTS',
    buckets.accounts
  );
  if (accountsGroup) result.push(accountsGroup);

  if (!q || subGroups.length > 0 || parentLabelMatches) {
    result.push({
      id: 'banquet_ops',
      label: 'Banquet Operations',
      defaultDept: 'FB_SERVICE',
      totalUsers: banquetOpsTotal,
      users: banquetOpsFilteredAll,
      subDepartments: subGroups,
      matchedBySearch:
        Boolean(q) &&
        (banquetOpsFilteredAll.length > 0 ||
          parentLabelMatches ||
          subGroups.some((s) => s.matchedBySearch)),
    });
  }

  const hrmGroup = buildStandardGroup(
    'hrm',
    'HRM',
    'MANAGEMENT',
    buckets.hrm,
    true
  );
  if (hrmGroup) result.push(hrmGroup);

  return result;
}
