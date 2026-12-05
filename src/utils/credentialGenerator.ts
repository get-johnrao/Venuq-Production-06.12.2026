import { sha256Hex } from './authCrypto';
import { DepartmentKey, UserAccessRights, UserRole } from '../types';

export interface UnitHeadLevelPreset {
  levelKey: 'GM' | 'ACCOUNTS_MGR' | 'SALES_MGR';
  title: string;
  designation: string;
  usernameSuffix: string;
  role: Exclude<UserRole, 'SuperAdmin'>;
  department: DepartmentKey;
  rights: UserAccessRights;
  templateId: string;
}

export const SUPERADMIN_ROOT_IDENTITY = {
  username: 'John',
  homeUnitCode: 'IN00',
  anchorPrefix: 'John#IN00',
} as const;

export const UNIT_HEAD_LEVEL_PRESETS: UnitHeadLevelPreset[] = [
  {
    levelKey: 'GM',
    title: 'Level 1 — General Manager (Unit Head)',
    designation: 'General Manager',
    usernameSuffix: 'gm',
    role: 'Admin',
    department: 'MANAGEMENT',
    templateId: 'tpl-gm',
    rights: {
      canApproveRates: true,
      canOverrideNightAudit: false,
      canViewFinancials: true,
      canPublishFP: true,
    },
  },
  {
    levelKey: 'ACCOUNTS_MGR',
    title: 'Level 2 — Accounts Manager',
    designation: 'Accounts Manager',
    usernameSuffix: 'accounts',
    role: 'Commenter',
    department: 'ACCOUNTS',
    templateId: 'tpl-accounts-mgr',
    rights: {
      canApproveRates: false,
      canOverrideNightAudit: false,
      canViewFinancials: true,
      canPublishFP: false,
    },
  },
  {
    levelKey: 'SALES_MGR',
    title: 'Level 3 — Sales Manager',
    designation: 'Banquet Sales Manager',
    usernameSuffix: 'sales',
    role: 'Editor',
    department: 'BANQUET_SALES',
    templateId: 'tpl-sales-mgr',
    rights: {
      canApproveRates: false,
      canOverrideNightAudit: false,
      canViewFinancials: true,
      canPublishFP: true,
    },
  },
];

const SAFE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

/**
 * Generates a standardized username derived from the Property Code and Role/Level slug.
 * Example: KA01 + gm -> "ka01.gm"
 */
export function deriveUnitUsername(
  unitCode: string,
  roleSlug: string,
  existingUsernames: string[] = []
): string {
  const normUnit = (unitCode || 'IN00')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'unit';
  const normSlug = (roleSlug || 'staff')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '.')
    .replace(/^\.+|\.+$/g, '') || 'user';

  const base = `${normUnit}.${normSlug}`;
  const lowerSet = new Set(existingUsernames.map((u) => u.trim().toLowerCase()));
  if (!lowerSet.has(base)) return base;

  let counter = 2;
  while (lowerSet.has(`${base}${counter}`)) {
    counter += 1;
  }
  return `${base}${counter}`;
}

/**
 * Deterministically derives a strong, readable property credential password from the
 * SuperAdmin root anchor (John / IN00) combined with the target Unit Code, role slug,
 * and optional rotation nonce.
 */
export async function derivePasswordFromSuperAnchor(params: {
  unitCode: string;
  roleSlug: string;
  superAnchorSecret?: string;
  nonce?: number | string;
}): Promise<string> {
  const unit = (params.unitCode || 'IN00').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'IN00';
  const roleTag = (params.roleSlug || 'USER')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4);
  const formattedRole = roleTag
    ? roleTag.charAt(0).toUpperCase() + roleTag.slice(1).toLowerCase()
    : 'Usr';
  const anchor = (params.superAnchorSecret || `${SUPERADMIN_ROOT_IDENTITY.username}@${SUPERADMIN_ROOT_IDENTITY.homeUnitCode}`).trim();
  const nonceStr = params.nonce !== undefined ? `:${params.nonce}` : '';

  const digest = await sha256Hex(`${anchor}:${unit}:${params.roleSlug}${nonceStr}`);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    const byteVal = parseInt(digest.slice(i * 2, i * 2 + 2), 16);
    suffix += SAFE_CHARSET[byteVal % SAFE_CHARSET.length];
  }
  return `${unit}@${formattedRole}#${suffix}`;
}
