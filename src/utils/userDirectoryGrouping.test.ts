import test from 'node:test';
import assert from 'node:assert/strict';
import type { HotelUnit, UserAccount } from '../types';
import {
  BANQUET_OPS_SUB_DEPARTMENTS,
  groupUnitUsersByDepartment,
  groupUsersByPropertyUnit,
} from './userDirectoryGrouping';

const mockUnits: HotelUnit[] = [
  {
    code: 'IN00',
    name: 'VenuQ Corporate HQ',
    subtitle: 'Corporate',
    address: 'Chennai',
    phone: '8249770898',
    email: 'hq@venuq.in',
    status: 'Active',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    code: 'TN01',
    name: 'Grand Meridian Banquets',
    subtitle: 'Chennai',
    address: 'Chennai',
    phone: '8249770898',
    email: 'tn01@venuq.in',
    status: 'Active',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    code: 'KA01',
    name: 'Emerald Pavilion',
    subtitle: 'Bengaluru',
    address: 'Bengaluru',
    phone: '8249770898',
    email: 'ka01@venuq.in',
    status: 'Active',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    code: 'OLD1',
    name: 'Legacy Heritage Hall',
    subtitle: 'Archived',
    address: 'Madurai',
    phone: '8249770898',
    email: 'old1@venuq.in',
    status: 'Inactive',
    createdAt: '2026-01-01T00:00:00Z',
  },
];

