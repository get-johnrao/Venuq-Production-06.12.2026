import { stripTransactionalBookingData } from './nightAuditEngine';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_LOCAL_UNIT_KEY_PREFIX = 'venuq_local_v1_unit_';

export const normalizeTargetUnitCodes = (codes: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  codes.forEach((raw) => {
    const clean = (raw || '').trim().toUpperCase();
    if (clean && clean !== 'ALL' && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out;
};

/**
 * Returns the exact confirmation phrase SuperAdmin must type before executing a Clean-Slate purge:
 * - 1 selected property -> that exact Property Unit Code (e.g., "TN01")
 * - All properties selected (when > 1 registered) -> "PURGE ALL"
 * - Multiple subset selected -> sorted comma-separated Property Unit Codes (e.g., "KA01, TN01")
 */
export const getRequiredPurgeConfirmationText = (
  selectedUnitCodes: string[],
  allRegisteredUnitCodes: string[]
): string => {
  const normalizedSelected = normalizeTargetUnitCodes(selectedUnitCodes);
  const normalizedAll = normalizeTargetUnitCodes(allRegisteredUnitCodes);

  if (normalizedSelected.length === 0) return '';
  if (normalizedSelected.length === 1) return normalizedSelected[0];

  if (
    normalizedAll.length > 1 &&
    normalizedSelected.length === normalizedAll.length &&
    normalizedAll.every((code) => normalizedSelected.includes(code))
  ) {
    return 'PURGE ALL';
  }

  return [...normalizedSelected].sort().join(', ');
};

export const doesPurgeConfirmationMatch = (
  typedInput: string,
  selectedUnitCodes: string[],
  allRegisteredUnitCodes: string[]
): boolean => {
  const required = getRequiredPurgeConfirmationText(
    selectedUnitCodes,
    allRegisteredUnitCodes
  );
  if (!required) return false;

  const cleanTyped = (typedInput || '').trim().toUpperCase();
  if (!cleanTyped) return false;

  if (required === 'PURGE ALL') {
    return cleanTyped === 'PURGE ALL';
  }

  const normalizedSelected = normalizeTargetUnitCodes(selectedUnitCodes);
  if (normalizedSelected.length === 1) {
    return cleanTyped === normalizedSelected[0];
  }

  // Multi-unit subset: allow comma or whitespace separated codes in any order as long as exact set matches
  const typedTokens = normalizeTargetUnitCodes(cleanTyped.split(/[\s,]+/));
  if (typedTokens.length !== normalizedSelected.length) return false;
  return normalizedSelected.every((code) => typedTokens.includes(code));
};

/**
 * Purges transactional booking data ONLY for the specified target unit codes in storage.
 * Leaves all unselected units' data, all Banquet Masters, Users, and SuperAdmin Subscription/Billing/Audit records intact.
 */
export const purgeTransactionalBookingsInStorage = (
  storage: StorageLike,
  targetUnitCodes: string[],
  todayDateStr: string,
  unitKeyPrefix: string = DEFAULT_LOCAL_UNIT_KEY_PREFIX
): { clearedUnits: string[] } => {
  const normalizedTargets = normalizeTargetUnitCodes(targetUnitCodes);
  const clearedUnits: string[] = [];

  normalizedTargets.forEach((unitCode) => {
    const storageKey = `${unitKeyPrefix}${unitCode}`;
    let existing: Record<string, unknown> | null = null;
    try {
      const raw = storage.getItem(storageKey);
      existing = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      existing = null;
    }

    const nextSnapshot = existing
      ? stripTransactionalBookingData(existing, todayDateStr)
      : {
          activeBusinessDate: todayDateStr,
          enquiries: [],
          paymentReceipts: [],
          taxInvoices: [],
          cashierTallies: [],
          nightAuditRecords: [],
          auditLogs: [],
        };

    try {
      storage.setItem(storageKey, JSON.stringify(nextSnapshot));
      clearedUnits.push(unitCode);
    } catch {
      // Ignore storage quota errors
    }
  });

  return { clearedUnits };
};
