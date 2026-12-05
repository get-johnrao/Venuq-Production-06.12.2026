import type {
  CorporateClientMaster,
  HotelUnit,
  KeyAccountManagerMaster,
  UserAccount,
  VenueHall,
} from '../types';
import {
  INITIAL_CORPORATE_CLIENTS,
  INITIAL_KEY_ACCOUNT_MANAGERS,
  INITIAL_SAMPLE_VENUES,
  INITIAL_VENUES,
} from '../data/initialData';

export const PREFILLED_PROPERTY_CLEANUP_VERSION_KEY = 'venuq_clear_prefilled_property_data_v1';

export interface CleanupStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFILLED_DEMO_VENUE_IDS = new Set<string>([
  ...INITIAL_VENUES.map((v) => v.id),
  ...INITIAL_SAMPLE_VENUES.map((v) => v.id),
]);

const PREFILLED_DEMO_CLIENT_IDS = new Set<string>(INITIAL_CORPORATE_CLIENTS.map((c) => c.id));

const PREFILLED_DEMO_HANDLER_IDS = new Set<string>(INITIAL_KEY_ACCOUNT_MANAGERS.map((h) => h.id));

const PREFILLED_DEMO_USER_IDS = new Set<string>([
  'local-admin-gm-tn01',
  'local-sales-mgr-tn01',
  'local-banquet-mgr-tn01',
  'local-accounts-mgr-tn01',
  'local-kitchen-chef-tn01',
  'user-john-admin',
  'user-editor-priya',
  'user-commenter-ramesh',
  'user-collaborator-suresh',
  'user-demo-admin',
]);

/**
 * Identifies prefilled demo/sample properties (TN01 Grand Meridian Banquets, SM00 TrialHall)
 * without touching IN00 (Corporate HQ) or real client properties added by the user.
 */
export function isPrefilledDemoUnit(unit: HotelUnit | null | undefined): boolean {
  if (!unit || !unit.code) return false;
  const code = unit.code.trim().toUpperCase();
  const name = (unit.name || '').trim();
  if (code === 'IN00') return false;
  if (unit.isSampleUnit) return true;
  if (code === 'SM00' && /trialhall/i.test(name)) return true;
  if (code === 'TN01' && /(grand meridian|residency)/i.test(name)) return true;
  return false;
}

/**
 * Strips prefilled demo properties while guaranteeing the protected Corporate HQ unit (IN00)
 * and all real client properties remain intact.
 */
export function stripPrefilledDemoUnits(
  storedUnits: HotelUnit[] | null | undefined,
  corporateRootUnit: HotelUnit
): { units: HotelUnit[]; removedDemoCodes: string[] } {
  const removedDemoCodes: string[] = [];
  const byCode = new Map<string, HotelUnit>();
  byCode.set(corporateRootUnit.code.toUpperCase(), {
    ...corporateRootUnit,
    code: corporateRootUnit.code.toUpperCase(),
  });

  if (Array.isArray(storedUnits)) {
    for (const u of storedUnits) {
      if (!u || !u.code) continue;
      const normCode = u.code.trim().toUpperCase();
      if (isPrefilledDemoUnit(u)) {
        removedDemoCodes.push(normCode);
        continue;
      }
      byCode.set(normCode, { ...u, code: normCode });
    }
  }

  return {
    units: Array.from(byCode.values()),
    removedDemoCodes,
  };
}

/**
 * Strips prefilled demo governance staff while keeping SuperAdmin and real client staff accounts.
 */
export function stripPrefilledDemoUsers(
  storedUsers: UserAccount[] | null | undefined,
  removedDemoCodes: string[]
): UserAccount[] {
  if (!Array.isArray(storedUsers)) return [];
  const removedCodeSet = new Set(removedDemoCodes.map((c) => c.toUpperCase()));
  return storedUsers.filter((u) => {
    if (!u || !u.id) return false;
    if (u.role === 'SuperAdmin') return true;
    if (PREFILLED_DEMO_USER_IDS.has(u.id)) return false;
    const unitCode = (u.assignedUnitCode || '').trim().toUpperCase();
    if (unitCode && removedCodeSet.has(unitCode)) return false;
    return true;
  });
}

/**
 * Clears prefilled demo venues, demo corporate clients, demo account handlers, and legacy
 * demo transactional records from a unit snapshot while preserving 100% of templates
 * (menu packages, meal sessions, course categories, inclusions, event types, lead sources,
 * settlement modes, session slots, dropdown classifications, tariff rules, BEO presets,
 * quotation section templates, proforma settings, Muhurtham calendar, ERP checklists,
 * and venue brochure templates).
 */