const makeUser = (overrides: Partial<UserAccount>): UserAccount => ({
  id: overrides.id || 'u-1',
  username: overrides.username || 'staff1',
  name: overrides.name || 'Staff Member',
  role: overrides.role || 'Editor',
  department: overrides.department || 'BANQUET_SALES',
  assignedUnitCode: overrides.assignedUnitCode || 'TN01',
  designation: overrides.designation || 'Banquet Sales Manager',
  rights: {
    canApproveRates: false,
    canOverrideNightAudit: false,
    canViewFinancials: true,
    canPublishFP: true,
  },
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

test('SuperAdmin accounts group under IN00 home unit and zero-staff/archived units remain rendered', () => {
  const users: UserAccount[] = [
    makeUser({
      id: 'sa-1',
      username: 'superlead',
      name: 'VenuQ Corporate Admin',
      role: 'SuperAdmin',
      department: 'CONSULTANT',
      assignedUnitCode: 'ALL',
    }),
    makeUser({
      id: 'tn-gm',
      username: 'tn01.gm',
      name: 'Vikram Menon',
      role: 'Admin',
      department: 'MANAGEMENT',
      assignedUnitCode: 'TN01',
    }),
  ];

  const groups = groupUsersByPropertyUnit(users, mockUnits, 'TN01', '');
  assert.equal(groups.length, 4);
  // Active unit TN01 comes first
  assert.equal(groups[0].unitCode, 'TN01');
  assert.equal(groups[0].isActiveUnit, true);
  assert.equal(groups[0].users.length, 1);

  // SuperAdmin placed inside home unit IN00
  const in00 = groups.find((g) => g.unitCode === 'IN00')!;
  assert.equal(in00.users.length, 1);
  assert.equal(in00.users[0].id, 'sa-1');

  // Zero-staff active unit KA01 and archived unit OLD1 still appear
  const ka01 = groups.find((g) => g.unitCode === 'KA01')!;
  assert.equal(ka01.totalUsersInUnit, 0);
  const old1 = groups.find((g) => g.unitCode === 'OLD1')!;
  assert.equal(old1.status, 'Inactive');
  assert.equal(old1.totalUsersInUnit, 0);
});

test('Search filters by Name, @username, Designation, and Unit Code and flags matching units', () => {
  const users: UserAccount[] = [
    makeUser({
      id: 'u-sales',
      username: 'tn01.sales',
      name: 'Priya Nair',
      designation: 'Senior Banquet Sales',
      assignedUnitCode: 'TN01',
    }),
    makeUser({
      id: 'u-eng',
      username: 'ka01.eng',
      name: 'Arjun Das',
      designation: 'Chief AV Engineer',
      department: 'ENGINEERING',
      assignedUnitCode: 'KA01',
    }),
  ];

  // Search by @username
  const byHandle = groupUsersByPropertyUnit(users, mockUnits, 'TN01', '@ka01.eng');
  assert.equal(byHandle.length, 1);
  assert.equal(byHandle[0].unitCode, 'KA01');
  assert.equal(byHandle[0].matchedBySearch, true);
  assert.equal(byHandle[0].users[0].name, 'Arjun Das');

  // Search by designation
  const byDesignation = groupUsersByPropertyUnit(users, mockUnits, 'TN01', 'AV Engineer');
  assert.equal(byDesignation.length, 1);
  assert.equal(byDesignation[0].unitCode, 'KA01');

  // Search by Unit Code (even for archived/0-staff unit OLD1)
  const byUnitCode = groupUsersByPropertyUnit(users, mockUnits, 'TN01', 'OLD1');
  assert.equal(byUnitCode.length, 1);
  assert.equal(byUnitCode[0].unitCode, 'OLD1');
  assert.equal(byUnitCode[0].matchedBySearch, true);
});

test('Unit Admin view groups into Main Departments with 6 Banquet Operations sub-departments and zero duplicates', () => {
  const unitUsers: UserAccount[] = [
    makeUser({ id: '1', name: 'GM User', department: 'MANAGEMENT', role: 'Admin', designation: 'General Manager' }),
    makeUser({ id: '2', name: 'Sales Lead', department: 'BANQUET_SALES', designation: 'Sales Manager' }),
    makeUser({ id: '3', name: 'Accounts Lead', department: 'ACCOUNTS', role: 'Commenter', designation: 'Accounts Manager' }),
    makeUser({ id: '4', name: 'Service Capt', department: 'FB_SERVICE', role: 'Collaborator', designation: 'F&B Captain' }),
    makeUser({ id: '5', name: 'Head Chef', department: 'KITCHEN_PRODUCTION', role: 'Collaborator', designation: 'Executive Chef' }),
    makeUser({ id: '6', name: 'FO Exec', department: 'FRONT_OFFICE', role: 'Commenter', designation: 'Front Office Exec' }),
    makeUser({ id: '7', name: 'Sec Officer', department: 'SECURITY_PARKING', role: 'Commenter', designation: 'Security Officer' }),
    makeUser({ id: '8', name: 'AV Engineer', department: 'ENGINEERING', role: 'Collaborator', designation: 'Chief Engineer' }),
    makeUser({ id: '9', name: 'HK Exec', department: 'HOUSEKEEPING', role: 'Collaborator', designation: 'Housekeeping Lead' }),
    makeUser({ id: '10', name: 'HR Manager', department: 'MANAGEMENT', role: 'Editor', designation: 'HR Manager', assignedModules: ['hrm'] }),
  ];

  const groups = groupUnitUsersByDepartment(unitUsers, '');
  assert.deepEqual(
    groups.map((g) => g.id),
    ['management', 'sales', 'accounts', 'banquet_ops', 'hrm']
  );

  const ops = groups.find((g) => g.id === 'banquet_ops')!;
  assert.equal(ops.totalUsers, 6);
  assert.equal(ops.subDepartments?.length, BANQUET_OPS_SUB_DEPARTMENTS.length);
  assert.deepEqual(
    ops.subDepartments?.map((s) => s.id),
    ['FB_SERVICE', 'KITCHEN_PRODUCTION', 'FRONT_OFFICE', 'SECURITY_PARKING', 'ENGINEERING', 'HOUSEKEEPING']
  );
  for (const sub of ops.subDepartments!) {
    assert.equal(sub.users.length, 1);
  }

  // HRM user is classified cleanly into HRM and not duplicated in Management
  assert.equal(groups.find((g) => g.id === 'hrm')!.users.length, 1);
  assert.equal(groups.find((g) => g.id === 'management')!.users.length, 1);

  // Search inside Banquet Operations narrows to the matching sub-department
  const searchOps = groupUnitUsersByDepartment(unitUsers, 'Executive Chef');
  assert.equal(searchOps.length, 1);
  assert.equal(searchOps[0].id, 'banquet_ops');
  assert.equal(searchOps[0].subDepartments?.length, 1);
  assert.equal(searchOps[0].subDepartments?.[0].id, 'KITCHEN_PRODUCTION');
});

test('Search matches new ID master fields: employeeCode, phone, shift, and suspended status', () => {
  const users: UserAccount[] = [
    makeUser({
      id: 'u-emp',
      username: 'tn01.emp42',
      name: 'Karthik Rajan',
      employeeCode: 'EMP-042',
      phone: '+91 98400 11223',
      shift: 'Night',
      isActive: false,
      assignedUnitCode: 'TN01',
    }),
    makeUser({
      id: 'u-day',
      username: 'ka01.day1',
      name: 'Meera Iyer',
      employeeCode: 'EMP-108',
      phone: '+91 99001 55443',
      shift: 'Morning',
      isActive: true,
      assignedUnitCode: 'KA01',
    }),
  ];

  assert.equal(groupUsersByPropertyUnit(users, mockUnits, 'TN01', 'EMP-042')[0].users[0].id, 'u-emp');
  assert.equal(groupUsersByPropertyUnit(users, mockUnits, 'TN01', '99001')[0].users[0].id, 'u-day');
  assert.equal(groupUsersByPropertyUnit(users, mockUnits, 'TN01', 'Night')[0].users[0].id, 'u-emp');
  assert.equal(groupUsersByPropertyUnit(users, mockUnits, 'TN01', 'suspended')[0].users[0].id, 'u-emp');
});

