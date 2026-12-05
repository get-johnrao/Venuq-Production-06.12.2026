import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CORPORATE_CLIENTS,
  INITIAL_HOTEL_UNITS,
  INITIAL_KEY_ACCOUNT_MANAGERS,
  INITIAL_MENU_PACKAGES,
  INITIAL_ROLE_TEMPLATES,
  INITIAL_VENUES,
} from '../data/initialData';
import {
  HOTQUBE_CRM_CLEANUP_VERSION_KEY,
  PREFILLED_PROPERTY_CLEANUP_VERSION_KEY,
  isPrefilledDemoUnit,
  runOneTimeHotQubeCrmCleanup,
  runOneTimePrefilledPropertyCleanup,
  stripPrefilledDataFromUnitSnapshot,
  stripPrefilledDemoUnits,
  stripPrefilledDemoUsers,
  stripPrefilledHotQubeEnquiries,
  stripPrefilledHotQubeQuotations,
} from './propertyCleanSlate';
import {
  createSeedHotQubeEnquiries,
  createSeedHotQubeQuotations,
  DEFAULT_HOTQUBE_WORKSPACE_CONFIG,
} from './hotqubeCrmEngine';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('stripPrefilledDemoUnits removes TN01 Grand Meridian & SM00 TrialHall while keeping IN00 and real clients', () => {
  const realClient = {
    code: 'KA01',
    name: 'Royal Orchid Convention Centre',
    subtitle: 'Bengaluru Convention Centre',
    address: '10 MG Road, Bengaluru',
    phone: '+91 80 1234 5678',
    email: 'events@royalorchid.in',
    status: 'Active' as const,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const { units, removedDemoCodes } = stripPrefilledDemoUnits(
    [...INITIAL_HOTEL_UNITS, realClient],
    INITIAL_HOTEL_UNITS[0]
  );

  assert.deepEqual(
    units.map((u) => u.code),
    ['IN00', 'KA01']
  );
  assert.deepEqual(removedDemoCodes.sort(), ['SM00', 'TN01']);
  assert.equal(isPrefilledDemoUnit(realClient), false);
});

test('stripPrefilledDemoUnits preserves a real client even if registered under TN01', () => {
  const realClientAtTn01 = {
    code: 'TN01',
    name: 'Sri Lakshmi Convention Centre',
    subtitle: 'Chennai Convention Centre',
    address: '45 Mount Poonamallee Road, Porur',
    phone: '+91 98401 44510',
    email: 'suresh@srilakshmiconvention.in',
    status: 'Active' as const,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const { units } = stripPrefilledDemoUnits(
    [INITIAL_HOTEL_UNITS[0], realClientAtTn01],
    INITIAL_HOTEL_UNITS[0]
  );

  assert.deepEqual(
    units.map((u) => u.code),
    ['IN00', 'TN01']
  );
});

test('stripPrefilledDataFromUnitSnapshot clears demo venues/clients/handlers but keeps templates intact', () => {
  const snapshot = {
    venues: [
      ...INITIAL_VENUES,
      { id: 'real-hall-1', name: 'Lotus Grand Hall', areaSqFt: 4000, status: 'Active' as const, defaultMg: 200, layouts: {} },
    ],
    corporateClients: [
      ...INITIAL_CORPORATE_CLIENTS,
      { id: 'real-client-1', companyName: 'Real Corp', contactPerson: 'Ravi', clientTier: 'Gold' as const, creditDays: 15, status: 'Active' as const },
    ],
    accountHandlers: INITIAL_KEY_ACCOUNT_MANAGERS,
    menuPackages: INITIAL_MENU_PACKAGES,
    enquiries: [{ id: 'demo-enq' }],
  };

  const cleaned = stripPrefilledDataFromUnitSnapshot(snapshot);
  assert.equal((cleaned.venues as { id: string }[]).length, 1);
  assert.equal((cleaned.venues as { id: string }[])[0].id, 'real-hall-1');
  assert.equal((cleaned.corporateClients as { id: string }[]).length, 1);
  assert.equal((cleaned.accountHandlers as unknown[]).length, 0);
  assert.equal((cleaned.enquiries as unknown[]).length, 0);
  // Templates preserved 100%
  assert.equal((cleaned.menuPackages as unknown[]).length, INITIAL_MENU_PACKAGES.length);
});

test('runOneTimePrefilledPropertyCleanup cleans storage once while preserving role templates and real data', () => {
  const storage = new MemoryStorage();
  storage.setItem('units', JSON.stringify(INITIAL_HOTEL_UNITS));
  storage.setItem('role_templates', JSON.stringify(INITIAL_ROLE_TEMPLATES));
  storage.setItem(
    'users',
    JSON.stringify([
      { id: 'local-superadmin-john', role: 'SuperAdmin', assignedUnitCode: 'IN00' },
      { id: 'local-admin-gm-tn01', role: 'Admin', assignedUnitCode: 'TN01' },
      { id: 'real-user-1', role: 'Admin', assignedUnitCode: 'KA01' },
    ])
  );
  storage.setItem('subs', JSON.stringify({ IN00: { unitCode: 'IN00' }, TN01: { unitCode: 'TN01' }, SM00: { unitCode: 'SM00' } }));
  storage.setItem('unit_TN01', JSON.stringify({ venues: INITIAL_VENUES }));
  storage.setItem('unit_IN00', JSON.stringify({ venues: INITIAL_VENUES, menuPackages: INITIAL_MENU_PACKAGES }));

  const first = runOneTimePrefilledPropertyCleanup({
    storage,
    corporateRootUnit: INITIAL_HOTEL_UNITS[0],
    unitsKey: 'units',
    usersKey: 'users',
    subscriptionsKey: 'subs',
    sheetRegistryKey: 'sheets',
    unitKeyPrefix: 'unit_',
  });

  assert.equal(first.ran, true);
  assert.equal(storage.getItem(PREFILLED_PROPERTY_CLEANUP_VERSION_KEY), 'done');
  assert.equal(storage.getItem('unit_TN01'), null);
  assert.equal(JSON.parse(storage.getItem('units')!).length, 1);
  assert.equal(JSON.parse(storage.getItem('users')!).length, 2);
  assert.equal(JSON.parse(storage.getItem('role_templates')!).length, INITIAL_ROLE_TEMPLATES.length);
  assert.equal(JSON.parse(storage.getItem('unit_IN00')!).venues.length, 0);
  assert.equal(JSON.parse(storage.getItem('unit_IN00')!).menuPackages.length, INITIAL_MENU_PACKAGES.length);

  // Second run is a no-op
  const second = runOneTimePrefilledPropertyCleanup({
    storage,
    corporateRootUnit: INITIAL_HOTEL_UNITS[0],
    unitsKey: 'units',
    usersKey: 'users',
    subscriptionsKey: 'subs',
    sheetRegistryKey: 'sheets',
    unitKeyPrefix: 'unit_',
  });
  assert.equal(second.ran, false);
});

test('stripPrefilledDemoUsers keeps SuperAdmin and real staff only', () => {
  const result = stripPrefilledDemoUsers(
    [
      { id: 'local-superadmin-john', username: 'john', name: 'Admin', role: 'SuperAdmin', department: 'CONSULTANT', assignedUnitCode: 'IN00' },
      { id: 'local-sales-mgr-tn01', username: 'sales', name: 'Priya', role: 'Editor', department: 'BANQUET_SALES', assignedUnitCode: 'TN01' },
      { id: 'custom-staff-1', username: 'mgr1', name: 'Real Manager', role: 'Admin', department: 'MANAGEMENT', assignedUnitCode: 'KA01' },
    ],
    ['TN01', 'SM00']
  );

  assert.deepEqual(
    result.map((u) => u.id),
    ['local-superadmin-john', 'custom-staff-1']
  );
});

test('stripPrefilledHotQubeEnquiries & Quotations clear all 5 demo leads and 1 demo quote while keeping real ones', () => {
  const seedEnqs = createSeedHotQubeEnquiries('2026-12-01');
  const realEnq = {
    ...seedEnqs[0],
    id: 'hq-enq-1733100000000-real1',
    refNo: 'VQ/ENQ/2026/00006',
    propertyName: 'Surya Palace Banquet Hall',
  };
  const cleanedEnqs = stripPrefilledHotQubeEnquiries([...seedEnqs, realEnq]);
  assert.equal(cleanedEnqs.length, 1);
  assert.equal(cleanedEnqs[0].id, realEnq.id);

  const seedQuotes = createSeedHotQubeQuotations('2026-12-01');
  const realQuote = {
    ...seedQuotes[0],
    id: 'hq-qtn-1733100000000-real1',
    refNo: 'VQ/QTN/2026/00002',
    customerName: 'Surya Palace Banquet Hall',
  };
  const cleanedQuotes = stripPrefilledHotQubeQuotations([...seedQuotes, realQuote]);
  assert.equal(cleanedQuotes.length, 1);
  assert.equal(cleanedQuotes[0].id, realQuote.id);
});

test('runOneTimeHotQubeCrmCleanup clears demo CRM records once while preserving plan config templates', () => {
  const storage = new MemoryStorage();
  storage.setItem('hq_enq', JSON.stringify(createSeedHotQubeEnquiries('2026-12-01')));
  storage.setItem('hq_qtn', JSON.stringify(createSeedHotQubeQuotations('2026-12-01')));
  storage.setItem('hq_cfg', JSON.stringify(DEFAULT_HOTQUBE_WORKSPACE_CONFIG));

  const first = runOneTimeHotQubeCrmCleanup({
    storage,
    enquiriesKey: 'hq_enq',
    quotationsKey: 'hq_qtn',
  });
  assert.equal(first.ran, true);
  assert.equal(first.removedEnquiries, 5);
  assert.equal(first.removedQuotations, 1);
  assert.equal(storage.getItem(HOTQUBE_CRM_CLEANUP_VERSION_KEY), 'done');
  assert.deepEqual(JSON.parse(storage.getItem('hq_enq')!), []);
  assert.deepEqual(JSON.parse(storage.getItem('hq_qtn')!), []);
  // Plan templates & branding untouched
  assert.equal(
    JSON.parse(storage.getItem('hq_cfg')!).plans.Growth.perHallMonthlyRate,
    DEFAULT_HOTQUBE_WORKSPACE_CONFIG.plans.Growth.perHallMonthlyRate
  );

  // Second run is a no-op
  const second = runOneTimeHotQubeCrmCleanup({
    storage,
    enquiriesKey: 'hq_enq',
    quotationsKey: 'hq_qtn',
  });
  assert.equal(second.ran, false);
});

