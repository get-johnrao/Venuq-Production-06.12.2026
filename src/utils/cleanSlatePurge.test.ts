import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_UNIT_KEY_PREFIX,
  StorageLike,
  doesPurgeConfirmationMatch,
  getRequiredPurgeConfirmationText,
  purgeTransactionalBookingsInStorage,
} from './cleanSlatePurge';

const createMockStorage = (initial: Record<string, unknown> = {}): StorageLike & {
  dump: () => Record<string, unknown>;
} => {
  const map = new Map<string, string>();
  Object.entries(initial).forEach(([k, v]) => {
    map.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  });
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => {
      const out: Record<string, unknown> = {};
      map.forEach((val, key) => {
        try {
          out[key] = JSON.parse(val);
        } catch {
          out[key] = val;
        }
      });
      return out;
    },
  };
};

test('Single-property purge clears only target unit bookings while keeping Masters, other units, Users, and Billing/Audits intact', () => {
  const tn01Key = `${DEFAULT_LOCAL_UNIT_KEY_PREFIX}TN01`;
  const ka01Key = `${DEFAULT_LOCAL_UNIT_KEY_PREFIX}KA01`;
  const subscriptionsKey = 'venuq_property_subscriptions_v1';
  const usersKey = 'venuq_local_v1_users';

  const storage = createMockStorage({
    [tn01Key]: {
      activeBusinessDate: '2026-10-12',
      venues: [{ id: 'v-1', name: 'Grand Ballroom' }],
      menuPackages: [{ id: 'm-1', name: 'Royal Veg' }],
      enquiries: [{ id: 'e-1', refNo: 'VQ-101' }],
      paymentReceipts: [{ id: 'r-1', amount: 50000 }],
      taxInvoices: [{ id: 'inv-1', total: 120000 }],
      cashierTallies: [{ id: 'ct-1' }],
      nightAuditRecords: [{ id: 'na-1' }],
      auditLogs: [
        { id: 'a-booking', refNo: 'VQ-101', fieldModified: 'STAGE' },
        { id: 'a-master', refNo: 'USER_MANAGEMENT', fieldModified: 'USER_CREATED' },
      ],
    },
    [ka01Key]: {
      activeBusinessDate: '2026-10-12',
      venues: [{ id: 'v-ka', name: 'Emerald Lawn' }],
      enquiries: [{ id: 'e-ka-1', refNo: 'KA-201' }],
      paymentReceipts: [{ id: 'r-ka-1', amount: 75000 }],
    },
    [subscriptionsKey]: {
      TN01: { invoices: [{ id: 'sub-inv-1' }], internalAudits: [{ id: 'ia-1' }] },
    },
    [usersKey]: [{ id: 'u-1', username: 'tn01.gm' }],
  });

  const res = purgeTransactionalBookingsInStorage(storage, ['tn01'], '2026-11-27');
  assert.deepEqual(res.clearedUnits, ['TN01']);

  const dumped = storage.dump() as Record<string, any>;

  // TN01 transactional booking data cleared & business date reset
  assert.equal(dumped[tn01Key].activeBusinessDate, '2026-11-27');
  assert.deepEqual(dumped[tn01Key].enquiries, []);
  assert.deepEqual(dumped[tn01Key].paymentReceipts, []);
  assert.deepEqual(dumped[tn01Key].taxInvoices, []);
  assert.deepEqual(dumped[tn01Key].cashierTallies, []);
  assert.deepEqual(dumped[tn01Key].nightAuditRecords, []);
  // TN01 masters & non-booking master audit preserved
  assert.equal(dumped[tn01Key].venues.length, 1);
  assert.equal(dumped[tn01Key].menuPackages.length, 1);
  assert.equal(dumped[tn01Key].auditLogs.length, 1);
  assert.equal(dumped[tn01Key].auditLogs[0].id, 'a-master');

  // Unselected KA01 bookings completely untouched
  assert.equal(dumped[ka01Key].enquiries.length, 1);
  assert.equal(dumped[ka01Key].paymentReceipts.length, 1);
  assert.equal(dumped[ka01Key].activeBusinessDate, '2026-10-12');

  // Users and SuperAdmin Billing/Invoices/Internal Audits completely untouched
  assert.equal(dumped[usersKey].length, 1);
  assert.equal(dumped[subscriptionsKey].TN01.invoices.length, 1);
  assert.equal(dumped[subscriptionsKey].TN01.internalAudits.length, 1);
});

test('Multi-property subset purge clears all selected properties only', () => {
  const storage = createMockStorage({
    [`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}TN01`]: { enquiries: [{ id: '1' }], venues: [{ id: 'v1' }] },
    [`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}KA01`]: { enquiries: [{ id: '2' }], venues: [{ id: 'v2' }] },
    [`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}MH01`]: { enquiries: [{ id: '3' }], venues: [{ id: 'v3' }] },
  });

  const res = purgeTransactionalBookingsInStorage(storage, ['TN01', 'KA01'], '2026-11-27');
  assert.deepEqual(res.clearedUnits, ['TN01', 'KA01']);

  const dumped = storage.dump() as Record<string, any>;
  assert.deepEqual(dumped[`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}TN01`].enquiries, []);
  assert.deepEqual(dumped[`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}KA01`].enquiries, []);
  assert.equal(dumped[`${DEFAULT_LOCAL_UNIT_KEY_PREFIX}MH01`].enquiries.length, 1);
});

test('Confirmation phrase rules require Property Unit Code, subset codes, or PURGE ALL', () => {
  const allUnits = ['IN00', 'TN01', 'KA01'];

  // Single unit -> exact unit code
  assert.equal(getRequiredPurgeConfirmationText(['TN01'], allUnits), 'TN01');
  assert.equal(doesPurgeConfirmationMatch('tn01', ['TN01'], allUnits), true);
  assert.equal(doesPurgeConfirmationMatch('KA01', ['TN01'], allUnits), false);

  // Multi-unit subset -> comma-separated codes (order-insensitive match)
  assert.equal(getRequiredPurgeConfirmationText(['TN01', 'KA01'], allUnits), 'KA01, TN01');
  assert.equal(doesPurgeConfirmationMatch('TN01, KA01', ['TN01', 'KA01'], allUnits), true);
  assert.equal(doesPurgeConfirmationMatch('TN01', ['TN01', 'KA01'], allUnits), false);

  // All units -> PURGE ALL
  assert.equal(getRequiredPurgeConfirmationText(['IN00', 'TN01', 'KA01'], allUnits), 'PURGE ALL');
  assert.equal(doesPurgeConfirmationMatch('purge all', ['IN00', 'TN01', 'KA01'], allUnits), true);
  assert.equal(doesPurgeConfirmationMatch('TN01', ['IN00', 'TN01', 'KA01'], allUnits), false);
});
