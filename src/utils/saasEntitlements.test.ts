import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PROPERTY_MODULES,
  canDeactivateProperty,
  canUserAccessPropertyModule,
  evaluatePropertyLoginAccess,
  formatPropertyModulesSummary,
  getPropertyEnabledModules,
  getUserEffectiveAssignedModules,
  isPropertyReadOnlyArchive,
  pruneAssignedModulesForProperty,
} from './saasEntitlements';

test('getPropertyEnabledModules respects explicit manual checkboxes including Core-Only empty array', () => {
  assert.deepEqual(getPropertyEnabledModules({ code: 'TN01' }), ALL_PROPERTY_MODULES);
  assert.deepEqual(
    getPropertyEnabledModules({ code: 'KA01', enabledModules: ['finance', 'engineering'] }),
    ['engineering', 'finance']
  );
  assert.deepEqual(getPropertyEnabledModules({ code: 'MH01', enabledModules: [] }), []);
  assert.deepEqual(getPropertyEnabledModules({ code: 'ALL', enabledModules: [] }), ALL_PROPERTY_MODULES);
});

test('multi-hat lean manager accesses strictly the intersection of assigned modules and property entitlements', () => {
  const leanUnit = {
    code: 'KA01',
    enabledModules: ['engineering', 'housekeeping', 'finance'] as const,
  };
  const salesOpsMgr = {
    role: 'Editor' as const,
    department: 'BANQUET_SALES' as const,
    assignedModules: ['engineering', 'housekeeping', 'hrm'] as const,
  };

  const effective = getUserEffectiveAssignedModules(
    { ...salesOpsMgr, assignedModules: [...salesOpsMgr.assignedModules] },
    { code: leanUnit.code, enabledModules: [...leanUnit.enabledModules] }
  );

  // HRM is disabled on property KA01 so it is excluded; Finance is unassigned on this manager
  assert.deepEqual(effective, ['engineering', 'housekeeping']);
  assert.equal(
    canUserAccessPropertyModule(
      { ...salesOpsMgr, assignedModules: [...salesOpsMgr.assignedModules] },
      { code: leanUnit.code, enabledModules: [...leanUnit.enabledModules] },
      'engineering'
    ),
    true
  );
  assert.equal(
    canUserAccessPropertyModule(
      { ...salesOpsMgr, assignedModules: [...salesOpsMgr.assignedModules] },
      { code: leanUnit.code, enabledModules: [...leanUnit.enabledModules] },
      'housekeeping'
    ),
    true
  );
  assert.equal(
    canUserAccessPropertyModule(
      { ...salesOpsMgr, assignedModules: [...salesOpsMgr.assignedModules] },
      { code: leanUnit.code, enabledModules: [...leanUnit.enabledModules] },
      'hrm'
    ),
    false
  );
  assert.equal(
    canUserAccessPropertyModule(
      { ...salesOpsMgr, assignedModules: [...salesOpsMgr.assignedModules] },
      { code: leanUnit.code, enabledModules: [...leanUnit.enabledModules] },
      'finance'
    ),
    false
  );
});

test('large hotel departmental supervisor is scoped strictly to their single assigned module', () => {
  const fullHotel = { code: 'TN01', enabledModules: [...ALL_PROPERTY_MODULES] };
  const hkSupervisor = {
    role: 'Collaborator' as const,
    department: 'HOUSEKEEPING' as const,
    assignedModules: ['housekeeping' as const],
  };

  assert.deepEqual(getUserEffectiveAssignedModules(hkSupervisor, fullHotel), ['housekeeping']);
  assert.equal(canUserAccessPropertyModule(hkSupervisor, fullHotel, 'housekeeping'), true);
  assert.equal(canUserAccessPropertyModule(hkSupervisor, fullHotel, 'engineering'), false);
  assert.equal(canUserAccessPropertyModule(hkSupervisor, fullHotel, 'finance'), false);
});

test('SuperAdmin and Unit Admin see all modules enabled on the property, never disabled ones', () => {
  const partialHotel = { code: 'DL01', enabledModules: ['finance' as const, 'housekeeping' as const] };
  const unitAdmin = { role: 'Admin' as const, department: 'MANAGEMENT' as const };
  const superAdmin = { role: 'SuperAdmin' as const, department: 'CONSULTANT' as const };

  assert.deepEqual(getUserEffectiveAssignedModules(unitAdmin, partialHotel), ['housekeeping', 'finance']);
  assert.deepEqual(getUserEffectiveAssignedModules(superAdmin, partialHotel), ['housekeeping', 'finance']);
  assert.equal(canUserAccessPropertyModule(superAdmin, partialHotel, 'hrm'), false);
});

test('deactivated property blocks non-SuperAdmin staff logins while granting SuperAdmin read-only archive access', () => {
  const inactiveUnit = {
    code: 'KA01',
    name: 'Grand Residency Bengaluru',
    status: 'Inactive' as const,
  };
  const activeUnit = {
    code: 'TN01',
    name: 'The Residency Towers',
    status: 'Active' as const,
  };

  assert.equal(isPropertyReadOnlyArchive(inactiveUnit), true);
  assert.equal(isPropertyReadOnlyArchive(activeUnit), false);
  assert.equal(canDeactivateProperty('IN00'), false);
  assert.equal(canDeactivateProperty('ALL'), false);
  assert.equal(canDeactivateProperty('KA01'), true);

  const staffCheck = evaluatePropertyLoginAccess(
    { role: 'Editor', assignedUnitCode: 'KA01' },
    inactiveUnit
  );
  assert.equal(staffCheck.allowed, false);
  assert.equal(staffCheck.isReadOnlyArchive, true);
  assert.match(staffCheck.reason || '', /deactivated/i);

  const adminCheck = evaluatePropertyLoginAccess(
    { role: 'Admin', assignedUnitCode: 'KA01' },
    inactiveUnit
  );
  assert.equal(adminCheck.allowed, false);

  const superCheck = evaluatePropertyLoginAccess(
    { role: 'SuperAdmin', assignedUnitCode: 'IN00' },
    inactiveUnit
  );
  assert.equal(superCheck.allowed, true);
  assert.equal(superCheck.isReadOnlyArchive, true);
});

test('pruneAssignedModulesForProperty and formatPropertyModulesSummary behave cleanly', () => {
  assert.deepEqual(
    pruneAssignedModulesForProperty(['engineering', 'hrm', 'finance'], ['engineering', 'housekeeping']),
    ['engineering']
  );
  assert.equal(
    formatPropertyModulesSummary({ code: 'MH01', enabledModules: [] }),
    'Core Banquets Only'
  );
  assert.equal(
    formatPropertyModulesSummary({ code: 'KA01', enabledModules: ['engineering', 'housekeeping'] }),
    '2 Add-Ons (Engineering, Housekeeping)'
  );
});