export function stripPrefilledDataFromUnitSnapshot<T extends Record<string, unknown>>(
  snapshot: T
): T {
  const venues = Array.isArray(snapshot.venues)
    ? (snapshot.venues as VenueHall[]).filter((v) => v && !PREFILLED_DEMO_VENUE_IDS.has(v.id))
    : [];
  const corporateClients = Array.isArray(snapshot.corporateClients)
    ? (snapshot.corporateClients as CorporateClientMaster[]).filter(
        (c) => c && !PREFILLED_DEMO_CLIENT_IDS.has(c.id)
      )
    : [];
  const accountHandlers = Array.isArray(snapshot.accountHandlers)
    ? (snapshot.accountHandlers as KeyAccountManagerMaster[]).filter(
        (h) => h && !PREFILLED_DEMO_HANDLER_IDS.has(h.id)
      )
    : [];

  return {
    ...snapshot,
    venues,
    corporateClients,
    accountHandlers,
    enquiries: [],
    paymentReceipts: [],
    taxInvoices: [],
    cashierTallies: [],
    nightAuditRecords: [],
    auditLogs: [],
    chatMessages: [],
  };
}

/**
 * Runs a safe one-time migration on localStorage to clear prefilled demo properties,
 * prefilled demo staff, and prefilled demo property operational records while preserving
 * all templates (Role Preset Templates, Menus, Quotation Sections, BEO Presets, etc.)
 * and any real client properties already entered.
 */
export function runOneTimePrefilledPropertyCleanup(params: {
  storage: CleanupStorageLike;
  corporateRootUnit: HotelUnit;
  unitsKey: string;
  usersKey: string;
  subscriptionsKey: string;
  sheetRegistryKey: string;
  unitKeyPrefix: string;
}): { ran: boolean; removedDemoCodes: string[] } {
  const {
    storage,
    corporateRootUnit,
    unitsKey,
    usersKey,
    subscriptionsKey,
    sheetRegistryKey,
    unitKeyPrefix,
  } = params;

  try {
    if (storage.getItem(PREFILLED_PROPERTY_CLEANUP_VERSION_KEY) === 'done') {
      return { ran: false, removedDemoCodes: [] };
    }

    const read = <T,>(key: string): T | null => {
      try {
        const raw = storage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        return null;
      }
    };

    const storedUnits = read<HotelUnit[]>(unitsKey);
    const { units: cleanedUnits, removedDemoCodes } = stripPrefilledDemoUnits(
      storedUnits,
      corporateRootUnit
    );
    storage.setItem(unitsKey, JSON.stringify(cleanedUnits));

    // Remove demo unit snapshots, subscriptions, and sheet registry entries
    const storedSubs = read<Record<string, unknown>>(subscriptionsKey);
    const storedSheets = read<Record<string, unknown>>(sheetRegistryKey);
    const codesToRemove = new Set<string>(['TN01', 'SM00', ...removedDemoCodes]);

    // Protect any real client unit that happened to reuse a code (not flagged as demo)
    cleanedUnits.forEach((u) => codesToRemove.delete(u.code.toUpperCase()));

    codesToRemove.forEach((demoCode) => {
      storage.removeItem(`${unitKeyPrefix}${demoCode}`);
      if (storedSubs && demoCode in storedSubs) {
        delete storedSubs[demoCode];
      }
      if (storedSheets && demoCode in storedSheets) {
        delete storedSheets[demoCode];
      }
    });

    if (storedSubs) {
      storage.setItem(subscriptionsKey, JSON.stringify(storedSubs));
    }
    if (storedSheets) {
      storage.setItem(sheetRegistryKey, JSON.stringify(storedSheets));
    }

    // Clean prefilled demo venues/clients/handlers from IN00 snapshot while keeping all templates
    const rootSnapKey = `${unitKeyPrefix}${corporateRootUnit.code.toUpperCase()}`;
    const rootSnap = read<Record<string, unknown>>(rootSnapKey);
    if (rootSnap) {
      storage.setItem(rootSnapKey, JSON.stringify(stripPrefilledDataFromUnitSnapshot(rootSnap)));
    }

    // Clean prefilled demo users while preserving SuperAdmin and real staff
    const storedUsers = read<UserAccount[]>(usersKey);
    if (storedUsers) {
      const cleanedUsers = stripPrefilledDemoUsers(storedUsers, Array.from(codesToRemove));
      storage.setItem(usersKey, JSON.stringify(cleanedUsers));
    }

    storage.setItem(PREFILLED_PROPERTY_CLEANUP_VERSION_KEY, 'done');
    return { ran: true, removedDemoCodes: Array.from(codesToRemove) };
  } catch {
    return { ran: false, removedDemoCodes: [] };
  }
}

// ─── VenuQ Business Console (HotQube SaaS CRM) Demo Data Cleanup ────────────

export const HOTQUBE_CRM_CLEANUP_VERSION_KEY = 'hotqube_clear_prefilled_crm_data_v1';

const SEED_HOTQUBE_ENQUIRY_IDS = new Set<string>([
  'hq-enq-1',
  'hq-enq-2',
  'hq-enq-3',
  'hq-enq-4',
  'hq-enq-5',
]);

const SEED_HOTQUBE_QUOTATION_IDS = new Set<string>(['hq-qtn-1']);

const SEED_HOTQUBE_DEMO_PROPERTY_NAMES = new Set<string>([
  'sri lakshmi convention centre',
  'sri balaji mahal',
  'southern grand hotel',
  'pearl residency & banquets',
  'lotus marriage hall',
]);

/**
 * Matches ONLY the 5 seeded demo enquiries (`hq-enq-1`..`hq-enq-5`) with known sample property names,
 * preserving any real prospect added by the user (which receives a timestamped `hq-enq-<ms>-...` id).
 */
export function isPrefilledHotQubeDemoEnquiry(
  enquiry: { id?: string; propertyName?: string } | null | undefined
): boolean {
  if (!enquiry || !enquiry.id) return false;
  if (!SEED_HOTQUBE_ENQUIRY_IDS.has(enquiry.id)) return false;
  const normalizedName = (enquiry.propertyName || '').trim().toLowerCase();
  return SEED_HOTQUBE_DEMO_PROPERTY_NAMES.has(normalizedName);
}

/**
 * Matches ONLY the seeded sample quotation (`hq-qtn-1`) for the demo prospect.
 */
export function isPrefilledHotQubeDemoQuotation(
  quotation: { id?: string; customerName?: string } | null | undefined
): boolean {
  if (!quotation || !quotation.id) return false;
  if (!SEED_HOTQUBE_QUOTATION_IDS.has(quotation.id)) return false;
  const normalizedName = (quotation.customerName || '').trim().toLowerCase();
  return SEED_HOTQUBE_DEMO_PROPERTY_NAMES.has(normalizedName);
}

export function stripPrefilledHotQubeEnquiries<
  T extends { id?: string; propertyName?: string }
>(enquiries: T[] | null | undefined): T[] {
  if (!Array.isArray(enquiries)) return [];
  return enquiries.filter((e) => !isPrefilledHotQubeDemoEnquiry(e));
}

export function stripPrefilledHotQubeQuotations<
  T extends { id?: string; customerName?: string }
>(quotations: T[] | null | undefined): T[] {
  if (!Array.isArray(quotations)) return [];
  return quotations.filter((q) => !isPrefilledHotQubeDemoQuotation(q));
}

/**
 * Runs a safe one-time migration on localStorage for the VenuQ Business Console
 * to clear seeded sample prospects and quotations while preserving real user-entered
 * enquiries/quotations and keeping all Starter/Growth/Enterprise plan templates (`configKey`).
 */
export function runOneTimeHotQubeCrmCleanup(params: {
  storage: CleanupStorageLike;
  enquiriesKey: string;
  quotationsKey: string;
}): { ran: boolean; removedEnquiries: number; removedQuotations: number } {
  const { storage, enquiriesKey, quotationsKey } = params;
  try {
    if (storage.getItem(HOTQUBE_CRM_CLEANUP_VERSION_KEY) === 'done') {
      return { ran: false, removedEnquiries: 0, removedQuotations: 0 };
    }

    let removedEnquiries = 0;
    let removedQuotations = 0;

    const rawEnq = storage.getItem(enquiriesKey);
    if (rawEnq) {
      try {
        const parsed = JSON.parse(rawEnq) as { id?: string; propertyName?: string }[];
        const cleaned = stripPrefilledHotQubeEnquiries(parsed);
        removedEnquiries = Math.max(0, (Array.isArray(parsed) ? parsed.length : 0) - cleaned.length);
        storage.setItem(enquiriesKey, JSON.stringify(cleaned));
      } catch {
        storage.setItem(enquiriesKey, JSON.stringify([]));
      }
    }

    const rawQtn = storage.getItem(quotationsKey);
    if (rawQtn) {
      try {
        const parsed = JSON.parse(rawQtn) as { id?: string; customerName?: string }[];
        const cleaned = stripPrefilledHotQubeQuotations(parsed);
        removedQuotations = Math.max(0, (Array.isArray(parsed) ? parsed.length : 0) - cleaned.length);
        storage.setItem(quotationsKey, JSON.stringify(cleaned));
      } catch {
        storage.setItem(quotationsKey, JSON.stringify([]));
      }
    }

    storage.setItem(HOTQUBE_CRM_CLEANUP_VERSION_KEY, 'done');
    return { ran: true, removedEnquiries, removedQuotations };
  } catch {
    return { ran: false, removedEnquiries: 0, removedQuotations: 0 };
  }
}

