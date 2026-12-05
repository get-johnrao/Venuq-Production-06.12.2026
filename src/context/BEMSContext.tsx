import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  UserAccount,
  UserRole,
  DEPARTMENT_PRESETS,
  DepartmentKey,
  PropertyModuleKey,
  UserAccessRights,
  Enquiry,
  VenueHall,
  AuditLogEntry,
  PipelineStage,
  FinalStatus,
  MenuPackageMaster,
  MenuCourseCategoryMaster,
  MealSessionTemplateMaster,
  AdditionalMealSession,
  BookedHallSpec,
  InclusionMaster,
  EventTypeMaster,
  CorporateClientMaster,
  LeadSourceMaster,
  QuotationSettingsConfig,
  QuotationSendRecord,
  BEOSendRecord,
  BEODetails,
  KeyAccountManagerMaster,
  HotelUnit,
  PaymentReceipt,
  TaxInvoice,
  CashierTallyEntry,
  SettlementModeMaster,
  CashierInvoiceSeriesMaster,
  FunctionProspectusDetails,
  FPSendRecord,
  ProformaInvoiceSettings,
  NightAuditRecord,
  MidnightRolloverEvent,
  FPChangeRequest,
  ChatMessage,
  SessionSlotsMasterConfig,
  DropdownClassificationsMasterConfig,
  BillingTariffRulesMasterConfig,
  BeoPresetsMasterConfig,
  MuhurthamMasterDay,
  ErpMastersConfig,
  RolePresetTemplate,
  OperationalLogEntry,
  BookingExecutionStatus,
  ExecutionStageStatus,
  FPDeptAckKey,
  HallConflictCheckResult,
  SecondaryHallBooking,
  SheetTabName,
  PropertySheetConfig,
  MonthlySheetEntry,
  StorageBridgeStatus,
  VenueBrochureMasterConfig,
  BrochureImageItem,
  BrochureLinkItem,
  CommunicationLogEntry,
  LicensedWorkspaceModuleKey,
  ModuleUsageLicense,
  PropertyBillingInvoice,
  PropertySubscriptionRecord,
  StaffShiftType,
} from '../types';
import {
  DEFAULT_GRACE_HOURS,
  PropertyLicenseEvaluation,
  canManagePropertyLicensing,
  deriveInvoiceStatus,
  evaluatePropertyLicense,
  getSanitizedSubscriptionForRole,
  normalizePropertySubscription,
} from '../utils/propertyLicensing';
import { buildProformaRevisionSnapshot } from '../utils/salesWorkflowEngine';
import {
  addCalendarDays,
  buildNightAuditRecord,
  computeNightAuditDaySummary,
  evaluateMidnightRollover,
  filterOutBookingAuditLogs,
  formatLocalDateStr,
  stripTransactionalBookingData,
} from '../utils/nightAuditEngine';
import {
  normalizeTargetUnitCodes,
  purgeTransactionalBookingsInStorage,
} from '../utils/cleanSlatePurge';
import {
  applySettlementToTaxInvoice,
  hasFinalTaxInvoiceRaised,
} from '../utils/billingSettlement';
import {
  canDeactivateProperty,
  canUserAccessPropertyModule,
  evaluatePropertyLoginAccess,
  getPropertyEnabledModules,
  isPropertyReadOnlyArchive,
  normalizeModuleList,
  pruneAssignedModulesForProperty,
} from '../utils/saasEntitlements';
import {
  INITIAL_VENUES,
  DEFAULT_STARTUP_IMAGE,
  INITIAL_MENU_PACKAGES,
  INITIAL_INCLUSIONS_MASTER,
  INITIAL_EVENT_TYPES_MASTER,
  INITIAL_CORPORATE_CLIENTS,
  INITIAL_LEAD_SOURCES_MASTER,
  DEFAULT_QUOTATION_SETTINGS,
  INITIAL_ACCOUNT_HANDLERS,
  INITIAL_KEY_ACCOUNT_MANAGERS,
  CORPORATE_ROOT_UNIT,
  INITIAL_SETTLEMENT_MODES,
  INITIAL_CASHIER_INVOICE_SERIES,
  DEFAULT_SESSION_SLOTS_CONFIG,
  DEFAULT_DROPDOWN_CLASSIFICATIONS,
  DEFAULT_BILLING_TARIFF_RULES,
  DEFAULT_BEO_PRESETS,
  DEFAULT_ERP_MASTERS,
  DEFAULT_MENU_COURSES_MASTER,
  INITIAL_MEAL_SESSION_TEMPLATES,
  DEFAULT_VENUE_BROCHURE_MASTER,
  INITIAL_ROLE_TEMPLATES,
  getPersonalizedQuotationSettings,
  getPersonalizedProformaSettings,
} from '../data/initialData';
import {
  runOneTimePrefilledPropertyCleanup,
  stripPrefilledDemoUnits,
} from '../utils/propertyCleanSlate';
import { getInitialMuhurthamDates } from '../data/muhurthamData';
import {
  generateRefNo,
  addDaysToDate,
  parseSessionTimeSlot,
} from '../utils/formatters';
import { downloadMultiSheetSpreadsheet } from '../utils/spreadsheetExport';
import {
  SUPER_BOOTSTRAP_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from '../utils/authCrypto';
import { SUPERADMIN_ROOT_IDENTITY } from '../utils/credentialGenerator';
import {
  lockMenuSpecForFP,
  flattenMenuSpecToStrings,
  normalizeRateBillingType,
} from '../utils/banquetMenuBuilder';
import {
  buildGroupedInvoiceLineItems,
  computeAdditionalSessionsSummary,
  computeInclusionBillingSummary,
} from '../utils/bookingMath';
import {
  getDefaultRightsForDepartment,
  getBaselineRoleForDepartment,
  canActorAssignRole,
  canActorManageStaffTarget,
  canEditPipelineAndBookings,
  canDeleteBookings,
  canWriteOperationalLogs,
  canUpdateExecutionStatus,
  canViewFinancialData,
  canViewConfidentialData,
  canManageBillingAndReceipts,
  REDACTED_TEXT,
  isManagerLevelUser,
  isAdminOverrideActor,
} from '../utils/rbacPolicy';
import {
  ManagerAlertItem,
  computeManagerAlertsForUnit,
  evaluateBookingSLA,
} from '../utils/slaEngine';
import {
  isSuperAdminUser,
  isTier3DailyOperator,
  isTier3BanquetManager,
  isAccountsManager,
  isAssignedBookingOwner,
  isTier1OrTier2Governance,
  evaluateFinalInvoiceEligibility,
} from '../utils/lifecycleGovernance';
import {
  evaluateReinstateBookingEligibility,
  evaluateVoidTaxInvoiceEligibility,
} from '../utils/billingSettlement';
import {
  validateStaffMutationOnServer,
  validatePipelineMutationOnServer,
  validateOperationalLogOnServer,
  validateExecutionStatusOnServer,
  validateFinancialMutationOnServer,
} from '../utils/rbacApiClient';
import {
  ConflictCandidateInput,
  evaluateBookingConflicts,
  isBookingInactive,
  reconcilePartitionLinksOnVenues,
} from '../utils/conflictEngine';
import {
  ServerLockResult,
  acquireServerSlotLock,
  releaseServerSlotLock,
  syncUnitReservationsToServer,
} from '../utils/reservationLockClient';
import {
  ALL_SHEET_TABS,
  GoogleSheetsApiError,
  UnitSheetPayload,
  bridgeEnsureYearlySheet,
  bridgeReadUnitTabs,
  bridgeWriteUnitTabs,
  buildSpreadsheetUrl,
  computeSyncBackoffDelayMs,
  disconnectStorageBridgeOnServer,
  fetchStorageBridgeStatus,
  formatDateYYYYMMDD,
  getYearMonthString,
  getYearlySheetTitle,
  saveStorageBridgeConfig,
  shouldApplyRemoteSnapshot,
} from '../utils/googleSheetsStorage';

const SHEET_REGISTRY_STORAGE_KEY = 'venuq_sheet_registry_v1';
const PROPERTY_SUBSCRIPTIONS_STORAGE_KEY = 'venuq_property_subscriptions_v1';

const SUPERADMIN_EMAIL = 'get.johnrao@gmail.com';

export const getDefaultRights = (role: UserRole, dept?: DepartmentKey): UserAccessRights => {
  return getDefaultRightsForDepartment(role, dept);
};

export const ensureUserRights = (u: UserAccount): UserAccount => {
  const department = u.department || 'BANQUET_SALES';
  const role = (u.role || DEPARTMENT_PRESETS[department]?.role || 'Editor') as UserRole;
  const baselineRole = getBaselineRoleForDepartment(department);
  const isTierOverridden =
    typeof u.isTierOverridden === 'boolean' ? u.isTierOverridden : role !== baselineRole;
  const rights = u.rights || getDefaultRights(role, department);
  const rawUnit = (u.assignedUnitCode || SUPERADMIN_ROOT_IDENTITY.homeUnitCode).trim().toUpperCase();
  const normUnit =
    role === 'SuperAdmin'
      ? rawUnit || SUPERADMIN_ROOT_IDENTITY.homeUnitCode
      : rawUnit === 'ALL'
      ? SUPERADMIN_ROOT_IDENTITY.homeUnitCode
      : rawUnit;
  const { pin: _removedPin, ...withoutPin } = u;
  return {
    ...withoutPin,
    department,
    role,
    isTierOverridden,
    assignedUnitCode: normUnit,
    authorizedUnits: role === 'SuperAdmin' ? undefined : [normUnit],
    editableUnits: role === 'SuperAdmin' ? undefined : [normUnit],
    rights,
  };
};

export const DEFAULT_PROFORMA_SETTINGS: ProformaInvoiceSettings = getPersonalizedProformaSettings();

const LOCAL_STORAGE_UNITS_KEY = 'venuq_local_v1_units';
const LOCAL_STORAGE_USERS_KEY = 'venuq_local_v1_users';
const LOCAL_STORAGE_ROLE_TEMPLATES_KEY = 'venuq_local_v1_role_templates';
const LOCAL_STORAGE_ACTIVE_SESSION_KEY = 'venuq_local_v1_active_session_uid';
const CLEAN_SLATE_BOOKING_RESET_KEY = 'venuq_clean_slate_booking_reset_v1';
const LOCAL_UNIT_KEY_PREFIX = 'venuq_local_v1_unit_';
const getLocalUnitStorageKey = (unitCode: string) => `${LOCAL_UNIT_KEY_PREFIX}${unitCode.toUpperCase()}`;

const createLocalSuperAdminUser = (): UserAccount =>
  ensureUserRights({
    id: 'local-superadmin-john',
    uid: 'local-superadmin-john',
    username: SUPERADMIN_ROOT_IDENTITY.username,
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'VenuQ Corporate Admin',
    designation: 'Corporate Operations Lead',
    role: 'SuperAdmin',
    department: 'CONSULTANT',
    assignedUnitCode: SUPERADMIN_ROOT_IDENTITY.homeUnitCode,
    authorizedUnits: [SUPERADMIN_ROOT_IDENTITY.homeUnitCode],
    editableUnits: [SUPERADMIN_ROOT_IDENTITY.homeUnitCode],
    email: SUPERADMIN_EMAIL,
    rights: getDefaultRights('SuperAdmin', 'CONSULTANT'),
    createdAt: new Date().toISOString(),
  });

const sanitizeUserForStorage = (u: UserAccount): UserAccount => {
  const { password: _discarded, pin: _discardedPin, ...rest } = u;
  return ensureUserRights(rest);
};

interface LocalUnitSnapshot {
  activeBusinessDate?: string;
  venues?: VenueHall[];
  enquiries?: Enquiry[];
  paymentReceipts?: PaymentReceipt[];
  taxInvoices?: TaxInvoice[];
  cashierTallies?: CashierTallyEntry[];
  nightAuditRecords?: NightAuditRecord[];
  auditLogs?: AuditLogEntry[];
  chatMessages?: ChatMessage[];
  menuPackages?: MenuPackageMaster[];
  menuCoursesMaster?: MenuCourseCategoryMaster[];
  mealSessionTemplates?: MealSessionTemplateMaster[];
  inclusionsMaster?: InclusionMaster[];
  eventTypesMaster?: EventTypeMaster[];
  corporateClients?: CorporateClientMaster[];
  leadSourcesMaster?: LeadSourceMaster[];
  accountHandlers?: KeyAccountManagerMaster[];
  settlementModesMaster?: SettlementModeMaster[];
  cashierInvoiceSeriesMaster?: CashierInvoiceSeriesMaster[];
  quotationSettings?: QuotationSettingsConfig;
  proformaSettings?: ProformaInvoiceSettings;
  startupImage?: string;
  sessionSlotsConfig?: SessionSlotsMasterConfig;
  dropdownClassifications?: DropdownClassificationsMasterConfig;
  billingTariffRules?: BillingTariffRulesMasterConfig;
  beoPresets?: BeoPresetsMasterConfig;
  muhurthamDates?: MuhurthamMasterDay[];
  erpMasters?: ErpMastersConfig;
  venueBrochureMaster?: VenueBrochureMasterConfig;
}

const readLocalJson = <T,>(key: string): T | null => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const writeLocalJson = (key: string, data: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota warnings
  }
};

const ensurePrefilledPropertyCleanupOnce = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    runOneTimePrefilledPropertyCleanup({
      storage: window.localStorage,
      corporateRootUnit: CORPORATE_ROOT_UNIT,
      unitsKey: LOCAL_STORAGE_UNITS_KEY,
      usersKey: LOCAL_STORAGE_USERS_KEY,
      subscriptionsKey: PROPERTY_SUBSCRIPTIONS_STORAGE_KEY,
      sheetRegistryKey: SHEET_REGISTRY_STORAGE_KEY,
      unitKeyPrefix: LOCAL_UNIT_KEY_PREFIX,
    });
  }
};

const hydrateLocalUnits = (): HotelUnit[] => {
  ensurePrefilledPropertyCleanupOnce();
  const stored = readLocalJson<HotelUnit[]>(LOCAL_STORAGE_UNITS_KEY);
  const { units: cleanedUnits } = stripPrefilledDemoUnits(stored, CORPORATE_ROOT_UNIT);
  return cleanedUnits;
};

/**
 * Purges transactional booking data across all registered hotel units and any unit snapshots
 * in localStorage while preserving 100% of Banquet Masters, Users, and Property configurations.
 */
const purgeTransactionalBookingsAcrossStorage = (registeredUnits: HotelUnit[]): number => {
  const todayDateStr = formatLocalDateStr(new Date());
  const unitKeys = new Set<string>();
  registeredUnits.forEach((u) => {
    if (u?.code) unitKeys.add(getLocalUnitStorageKey(u.code));
  });
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(LOCAL_UNIT_KEY_PREFIX)) {
        unitKeys.add(k);
      }
    }
  } catch {
    // ignore storage access issues
  }

  let clearedCount = 0;
  unitKeys.forEach((storageKey) => {
    const existing = readLocalJson<LocalUnitSnapshot>(storageKey);
    if (existing) {
      const cleaned = stripTransactionalBookingData(existing, todayDateStr);
      writeLocalJson(storageKey, cleaned);
      clearedCount += 1;
    } else {
      // Seed clean activeBusinessDate on unit snapshot without overriding default Masters
      writeLocalJson(storageKey, {
        activeBusinessDate: todayDateStr,
        enquiries: [],
        paymentReceipts: [],
        taxInvoices: [],
        cashierTallies: [],
        nightAuditRecords: [],
        auditLogs: [],
      } satisfies LocalUnitSnapshot);
      clearedCount += 1;
    }
  });
  return clearedCount;
};

/**
 * One-time clean-slate booking reset executed once on upgrade before unit state hydrates.
 * Clears legacy transactional booking records while preserving all Banquet Masters and users.
 */
const ensureOneTimeCleanSlateBookingReset = (registeredUnits: HotelUnit[]) => {
  try {
    if (window.localStorage.getItem(CLEAN_SLATE_BOOKING_RESET_KEY) === 'done') {
      return;
    }
    purgeTransactionalBookingsAcrossStorage(registeredUnits);
    window.localStorage.setItem(CLEAN_SLATE_BOOKING_RESET_KEY, 'done');
  } catch {
    // ignore storage quota / privacy mode errors
  }
};

const hydrateLocalRoleTemplates = (): RolePresetTemplate[] => {
  const stored = readLocalJson<RolePresetTemplate[]>(LOCAL_STORAGE_ROLE_TEMPLATES_KEY);
  const base =
    !Array.isArray(stored) || stored.length === 0
      ? INITIAL_ROLE_TEMPLATES
      : stored.filter((t) => t && t.id && t.name && t.baseRole && t.department);
  // Merge any newly introduced preset templates (e.g., BANQUET_MGR) while stripping deactivated STORES
  const byId = new Map<string, RolePresetTemplate>();
  INITIAL_ROLE_TEMPLATES.forEach((t) => byId.set(t.id, t));
  base.forEach((t) => {
    if (t.department !== 'STORES' && t.code !== 'STORES') {
      byId.set(t.id, t);
    }
  });
  return Array.from(byId.values()).filter((t) => t.department !== 'STORES' && t.code !== 'STORES');
};

const createSeedGovernanceUsers = (): UserAccount[] => [
  ensureUserRights({
    id: 'local-admin-gm-tn01',
    uid: 'local-admin-gm-tn01',
    username: 'gm',
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'Vikram Menon (GM)',
    designation: 'General Manager (Unit Admin)',
    role: 'Admin',
    department: 'MANAGEMENT',
    isManagerLevel: true,
    roleTemplateId: 'tpl-gm',
    roleTemplateName: 'General Manager',
    assignedUnitCode: 'TN01',
    email: 'gm@venuq.in',
    rights: getDefaultRights('Admin', 'MANAGEMENT'),
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  ensureUserRights({
    id: 'local-sales-mgr-tn01',
    uid: 'local-sales-mgr-tn01',
    username: 'sales',
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'Priya Nair',
    designation: 'Banquet Sales Manager',
    role: 'Editor',
    department: 'BANQUET_SALES',
    isManagerLevel: true,
    roleTemplateId: 'tpl-sales-mgr',
    roleTemplateName: 'Sales Manager',
    assignedUnitCode: 'TN01',
    email: 'sales@venuq.in',
    rights: getDefaultRights('Editor', 'BANQUET_SALES'),
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  ensureUserRights({
    id: 'local-banquet-mgr-tn01',
    uid: 'local-banquet-mgr-tn01',
    username: 'banquet',
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'Karthik Subramanian',
    designation: 'Banquet Manager',
    role: 'Editor',
    department: 'BANQUET_SALES',
    isManagerLevel: true,
    roleTemplateId: 'tpl-banquet-mgr',
    roleTemplateName: 'Banquet Manager',
    assignedUnitCode: 'TN01',
    email: 'banquet@venuq.in',
    rights: getDefaultRights('Editor', 'BANQUET_SALES'),
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  ensureUserRights({
    id: 'local-accounts-mgr-tn01',
    uid: 'local-accounts-mgr-tn01',
    username: 'accounts',
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'Meenakshi Iyer',
    designation: 'Accounts Manager',
    role: 'Commenter',
    department: 'ACCOUNTS',
    isManagerLevel: true,
    roleTemplateId: 'tpl-accounts-mgr',
    roleTemplateName: 'Accounts Manager',
    assignedUnitCode: 'TN01',
    email: 'accounts@venuq.in',
    rights: getDefaultRights('Commenter', 'ACCOUNTS'),
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  ensureUserRights({
    id: 'local-kitchen-chef-tn01',
    uid: 'local-kitchen-chef-tn01',
    username: 'kitchen',
    passwordHash: SUPER_BOOTSTRAP_PASSWORD_HASH,
    name: 'Chef Raghuvaran',
    designation: 'Executive Chef (Kitchen)',
    role: 'Collaborator',
    department: 'KITCHEN_PRODUCTION',
    isManagerLevel: true,
    roleTemplateId: 'tpl-kitchen-chef',
    roleTemplateName: 'Kitchen Chef',
    assignedUnitCode: 'TN01',
    email: 'kitchen@venuq.in',
    rights: getDefaultRights('Collaborator', 'KITCHEN_PRODUCTION'),
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
];

const hydrateLocalUsers = (): UserAccount[] => {
  ensurePrefilledPropertyCleanupOnce();
  const stored = readLocalJson<UserAccount[]>(LOCAL_STORAGE_USERS_KEY);
  const cleaned = Array.isArray(stored)
    ? stored
        .filter((u) => u && u.id && u.username && u.id !== 'local-superadmin-johnrao')
        .map(sanitizeUserForStorage)
    : [];

  const superIdx = cleaned.findIndex(
    (u) =>
      u.id === 'local-superadmin-john' ||
      u.id === 'local-superadmin-super' ||
      u.username.trim().toLowerCase() === 'john' ||
      u.username.trim().toLowerCase() === 'super'
  );

  if (superIdx === -1) {
    cleaned.unshift(createLocalSuperAdminUser());
  } else {
    const existingSuper = cleaned[superIdx];
    const safeSuperName =
      existingSuper.name &&
      existingSuper.name !== 'SuperAdmin' &&
      !/john\s*\(\s*superadmin\s*\)/i.test(existingSuper.name)
        ? existingSuper.name
        : 'VenuQ Corporate Admin';
    cleaned[superIdx] = ensureUserRights({
      ...existingSuper,
      id: 'local-superadmin-john',
      uid: 'local-superadmin-john',
      username: SUPERADMIN_ROOT_IDENTITY.username,
      passwordHash: existingSuper.passwordHash || SUPER_BOOTSTRAP_PASSWORD_HASH,
      name: safeSuperName,
      role: 'SuperAdmin',
      department: 'CONSULTANT',
      assignedUnitCode: SUPERADMIN_ROOT_IDENTITY.homeUnitCode,
      rights: getDefaultRights('SuperAdmin', 'CONSULTANT'),
    });
  }

  return cleaned;
};

interface BEMSContextType {
  authReady: boolean;
  showLoginScreen: boolean;
  openLoginScreen: () => void;
  closeLoginScreen: () => void;
  authError: string | null;
  // Updated signature requiring propertyCode
  loginWithUsernamePassword: (username: string, password: string, propertyCode: string) => Promise<{ success: boolean; error?: string }>;

  currentUser: UserAccount | null;
  users: UserAccount[];
  units: HotelUnit[];
  accessibleUnits: HotelUnit[];
  activeUnit: HotelUnit;
  activeUnitCode: string;
  isActiveUnitArchived: boolean;
  activeUnitEnabledModules: PropertyModuleKey[];
  canAccessModule: (moduleKey: PropertyModuleKey) => boolean;
  canEditActiveUnit: boolean;
  switchUnit: (unitCode: string) => void;
  createUnit: (unit: HotelUnit) => { success: boolean; message: string };
  updateUnit: (unit: HotelUnit) => { success: boolean; message: string };
  toggleUnitStatus: (unitCode: string, nextStatus: 'Active' | 'Inactive') => { success: boolean; message: string };
  resetSampleUnit: () => void;
  exportUnitBackupJSON: (unitCode?: string) => string;
  importUnitBackupJSON: (jsonStr: string, targetUnitCode?: string) => { success: boolean; message: string };
  enquiries: Enquiry[];
  venues: VenueHall[];
  menuPackages: MenuPackageMaster[];
  inclusionsMaster: InclusionMaster[];
  eventTypesMaster: EventTypeMaster[];
  corporateClients: CorporateClientMaster[];
  leadSourcesMaster: LeadSourceMaster[];
  accountHandlers: KeyAccountManagerMaster[];
  keyAccountManagers: KeyAccountManagerMaster[];
  auditLogs: AuditLogEntry[];
  startupImage: string;
  isInitialSetupCompleted: boolean;
  quotationSettings: QuotationSettingsConfig;

  canEditMasters: boolean;
  sessionSlotsConfig: SessionSlotsMasterConfig;
  dropdownClassifications: DropdownClassificationsMasterConfig;
  billingTariffRules: BillingTariffRulesMasterConfig;
  beoPresets: BeoPresetsMasterConfig;
  muhurthamDates: MuhurthamMasterDay[];
  erpMasters: ErpMastersConfig;
  menuCoursesMaster: MenuCourseCategoryMaster[];
  mealSessionTemplates: MealSessionTemplateMaster[];
  venueBrochureMaster: VenueBrochureMasterConfig;

  updateSessionSlotsConfig: (cfg: SessionSlotsMasterConfig) => void;
  resetSessionSlotsConfig: () => void;
  updateDropdownClassifications: (cfg: DropdownClassificationsMasterConfig) => void;
  resetDropdownClassifications: () => void;
  updateBillingTariffRules: (cfg: BillingTariffRulesMasterConfig) => void;
  resetBillingTariffRules: () => void;
  updateBeoPresets: (cfg: BeoPresetsMasterConfig) => void;
  resetBeoPresets: () => void;
  addMuhurthamDate: (day: Omit<MuhurthamMasterDay, 'id'>) => void;
  updateMuhurthamDate: (day: MuhurthamMasterDay) => void;
  deleteMuhurthamDate: (id: string) => { success: boolean; message: string };
  resetMuhurthamDates: () => void;
  updateErpMasters: (cfg: ErpMastersConfig) => void;
  resetErpMasters: () => void;
  updateMenuCoursesMaster: (courses: MenuCourseCategoryMaster[]) => void;
  resetMenuCoursesMaster: () => void;
  updateMealSessionTemplates: (templates: MealSessionTemplateMaster[]) => void;
  resetMealSessionTemplates: () => void;
  updateVenueBrochureMaster: (cfg: VenueBrochureMasterConfig) => void;
  resetVenueBrochureMaster: () => void;

  roleTemplates: RolePresetTemplate[];
  addRoleTemplate: (tpl: Omit<RolePresetTemplate, 'id'>) => { success: boolean; message: string; template?: RolePresetTemplate };
  updateRoleTemplate: (tpl: RolePresetTemplate) => { success: boolean; message: string };
  deleteRoleTemplate: (id: string) => { success: boolean; message: string };
  resetRoleTemplates: () => { success: boolean; message: string };

  hasPermission: (right: keyof UserAccessRights) => boolean;
  logout: () => Promise<void>;
  addUser: (user: Omit<UserAccount, 'id'>) => Promise<{ success: boolean; message?: string }>;
  updateUser: (user: UserAccount) => void;
  updateStaffRoleAndDept: (
    userId: string,
    updates: {
      department: DepartmentKey;
      role?: UserRole;
      designation?: string;
      isManagerLevel?: boolean;
      assignedModules?: PropertyModuleKey[];
      rights?: UserAccessRights;
      roleTemplateId?: string;
      roleTemplateName?: string;
    }
  ) => Promise<{ success: boolean; message: string }>;
  updateUserCredentials: (
    userId: string,
    updates: {
      username?: string;
      password?: string;
      mustChangePassword?: boolean;
      name?: string;
      phone?: string;
      email?: string;
      employeeCode?: string;
      shift?: StaffShiftType;
    }
  ) => Promise<{ success: boolean; message: string }>;
  toggleUserActiveStatus: (
    userId: string,
    isActive: boolean,
    reason?: string
  ) => { success: boolean; message: string };
  updateUserUnitAccess: (
    userId: string,
    access: { assignedUnitCode?: string; authorizedUnits?: string[]; editableUnits?: string[] }
  ) => { success: boolean; message: string };
  removeUserInvite: (userId: string) => Promise<{ success: boolean; message: string }>;
  updateUserProfile: (profileData: Partial<UserAccount>) => void;

  chatMessages: ChatMessage[];
  sendChatMessage: (data: { channel: string; text: string }) => void;
  unreadChatCount: number;
  markChatRead: () => void;

  addEnquiry: (
    enquiryData: Omit<Enquiry, 'id' | 'refNo' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
  ) => { success: boolean; refNo: string; createdEnquiry?: Enquiry; conflicts?: string[] };
  updateEnquiry: (enquiry: Enquiry) => { success: boolean; message?: string; conflicts?: string[] };
  deleteEnquiry: (id: string) => { success: boolean; error?: string };
  advanceEnquiryStage: (id: string, newStage: PipelineStage) => void;

  updateQuotationSettings: (settings: Partial<QuotationSettingsConfig>) => void;
  recordQuotationSend: (
    enquiryId: string,
    sendRecord: Omit<QuotationSendRecord, 'id' | 'timestamp' | 'sentBy'>
  ) => QuotationSendRecord;
  recordBEOSend: (
    enquiryId: string,
    sendRecord: Omit<BEOSendRecord, 'id' | 'timestamp' | 'sentBy'>
  ) => BEOSendRecord;
  recordFPSend: (
    enquiryId: string,
    sendRecord: Omit<FPSendRecord, 'id' | 'timestamp' | 'sentBy'>
  ) => FPSendRecord;

  paymentReceipts: PaymentReceipt[];
  taxInvoices: TaxInvoice[];
  cashierTallies: CashierTallyEntry[];
  settlementModesMaster: SettlementModeMaster[];
  cashierInvoiceSeriesMaster: CashierInvoiceSeriesMaster[];
  recordPaymentReceipt: (
    receiptData: Omit<PaymentReceipt, 'id' | 'receiptNo' | 'timestamp' | 'receivedBy'>
  ) => { success: boolean; receipt?: PaymentReceipt; error?: string };
  markProformaSent: (
    enquiryId: string,
    options?: { revisionReason?: string; channel?: 'WhatsApp' | 'Email' | 'PDF' | 'Portal' }
  ) => { success: boolean; message: string; updatedEnquiry?: Enquiry };
  logShowcaseKitShare: (
    enquiryId: string,
    payload: {
      channel: 'WhatsApp' | 'Email' | 'PDF';
      includeIndicativeBallpark: boolean;
      siteVisitScheduledAt?: string;
      siteVisitDate?: string;
      siteVisitTime?: string;
      siteVisitContact?: {
        userId?: string;
        name: string;
        designation?: string;
        phone?: string;
        email?: string;
      };
      images?: BrochureImageItem[];
      links?: BrochureLinkItem[];
      imagesShared?: BrochureImageItem[];
      linksShared?: BrochureLinkItem[];
    }
  ) => { success: boolean; message: string; updatedEnquiry?: Enquiry };
  verifyAdvanceReceipt: (
    enquiryId: string,
    notes?: string
  ) => { success: boolean; message: string; updatedEnquiry?: Enquiry };
  generateFinalConsumptionInvoice: (
    enquiryId: string,
    params: {
      actualPaxServed: number;
      extraPlatesServed: number;
      extraPlateRate: number;
      barConsumptionAmount: number;
      notes?: string;
      superAdminEarlyOverrideConfirmed?: boolean;
      superAdminOverrideReason?: string;
      settlementAmount?: number;
      settlementMode?: PaymentReceipt['settlementMode'];
      settlementTransactionRef?: string;
      settlementNotes?: string;
    }
  ) => {
    success: boolean;
    invoice?: TaxInvoice;
    settlementReceipt?: PaymentReceipt;
    updatedEnquiry?: Enquiry;
    message: string;
  };
  verifyAdminOverrideCredentials: (
    username: string,
    password: string
  ) => Promise<{ success: boolean; actorName?: string; message: string }>;
  generateTaxInvoice: (
    invoiceData: Omit<TaxInvoice, 'id' | 'invoiceNo' | 'generatedBy'>,
    options?: {
      superAdminEarlyOverrideConfirmed?: boolean;
      superAdminOverrideReason?: string;
      initialSettlement?: {
        amount: number;
        settlementMode: PaymentReceipt['settlementMode'];
        transactionRef?: string;
        notes?: string;
      };
    }
  ) => { success: boolean; invoice?: TaxInvoice; settlementReceipt?: PaymentReceipt; error?: string };
  voidTaxInvoice: (
    invoiceId: string,
    reason: string
  ) => { success: boolean; invoice?: TaxInvoice; message: string };
  reinstateEnquiry: (
    enquiryId: string,
    reason: string
  ) => { success: boolean; enquiry?: Enquiry; message: string };
  recordCashierTally: (
    tallyData: Omit<CashierTallyEntry, 'id' | 'tallyNo' | 'timestamp' | 'cashierName'>
  ) => { success: boolean; tally?: CashierTallyEntry };
  authorizeBTCBooking: (enquiryId: string, officerName: string, reason?: string) => { success: boolean; error?: string };
  markFPReleased: (enquiryId: string, releasedBy: string, departments?: string[]) => { success: boolean; error?: string };
  recordInvoicePrint: (invoiceId: string, userId: string) => { success: boolean; printCount: number; isOriginal: boolean };
  executeStageTransition: (
    enquiryId: string,
    newStage: PipelineStage,
    transitionNotes?: string,
    advancePaymentData?: {
      amount: number;
      settlementMode: PaymentReceipt['settlementMode'];
      transactionRef?: string;
      notes?: string;
    }
  ) => { success: boolean; message?: string };

  addSettlementMode: (mode: Omit<SettlementModeMaster, 'id'>) => void;
  updateSettlementMode: (mode: SettlementModeMaster) => void;
  deleteSettlementMode: (id: string) => { success: boolean; message: string };
  addCashierInvoiceSeries: (series: Omit<CashierInvoiceSeriesMaster, 'id'>) => void;
  updateCashierInvoiceSeries: (series: CashierInvoiceSeriesMaster) => void;
  deleteCashierInvoiceSeries: (id: string) => { success: boolean; message: string };

  addVenue: (venue: Omit<VenueHall, 'id'>) => void;
  updateVenue: (venue: VenueHall) => void;
  deleteVenue: (hallId: string) => { success: boolean; message: string };

  addMenuPackage: (pkg: Omit<MenuPackageMaster, 'id'>) => void;
  updateMenuPackage: (pkg: MenuPackageMaster) => void;
  deleteMenuPackage: (id: string) => { success: boolean; message: string };

  addInclusion: (inc: Omit<InclusionMaster, 'id'>) => void;
  updateInclusion: (inc: InclusionMaster) => void;
  deleteInclusion: (id: string) => { success: boolean; message: string };

  addEventType: (evt: Omit<EventTypeMaster, 'id'>) => void;
  updateEventType: (evt: EventTypeMaster) => void;
  deleteEventType: (id: string) => { success: boolean; message: string };

  addCorporateClient: (client: Omit<CorporateClientMaster, 'id'>) => void;
  updateCorporateClient: (client: CorporateClientMaster) => void;
  deleteCorporateClient: (id: string) => { success: boolean; message: string };

  addLeadSource: (source: Omit<LeadSourceMaster, 'id'>) => void;
  updateLeadSource: (source: LeadSourceMaster) => void;
  deleteLeadSource: (id: string) => { success: boolean; message: string };

  addAccountHandler: (handler: Omit<KeyAccountManagerMaster, 'id'>) => void;
  updateAccountHandler: (handler: KeyAccountManagerMaster) => void;
  deleteAccountHandler: (id: string) => { success: boolean; message: string };
  addKeyAccountManager: (manager: Omit<KeyAccountManagerMaster, 'id'>) => void;
  updateKeyAccountManager: (manager: KeyAccountManagerMaster) => void;
  deleteKeyAccountManager: (id: string) => { success: boolean; message: string };

  exportBackupJSON: () => string;
  exportEnquiriesCSV: () => string;
  downloadMultiSheetMaster: () => void;
  importBackupJSON: (jsonStr: string) => { success: boolean; message: string };
  updateStartupImage: (url: string) => void;

  proformaSettings: ProformaInvoiceSettings;
  updateProformaSettings: (settings: ProformaInvoiceSettings) => void;

  activeBusinessDate: string;
  lastRolloverEvent: MidnightRolloverEvent | null;
  dismissRolloverEvent: () => void;
  clearAllBookingData: () => { success: boolean; message: string; clearedUnitsCount: number };
  verifySuperAdminPassword: (password: string) => Promise<{ valid: boolean; message?: string }>;
  clearBookingDataForUnits: (
    targetUnitCodes: string[],
    password: string
  ) => Promise<{ success: boolean; message: string; clearedUnits: string[] }>;
  nightAuditRecords: NightAuditRecord[];
  executeNightAudit: (
    date: string,
    notes?: string,
    targetUnitCode?: string
  ) => { success: boolean; message: string; record?: NightAuditRecord };
  fetchUnitAuditSnapshot: (targetUnitCode: string) => Promise<{
    receipts: PaymentReceipt[];
    enquiries: Enquiry[];
    nightAuditRecords: NightAuditRecord[];
    taxInvoices: TaxInvoice[];
    activeBusinessDate: string;
  }>;
  isDateFrozen: (date: string) => boolean;
  isYesterdayQuarantined: () => boolean;

  getRedactedEnquiry: (enquiry: Enquiry) => Enquiry;
  checkConflicts: (
    hallId: string,
    eventDate: string,
    session: string,
    currentEnquiryId?: string,
    options?: {
      hallBookings?: BookedHallSpec[];
      secondaryHalls?: SecondaryHallBooking[];
      additionalSessions?: AdditionalMealSession[];
      status?: PipelineStage | string;
      finalStatus?: FinalStatus | string;
      isFpPublished?: boolean;
      fpReleased?: boolean;
    }
  ) => HallConflictCheckResult;
  acquireBookingSlotLock: (
    candidate: ConflictCandidateInput & { bookingId: string; refNo: string; guestName: string }
  ) => Promise<ServerLockResult>;

  publishFP: (enquiryId: string, notes?: string, enquirySnapshot?: Enquiry) => { success: boolean; message: string };
  submitChangeRequest: (enquiryId: string, reason: string) => { success: boolean; message: string };
  approveChangeRequest: (enquiryId: string, decisionNotes?: string) => { success: boolean; message: string };
  rejectChangeRequest: (enquiryId: string, decisionNotes?: string) => { success: boolean; message: string };
  managerAlerts: ManagerAlertItem[];
  slaClockNow: Date;
  addOperationalLogEntry: (
    enquiryId: string,
    input: Omit<OperationalLogEntry, 'id' | 'loggedBy' | 'loggedByRole' | 'loggedByDept' | 'timestamp'>
  ) => Promise<{ success: boolean; message: string }>;
  updateBookingExecutionStatus: (
    enquiryId: string,
    area: keyof BookingExecutionStatus,
    status: ExecutionStageStatus,
    notes?: string
  ) => Promise<{ success: boolean; message: string }>;

  // Silent Backend Google Sheets Storage (Tier 1 SuperAdmin Console Only)
  propertySheetConfigs: Record<string, PropertySheetConfig>;
  activeUnitSheetConfig: PropertySheetConfig | undefined;
  bridgeStatus: StorageBridgeStatus;
  bridgeSyncHealth: 'idle' | 'syncing' | 'backing_off' | 'error';
  bridgeBackoffUntil: number | null;
  bridgeConsecutiveFailures: number;
  sheetSyncError: string | null;
  clearSheetSyncError: () => void;
  pendingDirtyTabs: SheetTabName[];
  refreshBridgeStatus: () => Promise<StorageBridgeStatus>;
  configureStorageBridge: (
    bridgeUrl: string,
    bridgeSecret?: string
  ) => Promise<{ success: boolean; message: string }>;
  disconnectStorageBridge: () => Promise<{ success: boolean; message: string }>;
  provisionYearlySheetForUnit: (
    unitCode: string
  ) => Promise<{ success: boolean; message: string; config?: PropertySheetConfig }>;
  syncUnitViaBridgeNow: (
    unitCodeOverride?: string
  ) => Promise<{ success: boolean; message: string }>;
  updatePropertyTrialStartDate: (
    unitCode: string,
    trialStartDateIso: string
  ) => { success: boolean; message: string };
  dismissFirebaseTrialReminder: (unitCode: string) => void;

  // SuperAdmin Property Licensing, Module Periods, Reflected Invoice Ledger & SuperAdmin-Only Internal Audits
  propertySubscriptions: Record<string, PropertySubscriptionRecord>;
  activeUnitSubscription: PropertySubscriptionRecord;
  activeUnitLicenseEval: PropertyLicenseEvaluation;
  updatePropertySubscriptionAccess: (
    unitCode: string,
    patch: {
      expiresAt?: string;
      isPerpetual?: boolean;
      graceHours?: number;
      manualLock?: boolean;
      manualLockReason?: string;
    }
  ) => { success: boolean; message: string };
  extendPropertyGracePeriod: (
    unitCode: string,
    hoursToAdd: number,
    reason?: string
  ) => { success: boolean; message: string };
  updateModuleUsageLicense: (
    unitCode: string,
    moduleKey: LicensedWorkspaceModuleKey,
    patch: Partial<ModuleUsageLicense>
  ) => { success: boolean; message: string };
  upsertPropertyBillingInvoice: (
    unitCode: string,
    invoice: Omit<PropertyBillingInvoice, 'id' | 'createdBy' | 'updatedAt'> & { id?: string }
  ) => { success: boolean; message: string };
  deletePropertyBillingInvoice: (
    unitCode: string,
    invoiceId: string
  ) => { success: boolean; message: string };
  upsertPropertyInternalAudit: (
    unitCode: string,
    entry: { id?: string; auditDate: string; notes: string }
  ) => { success: boolean; message: string };
  deletePropertyInternalAudit: (
    unitCode: string,
    auditId: string
  ) => { success: boolean; message: string };
}

const BEMSContext = createContext<BEMSContextType | undefined>(undefined);

export const BEMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady] = useState(true);
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [localUsers, setLocalUsers] = useState<UserAccount[]>(() => hydrateLocalUsers());
  const localUsersRef = useRef<UserAccount[]>(localUsers);
  useEffect(() => {
    localUsersRef.current = localUsers;
    writeLocalJson(LOCAL_STORAGE_USERS_KEY, localUsers.map(sanitizeUserForStorage));
  }, [localUsers]);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const savedSessionUid = window.localStorage.getItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY);
      if (!savedSessionUid) return null;
      const migratedUid =
        savedSessionUid === 'local-superadmin-super' || savedSessionUid === 'local-superadmin-johnrao'
          ? 'local-superadmin-john'
          : savedSessionUid;
      if (migratedUid !== savedSessionUid) {
        window.localStorage.setItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY, migratedUid);
      }
      const found = hydrateLocalUsers().find((u) => u.id === migratedUid);
      if (found && found.isActive === false) {
        return null;
      }
      return found ? ensureUserRights(found) : null;
    } catch {
      return null;
    }
  });
  const [units, setUnits] = useState<HotelUnit[]>(() => {
    const hydrated = hydrateLocalUnits();
    ensureOneTimeCleanSlateBookingReset(hydrated);
    return hydrated;
  });
  const [roleTemplates, setRoleTemplates] = useState<RolePresetTemplate[]>(() => hydrateLocalRoleTemplates());
  useEffect(() => {
    writeLocalJson(LOCAL_STORAGE_ROLE_TEMPLATES_KEY, roleTemplates);
  }, [roleTemplates]);
  const [activeUnitCode, setActiveUnitCode] = useState<string>(() => {
    try {
      const savedSessionUid = window.localStorage.getItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY);
      if (savedSessionUid) {
        const migratedUid =
          savedSessionUid === 'local-superadmin-super' || savedSessionUid === 'local-superadmin-johnrao'
            ? 'local-superadmin-john'
            : savedSessionUid;
        const found = hydrateLocalUsers().find((u) => u.id === migratedUid);
        if (found?.assignedUnitCode && found.assignedUnitCode !== 'ALL') {
          return found.assignedUnitCode.toUpperCase();
        }
      }
    } catch {
      // ignore
    }
    return SUPERADMIN_ROOT_IDENTITY.homeUnitCode;
  });

  const users = useMemo(() => {
    const map = new Map<string, UserAccount>();
    localUsers.forEach((u) => map.set(u.id, ensureUserRights(u)));
    if (currentUser && !map.has(currentUser.id)) {
      map.set(currentUser.id, ensureUserRights(currentUser));
    }
    return Array.from(map.values());
  }, [localUsers, currentUser]);

  const [venues, setVenues] = useState<VenueHall[]>([]);
  const [menuPackages, setMenuPackages] = useState<MenuPackageMaster[]>(INITIAL_MENU_PACKAGES);
  const [inclusionsMaster, setInclusionsMaster] = useState<InclusionMaster[]>(INITIAL_INCLUSIONS_MASTER);
  const [eventTypesMaster, setEventTypesMaster] = useState<EventTypeMaster[]>(INITIAL_EVENT_TYPES_MASTER);
  const [corporateClients, setCorporateClients] = useState<CorporateClientMaster[]>([]);
  const [leadSourcesMaster, setLeadSourcesMaster] = useState<LeadSourceMaster[]>(INITIAL_LEAD_SOURCES_MASTER);
  const [accountHandlers, setAccountHandlers] = useState<KeyAccountManagerMaster[]>([]);
  const [settlementModesMaster, setSettlementModesMaster] = useState<SettlementModeMaster[]>(INITIAL_SETTLEMENT_MODES);
  const [cashierInvoiceSeriesMaster, setCashierInvoiceSeriesMaster] = useState<CashierInvoiceSeriesMaster[]>(
    INITIAL_CASHIER_INVOICE_SERIES
  );

  const [activeBusinessDate, setActiveBusinessDate] = useState<string>(() => formatLocalDateStr(new Date()));
  const activeBusinessDateRef = useRef<string>(activeBusinessDate);
  useEffect(() => {
    activeBusinessDateRef.current = activeBusinessDate;
  }, [activeBusinessDate]);
  const [lastRolloverEvent, setLastRolloverEvent] = useState<MidnightRolloverEvent | null>(null);
  const dismissRolloverEvent = useCallback(() => setLastRolloverEvent(null), []);

  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [paymentReceipts, setPaymentReceipts] = useState<PaymentReceipt[]>([]);
  const [taxInvoices, setTaxInvoices] = useState<TaxInvoice[]>([]);
  const [cashierTallies, setCashierTallies] = useState<CashierTallyEntry[]>([]);
  const [nightAuditRecords, setNightAuditRecords] = useState<NightAuditRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);

  const [startupImage, setStartupImage] = useState<string>(DEFAULT_STARTUP_IMAGE);
  const [quotationSettings, setQuotationSettings] = useState<QuotationSettingsConfig>(DEFAULT_QUOTATION_SETTINGS);
  const [proformaSettings, setProformaSettings] = useState<ProformaInvoiceSettings>(DEFAULT_PROFORMA_SETTINGS);
  const [sessionSlotsConfig, setSessionSlotsConfig] = useState<SessionSlotsMasterConfig>(DEFAULT_SESSION_SLOTS_CONFIG);
  const [dropdownClassifications, setDropdownClassifications] = useState<DropdownClassificationsMasterConfig>(
    DEFAULT_DROPDOWN_CLASSIFICATIONS
  );
  const [billingTariffRules, setBillingTariffRules] = useState<BillingTariffRulesMasterConfig>(DEFAULT_BILLING_TARIFF_RULES);
  const [beoPresets, setBeoPresets] = useState<BeoPresetsMasterConfig>(DEFAULT_BEO_PRESETS);
  const [menuCoursesMaster, setMenuCoursesMaster] = useState<MenuCourseCategoryMaster[]>(DEFAULT_MENU_COURSES_MASTER);
  const [mealSessionTemplates, setMealSessionTemplates] = useState<MealSessionTemplateMaster[]>(
    INITIAL_MEAL_SESSION_TEMPLATES
  );
  const [venueBrochureMaster, setVenueBrochureMaster] = useState<VenueBrochureMasterConfig>(
    DEFAULT_VENUE_BROCHURE_MASTER
  );
  const [muhurthamDates, setMuhurthamDates] = useState<MuhurthamMasterDay[]>(() => getInitialMuhurthamDates());
  const [erpMasters, setErpMasters] = useState<ErpMastersConfig>(DEFAULT_ERP_MASTERS);

  const accessibleUnits = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'SuperAdmin') {
      return units;
    }
    const assigned = (currentUser.assignedUnitCode || '').trim().toUpperCase();
    const matched = units.filter((u) => u.code.toUpperCase() === assigned);
    return matched.length > 0 ? matched : units.slice(0, 1);
  }, [units, currentUser]);

  // Strict Tenant Isolation: lock non-SuperAdmin sessions to their assigned Unit Code
  useEffect(() => {
    if (!currentUser || currentUser.role === 'SuperAdmin') return;
    const assigned = (currentUser.assignedUnitCode || '').trim().toUpperCase();
    if (assigned && assigned !== 'ALL' && activeUnitCode.toUpperCase() !== assigned) {
      setActiveUnitCode(assigned);
    }
  }, [currentUser, activeUnitCode]);

  const [hydratedUnitCode, setHydratedUnitCode] = useState<string | null>(null);
  const unitsRef = useRef<HotelUnit[]>(units);
  useEffect(() => {
    unitsRef.current = units;
    writeLocalJson(LOCAL_STORAGE_UNITS_KEY, units);
  }, [units]);
  const rolloverRanRef = useRef<string>('');

  // Lightweight property-to-Google-Sheet pointer registry (never stores OAuth tokens or full property operational records)
  const [propertySheetConfigs, setPropertySheetConfigs] = useState<Record<string, PropertySheetConfig>>(() => {
    const stored = readLocalJson<Record<string, PropertySheetConfig>>(SHEET_REGISTRY_STORAGE_KEY);
    return stored && typeof stored === 'object' ? stored : {};
  });
  const propertySheetConfigsRef = useRef<Record<string, PropertySheetConfig>>(propertySheetConfigs);
  useEffect(() => {
    propertySheetConfigsRef.current = propertySheetConfigs;
    writeLocalJson(SHEET_REGISTRY_STORAGE_KEY, propertySheetConfigs);
  }, [propertySheetConfigs]);

  // Property Subscription Licensing, Per-Module Periods, Full Invoice Ledger & SuperAdmin-Only Internal Audits
  const [rawPropertySubscriptions, setRawPropertySubscriptions] = useState<
    Record<string, PropertySubscriptionRecord>
  >(() => {
    const stored = readLocalJson<Record<string, PropertySubscriptionRecord>>(
      PROPERTY_SUBSCRIPTIONS_STORAGE_KEY
    );
    return stored && typeof stored === 'object' ? stored : {};
  });
  const rawPropertySubscriptionsRef = useRef(rawPropertySubscriptions);
  useEffect(() => {
    rawPropertySubscriptionsRef.current = rawPropertySubscriptions;
    writeLocalJson(PROPERTY_SUBSCRIPTIONS_STORAGE_KEY, rawPropertySubscriptions);
  }, [rawPropertySubscriptions]);

  // Auto-ensure every registered unit has a normalized subscription record
  useEffect(() => {
    setRawPropertySubscriptions((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const unit of units) {
        const code = unit.code.trim().toUpperCase();
        if (!next[code]) {
          next[code] = normalizePropertySubscription(code, null);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [units]);

  const activeUnit = useMemo((): HotelUnit => {
    const normCode = activeUnitCode.toUpperCase();
    if (normCode === 'ALL' && currentUser?.role === 'SuperAdmin') {
      return {
        code: 'ALL',
        name: 'All Hotel Properties',
        subtitle: `Consolidated Multi-Property Portfolio (${units.length} Registered Units)`,
        address: 'Corporate Multi-Property Command View',
        phone: '+91 44 2815 6000',
        email: 'hq@venuq.in',
        status: 'Active',
        createdAt: '2026-01-01T00:00:00.000Z',
      };
    }
    return (
      units.find((u) => u.code.toUpperCase() === normCode) ||
      units[0] ||
      CORPORATE_ROOT_UNIT
    );
  }, [units, activeUnitCode, currentUser?.role]);

  const isActiveUnitArchived = useMemo(
    () => isPropertyReadOnlyArchive(activeUnit),
    [activeUnit]
  );

  const activeUnitEnabledModules = useMemo(
    () => getPropertyEnabledModules(activeUnit),
    [activeUnit]
  );

  const canAccessModule = useCallback(
    (moduleKey: PropertyModuleKey): boolean => {
      return canUserAccessPropertyModule(currentUser, activeUnit, moduleKey);
    },
    [currentUser, activeUnit]
  );

  // If a non-SuperAdmin staff session is active on a deactivated property, revoke access immediately
  useEffect(() => {
    if (!currentUser || currentUser.role === 'SuperAdmin') return;
    const assignedCode = (currentUser.assignedUnitCode || '').trim().toUpperCase();
    const assignedUnit = units.find((u) => u.code.toUpperCase() === assignedCode);
    const loginPolicy = evaluatePropertyLoginAccess(currentUser, assignedUnit);
    if (!loginPolicy.allowed) {
      try {
        window.localStorage.removeItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY);
      } catch {}
      setHydratedUnitCode(null);
      setCurrentUser(null);
      setAuthError(loginPolicy.reason || 'This property is currently deactivated.');
      setShowLoginScreen(true);
    }
  }, [currentUser, units]);

  const canEditActiveUnit = useMemo(() => {
    if (!currentUser) return false;
    const code = activeUnitCode.toUpperCase();
    // Consolidated 'ALL' multi-property view is read-only; switch into a specific property to edit
    if (code === 'ALL') return false;
    // Deactivated properties are strictly Read-Only Archive even for SuperAdmin
    if (isActiveUnitArchived) return false;
    if (currentUser.role === 'SuperAdmin') return true;
    return (currentUser.assignedUnitCode || '').trim().toUpperCase() === code;
  }, [currentUser, activeUnitCode, isActiveUnitArchived]);

  const canEditMasters = Boolean(
    (currentUser?.role === 'SuperAdmin' || currentUser?.role === 'Admin') && canEditActiveUnit
  );

  // Updated login function accepting propertyCode and enforcing strict validation
  const loginWithUsernamePassword = useCallback(
    async (username: string, password: string, propertyCode: string): Promise<{ success: boolean; error?: string }> => {
      setAuthError(null);
      const cleanUsername = username.trim();
      const cleanPropertyCode = (propertyCode || '').trim().toUpperCase();

      if (!cleanPropertyCode || !cleanUsername || !password) {
        const msg = 'Please enter Property Unit Code, Username, and Password.';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      const candidates = localUsersRef.current;
      const matched = candidates.find(
        (u) => u.username.trim().toLowerCase() === cleanUsername.toLowerCase()
      );

      if (!matched || !matched.passwordHash) {
        const msg = 'Invalid Credentials';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      if (matched.isActive === false) {
        const msg =
          matched.suspendedReason
            ? `Account Suspended: ${matched.suspendedReason}`
            : 'This User ID has been suspended. Please contact your Unit Admin or SuperAdmin.';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      const valid = await verifyPassword(password, matched.passwordHash);
      if (!valid) {
        const msg = 'Invalid Credentials';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      // Enforce strict property code isolation: only SuperAdmin may access ALL or switch properties
      const assignedUnit = (matched.assignedUnitCode || '').trim().toUpperCase();
      const isSuperAccount = matched.role === 'SuperAdmin';
      if (!isSuperAccount) {
        if (cleanPropertyCode === 'ALL' || assignedUnit !== cleanPropertyCode) {
          const msg = 'Invalid Credentials';
          setAuthError(msg);
          return { success: false, error: msg };
        }
      } else if (
        cleanPropertyCode !== 'ALL' &&
        !unitsRef.current.some((u) => u.code.toUpperCase() === cleanPropertyCode)
      ) {
        const msg = 'Invalid Credentials';
        setAuthError(msg);
        return { success: false, error: msg };
      }

      const targetUnit = isSuperAccount ? cleanPropertyCode : assignedUnit;
      if (targetUnit !== 'ALL') {
        const targetUnitRecord = unitsRef.current.find(
          (u) => u.code.toUpperCase() === targetUnit
        );
        const loginPolicy = evaluatePropertyLoginAccess(matched, targetUnitRecord);
        if (!loginPolicy.allowed) {
          const msg =
            loginPolicy.reason ||
            'This property is currently deactivated. Please contact your Unit Admin.';
          setAuthError(msg);
          return { success: false, error: msg };
        }
      }

      const normalizedUser = ensureUserRights(matched);
      try {
        window.localStorage.setItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY, normalizedUser.id);
      } catch {}

      setActiveUnitCode(targetUnit);

      setCurrentUser(normalizedUser);
      setShowLoginScreen(false);
      setAuditLogs((prev) => [
        {
          id: 'audit-' + Math.random().toString(36).substring(2, 9) + '-' + Date.now(),
          unitCode: targetUnit,
          systemTimestamp: new Date().toISOString(),
          refNo: 'AUTH',
          userId: normalizedUser.username,
          fieldModified: 'USERNAME_PASSWORD_LOGIN',
          previousValue: normalizedUser.username,
          newValue: 'AUTHENTICATED',
          actionType: 'UPDATE',
        },
        ...prev,
      ]);
      return { success: true };
    },
    []
  );

  const openLoginScreen = useCallback(() => {
    setAuthError(null);
    setShowLoginScreen(true);
  }, []);

  const closeLoginScreen = useCallback(() => {
    setAuthError(null);
    setShowLoginScreen(false);
  }, []);

  useEffect(() => {
    if (!currentUser || !activeUnitCode) {
      setHydratedUnitCode(null);
      return;
    }
    const code = activeUnitCode.toUpperCase();

    // SuperAdmin-only Consolidated 'ALL' Multi-Property Read-Only Portfolio View
    if (code === 'ALL' && currentUser.role === 'SuperAdmin') {
      const aggregatedVenues: VenueHall[] = [];
      const aggregatedEnquiries: Enquiry[] = [];
      const aggregatedReceipts: PaymentReceipt[] = [];
      const aggregatedInvoices: TaxInvoice[] = [];
      const aggregatedTallies: CashierTallyEntry[] = [];
      const aggregatedNightAudits: NightAuditRecord[] = [];
      const aggregatedAuditLogs: AuditLogEntry[] = [];
      const aggregatedChat: ChatMessage[] = [];

      unitsRef.current.forEach((u) => {
        const uCode = u.code.toUpperCase();
        const saved = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(uCode));
        const unitVenues = saved?.venues && saved.venues.length > 0 ? saved.venues : [];

        unitVenues.forEach((v) => {
          aggregatedVenues.push({
            ...v,
            id: `${uCode}::${v.id}`,
            name: `[${uCode}] ${v.name}`,
            unitCode: uCode,
          });
        });

        (saved?.enquiries || []).forEach((e) => {
          aggregatedEnquiries.push({
            ...e,
            unitCode: uCode,
            hallId: `${uCode}::${e.hallId}`,
            hallName: `[${uCode}] ${e.hallName}`,
          });
        });

        (saved?.paymentReceipts || []).forEach((r) => aggregatedReceipts.push({ ...r, unitCode: uCode }));
        (saved?.taxInvoices || []).forEach((inv) => aggregatedInvoices.push({ ...inv, unitCode: uCode }));
        (saved?.cashierTallies || []).forEach((t) => aggregatedTallies.push({ ...t, unitCode: uCode }));
        (saved?.nightAuditRecords || []).forEach((na) => aggregatedNightAudits.push({ ...na, unitCode: uCode }));
        (saved?.auditLogs || []).forEach((al) => aggregatedAuditLogs.push({ ...al, unitCode: uCode }));
        (saved?.chatMessages || []).forEach((cm) => aggregatedChat.push({ ...cm, unitCode: uCode }));
      });

      setVenues(aggregatedVenues);
      setEnquiries(aggregatedEnquiries);
      setPaymentReceipts(aggregatedReceipts);
      setTaxInvoices(aggregatedInvoices);
      setCashierTallies(aggregatedTallies);
      setNightAuditRecords(aggregatedNightAudits);
      setAuditLogs(
        aggregatedAuditLogs.sort((a, b) =>
          (b.systemTimestamp || '').localeCompare(a.systemTimestamp || '')
        )
      );
      setChatMessages(
        aggregatedChat.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''))
      );
      setMenuPackages(INITIAL_MENU_PACKAGES);
      setInclusionsMaster(INITIAL_INCLUSIONS_MASTER);
      setEventTypesMaster(INITIAL_EVENT_TYPES_MASTER);
      setCorporateClients([]);
      setLeadSourcesMaster(INITIAL_LEAD_SOURCES_MASTER);
      setAccountHandlers([]);
      setSettlementModesMaster(INITIAL_SETTLEMENT_MODES);
      setCashierInvoiceSeriesMaster(INITIAL_CASHIER_INVOICE_SERIES);
      setQuotationSettings(DEFAULT_QUOTATION_SETTINGS);
      setProformaSettings(DEFAULT_PROFORMA_SETTINGS);
      setStartupImage(DEFAULT_STARTUP_IMAGE);
      setSessionSlotsConfig(DEFAULT_SESSION_SLOTS_CONFIG);
      setDropdownClassifications(DEFAULT_DROPDOWN_CLASSIFICATIONS);
      setBillingTariffRules(DEFAULT_BILLING_TARIFF_RULES);
      setBeoPresets(DEFAULT_BEO_PRESETS);
      setMuhurthamDates(getInitialMuhurthamDates());
      setErpMasters(DEFAULT_ERP_MASTERS);
      setActiveBusinessDate(formatLocalDateStr(new Date()));
      setHydratedUnitCode('ALL');
      return;
    }

    const saved = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(code));
    const unitMeta = unitsRef.current.find((u) => u.code.toUpperCase() === code);
    const todayDateStr = formatLocalDateStr(new Date());

    setActiveBusinessDate(saved?.activeBusinessDate || todayDateStr);
    setVenues(saved?.venues || []);
    setEnquiries(saved?.enquiries || []);
    setPaymentReceipts(saved?.paymentReceipts || []);
    setTaxInvoices(saved?.taxInvoices || []);
    setCashierTallies(saved?.cashierTallies || []);
    setNightAuditRecords(saved?.nightAuditRecords || []);
    setAuditLogs(saved?.auditLogs || []);
    setChatMessages(saved?.chatMessages || []);
    setMenuPackages(saved?.menuPackages || INITIAL_MENU_PACKAGES);
    setInclusionsMaster(saved?.inclusionsMaster || INITIAL_INCLUSIONS_MASTER);
    setEventTypesMaster(saved?.eventTypesMaster || INITIAL_EVENT_TYPES_MASTER);
    setCorporateClients(saved?.corporateClients || []);
    setLeadSourcesMaster(saved?.leadSourcesMaster || INITIAL_LEAD_SOURCES_MASTER);
    setAccountHandlers(saved?.accountHandlers || []);
    setSettlementModesMaster(saved?.settlementModesMaster || INITIAL_SETTLEMENT_MODES);
    setCashierInvoiceSeriesMaster(saved?.cashierInvoiceSeriesMaster || INITIAL_CASHIER_INVOICE_SERIES);
    const personalizedQuotation = getPersonalizedQuotationSettings(unitMeta || { code });
    const rawSavedQuotation = saved?.quotationSettings;
    const isStaleLegacyQuotation =
      rawSavedQuotation &&
      (/residency/i.test(rawSavedQuotation.hotelName || '') ||
        /residency/i.test(rawSavedQuotation.hotelEmail || ''));
    setQuotationSettings(
      !rawSavedQuotation
        ? personalizedQuotation
        : isStaleLegacyQuotation
        ? {
            ...rawSavedQuotation,
            hotelName: personalizedQuotation.hotelName,
            hotelSubtitle: personalizedQuotation.hotelSubtitle,
            hotelAddress: personalizedQuotation.hotelAddress,
            hotelPhone: personalizedQuotation.hotelPhone,
            hotelEmail: personalizedQuotation.hotelEmail,
            hotelWebsite: personalizedQuotation.hotelWebsite,
          }
        : {
            ...rawSavedQuotation,
            hotelName: unitMeta?.name?.trim() || rawSavedQuotation.hotelName,
          }
    );

    const personalizedProforma = getPersonalizedProformaSettings(unitMeta || { code });
    const rawSavedProforma = saved?.proformaSettings;
    const isStaleLegacyProforma =
      rawSavedProforma &&
      (/residency/i.test(rawSavedProforma.upiVpa || '') ||
        rawSavedProforma.branch === 'T. Nagar, Chennai');
    setProformaSettings(
      !rawSavedProforma
        ? personalizedProforma
        : isStaleLegacyProforma
        ? {
            ...rawSavedProforma,
            seriesPrefix:
              rawSavedProforma.seriesPrefix === 'PI-2026-'
                ? personalizedProforma.seriesPrefix
                : rawSavedProforma.seriesPrefix,
            branch:
              rawSavedProforma.branch === 'T. Nagar, Chennai'
                ? personalizedProforma.branch
                : rawSavedProforma.branch,
            upiVpa:
              /residency/i.test(rawSavedProforma.upiVpa || '')
                ? personalizedProforma.upiVpa
                : rawSavedProforma.upiVpa,
          }
        : rawSavedProforma
    );
    setStartupImage(saved?.startupImage || DEFAULT_STARTUP_IMAGE);
    setSessionSlotsConfig(saved?.sessionSlotsConfig || DEFAULT_SESSION_SLOTS_CONFIG);
    const rawDropdowns = saved?.dropdownClassifications || DEFAULT_DROPDOWN_CLASSIFICATIONS;
    const normalizedRateBillingTypes =
      rawDropdowns.rateBillingTypes && rawDropdowns.rateBillingTypes.length > 0
        ? Array.from(
            new Map(
              rawDropdowns.rateBillingTypes.map((r) => {
                const canonical = normalizeRateBillingType(r.label);
                return [canonical, { ...r, label: canonical }];
              })
            ).values()
          )
        : DEFAULT_DROPDOWN_CLASSIFICATIONS.rateBillingTypes;
    setDropdownClassifications({
      ...rawDropdowns,
      rateBillingTypes: normalizedRateBillingTypes,
    });
    setBillingTariffRules(saved?.billingTariffRules || DEFAULT_BILLING_TARIFF_RULES);
    setBeoPresets(saved?.beoPresets || DEFAULT_BEO_PRESETS);
    setMuhurthamDates(saved?.muhurthamDates || getInitialMuhurthamDates());
    setErpMasters(
      saved?.erpMasters
        ? {
            ...DEFAULT_ERP_MASTERS,
            ...saved.erpMasters,
            housekeepingChecklistItems:
              saved.erpMasters.housekeepingChecklistItems &&
              saved.erpMasters.housekeepingChecklistItems.length > 0
                ? saved.erpMasters.housekeepingChecklistItems
                : DEFAULT_ERP_MASTERS.housekeepingChecklistItems,
          }
        : DEFAULT_ERP_MASTERS
    );
    setMenuCoursesMaster(
      saved?.menuCoursesMaster && saved.menuCoursesMaster.length > 0
        ? saved.menuCoursesMaster
        : DEFAULT_MENU_COURSES_MASTER
    );
    setMealSessionTemplates(
      saved?.mealSessionTemplates && saved.mealSessionTemplates.length > 0
        ? saved.mealSessionTemplates
        : INITIAL_MEAL_SESSION_TEMPLATES
    );
    setVenueBrochureMaster(
      saved?.venueBrochureMaster?.propertyDefaultSections?.length
        ? saved.venueBrochureMaster
        : DEFAULT_VENUE_BROCHURE_MASTER
    );
    setHydratedUnitCode(code);
  }, [currentUser?.id, currentUser?.role, activeUnitCode]);

  useEffect(() => {
    if (!currentUser || !activeUnitCode) return;
    const code = activeUnitCode.toUpperCase();
    if (code === 'ALL' || hydratedUnitCode !== code) return;
    // Once a property is bound to a dedicated Google Sheet, stop writing operational datasets to localStorage
    if (propertySheetConfigsRef.current[code]?.activeSpreadsheetId) {
      try {
        window.localStorage.removeItem(getLocalUnitStorageKey(code));
      } catch {
        // ignore storage errors
      }
      return;
    }
    writeLocalJson(getLocalUnitStorageKey(code), {
      activeBusinessDate,
      venues,
      enquiries,
      paymentReceipts,
      taxInvoices,
      cashierTallies,
      nightAuditRecords,
      auditLogs,
      chatMessages,
      menuPackages,
      menuCoursesMaster,
      mealSessionTemplates,
      venueBrochureMaster,
      inclusionsMaster,
      eventTypesMaster,
      corporateClients,
      leadSourcesMaster,
      accountHandlers,
      settlementModesMaster,
      cashierInvoiceSeriesMaster,
      quotationSettings,
      proformaSettings,
      startupImage,
      sessionSlotsConfig,
      dropdownClassifications,
      billingTariffRules,
      beoPresets,
      muhurthamDates,
      erpMasters,
    } satisfies LocalUnitSnapshot);
  }, [
    currentUser,
    activeUnitCode,
    activeBusinessDate,
    hydratedUnitCode,
    propertySheetConfigs,
    venues,
    enquiries,
    paymentReceipts,
    taxInvoices,
    cashierTallies,
    nightAuditRecords,
    auditLogs,
    chatMessages,
    menuPackages,
    menuCoursesMaster,
    mealSessionTemplates,
    venueBrochureMaster,
    inclusionsMaster,
    eventTypesMaster,
    corporateClients,
    leadSourcesMaster,
    accountHandlers,
    settlementModesMaster,
    cashierInvoiceSeriesMaster,
    quotationSettings,
    proformaSettings,
    startupImage,
    sessionSlotsConfig,
    dropdownClassifications,
    billingTariffRules,
    beoPresets,
    muhurthamDates,
    erpMasters,
  ]);

  const logAudit = useCallback(
    (
      refNo: string,
      fieldModified: string,
      previousValue: string,
      newValue: string,
      actionType: AuditLogEntry['actionType']
    ) => {
      if (!currentUser) return;
      const unitCode = activeUnitCode.toUpperCase();
      const timestamp = new Date().toISOString();
      const newEntry: AuditLogEntry = {
        id: 'audit-' + Math.random().toString(36).substring(2, 9) + '-' + Date.now(),
        unitCode,
        systemTimestamp: timestamp,
        refNo: refNo || 'N/A',
        userId: currentUser.username || currentUser.name || 'SYSTEM',
        fieldModified,
        previousValue: (previousValue || 'EMPTY').slice(0, 1000),
        newValue: (newValue || 'EMPTY').slice(0, 1000),
        actionType,
      };
      setAuditLogs((prev) => [newEntry, ...prev]);
    },
    [currentUser, activeUnitCode]
  );

  useEffect(() => {
    if (!currentUser || !enquiries.length) return;
    if (currentUser.role !== 'SuperAdmin' && currentUser.role !== 'Admin' && currentUser.role !== 'Editor') return;

    const todayStr = activeBusinessDate || formatLocalDateStr(new Date());
    const sweepKey = `${activeUnitCode}_${todayStr}_${enquiries.length}`;
    if (rolloverRanRef.current === sweepKey) return;
    rolloverRanRef.current = sweepKey;

    const unconfirmedStages: string[] = ['Portfolio Created', 'Portfolio Creation', 'Quote Shared', 'Negotiation'];
    const toRollover = enquiries.filter(
      (enq) =>
        enq.eventDate &&
        enq.eventDate < todayStr &&
        (unconfirmedStages.includes(enq.status) || enq.finalStatus === 'Tentative') &&
        !nightAuditRecords.some((r) => r.date === enq.eventDate)
    );

    if (toRollover.length === 0) return;

    const unitCode = activeUnitCode.toUpperCase();
    const now = new Date().toISOString();
    const rolloverIds = new Set(toRollover.map((e) => e.id));

    setEnquiries((prev) =>
      prev.map((enq) => {
        if (!rolloverIds.has(enq.id)) return enq;
        return {
          ...enq,
          unitCode,
          status: 'Cancelled',
          finalStatus: 'Cancelled',
          lostReason: enq.lostReason || 'Expired Past Date without confirmation (Real-time Rollover)',
          updatedAt: now,
          updatedBy: 'System Real-Time Rollover',
        };
      })
    );

    toRollover.forEach((enq) => {
      logAudit(
        enq.refNo,
        'Pipeline Status (Auto-Rollover)',
        enq.status,
        'Cancelled (Expired Past Date - Real-time Rollover)',
        'UPDATE'
      );
    });
  }, [activeUnitCode, currentUser, enquiries, nightAuditRecords, logAudit]);

  const checkConflicts = useCallback(
    (
      hallId: string,
      eventDate: string,
      session: string,
      currentEnquiryId?: string,
      options?: {
        hallBookings?: BookedHallSpec[];
        secondaryHalls?: SecondaryHallBooking[];
        additionalSessions?: AdditionalMealSession[];
        status?: PipelineStage | string;
        finalStatus?: FinalStatus | string;
        isFpPublished?: boolean;
        fpReleased?: boolean;
      }
    ): HallConflictCheckResult => {
      return evaluateBookingConflicts(
        {
          id: currentEnquiryId,
          hallId,
          eventDate,
          session,
          hallBookings: options?.hallBookings,
          secondaryHalls: options?.secondaryHalls,
          additionalSessions: options?.additionalSessions,
          status: options?.status,
          finalStatus: options?.finalStatus,
          isFpPublished: options?.isFpPublished,
          fpReleased: options?.fpReleased,
        },
        enquiries,
        venues
      );
    },
    [enquiries, venues]
  );

  const acquireBookingSlotLock = useCallback(
    async (
      candidate: ConflictCandidateInput & { bookingId: string; refNo: string; guestName: string }
    ): Promise<ServerLockResult> => {
      // 1. Immediate synchronous local evaluation (Primary + Additional + Linked Partitions + 30m Turnaround)
      const localCheck = evaluateBookingConflicts(candidate, enquiries, venues);
      if (localCheck.hasHardConflict && localCheck.hardConflicts[0]) {
        const first = localCheck.hardConflicts[0];
        return {
          ok: false,
          error: first.message,
          conflict: {
            blockingEnquiryId: first.blockingEnquiryId,
            blockingRefNo: first.blockingRefNo,
            blockingGuestName: first.blockingGuestName,
            blockingStatus: String(first.blockingStatus),
            blockingTier: first.blockingTier,
            conflictingHallId: first.conflictingHallId,
            conflictingHallName: first.conflictingHallName,
            relationshipReason: first.relationshipReason,
            occupiedWindowLabel: first.occupiedWindowLabel,
            isTurnaroundOnlyOverlap: first.isTurnaroundOnlyOverlap,
            message: first.message,
          },
        };
      }

      // 2. Atomic real-time server-side lock acquisition (prevents simultaneous Sales submission race conditions)
      return acquireServerSlotLock(activeUnitCode, currentUser, candidate, venues);
    },
    [enquiries, venues, activeUnitCode, currentUser]
  );

  const getRedactedEnquiry = useCallback(
    (enquiry: Enquiry): Enquiry => {
      if (!currentUser) return enquiry;
      if (canViewConfidentialData(currentUser)) {
        return enquiry;
      }

      const redacted: Enquiry = { ...enquiry };

      // Strip all monetary, tariff, tax, discount, deposit, receipt, invoice & quotation data
      redacted.quotedBaseRate = undefined;
      redacted.allInclusiveRate = undefined;
      redacted.taxRatePercent = undefined;
      redacted.taxAmount = undefined;
      redacted.finalBillValue = undefined;
      redacted.advanceAmount = undefined;
      redacted.balanceAmount = undefined;
      redacted.advancePaidAmount = undefined;
      redacted.balanceDueAmount = undefined;
      redacted.advancePaidDate = undefined;
      redacted.balancePaidDate = undefined;
      redacted.totalFocSavings = undefined;
      redacted.inclusionsDiscountTotal = undefined;
      redacted.hallRent = undefined;
      redacted.rateItems = [];
      redacted.paymentReceipts = [];
      redacted.invoices = [];
      redacted.quotationSendHistory = [];

      if (Array.isArray(redacted.detailedInclusions)) {
        redacted.detailedInclusions = redacted.detailedInclusions.map((inc) => ({
          ...inc,
          standardRate: 0,
        }));
      }

      // Preserve additional hall allocations (names, timings, pax, seating, purpose) while stripping rates/taxes
      if (Array.isArray(redacted.secondaryHalls)) {
        redacted.secondaryHalls = redacted.secondaryHalls.map((sh) => ({
          ...sh,
          rate: undefined,
          taxRatePercent: undefined,
          taxAmount: undefined,
          totalAmount: undefined,
        }));
      }

      // Preserve additional meal session operational details (date, time, hall, pax, dishes) while stripping financial fields
      if (Array.isArray(redacted.additionalSessions)) {
        redacted.additionalSessions = redacted.additionalSessions.map((ms) => ({
          ...ms,
          publishedRate: 0,
          discountPercent: 0,
          discountAmount: undefined,
          negotiatedRate: 0,
          isAllInclusiveRate: undefined,
          allInclusiveRate: undefined,
          taxRatePercent: 0,
          subtotal: undefined,
          taxAmount: undefined,
          totalWithTax: undefined,
        }));
      }

      // Nested hall allocations also contain negotiated rates. Redact recursively for restricted views.
      const stripCommercial = (value: any): any => {
        if (Array.isArray(value)) return value.map(stripCommercial);
        if (!value || typeof value !== 'object') return value;
        return Object.fromEntries(Object.entries(value).filter(([key]) => !/^(publishedRate|quotedBaseRate|negotiatedRate|allInclusiveRate|isAllInclusiveRate|rate|standardRate|discountPercent|discountAmount|taxRatePercent|taxAmount|totalAmount|totalWithTax|subtotal|totalFocSavings)$/i.test(key)).map(([key, v]) => [key, stripCommercial(v)]));
      };
      if (redacted.hallBookings) redacted.hallBookings = stripCommercial(redacted.hallBookings);
      redacted.proformaRevisions = [];
      redacted.communicationsLog = [];
      redacted.followUps = [];

      // Mask all client contact phones, email, billing GSTIN & billing address with exact REDACTED
      redacted.guestMobileMain = REDACTED_TEXT;
      redacted.guestMobileBackup = REDACTED_TEXT;
      redacted.email = REDACTED_TEXT;
      redacted.gstin = REDACTED_TEXT;
      redacted.billingAddress = REDACTED_TEXT;

      // Preserve operational fields & floor escalation path (guestName, accountHandler, menu, allergen/setup notes)
      return redacted;
    },
    [currentUser]
  );

  const switchUnit = useCallback(
    (targetCode: string) => {
      // Strict Tenant Isolation: only SuperAdmin may switch hotel properties or open the 'ALL' view
      if (currentUser?.role !== 'SuperAdmin') return;
      const normCode = targetCode.trim().toUpperCase();
      if (normCode !== 'ALL' && !accessibleUnits.some((u) => u.code.toUpperCase() === normCode)) return;
      logAudit('UNIT_ROUTER', 'PROPERTY_SWITCHED', activeUnitCode, normCode, 'UPDATE');
      setActiveUnitCode(normCode);
    },
    [currentUser?.role, accessibleUnits, activeUnitCode, logAudit]
  );

  const createUnit = useCallback(
    (unitData: HotelUnit): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Unauthorized: Only SuperAdmin can register new hotel properties.' };
      }
      const normCode = (unitData.code || '').trim().toUpperCase();
      if (!/^[A-Z]{2}[0-9]{2}$/.test(normCode)) {
        return {
          success: false,
          message: 'Invalid Unit Code format. Must be exactly 2 letters followed by 2 digits (e.g. KA01, DL02, MH01).',
        };
      }
      if (units.some((u) => u.code.toUpperCase() === normCode)) {
        return { success: false, message: `Hotel Unit code "${normCode}" is already registered.` };
      }

      const ownerUid = currentUser?.uid || currentUser?.id || 'system';
      const normalizedEnabledModules = Array.isArray(unitData.enabledModules)
        ? normalizeModuleList(unitData.enabledModules)
        : undefined;
      const requestedStatus: 'Active' | 'Inactive' =
        unitData.status === 'Inactive' && canDeactivateProperty(normCode) ? 'Inactive' : 'Active';
      const nowIso = new Date().toISOString();
      const newUnit: HotelUnit = {
        ...unitData,
        code: normCode,
        enabledModules: normalizedEnabledModules,
        status: requestedStatus,
        deactivatedAt: requestedStatus === 'Inactive' ? nowIso : undefined,
        deactivatedBy: requestedStatus === 'Inactive' ? currentUser?.username : undefined,
        ownerUid,
        createdAt: nowIso,
      };

      const nextUnits = [...units, newUnit];
      setUnits(nextUnits);
      writeLocalJson(LOCAL_STORAGE_UNITS_KEY, nextUnits);

      const existingSnapshot = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(normCode));
      if (!existingSnapshot) {
        writeLocalJson(getLocalUnitStorageKey(normCode), {
          activeBusinessDate: formatLocalDateStr(new Date()),
          venues: [],
          enquiries: [],
          paymentReceipts: [],
          taxInvoices: [],
          cashierTallies: [],
          nightAuditRecords: [],
          auditLogs: [],
          chatMessages: [],
          corporateClients: [],
          accountHandlers: [],
          quotationSettings: getPersonalizedQuotationSettings({ ...newUnit, code: normCode }),
          proformaSettings: getPersonalizedProformaSettings({ ...newUnit, code: normCode }),
        } satisfies LocalUnitSnapshot);
      }

      logAudit(
        'UNIT_MANAGEMENT',
        'UNIT_REGISTERED',
        'NONE',
        `${normCode} - ${unitData.name} [Modules: ${
          normalizedEnabledModules ? normalizedEnabledModules.join(', ') || 'Core Only' : 'All'
        }]`,
        'CREATE'
      );
      return { success: true, message: `Property ${normCode} (${unitData.name}) registered successfully.` };
    },
    [units, currentUser, logAudit]
  );

  const updateUnit = useCallback(
    (unitData: HotelUnit): { success: boolean; message: string } => {
      const normCode = (unitData.code || '').trim().toUpperCase();
      const canEditTargetUnit =
        currentUser?.role === 'SuperAdmin' ||
        (currentUser?.role === 'Admin' && (currentUser.assignedUnitCode || '').trim().toUpperCase() === normCode);
      if (!canEditTargetUnit) {
        return { success: false, message: 'Unauthorized: Only SuperAdmin or this property Unit Admin can modify property settings.' };
      }
      const existing = units.find((u) => u.code.toUpperCase() === normCode);
      if (!existing) return { success: false, message: `Unit ${normCode} not found in registry.` };

      if (unitData.status === 'Inactive' && !canDeactivateProperty(normCode)) {
        return {
          success: false,
          message: `Corporate HQ unit ${normCode} is protected and cannot be deactivated.`,
        };
      }

      const nextStatus: 'Active' | 'Inactive' =
        currentUser?.role === 'SuperAdmin' ? unitData.status || existing.status || 'Active' : existing.status;
      const nextEnabledModules =
        currentUser?.role === 'SuperAdmin' && Array.isArray(unitData.enabledModules)
          ? normalizeModuleList(unitData.enabledModules)
          : existing.enabledModules;

      const updated: HotelUnit = {
        ...existing,
        ...unitData,
        code: normCode,
        status: nextStatus,
        enabledModules: nextEnabledModules,
        deactivatedAt:
          nextStatus === 'Inactive'
            ? existing.deactivatedAt || new Date().toISOString()
            : undefined,
        deactivatedBy:
          nextStatus === 'Inactive'
            ? existing.deactivatedBy || currentUser?.username
            : undefined,
        ownerUid: existing.ownerUid || currentUser?.uid || currentUser?.id || 'system',
        createdAt: existing.createdAt || new Date().toISOString(),
      };
      const nextUnits = units.map((u) => (u.code.toUpperCase() === normCode ? updated : u));
      setUnits(nextUnits);
      writeLocalJson(LOCAL_STORAGE_UNITS_KEY, nextUnits);

      // Sync updated property identity & remittance defaults into the unit's Quotation & Proforma Masters
      const existingSnap = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(normCode)) || {};
      const baseQuotation = existingSnap.quotationSettings || getPersonalizedQuotationSettings(updated);
      const syncedQuotation: QuotationSettingsConfig = {
        ...baseQuotation,
        hotelName: updated.name.trim() || baseQuotation.hotelName,
        hotelSubtitle: updated.subtitle?.trim() || baseQuotation.hotelSubtitle,
        hotelAddress: updated.address?.trim() || baseQuotation.hotelAddress,
        hotelPhone: updated.phone?.trim() || baseQuotation.hotelPhone,
        hotelEmail: updated.email?.trim() || baseQuotation.hotelEmail,
        hotelWebsite: updated.website?.trim() ?? baseQuotation.hotelWebsite,
        logoUrl: updated.logoUrl || baseQuotation.logoUrl,
      };

      const baseProforma = existingSnap.proformaSettings || getPersonalizedProformaSettings(updated);
      const syncedProforma: ProformaInvoiceSettings = {
        ...baseProforma,
        seriesPrefix: updated.defaultProformaPrefix?.trim() || baseProforma.seriesPrefix,
        bankName: updated.defaultBankName?.trim() || baseProforma.bankName,
        accountNumber: updated.defaultAccountNumber?.trim() || baseProforma.accountNumber,
        ifscCode: updated.defaultIfscCode?.trim() || baseProforma.ifscCode,
        branch: updated.defaultBranch?.trim() || baseProforma.branch,
        upiVpa: updated.defaultUpiVpa?.trim() || baseProforma.upiVpa,
        defaultPaymentTerms: updated.defaultPaymentTerms?.trim() || baseProforma.defaultPaymentTerms,
        legalClauses: updated.defaultLegalClauses?.trim() || baseProforma.legalClauses,
      };

      writeLocalJson(getLocalUnitStorageKey(normCode), {
        ...existingSnap,
        quotationSettings: syncedQuotation,
        proformaSettings: syncedProforma,
      } satisfies LocalUnitSnapshot);

      if (activeUnitCode.toUpperCase() === normCode) {
        setQuotationSettings(syncedQuotation);
        setProformaSettings(syncedProforma);
      }

      logAudit('UNIT_MANAGEMENT', 'UNIT_METADATA_UPDATED', normCode, unitData.name, 'UPDATE');
      return { success: true, message: `Property ${normCode} updated and synced across commercial masters.` };
    },
    [units, currentUser, activeUnitCode, logAudit]
  );

  const toggleUnitStatus = useCallback(
    (unitCode: string, nextStatus: 'Active' | 'Inactive'): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return {
          success: false,
          message: 'Unauthorized: Only Tier 1 SuperAdmin can deactivate or reactivate properties.',
        };
      }
      const normCode = (unitCode || '').trim().toUpperCase();
      const existing = units.find((u) => u.code.toUpperCase() === normCode);
      if (!existing) {
        return { success: false, message: `Property ${normCode} not found in registry.` };
      }
      if (nextStatus === 'Inactive' && !canDeactivateProperty(normCode)) {
        return {
          success: false,
          message: `Corporate HQ unit ${normCode} is protected and cannot be deactivated.`,
        };
      }
      if (existing.status === nextStatus) {
        return {
          success: true,
          message: `Property ${normCode} is already ${nextStatus}.`,
        };
      }

      const updated: HotelUnit = {
        ...existing,
        status: nextStatus,
        deactivatedAt: nextStatus === 'Inactive' ? new Date().toISOString() : undefined,
        deactivatedBy: nextStatus === 'Inactive' ? currentUser.username : undefined,
      };
      const nextUnits = units.map((u) => (u.code.toUpperCase() === normCode ? updated : u));
      setUnits(nextUnits);
      writeLocalJson(LOCAL_STORAGE_UNITS_KEY, nextUnits);

      logAudit(
        'UNIT_MANAGEMENT',
        nextStatus === 'Inactive' ? 'PROPERTY_DEACTIVATED' : 'PROPERTY_REACTIVATED',
        normCode,
        `${existing.name} (${nextStatus})`,
        'UPDATE'
      );

      return {
        success: true,
        message:
          nextStatus === 'Inactive'
            ? `Property ${normCode} deactivated. Staff logins are blocked; SuperAdmin read-only archive remains accessible.`
            : `Property ${normCode} reactivated. Staff access and daily operations restored.`,
      };
    },
    [units, currentUser, logAudit]
  );

  const resetSampleUnit = useCallback(() => {
    const sampleCode = 'SM00';
    const todayDateStr = formatLocalDateStr(new Date());
    const existingSnapshot = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(sampleCode)) || {};
    writeLocalJson(getLocalUnitStorageKey(sampleCode), {
      ...existingSnapshot,
      activeBusinessDate: todayDateStr,
      enquiries: [],
      paymentReceipts: [],
      taxInvoices: [],
      cashierTallies: [],
      nightAuditRecords: [],
      auditLogs: [],
      chatMessages: [],
      venues: [],
    } satisfies LocalUnitSnapshot);

    if (activeUnitCode === sampleCode) {
      setActiveBusinessDate(todayDateStr);
      setEnquiries([]);
      setPaymentReceipts([]);
      setTaxInvoices([]);
      setCashierTallies([]);
      setNightAuditRecords([]);
      setAuditLogs([]);
      setChatMessages([]);
      setVenues([]);
    }
    logAudit('SAMPLE_UNIT', 'TRIALHALL_PURGED', sampleCode, 'ZERO_STATE_RESTORED', 'RESTORE');
  }, [activeUnitCode, logAudit]);

  const clearAllBookingData = useCallback((): {
    success: boolean;
    message: string;
    clearedUnitsCount: number;
  } => {
    if (!currentUser || currentUser.role !== 'SuperAdmin') {
      return {
        success: false,
        message: 'Unauthorized: Only SuperAdmin can clear transactional booking data across hotel properties.',
        clearedUnitsCount: 0,
      };
    }

    const todayDateStr = formatLocalDateStr(new Date());
    const clearedUnitsCount = purgeTransactionalBookingsAcrossStorage(unitsRef.current);

    setEnquiries([]);
    setPaymentReceipts([]);
    setTaxInvoices([]);
    setCashierTallies([]);
    setNightAuditRecords([]);
    setActiveBusinessDate(todayDateStr);
    setLastRolloverEvent(null);
    setAuditLogs((prev) => [
      {
        id: 'audit-' + Math.random().toString(36).substring(2, 9) + '-' + Date.now(),
        unitCode: activeUnitCode.toUpperCase(),
        systemTimestamp: new Date().toISOString(),
        refNo: 'SYSTEM',
        userId: currentUser.username || 'SuperAdmin',
        fieldModified: 'CLEAN_SLATE_BOOKING_RESET',
        previousValue: 'Transactional Booking Ledger',
        newValue: `Cleared across ${clearedUnitsCount} unit(s); Masters preserved; Business Date ${todayDateStr}`,
        actionType: 'RESTORE',
      },
      ...filterOutBookingAuditLogs(prev),
    ]);

    try {
      window.localStorage.setItem(CLEAN_SLATE_BOOKING_RESET_KEY, 'done');
    } catch {
      // ignore storage errors
    }

    return {
      success: true,
      message: `Cleared all transactional booking data across ${clearedUnitsCount} property unit(s). All Banquet Masters, Venues, Menus, and Users remain intact.`,
      clearedUnitsCount,
    };
  }, [currentUser, activeUnitCode]);

  const verifySuperAdminPassword = useCallback(
    async (password: string): Promise<{ valid: boolean; message?: string }> => {
      if (!currentUser || currentUser.role !== 'SuperAdmin') {
        return {
          valid: false,
          message: 'Unauthorized: Only SuperAdmin can unlock the Clean-Slate Data Vault.',
        };
      }
      if (!password || !password.trim()) {
        return {
          valid: false,
          message: 'Enter your SuperAdmin login password.',
        };
      }
      const liveSuper =
        localUsersRef.current.find((u) => u.id === currentUser.id) || currentUser;
      const storedHash = liveSuper.passwordHash || SUPER_BOOTSTRAP_PASSWORD_HASH;
      const ok = await verifyPassword(password, storedHash);
      if (!ok) {
        return {
          valid: false,
          message: 'Incorrect SuperAdmin password. Vault remains locked.',
        };
      }
      return { valid: true };
    },
    [currentUser]
  );

  const clearBookingDataForUnits = useCallback(
    async (
      targetUnitCodes: string[],
      password: string
    ): Promise<{ success: boolean; message: string; clearedUnits: string[] }> => {
      if (!currentUser || currentUser.role !== 'SuperAdmin') {
        return {
          success: false,
          message: 'Unauthorized: Only SuperAdmin can purge transactional booking data.',
          clearedUnits: [],
        };
      }

      const authCheck = await verifySuperAdminPassword(password);
      if (!authCheck.valid) {
        return {
          success: false,
          message: authCheck.message || 'SuperAdmin password verification failed.',
          clearedUnits: [],
        };
      }

      const normalizedTargets = normalizeTargetUnitCodes(targetUnitCodes);
      if (normalizedTargets.length === 0) {
        return {
          success: false,
          message: 'Select at least one property unit to purge.',
          clearedUnits: [],
        };
      }

      const todayDateStr = formatLocalDateStr(new Date());
      const { clearedUnits } = purgeTransactionalBookingsInStorage(
        window.localStorage,
        normalizedTargets,
        todayDateStr,
        LOCAL_UNIT_KEY_PREFIX
      );

      const activeNorm = activeUnitCode.trim().toUpperCase();
      const activeWasPurged = clearedUnits.includes(activeNorm);
      const resetAuditEntry: AuditLogEntry = {
        id: 'audit-' + Math.random().toString(36).substring(2, 9) + '-' + Date.now(),
        unitCode: activeNorm,
        systemTimestamp: new Date().toISOString(),
        refNo: 'SYSTEM',
        userId: currentUser.username || 'SuperAdmin',
        fieldModified: 'CLEAN_SLATE_BOOKING_RESET',
        previousValue: 'Transactional Booking Ledger',
        newValue: `Cleared units [${clearedUnits.join(', ')}]; Unselected units, Masters, Users, Billing & Audits preserved; Business Date ${todayDateStr}`,
        actionType: 'RESTORE',
      };

      if (activeWasPurged) {
        setEnquiries([]);
        setPaymentReceipts([]);
        setTaxInvoices([]);
        setCashierTallies([]);
        setNightAuditRecords([]);
        setActiveBusinessDate(todayDateStr);
        setLastRolloverEvent(null);
        setAuditLogs((prev) => [resetAuditEntry, ...filterOutBookingAuditLogs(prev)]);
      } else {
        setAuditLogs((prev) => [resetAuditEntry, ...prev]);
      }

      try {
        window.localStorage.setItem(CLEAN_SLATE_BOOKING_RESET_KEY, 'done');
      } catch {
        // ignore storage errors
      }

      return {
        success: true,
        message:
          clearedUnits.length === 1
            ? `Cleared all transactional booking data for property ${clearedUnits[0]}. All other properties, Banquet Masters, Users, Billing/Invoices, and Audits remain intact.`
            : `Cleared all transactional booking data for ${clearedUnits.length} properties (${clearedUnits.join(', ')}). All other properties, Banquet Masters, Users, Billing/Invoices, and Audits remain intact.`,
        clearedUnits,
      };
    },
    [currentUser, activeUnitCode, verifySuperAdminPassword]
  );

  const exportUnitBackupJSON = useCallback(
    (targetCode?: string): string => {
      const unitToExportCode = (targetCode || activeUnitCode).toUpperCase();
      const unitMeta = units.find((u) => u.code.toUpperCase() === unitToExportCode) || activeUnit;
      return JSON.stringify(
        {
          backupFormat: 'VENUQ_CLOUD_UNIT_BACKUP_v3',
          unitCode: unitToExportCode,
          timestamp: new Date().toISOString(),
          exportedBy: currentUser?.username || 'System',
          unit: unitMeta,
          venues,
          enquiries,
          auditLogs,
          quotationSettings,
          proformaSettings,
          startupImage,
          paymentReceipts,
          taxInvoices,
          cashierTallies,
          menuPackages,
          inclusionsMaster,
          eventTypesMaster,
          corporateClients,
          leadSourcesMaster,
          accountHandlers,
          settlementModesMaster,
          cashierInvoiceSeriesMaster,
          sessionSlotsConfig,
          dropdownClassifications,
          billingTariffRules,
          beoPresets,
          muhurthamDates,
          erpMasters,
          menuCoursesMaster,
          mealSessionTemplates,
          venueBrochureMaster,
        },
        null,
        2
      );
    },
    [
      activeUnitCode,
      units,
      activeUnit,
      enquiries,
      venues,
      auditLogs,
      quotationSettings,
      proformaSettings,
      startupImage,
      paymentReceipts,
      taxInvoices,
      cashierTallies,
      currentUser,
      menuPackages,
      inclusionsMaster,
      eventTypesMaster,
      corporateClients,
      leadSourcesMaster,
      accountHandlers,
      settlementModesMaster,
      cashierInvoiceSeriesMaster,
      sessionSlotsConfig,
      dropdownClassifications,
      billingTariffRules,
      beoPresets,
      muhurthamDates,
      erpMasters,
      menuCoursesMaster,
      mealSessionTemplates,
      venueBrochureMaster,
    ]
  );

  const importUnitBackupJSON = useCallback(
    (jsonStr: string, targetCode?: string): { success: boolean; message: string } => {
      if (!canEditMasters) {
        return { success: false, message: 'Unauthorized: Only Unit Admin can restore unit backups.' };
      }
      try {
        const data = JSON.parse(jsonStr);
        if (!data || (!Array.isArray(data.enquiries) && !Array.isArray(data.venues))) {
          return { success: false, message: 'Invalid unit backup structure. Missing venues or enquiries array.' };
        }
        const importCode = (targetCode || (data.unit && data.unit.code) || data.unitCode || activeUnitCode).toUpperCase();
        const existingSnapshot = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(importCode)) || {};
        const mergedSnapshot: LocalUnitSnapshot = {
          ...existingSnapshot,
          ...(Array.isArray(data.venues)
            ? { venues: (data.venues as VenueHall[]).map((v) => ({ ...v, unitCode: importCode })) }
            : {}),
          ...(Array.isArray(data.enquiries)
            ? { enquiries: (data.enquiries as Enquiry[]).map((e) => ({ ...e, unitCode: importCode })) }
            : {}),
          ...(Array.isArray(data.paymentReceipts) ? { paymentReceipts: data.paymentReceipts as PaymentReceipt[] } : {}),
          ...(Array.isArray(data.taxInvoices) ? { taxInvoices: data.taxInvoices as TaxInvoice[] } : {}),
          ...(Array.isArray(data.cashierTallies) ? { cashierTallies: data.cashierTallies as CashierTallyEntry[] } : {}),
          ...(Array.isArray(data.nightAuditRecords) ? { nightAuditRecords: data.nightAuditRecords as NightAuditRecord[] } : {}),
          ...(Array.isArray(data.auditLogs) ? { auditLogs: data.auditLogs as AuditLogEntry[] } : {}),
          ...(Array.isArray(data.menuPackages) ? { menuPackages: data.menuPackages as MenuPackageMaster[] } : {}),
          ...(Array.isArray(data.menuCoursesMaster)
            ? { menuCoursesMaster: data.menuCoursesMaster as MenuCourseCategoryMaster[] }
            : {}),
          ...(Array.isArray(data.mealSessionTemplates)
            ? { mealSessionTemplates: data.mealSessionTemplates as MealSessionTemplateMaster[] }
            : {}),
          ...(data.venueBrochureMaster
            ? { venueBrochureMaster: data.venueBrochureMaster as VenueBrochureMasterConfig }
            : {}),
          ...(Array.isArray(data.inclusionsMaster) ? { inclusionsMaster: data.inclusionsMaster as InclusionMaster[] } : {}),
          ...(Array.isArray(data.eventTypesMaster) ? { eventTypesMaster: data.eventTypesMaster as EventTypeMaster[] } : {}),
          ...(Array.isArray(data.corporateClients) ? { corporateClients: data.corporateClients as CorporateClientMaster[] } : {}),
          ...(Array.isArray(data.leadSourcesMaster) ? { leadSourcesMaster: data.leadSourcesMaster as LeadSourceMaster[] } : {}),
          ...(Array.isArray(data.accountHandlers) ? { accountHandlers: data.accountHandlers as KeyAccountManagerMaster[] } : {}),
          ...(Array.isArray(data.settlementModesMaster) ? { settlementModesMaster: data.settlementModesMaster as SettlementModeMaster[] } : {}),
          ...(Array.isArray(data.cashierInvoiceSeriesMaster)
            ? { cashierInvoiceSeriesMaster: data.cashierInvoiceSeriesMaster as CashierInvoiceSeriesMaster[] }
            : {}),
          ...(Array.isArray(data.muhurthamDates) ? { muhurthamDates: data.muhurthamDates as MuhurthamMasterDay[] } : {}),
          ...(data.quotationSettings ? { quotationSettings: data.quotationSettings as QuotationSettingsConfig } : {}),
          ...(data.proformaSettings ? { proformaSettings: data.proformaSettings as ProformaInvoiceSettings } : {}),
          ...(data.startupImage ? { startupImage: String(data.startupImage) } : {}),
          ...(data.sessionSlotsConfig ? { sessionSlotsConfig: data.sessionSlotsConfig as SessionSlotsMasterConfig } : {}),
          ...(data.dropdownClassifications
            ? { dropdownClassifications: data.dropdownClassifications as DropdownClassificationsMasterConfig }
            : {}),
          ...(data.billingTariffRules ? { billingTariffRules: data.billingTariffRules as BillingTariffRulesMasterConfig } : {}),
          ...(data.beoPresets ? { beoPresets: data.beoPresets as BeoPresetsMasterConfig } : {}),
          ...(data.erpMasters ? { erpMasters: data.erpMasters as ErpMastersConfig } : {}),
        };
        writeLocalJson(getLocalUnitStorageKey(importCode), mergedSnapshot);

        if (importCode === activeUnitCode.toUpperCase()) {
          if (mergedSnapshot.venues) setVenues(mergedSnapshot.venues);
          if (mergedSnapshot.enquiries) setEnquiries(mergedSnapshot.enquiries);
          if (mergedSnapshot.paymentReceipts) setPaymentReceipts(mergedSnapshot.paymentReceipts);
          if (mergedSnapshot.taxInvoices) setTaxInvoices(mergedSnapshot.taxInvoices);
          if (mergedSnapshot.cashierTallies) setCashierTallies(mergedSnapshot.cashierTallies);
          if (mergedSnapshot.nightAuditRecords) setNightAuditRecords(mergedSnapshot.nightAuditRecords);
          if (mergedSnapshot.menuPackages) setMenuPackages(mergedSnapshot.menuPackages);
          if (mergedSnapshot.menuCoursesMaster) setMenuCoursesMaster(mergedSnapshot.menuCoursesMaster);
          if (mergedSnapshot.mealSessionTemplates) setMealSessionTemplates(mergedSnapshot.mealSessionTemplates);
          if (mergedSnapshot.venueBrochureMaster) setVenueBrochureMaster(mergedSnapshot.venueBrochureMaster);
          if (mergedSnapshot.inclusionsMaster) setInclusionsMaster(mergedSnapshot.inclusionsMaster);
          if (mergedSnapshot.eventTypesMaster) setEventTypesMaster(mergedSnapshot.eventTypesMaster);
          if (mergedSnapshot.corporateClients) setCorporateClients(mergedSnapshot.corporateClients);
          if (mergedSnapshot.leadSourcesMaster) setLeadSourcesMaster(mergedSnapshot.leadSourcesMaster);
          if (mergedSnapshot.accountHandlers) setAccountHandlers(mergedSnapshot.accountHandlers);
          if (mergedSnapshot.settlementModesMaster) setSettlementModesMaster(mergedSnapshot.settlementModesMaster);
          if (mergedSnapshot.cashierInvoiceSeriesMaster) setCashierInvoiceSeriesMaster(mergedSnapshot.cashierInvoiceSeriesMaster);
          if (mergedSnapshot.muhurthamDates) setMuhurthamDates(mergedSnapshot.muhurthamDates);
          if (mergedSnapshot.quotationSettings) setQuotationSettings(mergedSnapshot.quotationSettings);
          if (mergedSnapshot.proformaSettings) setProformaSettings(mergedSnapshot.proformaSettings);
          if (mergedSnapshot.startupImage) setStartupImage(mergedSnapshot.startupImage);
          if (mergedSnapshot.sessionSlotsConfig) setSessionSlotsConfig(mergedSnapshot.sessionSlotsConfig);
          if (mergedSnapshot.dropdownClassifications) setDropdownClassifications(mergedSnapshot.dropdownClassifications);
          if (mergedSnapshot.billingTariffRules) setBillingTariffRules(mergedSnapshot.billingTariffRules);
          if (mergedSnapshot.beoPresets) setBeoPresets(mergedSnapshot.beoPresets);
          if (mergedSnapshot.erpMasters) setErpMasters(mergedSnapshot.erpMasters);
        }
        logAudit('UNIT_BACKUP', 'DATA_RESTORED', importCode, `Restored ${data.enquiries?.length || 0} records + Masters`, 'RESTORE');
        return {
          success: true,
          message: `Restored backup for Unit ${importCode} (${data.enquiries?.length || 0} enquiries, ${data.venues?.length || 0} halls, plus all Masters).`,
        };
      } catch (e) {
        return { success: false, message: 'Failed to parse JSON backup: ' + (e as Error).message };
      }
    },
    [canEditMasters, activeUnitCode, logAudit]
  );

  const hasPermission = useCallback(
    (right: keyof UserAccessRights): boolean => {
      if (!currentUser) return false;
      if (currentUser.role === 'SuperAdmin') return true;
      if (currentUser.rights && typeof currentUser.rights[right] === 'boolean') {
        return currentUser.rights[right];
      }
      return getDefaultRights(currentUser.role, currentUser.department)[right];
    },
    [currentUser]
  );

  const logout = useCallback(async () => {
    if (currentUser) {
      logAudit('AUTH', 'SESSION_LOGOUT', currentUser.username, 'LOGGED_OUT', 'UPDATE');
    }
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_ACTIVE_SESSION_KEY);
    } catch {}
    setHydratedUnitCode(null);
    setCurrentUser(null);
    setAuthError(null);
    setShowLoginScreen(true);
  }, [currentUser, logAudit]);

  const addRoleTemplate = useCallback(
    (tplData: Omit<RolePresetTemplate, 'id'>): { success: boolean; message: string; template?: RolePresetTemplate } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Unauthorized: Only SuperAdmin can create Role Preset Templates.' };
      }
      const cleanCode = (tplData.code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const cleanName = (tplData.name || '').trim();
      if (!cleanCode || !cleanName) {
        return { success: false, message: 'Template Code and Name are required.' };
      }
      if (roleTemplates.some((t) => t.code.toUpperCase() === cleanCode)) {
        return { success: false, message: `Role template code "${cleanCode}" already exists.` };
      }

      const now = new Date().toISOString();
      const newTpl: RolePresetTemplate = {
        ...tplData,
        id: `tpl-${cleanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
        code: cleanCode,
        name: cleanName,
        description: tplData.description?.trim() || undefined,
        isManagerLevel: Boolean(tplData.isManagerLevel),
        defaultModules: Array.isArray(tplData.defaultModules) ? tplData.defaultModules : [],
        isSystemDefault: false,
        isActive: tplData.isActive !== false,
        createdBy: currentUser.username,
        updatedAt: now,
      };

      setRoleTemplates((prev) => [...prev, newTpl]);
      logAudit('ROLE_TEMPLATES', 'TEMPLATE_CREATED', 'NONE', `${cleanCode} - ${cleanName}`, 'CREATE');
      return { success: true, message: `Role Preset Template "${cleanName}" created.`, template: newTpl };
    },
    [currentUser, roleTemplates, logAudit]
  );

  const updateRoleTemplate = useCallback(
    (tpl: RolePresetTemplate): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Unauthorized: Only SuperAdmin can modify Role Preset Templates.' };
      }
      const cleanCode = (tpl.code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      const cleanName = (tpl.name || '').trim();
      if (!cleanCode || !cleanName) {
        return { success: false, message: 'Template Code and Name are required.' };
      }
      if (roleTemplates.some((t) => t.id !== tpl.id && t.code.toUpperCase() === cleanCode)) {
        return { success: false, message: `Another template already uses code "${cleanCode}".` };
      }
      const updated: RolePresetTemplate = {
        ...tpl,
        code: cleanCode,
        name: cleanName,
        description: tpl.description?.trim() || undefined,
        isManagerLevel: Boolean(tpl.isManagerLevel),
        defaultModules: Array.isArray(tpl.defaultModules) ? tpl.defaultModules : [],
        updatedAt: new Date().toISOString(),
      };
      setRoleTemplates((prev) => prev.map((t) => (t.id === tpl.id ? updated : t)));
      logAudit('ROLE_TEMPLATES', 'TEMPLATE_UPDATED', tpl.code, `${cleanCode} - ${cleanName}`, 'UPDATE');
      return { success: true, message: `Role Preset Template "${cleanName}" updated.` };
    },
    [currentUser, roleTemplates, logAudit]
  );

  const deleteRoleTemplate = useCallback(
    (id: string): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Unauthorized: Only SuperAdmin can delete Role Preset Templates.' };
      }
      const target = roleTemplates.find((t) => t.id === id);
      if (!target) return { success: false, message: 'Role Preset Template not found.' };
      if (target.isSystemDefault) {
        return { success: false, message: 'System default Unit Head/Department templates cannot be deleted; toggle Active/Inactive instead.' };
      }
      setRoleTemplates((prev) => prev.filter((t) => t.id !== id));
      logAudit('ROLE_TEMPLATES', 'TEMPLATE_DELETED', target.code, target.name, 'DELETE');
      return { success: true, message: `Role Preset Template "${target.name}" deleted.` };
    },
    [currentUser, roleTemplates, logAudit]
  );

  const resetRoleTemplates = useCallback((): { success: boolean; message: string } => {
    if (currentUser?.role !== 'SuperAdmin') {
      return { success: false, message: 'Unauthorized: Only SuperAdmin can reset Role Preset Templates.' };
    }
    const now = new Date().toISOString();
    const defaults = INITIAL_ROLE_TEMPLATES.map((t) => ({ ...t, updatedAt: now }));
    setRoleTemplates(defaults);
    logAudit('ROLE_TEMPLATES', 'TEMPLATES_RESET', 'CUSTOM', 'INITIAL_DEFAULTS', 'RESTORE');
    return { success: true, message: 'Role Preset Templates restored to corporate defaults.' };
  }, [currentUser, logAudit]);

  const addUser = useCallback(
    async (userData: Omit<UserAccount, 'id'>): Promise<{ success: boolean; message?: string }> => {
      if (!currentUser || (currentUser.role !== 'SuperAdmin' && currentUser.role !== 'Admin')) {
        return { success: false, message: 'Unauthorized: Only SuperAdmin or Unit Admins can create staff accounts.' };
      }

      const cleanUsername = (userData.username || '').trim();
      if (cleanUsername.length < 2 || !/^[a-zA-Z0-9._-]+$/.test(cleanUsername)) {
        return {
          success: false,
          message: 'Username must be at least 2 characters (letters, numbers, ., _, - only).',
        };
      }

      if (
        users.some((u) => u.username.trim().toLowerCase() === cleanUsername.toLowerCase()) ||
        localUsersRef.current.some((u) => u.username.trim().toLowerCase() === cleanUsername.toLowerCase())
      ) {
        return {
          success: false,
          message: `Username "@${cleanUsername}" is already assigned to another user.`,
        };
      }

      const rawPassword = userData.password || '';
      if (!userData.passwordHash && rawPassword.length < 4) {
        return {
          success: false,
          message: 'Password must be at least 4 characters.',
        };
      }

      const email = (userData.email || '').trim().toLowerCase();
      if (email && !email.includes('@')) {
        return { success: false, message: 'Enter a valid email address or leave email blank.' };
      }
      if (
        email &&
        (users.some((u) => u.email?.toLowerCase() === email) ||
          localUsersRef.current.some((u) => u.email?.toLowerCase() === email))
      ) {
        return { success: false, message: `An account with email "${email}" already exists.` };
      }

      const isSuper = currentUser.role === 'SuperAdmin';
      const selectedTemplate = userData.roleTemplateId
        ? roleTemplates.find((t) => t.id === userData.roleTemplateId && t.isActive)
        : undefined;

      const department: DepartmentKey =
        userData.department || selectedTemplate?.department || 'BANQUET_SALES';

      if (department === 'STORES') {
        return {
          success: false,
          message: 'Stores & Inventory department is currently deactivated.',
        };
      }

      if (!isSuper && (department === 'CONSULTANT' || department === 'MANAGEMENT' || department === 'IT_OPS')) {
        return {
          success: false,
          message: 'Executive / IT Governance departments (Tier 1–2) can only be provisioned by SuperAdmin.',
        };
      }

      const baselineRole = getBaselineRoleForDepartment(department);
      const requestedRole = (userData.role || selectedTemplate?.baseRole || baselineRole) as UserRole;

      if (!canActorAssignRole(currentUser.role, requestedRole)) {
        return {
          success: false,
          message:
            'Tier 2 Admins may manually elevate staff up to Tier 3 (Editor) only. Admin and SuperAdmin roles require SuperAdmin.',
        };
      }

      let assignedUnit = (userData.assignedUnitCode || activeUnitCode).toUpperCase();
      if (!isSuper) {
        assignedUnit = (currentUser.assignedUnitCode || activeUnitCode).trim().toUpperCase();
      }
      if (requestedRole !== 'SuperAdmin' && assignedUnit === 'ALL') {
        return {
          success: false,
          message: 'Only SuperAdmin accounts may be assigned to the corporate ALL view. Select a specific Property Unit Code.',
        };
      }

      const candidateRights =
        userData.rights || selectedTemplate?.rights || getDefaultRights(requestedRole, department);

      const serverCheck = await validateStaffMutationOnServer(currentUser, {
        department,
        role: requestedRole,
        rights: candidateRights,
        assignedUnitCode: assignedUnit,
      });
      if (!serverCheck.ok) {
        return {
          success: false,
          message: serverCheck.error || 'Server RBAC policy rejected staff creation.',
        };
      }

      const role: UserRole = serverCheck.data?.role || requestedRole;
      const isTierOverridden =
        serverCheck.data?.isTierOverridden ?? role !== baselineRole;
      const rights: UserAccessRights = serverCheck.data?.rights || {
        canApproveRates: isSuper ? Boolean(candidateRights.canApproveRates) : false,
        canOverrideNightAudit: isSuper && role === 'SuperAdmin' ? Boolean(candidateRights.canOverrideNightAudit) : false,
        canViewFinancials: role === 'Collaborator' ? false : Boolean(candidateRights.canViewFinancials),
        canPublishFP:
          role === 'SuperAdmin' || role === 'Admin' || role === 'Editor'
            ? Boolean(candidateRights.canPublishFP)
            : false,
        canVoidTaxInvoice:
          isSuper || currentUser?.role === 'Admin'
            ? Boolean(candidateRights.canVoidTaxInvoice)
            : false,
        canReinstateBooking:
          isSuper || currentUser?.role === 'Admin'
            ? Boolean(candidateRights.canReinstateBooking)
            : false,
      };

      const passwordHash = userData.passwordHash || (await hashPassword(rawPassword));
      const now = new Date().toISOString();
      const newId = `usr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      const targetUnitMeta = unitsRef.current.find((u) => u.code.toUpperCase() === assignedUnit);
      const normalizedAssignedModules = Array.isArray(userData.assignedModules)
        ? pruneAssignedModulesForProperty(
            userData.assignedModules,
            getPropertyEnabledModules(targetUnitMeta)
          )
        : undefined;

      const newUserRecord: UserAccount = sanitizeUserForStorage({
        id: newId,
        uid: newId,
        username: cleanUsername,
        passwordHash,
        name: userData.name.trim(),
        designation:
          userData.designation?.trim() ||
          selectedTemplate?.name ||
          DEPARTMENT_PRESETS[department]?.label ||
          undefined,
        role,
        department,
        isTierOverridden,
        isManagerLevel:
          typeof userData.isManagerLevel === 'boolean' ? userData.isManagerLevel : undefined,
        assignedModules: normalizedAssignedModules,
        assignedUnitCode: assignedUnit,
        authorizedUnits: role === 'SuperAdmin' ? undefined : [assignedUnit],
        editableUnits: role === 'SuperAdmin' ? undefined : [assignedUnit],
        roleTemplateId: selectedTemplate?.id || userData.roleTemplateId,
        roleTemplateName: selectedTemplate?.name || userData.roleTemplateName,
        email: email || undefined,
        phone: userData.phone?.trim() || undefined,
        employeeCode: userData.employeeCode?.trim().toUpperCase() || undefined,
        shift: userData.shift || 'General',
        isActive: userData.isActive !== false,
        rights,
        mustChangePassword: Boolean(userData.mustChangePassword),
        createdAt: now,
        updatedAt: now,
      });

      localUsersRef.current = [...localUsersRef.current, newUserRecord];
      setLocalUsers((prev) => [...prev, newUserRecord]);

      logAudit(
        'USER_MANAGEMENT',
        'STAFF_USER_PROVISIONED',
        'NONE',
        `@${cleanUsername} [${department} -> ${role}${isTierOverridden ? ' (Manual Override)' : ''}]`,
        'CREATE'
      );
      return {
        success: true,
        message: `Credentials created for ${newUserRecord.name} (@${cleanUsername}) as ${role} (${DEPARTMENT_PRESETS[department].label}) in unit ${assignedUnit}.`,
      };
    },
    [activeUnitCode, currentUser, users, roleTemplates, logAudit]
  );

  const updateStaffRoleAndDept = useCallback(
    async (
      userId: string,
      updates: {
        department: DepartmentKey;
        role?: UserRole;
        designation?: string;
        isManagerLevel?: boolean;
        assignedModules?: PropertyModuleKey[];
        rights?: UserAccessRights;
        roleTemplateId?: string;
        roleTemplateName?: string;
      }
    ): Promise<{ success: boolean; message: string }> => {
      if (!currentUser || (currentUser.role !== 'SuperAdmin' && currentUser.role !== 'Admin')) {
        return {
          success: false,
          message: 'Unauthorized: Only SuperAdmin or Unit Admins can modify staff departments and role tiers.',
        };
      }

      const target =
        localUsersRef.current.find((u) => u.id === userId) || users.find((u) => u.id === userId);
      if (!target) {
        return { success: false, message: 'Target staff profile was not found.' };
      }

      const isSuper = currentUser.role === 'SuperAdmin';
      if (!canActorManageStaffTarget(currentUser.role, target.role)) {
        return {
          success: false,
          message: 'Tier 2 Admins cannot modify SuperAdmin or fellow Admin accounts.',
        };
      }

      const department = updates.department;
      if (department === 'STORES') {
        return {
          success: false,
          message: 'Stores & Inventory department is currently deactivated.',
        };
      }
      if (!isSuper && (department === 'CONSULTANT' || department === 'MANAGEMENT' || department === 'IT_OPS')) {
        return {
          success: false,
          message: 'Executive / IT Governance departments (Tier 1–2) can only be assigned by SuperAdmin.',
        };
      }

      const baselineRole = getBaselineRoleForDepartment(department);
      const requestedRole = (updates.role || baselineRole) as UserRole;
      if (!canActorAssignRole(currentUser.role, requestedRole)) {
        return {
          success: false,
          message:
            'Tier 2 Admins may manually elevate staff up to Tier 3 (Editor) only. Admin and SuperAdmin roles require SuperAdmin.',
        };
      }

      const unitCode = (target.assignedUnitCode || activeUnitCode).toUpperCase();
      if (!isSuper && unitCode !== (currentUser.assignedUnitCode || '').trim().toUpperCase()) {
        return {
          success: false,
          message: `Strict Tenant Isolation: You may only manage staff within unit ${currentUser.assignedUnitCode}.`,
        };
      }
      const candidateRights = updates.rights || getDefaultRights(requestedRole, department);

      const serverCheck = await validateStaffMutationOnServer(currentUser, {
        department,
        role: requestedRole,
        existingTargetRole: target.role,
        rights: candidateRights,
        assignedUnitCode: unitCode,
      });
      if (!serverCheck.ok) {
        return {
          success: false,
          message: serverCheck.error || 'Server RBAC policy rejected role update.',
        };
      }

      const finalRole: UserRole = serverCheck.data?.role || requestedRole;
      const isTierOverridden =
        serverCheck.data?.isTierOverridden ?? finalRole !== baselineRole;
      const finalRights: UserAccessRights = serverCheck.data?.rights || candidateRights;
      const now = new Date().toISOString();

      const targetUnitMeta = unitsRef.current.find((u) => u.code.toUpperCase() === unitCode);
      const nextAssignedModules =
        updates.assignedModules !== undefined
          ? pruneAssignedModulesForProperty(
              updates.assignedModules,
              getPropertyEnabledModules(targetUnitMeta)
            )
          : target.assignedModules;

      const updatedUser = sanitizeUserForStorage({
        ...target,
        department,
        role: finalRole,
        isTierOverridden,
        isManagerLevel:
          updates.isManagerLevel !== undefined ? updates.isManagerLevel : target.isManagerLevel,
        assignedModules: nextAssignedModules,
        designation:
          updates.designation !== undefined
            ? updates.designation.trim() || DEPARTMENT_PRESETS[department].label
            : target.designation,
        rights: finalRights,
        roleTemplateId: updates.roleTemplateId,
        roleTemplateName: updates.roleTemplateName,
        updatedAt: now,
      });

      setLocalUsers((prev) => {
        const exists = prev.some((u) => u.id === userId);
        return exists ? prev.map((u) => (u.id === userId ? updatedUser : u)) : [...prev, updatedUser];
      });

      if (currentUser.id === userId) {
        setCurrentUser(updatedUser);
      }

      logAudit(
        'USER_MANAGEMENT',
        'STAFF_ROLE_TIER_UPDATED',
        `${target.username} [${target.department}/${target.role}]`,
        `${department}/${finalRole}${isTierOverridden ? ' (Manual Override)' : ' (Auto Preset)'}`,
        'UPDATE'
      );

      return {
        success: true,
        message: `Updated ${target.name} (@${target.username}) to ${finalRole} (${DEPARTMENT_PRESETS[department].label})${
          isTierOverridden ? ' with manual tier override' : ''
        }.`,
      };
    },
    [activeUnitCode, currentUser, users, logAudit]
  );

  const updateUser = useCallback(
    (updated: UserAccount) => {
      const role = (updated.role || (updated.department ? DEPARTMENT_PRESETS[updated.department].role : 'Editor')) as UserRole;
      const rights = updated.rights || getDefaultRights(role, updated.department);
      const unitCode = (updated.assignedUnitCode || activeUnitCode).toUpperCase();
      const now = new Date().toISOString();
      const sanitized = sanitizeUserForStorage({ ...updated, role, rights, assignedUnitCode: unitCode, updatedAt: now });

      setLocalUsers((prev) => {
        const exists = prev.some((u) => u.id === updated.id);
        return exists ? prev.map((u) => (u.id === updated.id ? { ...u, ...sanitized } : u)) : [...prev, sanitized];
      });

      if (currentUser?.id === updated.id) {
        setCurrentUser(ensureUserRights({ ...currentUser, ...sanitized }));
      }
      logAudit('USER_MANAGEMENT', 'USER_UPDATED', updated.username, role, 'UPDATE');
    },
    [activeUnitCode, currentUser, logAudit]
  );

  const updateUserUnitAccess = useCallback(
    (
      userId: string,
      access: { assignedUnitCode?: string; authorizedUnits?: string[]; editableUnits?: string[] }
    ): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return {
          success: false,
          message: 'Unauthorized: Only SuperAdmin can reassign property unit codes.',
        };
      }
      const target =
        localUsersRef.current.find((u) => u.id === userId) || users.find((u) => u.id === userId);
      if (!target) {
        return { success: false, message: 'Target user record not found.' };
      }

      const nextPrimary = (access.assignedUnitCode || target.assignedUnitCode || activeUnitCode).trim().toUpperCase();
      if (target.role !== 'SuperAdmin' && (!nextPrimary || nextPrimary === 'ALL')) {
        return {
          success: false,
          message: 'Strict Tenant Isolation: Non-SuperAdmin staff must be assigned to a single specific Property Unit Code.',
        };
      }

      const now = new Date().toISOString();
      const updatedUser = sanitizeUserForStorage({
        ...target,
        assignedUnitCode: nextPrimary,
        authorizedUnits: target.role === 'SuperAdmin' ? undefined : [nextPrimary],
        editableUnits: target.role === 'SuperAdmin' ? undefined : [nextPrimary],
        updatedAt: now,
      });

      setLocalUsers((prev) => {
        const exists = prev.some((u) => u.id === userId);
        return exists ? prev.map((u) => (u.id === userId ? updatedUser : u)) : [...prev, updatedUser];
      });

      if (currentUser?.id === userId) {
        setCurrentUser(updatedUser);
      }

      logAudit(
        'USER_MANAGEMENT',
        'UNIT_ASSIGNMENT_UPDATED',
        target.username,
        `Assigned Unit: ${nextPrimary}`,
        'UPDATE'
      );
      return {
        success: true,
        message: `Assigned property unit updated for ${target.name} (@${target.username}) to ${nextPrimary}.`,
      };
    },
    [currentUser, users, activeUnitCode, logAudit]
  );

  const updateUserCredentials = useCallback(
    async (
      userId: string,
      updates: {
        username?: string;
        password?: string;
        mustChangePassword?: boolean;
        name?: string;
        phone?: string;
        email?: string;
        employeeCode?: string;
        shift?: StaffShiftType;
      }
    ): Promise<{ success: boolean; message: string }> => {
      const target =
        localUsersRef.current.find((u) => u.id === userId) || users.find((u) => u.id === userId);
      if (!target) {
        return { success: false, message: 'Target staff user record was not found.' };
      }

      const isSuper = currentUser?.role === 'SuperAdmin';
      const isSelf = currentUser?.id === userId;
      const isUnitAdminManagingOwnStaff =
        currentUser?.role === 'Admin' &&
        canActorManageStaffTarget(currentUser.role, target.role) &&
        (target.assignedUnitCode || '').toUpperCase() ===
          (currentUser.assignedUnitCode || '').trim().toUpperCase();

      if (!isSuper && !isSelf && !isUnitAdminManagingOwnStaff) {
        return {
          success: false,
          message: 'Unauthorized: You cannot modify credentials or profile details for this user ID.',
        };
      }

      let nextUsername = target.username;
      if (typeof updates.username === 'string' && updates.username.trim() !== target.username) {
        if (!isSuper) {
          return { success: false, message: 'Only SuperAdmin can rename login usernames.' };
        }
        const candidateUsername = updates.username.trim();
        if (candidateUsername.length < 2 || !/^[a-zA-Z0-9._-]+$/.test(candidateUsername)) {
          return {
            success: false,
            message: 'Username must be at least 2 characters (letters, numbers, ., _, - only).',
          };
        }
        const conflict =
          localUsersRef.current.some(
            (u) => u.id !== userId && u.username.trim().toLowerCase() === candidateUsername.toLowerCase()
          ) ||
          users.some(
            (u) => u.id !== userId && u.username.trim().toLowerCase() === candidateUsername.toLowerCase()
          );
        if (conflict) {
          return { success: false, message: `Username "@${candidateUsername}" is already taken.` };
        }
        nextUsername = candidateUsername;
      }

      let nextPasswordHash = target.passwordHash;
      const passwordProvided = typeof updates.password === 'string' && updates.password.length > 0;
      if (passwordProvided) {
        if ((updates.password || '').length < 4) {
          return { success: false, message: 'Password must be at least 4 characters.' };
        }
        nextPasswordHash = await hashPassword(updates.password!);
      }

      const nextName =
        typeof updates.name === 'string' && updates.name.trim().length > 0
          ? updates.name.trim()
          : target.name;
      const nextEmail =
        updates.email !== undefined ? updates.email.trim().toLowerCase() || undefined : target.email;
      const nextPhone =
        updates.phone !== undefined ? updates.phone.trim() || undefined : target.phone;
      const nextEmpCode =
        updates.employeeCode !== undefined
          ? updates.employeeCode.trim().toUpperCase() || undefined
          : target.employeeCode;
      const nextShift = updates.shift !== undefined ? updates.shift : target.shift;
      const nextMustChange =
        typeof updates.mustChangePassword === 'boolean'
          ? updates.mustChangePassword
          : passwordProvided
          ? false
          : target.mustChangePassword;

      const hasMetadataChange =
        nextName !== target.name ||
        nextEmail !== target.email ||
        nextPhone !== target.phone ||
        nextEmpCode !== target.employeeCode ||
        nextShift !== target.shift ||
        nextMustChange !== target.mustChangePassword;

      if (nextUsername === target.username && !passwordProvided && !hasMetadataChange) {
        return { success: false, message: 'No changes detected to save.' };
      }

      const now = new Date().toISOString();
      const updatedUser = sanitizeUserForStorage({
        ...target,
        name: nextName,
        username: nextUsername,
        passwordHash: nextPasswordHash,
        email: nextEmail,
        phone: nextPhone,
        employeeCode: nextEmpCode,
        shift: nextShift,
        mustChangePassword: nextMustChange,
        updatedAt: now,
      });

      setLocalUsers((prev) => {
        const exists = prev.some((u) => u.id === userId);
        return exists ? prev.map((u) => (u.id === userId ? updatedUser : u)) : [...prev, updatedUser];
      });

      if (currentUser?.id === userId) {
        setCurrentUser(updatedUser);
      }

      logAudit(
        'USER_MANAGEMENT',
        'USER_PROFILE_AND_CREDENTIALS_UPDATED',
        target.username,
        `${nextUsername}${passwordProvided ? ' (Password Updated)' : ''}`,
        'UPDATE'
      );

      return {
        success: true,
        message: `Profile & login details updated for ${nextName} (@${nextUsername}).`,
      };
    },
    [currentUser, users, logAudit]
  );

  const toggleUserActiveStatus = useCallback(
    (userId: string, isActive: boolean, reason?: string): { success: boolean; message: string } => {
      if (!currentUser || (currentUser.role !== 'SuperAdmin' && currentUser.role !== 'Admin')) {
        return { success: false, message: 'Unauthorized: Only SuperAdmin or Unit Admins can suspend or reactivate user IDs.' };
      }
      if (currentUser.id === userId) {
        return { success: false, message: 'You cannot suspend your own currently signed-in account.' };
      }
      const target =
        localUsersRef.current.find((u) => u.id === userId) || users.find((u) => u.id === userId);
      if (!target) {
        return { success: false, message: 'Target user ID was not found.' };
      }
      if (!canActorManageStaffTarget(currentUser.role, target.role)) {
        return { success: false, message: 'You do not have permission to change status for this user tier.' };
      }
      if (
        currentUser.role !== 'SuperAdmin' &&
        (target.assignedUnitCode || '').toUpperCase() !==
          (currentUser.assignedUnitCode || '').trim().toUpperCase()
      ) {
        return { success: false, message: `Strict Tenant Isolation: You can only manage staff in unit ${currentUser.assignedUnitCode}.` };
      }

      const now = new Date().toISOString();
      const updatedUser = sanitizeUserForStorage({
        ...target,
        isActive,
        suspendedAt: isActive ? undefined : now,
        suspendedReason: isActive ? undefined : reason?.trim() || undefined,
        updatedAt: now,
      });

      setLocalUsers((prev) =>
        prev.map((u) => (u.id === userId ? updatedUser : u))
      );

      logAudit(
        'USER_MANAGEMENT',
        isActive ? 'USER_ID_REACTIVATED' : 'USER_ID_SUSPENDED',
        target.username,
        isActive ? 'ACTIVE' : `SUSPENDED${reason?.trim() ? ` (${reason.trim()})` : ''}`,
        'UPDATE'
      );

      return {
        success: true,
        message: isActive
          ? `Reactivated login access for ${target.name} (@${target.username}).`
          : `Suspended login access for ${target.name} (@${target.username}). Historical audit records remain preserved.`,
      };
    },
    [currentUser, users, logAudit]
  );

  const removeUserInvite = useCallback(
    async (userId: string): Promise<{ success: boolean; message: string }> => {
      try {
        const target =
          localUsersRef.current.find((u) => u.id === userId) || users.find((u) => u.id === userId);
        if (
          target?.role === 'SuperAdmin' ||
          target?.username.trim().toLowerCase() === 'john' ||
          target?.username.toUpperCase() === 'SUPER'
        ) {
          return { success: false, message: 'The SuperAdmin account cannot be removed.' };
        }

        setLocalUsers((prev) => prev.filter((u) => u.id !== userId));
        logAudit('USER_MANAGEMENT', 'STAFF_ACCESS_REMOVED', target?.username || userId, 'REVOKED', 'DELETE');
        return { success: true, message: 'Staff user / invite removed.' };
      } catch (err) {
        return { success: false, message: err instanceof Error ? err.message : 'Failed to remove entry.' };
      }
    },
    [users, logAudit]
  );

  const updateUserProfile = useCallback(
    (profileData: Partial<UserAccount>) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const updatedUser = sanitizeUserForStorage({ ...currentUser, ...profileData, updatedAt: now });
      setCurrentUser(updatedUser);

      setLocalUsers((prev) => {
        const exists = prev.some((u) => u.id === currentUser.id);
        return exists
          ? prev.map((u) => (u.id === currentUser.id ? { ...u, ...updatedUser } : u))
          : [...prev, updatedUser];
      });

      logAudit('USER_MANAGEMENT', 'PROFILE_UPDATED', currentUser.name, updatedUser.name, 'UPDATE');
    },
    [currentUser, logAudit]
  );

  const sendChatMessage = useCallback(
    (data: { channel: string; text: string }) => {
      if (!currentUser || !data.text.trim()) return;
      const unitCode = activeUnitCode.toUpperCase();
      const senderUid = currentUser.uid || currentUser.id;
      const newMsg: ChatMessage = {
        id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        unitCode,
        channel: data.channel || '#all-banquet-ops',
        senderId: senderUid,
        senderName: currentUser.name,
        senderRole: currentUser.role,
        senderDept: currentUser.department,
        senderAvatar: currentUser.avatarUrl && currentUser.avatarUrl.length <= 50000 ? currentUser.avatarUrl : undefined,
        text: data.text.trim().slice(0, 2000),
        timestamp: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, newMsg]);
      logAudit('CHAT', 'MESSAGE_SENT', data.channel, `${currentUser.name}: ${data.text.slice(0, 30)}...`, 'CREATE');
    },
    [currentUser, activeUnitCode, logAudit]
  );

  const markChatRead = useCallback(() => {
    setUnreadChatCount(0);
  }, []);

  const addEnquiry = useCallback(
    (enquiryData: Omit<Enquiry, 'id' | 'refNo' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>) => {
      if (!canEditActiveUnit) {
        return {
          success: false,
          refNo: '',
          createdEnquiry: undefined,
          conflicts: [`View-Only Property Access: You do not have Edit permission for unit ${activeUnitCode}.`],
        };
      }
      if (!canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)) {
        return {
          success: false,
          refNo: '',
          createdEnquiry: undefined,
          conflicts: ['Unauthorized: Creating lead pipelines and bookings requires Tier 1–3 (SuperAdmin, Admin, or Banquet Sales Editor).'],
        };
      }
      void validatePipelineMutationOnServer(currentUser, activeUnitCode, 'CREATE');
      const todayStr = new Date().toISOString().split('T')[0];
      if (enquiryData.eventDate && enquiryData.eventDate < todayStr) {
        return {
          success: false,
          refNo: '',
          createdEnquiry: undefined,
          conflicts: ['Event date cannot be in the past. Functions must be scheduled for today or future dates.'],
        };
      }
      if (enquiryData.eventDate && nightAuditRecords.some((r) => r.date === enquiryData.eventDate)) {
        return {
          success: false,
          refNo: '',
          createdEnquiry: undefined,
          conflicts: [`Date ${enquiryData.eventDate} is sealed by Night Audit and locked for all roles.`],
        };
      }

      const unitCode = activeUnitCode.toUpperCase();
      const refNo = generateRefNo(enquiries);
      const now = new Date().toISOString();
      const createdBy = currentUser?.username || 'System';
      const baseDate = enquiryData.enquiryDate || todayStr;
      const intervalDays = billingTariffRules?.followUpIntervalDays ?? 2;
      const followUp1 = enquiryData.followUp1Date || addDaysToDate(baseDate, intervalDays);
      const assignedStatus: PipelineStage = enquiryData.status || 'Portfolio Created';

      let finalStatus: Enquiry['finalStatus'] = 'Tentative';
      if (assignedStatus === 'Confirmed' || assignedStatus === 'Balance Paid') {
        finalStatus = 'Confirmed';
      } else if (assignedStatus === 'Advance Paid (EXCLUSIVE LOCK)') {
        finalStatus = 'Exclusive Lock';
      } else if (assignedStatus === 'Function Completed') {
        finalStatus = 'Completed';
      } else if (assignedStatus === 'Function Completed and Gift Sent') {
        finalStatus = 'Archived';
      } else if (assignedStatus === 'Postponed') {
        finalStatus = 'Postponed';
      } else if (assignedStatus === 'Cancelled') {
        finalStatus = 'Cancelled';
      }

      const isConfirmedOrCompleted =
        finalStatus === 'Confirmed' ||
        finalStatus === 'Exclusive Lock' ||
        finalStatus === 'Completed' ||
        finalStatus === 'Archived';

      const guardedExpPax = Math.max(enquiryData.expPax || 0, enquiryData.gPax || 0);
      const effectiveKam =
        enquiryData.keyAccountManager || enquiryData.accountHandler || enquiryData.firstContactPerson || '';

      const newEnquiry: Enquiry = {
        ...enquiryData,
        unitCode,
        keyAccountManager: effectiveKam,
        accountHandler: effectiveKam,
        status: assignedStatus,
        expPax: guardedExpPax,
        boardToRead: enquiryData.boardToRead || enquiryData.functionBanner || '',
        id: 'enq-' + Math.random().toString(36).substring(2, 9) + '-' + Date.now(),
        refNo,
        followUp1Date: isConfirmedOrCompleted ? '' : followUp1,
        followUp2Date: isConfirmedOrCompleted ? '' : enquiryData.followUp2Date,
        followUp3Date: isConfirmedOrCompleted ? '' : enquiryData.followUp3Date,
        noFollowUpRequired: isConfirmedOrCompleted ? true : enquiryData.noFollowUpRequired,
        finalStatus,
        createdAt: now,
        updatedAt: now,
        createdBy,
        updatedBy: createdBy,
      };

      const conflictCheck = checkConflicts(
        newEnquiry.hallId,
        newEnquiry.eventDate,
        newEnquiry.session,
        undefined,
        {
          hallBookings: newEnquiry.hallBookings,
          secondaryHalls: newEnquiry.secondaryHalls,
          additionalSessions: newEnquiry.additionalSessions,
          status: newEnquiry.status,
          finalStatus: newEnquiry.finalStatus,
          isFpPublished: newEnquiry.isFpPublished,
          fpReleased: newEnquiry.fpReleased,
        }
      );

      if (conflictCheck.hasHardConflict) {
        return {
          success: false,
          refNo: '',
          createdEnquiry: undefined,
          conflicts: conflictCheck.hardConflicts.map((c) => c.message),
        };
      }

      // If overlapping an existing Tentative Hold while creating a Tentative enquiry, mark cleanly as Waitlisted Tentative
      if (conflictCheck.shouldWaitlistTentative && conflictCheck.tentativeAdvisories[0]) {
        const adv = conflictCheck.tentativeAdvisories[0];
        newEnquiry.isWaitlisted = true;
        newEnquiry.waitlistedReason = `Waitlisted behind Tentative Hold Ref #${adv.blockingRefNo} (${adv.blockingGuestName}) on ${adv.conflictingHallName} [${adv.occupiedWindowLabel}]`;
      }

      const updatedEnquiries = [...enquiries, newEnquiry];
      setEnquiries(updatedEnquiries);
      logAudit(
        refNo,
        'ENQUIRY_RECORD',
        'EMPTY',
        `Created for ${newEnquiry.guestName} (${newEnquiry.hallName})`,
        'CREATE'
      );

      return {
        success: true,
        refNo,
        createdEnquiry: newEnquiry,
        conflicts: conflictCheck.tentativeAdvisories.map((c) => c.message),
      };
    },
    [canEditActiveUnit, enquiries, nightAuditRecords, activeUnitCode, currentUser, billingTariffRules, checkConflicts, logAudit]
  );

  const updateEnquiry = useCallback(
    (updated: Enquiry) => {
      if (!canEditActiveUnit) {
        return {
          success: false,
          message: `View-Only Property Access: You do not have Edit permission for unit ${activeUnitCode}.`,
        };
      }
      const old = enquiries.find((e) => e.id === updated.id);
      if (!old) return { success: false };

      if (!canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)) {
        if (currentUser?.role === 'Commenter') {
          const now = new Date().toISOString();
          const unitCode = activeUnitCode.toUpperCase();
          const updatedBy = currentUser.username || currentUser.name || 'Commenter';
          const remarkPatch = {
            remarks: updated.remarks ?? old.remarks,
            remarks1: updated.remarks1 ?? old.remarks1,
            remarks2: updated.remarks2 ?? old.remarks2,
            remarks3: updated.remarks3 ?? old.remarks3,
            followUps: updated.followUps ?? old.followUps,
            followUp1Date: updated.followUp1Date ?? old.followUp1Date,
            followUp2Date: updated.followUp2Date ?? old.followUp2Date,
            followUp3Date: updated.followUp3Date ?? old.followUp3Date,
            updatedAt: now,
            updatedBy,
          };
          setEnquiries((prev) =>
            prev.map((e) => (e.id === old.id ? { ...e, ...remarkPatch } : e))
          );
          logAudit(old.refNo, 'OPERATIONAL_REMARKS', 'PREVIOUS', 'Updated by Tier 4 Commenter', 'UPDATE');
          return { success: true };
        }
        return {
          success: false,
          message: 'Unauthorized: Full booking and pipeline edits require Unit Admin or Banquet Sales access. Please contact your Unit Admin.',
        };
      }
      void validatePipelineMutationOnServer(currentUser, activeUnitCode, 'UPDATE', updated.id);

      if (nightAuditRecords.some((r) => r.date === old.eventDate)) {
        return {
          success: false,
          message: `Date ${old.eventDate} has been audited and permanently sealed by Night Audit. Modifications are locked for all roles.`,
        };
      }

      const todayStr = new Date().toISOString().split('T')[0];
      if (old.eventDate >= todayStr && updated.eventDate < todayStr) {
        return {
          success: false,
          message: 'Event Date cannot be rescheduled to a past date.',
        };
      }

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date().toISOString();
      const updatedBy = currentUser?.username || 'System';

      let nextFinalStatus = updated.finalStatus;
      if (updated.status === 'Confirmed' || updated.status === 'Balance Paid') {
        nextFinalStatus = 'Confirmed';
      } else if (updated.status === 'Advance Paid (EXCLUSIVE LOCK)') {
        nextFinalStatus = 'Exclusive Lock';
      } else if (updated.status === 'Function Completed') {
        nextFinalStatus = 'Completed';
      } else if (updated.status === 'Function Completed and Gift Sent') {
        nextFinalStatus = 'Archived';
      } else if (updated.status === 'Postponed') {
        nextFinalStatus = 'Postponed';
      } else if (updated.status === 'Cancelled') {
        nextFinalStatus = 'Cancelled';
      }

      const isConfirmedOrCompleted =
        nextFinalStatus === 'Confirmed' ||
        nextFinalStatus === 'Exclusive Lock' ||
        nextFinalStatus === 'Completed' ||
        nextFinalStatus === 'Archived' ||
        updated.status === 'Confirmed' ||
        updated.status === 'Advance Paid (EXCLUSIVE LOCK)' ||
        updated.status === 'Balance Paid' ||
        updated.status === 'Function Completed' ||
        updated.status === 'Function Completed and Gift Sent';

      const effectiveKam = updated.keyAccountManager || updated.accountHandler || updated.firstContactPerson || '';
      const isAlreadyPublished = Boolean(old.isFpPublished || old.fpReleased);
      const timingChanged = old.session !== updated.session || old.eventDate !== updated.eventDate;
      const menuChanged =
        old.menu !== updated.menu ||
        JSON.stringify(old.inclusions || []) !== JSON.stringify(updated.inclusions || []) ||
        JSON.stringify(old.beoDetails?.menuItemsSelected || []) !== JSON.stringify(updated.beoDetails?.menuItemsSelected || []);
      const hallChanged =
        old.hallId !== updated.hallId ||
        (old.secondaryHalls?.length || 0) !== (updated.secondaryHalls?.length || 0) ||
        old.seatingArrangement !== updated.seatingArrangement;
      const paxChanged = old.gPax !== updated.gPax || old.expPax !== updated.expPax;

      // Detect any Function Prospectus specification edits (excluding pure department acknowledgement metadata)
      const stripAcksFromBeo = (beo?: BEODetails) => {
        if (!beo) return {};
        const { departmentAcknowledgements: _ignored, ...rest } = beo;
        return rest;
      };
      const fpSpecsChanged =
        JSON.stringify(stripAcksFromBeo(old.fpDetails || old.beoDetails)) !==
        JSON.stringify(stripAcksFromBeo(updated.fpDetails || updated.beoDetails));
      const remarksChanged =
        (old.remarks || '') !== (updated.remarks || '') ||
        (old.remarks1 || '') !== (updated.remarks1 || '');

      const isAdminEditOnPublished =
        isAlreadyPublished &&
        isAdminOverrideActor(currentUser) &&
        (timingChanged || menuChanged || hallChanged || paxChanged || fpSpecsChanged || remarksChanged);
      const isOperationalRevision =
        isAlreadyPublished && (timingChanged || menuChanged || hallChanged || paxChanged || isAdminEditOnPublished);

      let nextRevisionCount = old.revisionCount || 0;
      let hasRevisionAmendment = old.hasRevisionAmendment;
      let nextReAckRequired = false;
      let lastRevisionAt = old.lastRevisionAt;
      let lastRevisionBy = old.lastRevisionBy;
      let revisionSummary = old.revisionSummary;
      let nextFpDetails = updated.fpDetails || updated.beoDetails;
      let nextBeoDetails = updated.beoDetails || updated.fpDetails;

      if (isOperationalRevision) {
        nextRevisionCount += 1;
        hasRevisionAmendment = true;
        nextReAckRequired = false;
        lastRevisionAt = now;
        lastRevisionBy = currentUser?.name || currentUser?.username || 'Unit Admin';

        const changeParts: string[] = [];
        if (timingChanged) changeParts.push(`Timing (${old.session} -> ${updated.session})`);
        if (menuChanged) changeParts.push('Menu & Catering Specs');
        if (hallChanged) changeParts.push(`Hall (${old.hallName} -> ${updated.hallName})`);
        if (paxChanged) changeParts.push(`Headcount (${old.gPax} Pax -> ${updated.gPax} Pax)`);
        if (fpSpecsChanged && changeParts.length === 0) changeParts.push('Function Prospectus Specifications');
        if (remarksChanged && changeParts.length === 0) changeParts.push('Operational Notes');
        const customRevReason = (updated.fpDetails?.revisionNotes || updated.beoDetails?.revisionNotes || '').trim();
        revisionSummary = customRevReason
          ? `${changeParts.join(', ')} — ${customRevReason}`
          : changeParts.join(', ');

        // Preserve historical acknowledgement metadata without requiring approval.
        const syncedFp: FunctionProspectusDetails = {
          ...(nextFpDetails || {}),
          revisionNumber: Math.max((nextFpDetails?.revisionNumber || 1), nextRevisionCount + 1),
          lastRevisedAt: now,
          lastRevisedBy: lastRevisionBy,
        };
        nextFpDetails = syncedFp;
        nextBeoDetails = syncedFp;

        const revBroadcastText = `FP UPDATED (Rev #${nextRevisionCount}): Ref #${old.refNo} — ${old.guestName} (${updated.hallName}, ${updated.eventDate}). Updated by ${lastRevisionBy}. Please refer to the latest published FP.`;

        const senderUid = currentUser?.uid || currentUser?.id || 'system-ops';
        const revMsg: ChatMessage = {
          id: 'rev-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
          unitCode,
          channel: '#all-banquet-ops',
          senderId: senderUid,
          senderName: `FP UPDATED (${lastRevisionBy})`,
          senderRole: currentUser?.role || 'Admin',
          senderDept: currentUser?.department || 'MANAGEMENT',
          senderAvatar: currentUser?.avatarUrl && currentUser.avatarUrl.length <= 50000 ? currentUser.avatarUrl : undefined,
          text: revBroadcastText,
          timestamp: now,
          managerOnly: false,
          enquiryId: old.id,
          enquiryRefNo: old.refNo,
        };

        setChatMessages((prev) => [...prev, revMsg]);
        if (isManagerLevelUser(currentUser)) {
          setUnreadChatCount((prev) => prev + 1);
        }
        logAudit(
          updated.refNo,
          'FP_UPDATED',
          `Rev ${old.revisionCount || 0}`,
          `Rev ${nextRevisionCount} by ${lastRevisionBy}: ${revisionSummary}`,
          'UPDATE'
        );
      }

      // Enforce comprehensive double-booking check whenever date, timing, halls, sessions, or active status changes
      const secondaryHallsChanged =
        JSON.stringify(old.secondaryHalls || []) !== JSON.stringify(updated.secondaryHalls || []);
      const additionalSessionsChanged =
        JSON.stringify(old.additionalSessions || []) !== JSON.stringify(updated.additionalSessions || []);
      const hallBookingsChanged =
        JSON.stringify(old.hallBookings || []) !== JSON.stringify(updated.hallBookings || []);
      const slotOrStatusChanged =
        timingChanged ||
        hallChanged ||
        secondaryHallsChanged ||
        additionalSessionsChanged ||
        hallBookingsChanged ||
        old.status !== updated.status ||
        old.finalStatus !== nextFinalStatus;

      let nextIsWaitlisted = updated.isWaitlisted;
      let nextWaitlistedReason = updated.waitlistedReason;

      if (slotOrStatusChanged && !isBookingInactive(updated.status, nextFinalStatus)) {
        const conflictCheck = checkConflicts(
          updated.hallId,
          updated.eventDate,
          updated.session,
          updated.id,
          {
            hallBookings: updated.hallBookings,
            secondaryHalls: updated.secondaryHalls,
            additionalSessions: updated.additionalSessions,
            status: updated.status,
            finalStatus: nextFinalStatus,
            isFpPublished: updated.isFpPublished,
            fpReleased: updated.fpReleased,
          }
        );

        if (conflictCheck.hasHardConflict) {
          return {
            success: false,
            message:
              conflictCheck.primaryErrorMessage ||
              'Slot conflict detected on selected hall or linked divisible partition.',
            conflicts: conflictCheck.hardConflicts.map((c) => c.message),
          };
        }

        if (conflictCheck.shouldWaitlistTentative && conflictCheck.tentativeAdvisories[0]) {
          const adv = conflictCheck.tentativeAdvisories[0];
          nextIsWaitlisted = true;
          nextWaitlistedReason = `Waitlisted behind Tentative Hold Ref #${adv.blockingRefNo} (${adv.blockingGuestName}) on ${adv.conflictingHallName} [${adv.occupiedWindowLabel}]`;
        } else if (!conflictCheck.hasTentativeOverlap) {
          nextIsWaitlisted = false;
          nextWaitlistedReason = undefined;
        }
      }

      if (isBookingInactive(updated.status, nextFinalStatus)) {
        void releaseServerSlotLock(unitCode, currentUser, updated.id);
      }

      const modifiedEnquiry: Enquiry = {
        ...updated,
        unitCode,
        keyAccountManager: effectiveKam,
        accountHandler: effectiveKam,
        finalStatus: nextFinalStatus,
        isWaitlisted: nextIsWaitlisted,
        waitlistedReason: nextWaitlistedReason,
        noFollowUpRequired: isConfirmedOrCompleted ? true : updated.noFollowUpRequired,
        followUp1Date: isConfirmedOrCompleted ? '' : updated.followUp1Date,
        followUp2Date: isConfirmedOrCompleted ? '' : updated.followUp2Date,
        followUp3Date: isConfirmedOrCompleted ? '' : updated.followUp3Date,
        hasRevisionAmendment,
        reAckRequired: nextReAckRequired,
        revisionCount: nextRevisionCount,
        lastRevisionAt,
        lastRevisionBy,
        revisionSummary,
        fpDetails: nextFpDetails,
        beoDetails: nextBeoDetails,
        updatedAt: now,
        updatedBy,
      };

      const newEnquiriesList = enquiries.map((e) => (e.id === updated.id ? modifiedEnquiry : e));
      setEnquiries(newEnquiriesList);

      const checkFields: (keyof Enquiry)[] = [
        'status',
        'finalStatus',
        'guestName',
        'companyName',
        'hallName',
        'eventDate',
        'session',
        'gPax',
        'expPax',
        'seatingArrangement',
        'quotedBaseRate',
        'finalBillValue',
        'remarks',
        'remarks1',
        'remarks2',
        'followUp1Date',
        'followUp2Date',
        'followUp3Date',
        'mgOverrideReason',
      ];
      checkFields.forEach((field) => {
        if (String(old[field] ?? '') !== String(modifiedEnquiry[field] ?? '')) {
          logAudit(updated.refNo, String(field), String(old[field] ?? 'EMPTY'), String(modifiedEnquiry[field] ?? 'EMPTY'), 'UPDATE');
        }
      });

      return { success: true };
    },
    [canEditActiveUnit, enquiries, nightAuditRecords, currentUser, activeUnitCode, logAudit]
  );

  const advanceEnquiryStage = useCallback(
    (id: string, newStage: PipelineStage) => {
      if (!canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)) return;
      const target = enquiries.find((e) => e.id === id);
      if (!target) return;
      updateEnquiry({ ...target, status: newStage });
    },
    [canEditActiveUnit, currentUser, enquiries, updateEnquiry]
  );

  const deleteEnquiry = useCallback(
    (id: string) => {
      if (!canEditActiveUnit) {
        return { success: false, error: `View-Only Property Access: You do not have Edit permission for unit ${activeUnitCode}.` };
      }
      if (!canDeleteBookings(currentUser?.role, canEditActiveUnit)) {
        return { success: false, error: 'Unauthorized: Permanent record deletion is restricted to your Unit Admin.' };
      }
      const target = enquiries.find((e) => e.id === id);
      if (!target) return { success: false, error: 'Enquiry not found.' };

      const unitCode = activeUnitCode.toUpperCase();
      void validatePipelineMutationOnServer(currentUser, unitCode, 'DELETE', id);
      void releaseServerSlotLock(unitCode, currentUser, id);
      setEnquiries((prev) => prev.filter((e) => e.id !== id));
      logAudit(target.refNo, 'RECORD_DELETION', target.guestName, 'RECORD_PERMANENTLY_DELETED', 'DELETE');
      return { success: true };
    },
    [canEditActiveUnit, currentUser, enquiries, activeUnitCode, logAudit]
  );

  const publishFP = useCallback(
    (enquiryId: string, notes?: string, enquirySnapshot?: Enquiry) => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const target = enquiries.find((e) => e.id === enquiryId) || (enquirySnapshot?.id === enquiryId ? enquirySnapshot : undefined);
      if (!target) return { success: false, message: 'Enquiry not found.' };

      const isSuperAdmin = isSuperAdminUser(currentUser);
      const isNativeOwner = isAssignedBookingOwner(currentUser, target);
      if (nightAuditRecords.some((r) => r.date === target.eventDate)) {
        return {
          success: false,
          message: `Date ${target.eventDate} is sealed by Night Audit and locked for all roles.`,
        };
      }
      if (!isSuperAdmin && !isNativeOwner) {
        return {
          success: false,
          message: `Unauthorized: Only the assigned Tier 3 Booking Owner (${target.accountHandler || 'Sales Manager'}) may Publish FP.`,
        };
      }
      const isSuperAdminOverride = isSuperAdmin && !isNativeOwner;
      void validatePipelineMutationOnServer(currentUser, activeUnitCode, 'PUBLISH_FP', enquiryId);

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date().toISOString();
      const userName = currentUser?.name || currentUser?.username || 'Authorized Staff';

      const sourceMenuSpec =
        enquirySnapshot?.banquetMenuSpec ||
        target.banquetMenuSpec ||
        target.fpDetails?.banquetMenuSpec ||
        target.beoDetails?.banquetMenuSpec;
      const lockedMenuSpec = lockMenuSpecForFP(sourceMenuSpec, now);
      const flattenedDishes = lockedMenuSpec ? flattenMenuSpecToStrings(lockedMenuSpec) : undefined;

      const updatedFp: FunctionProspectusDetails = {
        ...(target.fpDetails || target.beoDetails || {}),
        ...(lockedMenuSpec
          ? {
              banquetMenuSpec: lockedMenuSpec,
              menuItemsSelected: flattenedDishes,
            }
          : {}),
      };

      const updated: Enquiry = {
        ...target,
        unitCode,
        ...(lockedMenuSpec ? { banquetMenuSpec: lockedMenuSpec } : {}),
        status: 'Confirmed',
        finalStatus: 'Published',
        isFpPublished: true,
        fpReleased: true,
        reAckRequired: false,
        fpPublishedAt: now,
        fpPublishedBy: userName,
        fpReleasedAt: now,
        fpReleasedBy: userName,
        fpDetails: updatedFp,
        beoDetails: updatedFp,
        updatedAt: now,
        updatedBy: userName,
      };

      setEnquiries((prev) => {
        const exists = prev.some((e) => e.id === enquiryId);
        return exists ? prev.map((e) => (e.id === enquiryId ? updated : e)) : [updated, ...prev];
      });

      const publishBroadcast: ChatMessage = {
        id: 'pub-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        unitCode,
        channel: '#all-banquet-ops',
        senderId: currentUser?.uid || currentUser?.id || 'system-ops',
        senderName: `Function Prospectus (${userName})`,
        senderRole: currentUser?.role || 'Editor',
        senderDept: currentUser?.department || 'BANQUET_SALES',
        text: `Function Prospectus Published · Ref #${target.refNo} — ${target.guestName} (${target.hallName}, ${target.eventDate} · ${target.session}).${lockedMenuSpec ? ` Confirmed banquet menu (${lockedMenuSpec.categories.length} courses) locked and circulated to Culinary Production & Banquet Service teams.` : ''} Live on the ${unitCode} Operations Calendar.`,
        timestamp: now,
        enquiryId: target.id,
        enquiryRefNo: target.refNo,
      };
      setChatMessages((prev) => [...prev, publishBroadcast]);
      setUnreadChatCount((prev) => prev + 1);

      logAudit(
        target.refNo,
        'FP_PUBLISHED',
        target.finalStatus || 'Confirmed',
        `Function Prospectus published and locked by ${userName}.${lockedMenuSpec ? ` Confirmed menu (${lockedMenuSpec.categories.length} courses) routed to Culinary Production & Banquet Service.` : ''} ${notes ? `Notes: ${notes}` : ''}`,
        'UPDATE'
      );

      return {
        success: true,
        message: `Function Prospectus officially published & hard-locked for #${target.refNo} across unit ${unitCode}.`,
      };
    },
    [canEditActiveUnit, enquiries, nightAuditRecords, activeUnitCode, currentUser, logAudit]
  );

  const submitChangeRequest = useCallback(
    (enquiryId: string, reason: string) => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date().toISOString();
      const userName = currentUser?.name || currentUser?.username || 'Sales Executive';
      const changeRequest: FPChangeRequest = {
        id: `CR-${Date.now()}`,
        requestedAt: now,
        requestedBy: userName,
        reason,
        status: 'Pending',
      };
      const updated: Enquiry = { ...target, unitCode, changeRequest, updatedAt: now, updatedBy: userName };

      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(target.refNo, 'FP_CHANGE_REQUEST_SUBMITTED', 'LOCKED', `Requested by ${userName}: "${reason}"`, 'UPDATE');
      return { success: true, message: 'Change request submitted to Unit Manager.' };
    },
    [canEditActiveUnit, enquiries, activeUnitCode, currentUser, logAudit]
  );

  const approveChangeRequest = useCallback(
    (enquiryId: string, decisionNotes?: string) => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date().toISOString();
      const managerName = currentUser?.name || currentUser?.username || 'Unit Manager';
      const updatedCr: FPChangeRequest = target.changeRequest
        ? {
            ...target.changeRequest,
            status: 'Approved',
            approvedBy: managerName,
            approvedAt: now,
            decisionNotes: decisionNotes || 'Approved by Unit Manager',
          }
        : {
            id: `CR-${Date.now()}`,
            requestedAt: now,
            requestedBy: 'Direct Unlock',
            reason: decisionNotes || 'Direct Unit Manager override unlock',
            status: 'Approved',
            approvedBy: managerName,
            approvedAt: now,
            decisionNotes: decisionNotes || 'Approved by Unit Manager',
          };

      const updated: Enquiry = { ...target, unitCode, changeRequest: updatedCr, updatedAt: now, updatedBy: managerName };
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(target.refNo, 'FP_CHANGE_REQUEST_APPROVED', 'PENDING_APPROVAL', `Approved by ${managerName}`, 'UPDATE');
      return { success: true, message: 'Enquiry unlocked for editing by Unit Manager.' };
    },
    [canEditActiveUnit, enquiries, activeUnitCode, currentUser, logAudit]
  );

  const rejectChangeRequest = useCallback(
    (enquiryId: string, decisionNotes?: string) => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target || !target.changeRequest) return { success: false, message: 'No change request to reject.' };

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date().toISOString();
      const managerName = currentUser?.name || currentUser?.username || 'Unit Manager';
      const updatedCr: FPChangeRequest = {
        ...target.changeRequest,
        status: 'Rejected',
        approvedBy: managerName,
        approvedAt: now,
        decisionNotes: decisionNotes || 'Rejected by Unit Manager',
      };

      const updated: Enquiry = { ...target, unitCode, changeRequest: updatedCr, updatedAt: now, updatedBy: managerName };
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(target.refNo, 'FP_CHANGE_REQUEST_REJECTED', 'PENDING_APPROVAL', `Rejected by ${managerName}`, 'UPDATE');
      return { success: true, message: 'Change request rejected.' };
    },
    [canEditActiveUnit, enquiries, activeUnitCode, currentUser, logAudit]
  );

  const addOperationalLogEntry = useCallback(
    async (
      enquiryId: string,
      input: Omit<OperationalLogEntry, 'id' | 'loggedBy' | 'loggedByRole' | 'loggedByDept' | 'timestamp'>
    ): Promise<{ success: boolean; message: string }> => {
      if (!currentUser || !canWriteOperationalLogs(currentUser.role, canEditActiveUnit)) {
        return {
          success: false,
          message: 'Unauthorized: Operational register logging requires Tier 1–4 access on an editable unit.',
        };
      }
      if (input.category === 'INVENTORY_CHECKIN' || input.category === 'MOVEMENT_VALET') {
        return {
          success: false,
          message: 'Stores Inventory and External Vendor Gate Pass workflows are currently deactivated.',
        };
      }
      if (input.category === 'BILLING_INPUT' && !canManageBillingAndReceipts(currentUser, canEditActiveUnit)) {
        return {
          success: false,
          message: 'Billing Input logs are restricted to Accounts (with financial access) or Tier 1–3 roles.',
        };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) {
        return { success: false, message: 'Target booking record not found.' };
      }

      const unitCode = activeUnitCode.toUpperCase();
      const serverCheck = await validateOperationalLogOnServer(currentUser, unitCode, enquiryId, {
        category: input.category,
        title: input.title,
        status: input.status,
      });
      if (!serverCheck.ok) {
        return {
          success: false,
          message: serverCheck.error || 'Server RBAC policy rejected operational log entry.',
        };
      }

      const now = new Date().toISOString();
      const actorName = currentUser.name || currentUser.username || 'Operations Staff';
      const entry: OperationalLogEntry = {
        id: `oplog-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        category: input.category,
        title: input.title.trim().slice(0, 180),
        metricLabel: input.metricLabel?.trim().slice(0, 60) || undefined,
        metricValue: input.metricValue?.trim().slice(0, 120) || undefined,
        quantity: typeof input.quantity === 'number' && !Number.isNaN(input.quantity) ? input.quantity : undefined,
        status: input.status,
        notes: input.notes?.trim().slice(0, 400) || undefined,
        loggedBy: actorName,
        loggedByRole: currentUser.role,
        loggedByDept: currentUser.department,
        timestamp: now,
      };

      const nextLogs = [entry, ...(target.operationalLogs || [])].slice(0, 200);
      setEnquiries((prev) =>
        prev.map((e) =>
          e.id === enquiryId
            ? { ...e, operationalLogs: nextLogs, updatedAt: now, updatedBy: actorName }
            : e
        )
      );

      logAudit(
        target.refNo,
        `OPS_REGISTER_${input.category}`,
        input.status,
        `${entry.title}${entry.metricValue ? ` (${entry.metricValue})` : ''} by ${actorName}`,
        'UPDATE'
      );
      return { success: true, message: `Logged ${entry.title} to booking #${target.refNo}.` };
    },
    [activeUnitCode, canEditActiveUnit, currentUser, enquiries, logAudit]
  );

  const updateBookingExecutionStatus = useCallback(
    async (
      enquiryId: string,
      area: keyof BookingExecutionStatus,
      status: ExecutionStageStatus,
      notes?: string
    ): Promise<{ success: boolean; message: string }> => {
      if (!currentUser || !canUpdateExecutionStatus(currentUser.role, canEditActiveUnit)) {
        return {
          success: false,
          message: 'Unauthorized: Floor execution status updates require an editable unit assignment.',
        };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) {
        return { success: false, message: 'Target booking record not found.' };
      }

      const unitCode = activeUnitCode.toUpperCase();
      const serverCheck = await validateExecutionStatusOnServer(currentUser, unitCode, enquiryId, {
        area,
        status,
        notes,
      });
      if (!serverCheck.ok) {
        return {
          success: false,
          message: serverCheck.error || 'Server RBAC policy rejected execution status update.',
        };
      }

      const now = new Date().toISOString();
      const actorName = currentUser.name || currentUser.username || 'Floor Coordinator';
      const nextExec: BookingExecutionStatus = {
        ...(target.executionStatus || {}),
        [area]: {
          status,
          notes: notes?.trim().slice(0, 300) || target.executionStatus?.[area]?.notes || undefined,
          updatedBy: actorName,
          updatedByRole: currentUser.role,
          updatedAt: now,
        },
      };

      setEnquiries((prev) =>
        prev.map((e) =>
          e.id === enquiryId
            ? {
                ...e,
                executionStatus: nextExec,
                updatedAt: now,
                updatedBy: actorName,
              }
            : e
        )
      );

      logAudit(
        target.refNo,
        `EXECUTION_${String(area).toUpperCase()}`,
        target.executionStatus?.[area]?.status || 'Pending',
        `${status} by ${actorName}`,
        'UPDATE'
      );

      return { success: true, message: `Updated ${area} status to "${status}" for #${target.refNo}.` };
    },
    [activeUnitCode, canEditActiveUnit, currentUser, enquiries, logAudit]
  );

  const addVenue = useCallback(
    (venueData: Omit<VenueHall, 'id'>) => {
      if (!canEditMasters) return;
      const unitCode = activeUnitCode.toUpperCase();
      const newVenue: VenueHall = {
        ...venueData,
        unitCode,
        id: 'hall-' + Math.random().toString(36).substring(2, 9),
        updatedAt: new Date().toISOString(),
      };
      setVenues((prev) => reconcilePartitionLinksOnVenues(prev, newVenue, false));
      logAudit('VENUE_MASTER', 'VENUE_CREATED', 'NONE', newVenue.name, 'CREATE');
    },
    [canEditMasters, activeUnitCode, logAudit]
  );

  const updateVenue = useCallback(
    (venue: VenueHall) => {
      if (!canEditMasters) return;
      const unitCode = activeUnitCode.toUpperCase();
      const updated = { ...venue, unitCode, updatedAt: new Date().toISOString() };
      setVenues((prev) => reconcilePartitionLinksOnVenues(prev, updated, false));
      logAudit('VENUE_MASTER', 'VENUE_UPDATED', venue.id, `${venue.name} (${venue.status})`, 'UPDATE');
    },
    [canEditMasters, activeUnitCode, logAudit]
  );

  const deleteVenue = useCallback(
    (hallId: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const venue = venues.find((v) => v.id === hallId);
      if (!venue) return { success: false, message: 'Venue not found.' };
      const unitCode = activeUnitCode.toUpperCase();

      if (enquiries.some((e) => e.hallId === hallId)) {
        const inactiveVenue: VenueHall = {
          ...venue,
          unitCode,
          status: 'Inactive' as const,
          parentHallId: undefined,
          childHallIds: undefined,
          updatedAt: new Date().toISOString(),
        };
        setVenues((prev) => reconcilePartitionLinksOnVenues(prev, inactiveVenue, false));
        logAudit('VENUE_MASTER', 'SAFEGUARD_INACTIVE', `${venue.name} (Active)`, `${venue.name} (Inactive - Enquiries Attached)`, 'UPDATE');
        return {
          success: true,
          message: `Venue "${venue.name}" is linked to existing enquiries. Its status has been changed to Inactive to protect historic logs.`,
        };
      }

      setVenues((prev) => reconcilePartitionLinksOnVenues(prev, venue, true));
      logAudit('VENUE_MASTER', 'VENUE_DELETED', venue.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Venue "${venue.name}" deleted successfully.` };
    },
    [canEditMasters, venues, enquiries, activeUnitCode, logAudit]
  );

  const saveMasterItems = useCallback((_masterKey: string, _items: unknown[]) => {}, []);
  const saveMasterSettings = useCallback((_masterKey: string, _settings: unknown) => {}, []);

  const addMenuPackage = useCallback(
    (pkgData: Omit<MenuPackageMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newPkg: MenuPackageMaster = { ...pkgData, id: 'pkg-' + Math.random().toString(36).substring(2, 9) };
      setMenuPackages((prev) => {
        const next = [...prev, newPkg];
        saveMasterItems('menuPackages', next);
        return next;
      });
      logAudit('MENU_PACKAGE_MASTER', 'PACKAGE_CREATED', 'NONE', `${newPkg.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateMenuPackage = useCallback(
    (pkg: MenuPackageMaster) => {
      if (!canEditMasters) return;
      setMenuPackages((prev) => {
        const next = prev.map((p) => (p.id === pkg.id ? pkg : p));
        saveMasterItems('menuPackages', next);
        return next;
      });
      logAudit('MENU_PACKAGE_MASTER', 'PACKAGE_UPDATED', pkg.id, `${pkg.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteMenuPackage = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const pkg = menuPackages.find((p) => p.id === id);
      if (!pkg) return { success: false, message: 'Menu Package not found.' };
      setMenuPackages((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveMasterItems('menuPackages', next);
        return next;
      });
      logAudit('MENU_PACKAGE_MASTER', 'PACKAGE_DELETED', pkg.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Menu package "${pkg.name}" deleted.` };
    },
    [canEditMasters, menuPackages, saveMasterItems, logAudit]
  );

  const addInclusion = useCallback(
    (incData: Omit<InclusionMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newInc: InclusionMaster = { ...incData, id: 'inc-' + Math.random().toString(36).substring(2, 9) };
      setInclusionsMaster((prev) => {
        const next = [...prev, newInc];
        saveMasterItems('inclusions', next);
        return next;
      });
      logAudit('INCLUSIONS_MASTER', 'INCLUSION_CREATED', 'NONE', `${newInc.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateInclusion = useCallback(
    (inc: InclusionMaster) => {
      if (!canEditMasters) return;
      setInclusionsMaster((prev) => {
        const next = prev.map((i) => (i.id === inc.id ? inc : i));
        saveMasterItems('inclusions', next);
        return next;
      });
      logAudit('INCLUSIONS_MASTER', 'INCLUSION_UPDATED', inc.id, `${inc.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteInclusion = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const inc = inclusionsMaster.find((i) => i.id === id);
      if (!inc) return { success: false, message: 'Inclusion item not found.' };
      setInclusionsMaster((prev) => {
        const next = prev.filter((i) => i.id !== id);
        saveMasterItems('inclusions', next);
        return next;
      });
      logAudit('INCLUSIONS_MASTER', 'INCLUSION_DELETED', inc.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Inclusion "${inc.name}" deleted.` };
    },
    [canEditMasters, inclusionsMaster, saveMasterItems, logAudit]
  );

  const addEventType = useCallback(
    (evtData: Omit<EventTypeMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newEvt: EventTypeMaster = { ...evtData, id: 'evt-' + Math.random().toString(36).substring(2, 9) };
      setEventTypesMaster((prev) => {
        const next = [...prev, newEvt];
        saveMasterItems('eventTypes', next);
        return next;
      });
      logAudit('EVENT_TYPE_MASTER', 'EVENT_TYPE_CREATED', 'NONE', `${newEvt.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateEventType = useCallback(
    (evt: EventTypeMaster) => {
      if (!canEditMasters) return;
      setEventTypesMaster((prev) => {
        const next = prev.map((e) => (e.id === evt.id ? evt : e));
        saveMasterItems('eventTypes', next);
        return next;
      });
      logAudit('EVENT_TYPE_MASTER', 'EVENT_TYPE_UPDATED', evt.id, `${evt.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteEventType = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const evt = eventTypesMaster.find((e) => e.id === id);
      if (!evt) return { success: false, message: 'Event type not found.' };
      setEventTypesMaster((prev) => {
        const next = prev.filter((e) => e.id !== id);
        saveMasterItems('eventTypes', next);
        return next;
      });
      logAudit('EVENT_TYPE_MASTER', 'EVENT_TYPE_DELETED', evt.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Event type "${evt.name}" deleted.` };
    },
    [canEditMasters, eventTypesMaster, saveMasterItems, logAudit]
  );

  const addCorporateClient = useCallback(
    (clientData: Omit<CorporateClientMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newClient: CorporateClientMaster = { ...clientData, id: 'corp-' + Math.random().toString(36).substring(2, 9) };
      setCorporateClients((prev) => {
        const next = [...prev, newClient];
        saveMasterItems('corporateClients', next);
        return next;
      });
      logAudit('CORPORATE_MASTER', 'CLIENT_CREATED', 'NONE', `${newClient.companyName}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateCorporateClient = useCallback(
    (client: CorporateClientMaster) => {
      if (!canEditMasters) return;
      setCorporateClients((prev) => {
        const next = prev.map((c) => (c.id === client.id ? client : c));
        saveMasterItems('corporateClients', next);
        return next;
      });
      logAudit('CORPORATE_MASTER', 'CLIENT_UPDATED', client.id, `${client.companyName}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteCorporateClient = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const client = corporateClients.find((c) => c.id === id);
      if (!client) return { success: false, message: 'Corporate client not found.' };
      setCorporateClients((prev) => {
        const next = prev.filter((c) => c.id !== id);
        saveMasterItems('corporateClients', next);
        return next;
      });
      logAudit('CORPORATE_MASTER', 'CLIENT_DELETED', client.companyName, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Corporate client "${client.companyName}" deleted.` };
    },
    [canEditMasters, corporateClients, saveMasterItems, logAudit]
  );

  const addLeadSource = useCallback(
    (srcData: Omit<LeadSourceMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newSrc: LeadSourceMaster = { ...srcData, id: 'src-' + Math.random().toString(36).substring(2, 9) };
      setLeadSourcesMaster((prev) => {
        const next = [...prev, newSrc];
        saveMasterItems('leadSources', next);
        return next;
      });
      logAudit('LEAD_SOURCE_MASTER', 'SOURCE_CREATED', 'NONE', `${newSrc.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateLeadSource = useCallback(
    (source: LeadSourceMaster) => {
      if (!canEditMasters) return;
      setLeadSourcesMaster((prev) => {
        const next = prev.map((s) => (s.id === source.id ? source : s));
        saveMasterItems('leadSources', next);
        return next;
      });
      logAudit('LEAD_SOURCE_MASTER', 'SOURCE_UPDATED', source.id, `${source.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteLeadSource = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const source = leadSourcesMaster.find((s) => s.id === id);
      if (!source) return { success: false, message: 'Lead source not found.' };
      setLeadSourcesMaster((prev) => {
        const next = prev.filter((s) => s.id !== id);
        saveMasterItems('leadSources', next);
        return next;
      });
      logAudit('LEAD_SOURCE_MASTER', 'SOURCE_DELETED', source.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Lead source "${source.name}" deleted.` };
    },
    [canEditMasters, leadSourcesMaster, saveMasterItems, logAudit]
  );

  const addAccountHandler = useCallback(
    (ahData: Omit<KeyAccountManagerMaster, 'id'>) => {
      if (!canEditMasters) return;
      const deptRole = ahData.departmentRole || ahData.role || ahData.designation || 'Banquet Sales Specialist';
      const newAh: KeyAccountManagerMaster = {
        ...ahData,
        id: 'kam-' + Math.random().toString(36).substring(2, 9),
        departmentRole: deptRole,
        role: deptRole,
        designation: deptRole,
        phone: ahData.mobile || ahData.phone || '',
        mobile: ahData.mobile || ahData.phone || '',
      };
      setAccountHandlers((prev) => {
        const next = [...prev, newAh];
        saveMasterItems('accountHandlers', next);
        return next;
      });
      logAudit('KEY_ACCOUNT_MANAGER_MASTER', 'KAM_CREATED', 'NONE', `${newAh.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateAccountHandler = useCallback(
    (handler: KeyAccountManagerMaster) => {
      if (!canEditMasters) return;
      const deptRole = handler.departmentRole || handler.role || handler.designation || 'Banquet Sales Specialist';
      const updated: KeyAccountManagerMaster = {
        ...handler,
        departmentRole: deptRole,
        role: deptRole,
        designation: deptRole,
        phone: handler.mobile || handler.phone || '',
        mobile: handler.mobile || handler.phone || '',
      };
      setAccountHandlers((prev) => {
        const next = prev.map((h) => (h.id === updated.id ? updated : h));
        saveMasterItems('accountHandlers', next);
        return next;
      });
      logAudit('KEY_ACCOUNT_MANAGER_MASTER', 'KAM_UPDATED', handler.id, `${updated.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteAccountHandler = useCallback(
    (id: string) => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const handler = accountHandlers.find((h) => h.id === id);
      if (!handler) return { success: false, message: 'Key Account Manager not found.' };
      const isAssigned = enquiries.some(
        (e) =>
          e.keyAccountManagerId === id ||
          e.accountHandlerId === id ||
          e.keyAccountManager === handler.name ||
          e.accountHandler === handler.name ||
          e.firstContactPerson === handler.name
      );
      if (isAssigned) {
        return { success: false, message: `Cannot delete "${handler.name}" as they are assigned to existing enquiries.` };
      }
      setAccountHandlers((prev) => {
        const next = prev.filter((h) => h.id !== id);
        saveMasterItems('accountHandlers', next);
        return next;
      });
      logAudit('KEY_ACCOUNT_MANAGER_MASTER', 'KAM_DELETED', handler.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Key Account Manager "${handler.name}" deleted.` };
    },
    [canEditMasters, accountHandlers, enquiries, saveMasterItems, logAudit]
  );

  const updateSessionSlotsConfig = useCallback(
    (cfg: SessionSlotsMasterConfig) => {
      if (!canEditMasters) return;
      setSessionSlotsConfig(cfg);
      saveMasterSettings('sessionSlots', cfg);
      logAudit('SESSION_SLOTS_MASTER', 'SESSION_CONFIG_UPDATED', 'PREVIOUS', `${cfg.slots.length} slots`, 'UPDATE');
    },
    [canEditMasters, saveMasterSettings, logAudit]
  );

  const resetSessionSlotsConfig = useCallback(() => {
    if (!canEditMasters) return;
    setSessionSlotsConfig(DEFAULT_SESSION_SLOTS_CONFIG);
    saveMasterSettings('sessionSlots', DEFAULT_SESSION_SLOTS_CONFIG);
    logAudit('SESSION_SLOTS_MASTER', 'SESSION_CONFIG_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterSettings, logAudit]);

  const updateDropdownClassifications = useCallback(
    (cfg: DropdownClassificationsMasterConfig) => {
      if (!canEditMasters) return;
      setDropdownClassifications(cfg);
      saveMasterSettings('dropdownClassifications', cfg);
      logAudit('CLASSIFICATIONS_MASTER', 'CLASSIFICATIONS_UPDATED', 'PREVIOUS', 'UPDATED_LISTS', 'UPDATE');
    },
    [canEditMasters, saveMasterSettings, logAudit]
  );

  const resetDropdownClassifications = useCallback(() => {
    if (!canEditMasters) return;
    setDropdownClassifications(DEFAULT_DROPDOWN_CLASSIFICATIONS);
    saveMasterSettings('dropdownClassifications', DEFAULT_DROPDOWN_CLASSIFICATIONS);
    logAudit('CLASSIFICATIONS_MASTER', 'CLASSIFICATIONS_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterSettings, logAudit]);

  const updateBillingTariffRules = useCallback(
    (cfg: BillingTariffRulesMasterConfig) => {
      if (!canEditMasters) return;
      setBillingTariffRules(cfg);
      saveMasterSettings('billingTariffRules', cfg);
      logAudit('BILLING_TARIFF_MASTER', 'TARIFF_RULES_UPDATED', 'PREVIOUS', `Default GST ${cfg.defaultTaxPercent}%`, 'UPDATE');
    },
    [canEditMasters, saveMasterSettings, logAudit]
  );

  const resetBillingTariffRules = useCallback(() => {
    if (!canEditMasters) return;
    setBillingTariffRules(DEFAULT_BILLING_TARIFF_RULES);
    saveMasterSettings('billingTariffRules', DEFAULT_BILLING_TARIFF_RULES);
    logAudit('BILLING_TARIFF_MASTER', 'TARIFF_RULES_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterSettings, logAudit]);

  const updateBeoPresets = useCallback(
    (cfg: BeoPresetsMasterConfig) => {
      if (!canEditMasters) return;
      setBeoPresets(cfg);
      saveMasterSettings('beoPresets', cfg);
      logAudit('BEO_PRESETS_MASTER', 'BEO_PRESETS_UPDATED', 'PREVIOUS', 'UPDATED_PRESETS', 'UPDATE');
    },
    [canEditMasters, saveMasterSettings, logAudit]
  );

  const resetBeoPresets = useCallback(() => {
    if (!canEditMasters) return;
    setBeoPresets(DEFAULT_BEO_PRESETS);
    saveMasterSettings('beoPresets', DEFAULT_BEO_PRESETS);
    logAudit('BEO_PRESETS_MASTER', 'BEO_PRESETS_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterSettings, logAudit]);

  const updateMenuCoursesMaster = useCallback(
    (courses: MenuCourseCategoryMaster[]) => {
      if (!canEditMasters) return;
      const normalized = courses.map((c, idx) => ({ ...c, order: idx + 1 }));
      setMenuCoursesMaster(normalized);
      saveMasterItems('menuCoursesMaster', normalized);
      logAudit(
        'MENU_COURSES_MASTER',
        'MENU_COURSES_UPDATED',
        'PREVIOUS',
        `${normalized.length} courses updated`,
        'UPDATE'
      );
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const resetMenuCoursesMaster = useCallback(() => {
    if (!canEditMasters) return;
    setMenuCoursesMaster(DEFAULT_MENU_COURSES_MASTER);
    saveMasterItems('menuCoursesMaster', DEFAULT_MENU_COURSES_MASTER);
    logAudit('MENU_COURSES_MASTER', 'MENU_COURSES_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterItems, logAudit]);

  const updateMealSessionTemplates = useCallback(
    (templates: MealSessionTemplateMaster[]) => {
      if (!canEditMasters) return;
      const normalized = templates.map((t, idx) => ({ ...t, order: idx + 1 }));
      setMealSessionTemplates(normalized);
      saveMasterItems('mealSessionTemplates', normalized);
      logAudit(
        'MEAL_SESSION_TEMPLATES_MASTER',
        'MEAL_SESSION_TEMPLATES_UPDATED',
        'PREVIOUS',
        `${normalized.length} meal session templates updated`,
        'UPDATE'
      );
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const resetMealSessionTemplates = useCallback(() => {
    if (!canEditMasters) return;
    setMealSessionTemplates(INITIAL_MEAL_SESSION_TEMPLATES);
    saveMasterItems('mealSessionTemplates', INITIAL_MEAL_SESSION_TEMPLATES);
    logAudit('MEAL_SESSION_TEMPLATES_MASTER', 'MEAL_SESSION_TEMPLATES_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterItems, logAudit]);

  const updateVenueBrochureMaster = useCallback(
    (cfg: VenueBrochureMasterConfig) => {
      if (!canEditMasters) return;
      const normalized: VenueBrochureMasterConfig = {
        ...cfg,
        propertyDefaultSections: (cfg.propertyDefaultSections || []).map((s, idx) => ({
          ...s,
          order: idx + 1,
        })),
        hallSections: Object.fromEntries(
          Object.entries(cfg.hallSections || {}).map(([hallId, secs]) => [
            hallId,
            (secs || []).map((s, idx) => ({ ...s, order: idx + 1 })),
          ])
        ),
      };
      setVenueBrochureMaster(normalized);
      saveMasterItems('venueBrochureMaster', normalized);
      logAudit(
        'VENUE_BROCHURE_MASTER',
        'VENUE_BROCHURE_UPDATED',
        'PREVIOUS',
        `${normalized.propertyDefaultSections.length} default brochure sections updated`,
        'UPDATE'
      );
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const resetVenueBrochureMaster = useCallback(() => {
    if (!canEditMasters) return;
    setVenueBrochureMaster(DEFAULT_VENUE_BROCHURE_MASTER);
    saveMasterItems('venueBrochureMaster', DEFAULT_VENUE_BROCHURE_MASTER);
    logAudit('VENUE_BROCHURE_MASTER', 'VENUE_BROCHURE_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterItems, logAudit]);

  const addMuhurthamDate = useCallback(
    (dayData: Omit<MuhurthamMasterDay, 'id'>) => {
      if (!canEditMasters) return;
      const newDay: MuhurthamMasterDay = { ...dayData, id: `muh-${dayData.date}-${Math.random().toString(36).substring(2, 6)}` };
      setMuhurthamDates((prev) => {
        const next = [...prev, newDay].sort((a, b) => a.date.localeCompare(b.date));
        saveMasterItems('muhurthamDates', next);
        return next;
      });
      logAudit('MUHURTHAM_MASTER', 'MUHURTHAM_CREATED', 'NONE', `${newDay.date} (${newDay.tamilMonth})`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateMuhurthamDate = useCallback(
    (day: MuhurthamMasterDay) => {
      if (!canEditMasters) return;
      setMuhurthamDates((prev) => {
        const next = prev.map((d) => (d.id === day.id ? day : d)).sort((a, b) => a.date.localeCompare(b.date));
        saveMasterItems('muhurthamDates', next);
        return next;
      });
      logAudit('MUHURTHAM_MASTER', 'MUHURTHAM_UPDATED', day.date, `${day.tamilMonth} (${day.peakYieldLevel})`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteMuhurthamDate = useCallback(
    (id: string): { success: boolean; message: string } => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const target = muhurthamDates.find((d) => d.id === id);
      if (!target) return { success: false, message: 'Muhurtham date entry not found.' };
      setMuhurthamDates((prev) => {
        const next = prev.filter((d) => d.id !== id);
        saveMasterItems('muhurthamDates', next);
        return next;
      });
      logAudit('MUHURTHAM_MASTER', 'MUHURTHAM_DELETED', target.date, 'REMOVED', 'DELETE');
      return { success: true, message: `Muhurtham date ${target.date} removed.` };
    },
    [canEditMasters, muhurthamDates, saveMasterItems, logAudit]
  );

  const resetMuhurthamDates = useCallback(() => {
    if (!canEditMasters) return;
    const defaults = getInitialMuhurthamDates();
    setMuhurthamDates(defaults);
    saveMasterItems('muhurthamDates', defaults);
    logAudit('MUHURTHAM_MASTER', 'MUHURTHAM_RESET', 'CUSTOM', `${defaults.length} Panchangam dates`, 'RESTORE');
  }, [canEditMasters, saveMasterItems, logAudit]);

  const updateErpMasters = useCallback(
    (cfg: ErpMastersConfig) => {
      if (!canEditMasters) return;
      setErpMasters(cfg);
      saveMasterSettings('erpMasters', cfg);
      logAudit('ERP_MASTERS', 'ERP_MASTERS_UPDATED', 'PREVIOUS', 'UPDATED_CONFIG', 'UPDATE');
    },
    [canEditMasters, saveMasterSettings, logAudit]
  );

  const resetErpMasters = useCallback(() => {
    if (!canEditMasters) return;
    setErpMasters(DEFAULT_ERP_MASTERS);
    saveMasterSettings('erpMasters', DEFAULT_ERP_MASTERS);
    logAudit('ERP_MASTERS', 'ERP_MASTERS_RESET', 'CUSTOM', 'DEFAULTS', 'RESTORE');
  }, [canEditMasters, saveMasterSettings, logAudit]);

  const exportBackupJSON = useCallback(() => exportUnitBackupJSON(activeUnitCode), [exportUnitBackupJSON, activeUnitCode]);

  const exportEnquiriesCSV = useCallback(() => {
    const headers = [
      'Ref No',
      'Enquiry Date',
      'Guest Name',
      'Company Name',
      'Business Source',
      'Account Handler',
      'Event Date',
      'Event Type',
      'Welcome Board Display',
      'Hall/Venue',
      'Seating Arrangement',
      'Gtd. Pax',
      'Exp. Pax',
      'Session',
      'Menu',
      'Rate Billing Type',
      'Inclusions',
      'Quoted Base Rate (INR)',
      'Final Bill Value (INR)',
      'Status',
      'Final Status',
      'Follow-up 1 Date',
      'Follow-up 2 Date',
      'Follow-up 3 Date',
      'Remarks',
      'Remarks.1',
      'Remarks.2',
    ];

    const canSeeConfidential = canViewConfidentialData(currentUser);
    const sourceEnquiries = canSeeConfidential
      ? enquiries
      : enquiries
          .filter((e) => Boolean(e.isFpPublished || e.fpReleased))
          .map((e) => getRedactedEnquiry(e));

    const rows = sourceEnquiries.map((e) => [
      `"${e.refNo}"`,
      `"${e.enquiryDate}"`,
      `"${(e.guestName || '').replace(/"/g, '""')}"`,
      `"${(e.companyName || '').replace(/"/g, '""')}"`,
      `"${e.businessSource}"`,
      `"${(e.accountHandler || e.firstContactPerson || '').replace(/"/g, '""')}"`,
      `"${e.eventDate}"`,
      `"${e.eventType}"`,
      `"${(e.boardToRead || e.functionBanner || '').replace(/"/g, '""')}"`,
      `"${e.hallName}"`,
      `"${e.seatingArrangement}"`,
      e.gPax,
      e.expPax,
      `"${e.session}"`,
      `"${e.menu}"`,
      `"${e.rateBillingType}"`,
      `"${(e.inclusions || []).join('; ')}"`,
      !canSeeConfidential ? `"${REDACTED_TEXT}"` : e.quotedBaseRate || 0,
      !canSeeConfidential ? `"${REDACTED_TEXT}"` : e.finalBillValue || 0,
      `"${e.status}"`,
      `"${e.finalStatus}"`,
      !canSeeConfidential ? `"${REDACTED_TEXT}"` : `"${e.followUp1Date || ''}"`,
      !canSeeConfidential ? `"${REDACTED_TEXT}"` : `"${e.followUp2Date || ''}"`,
      !canSeeConfidential ? `"${REDACTED_TEXT}"` : `"${e.followUp3Date || ''}"`,
      `"${(e.remarks || '').replace(/"/g, '""')}"`,
      `"${(e.remarks1 || '').replace(/"/g, '""')}"`,
      `"${(e.remarks2 || '').replace(/"/g, '""')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }, [enquiries, currentUser, getRedactedEnquiry]);

  const downloadMultiSheetMaster = useCallback(() => {
    const canSeeConfidential = canViewConfidentialData(currentUser);
    const sourceEnquiries = canSeeConfidential
      ? enquiries
      : enquiries
          .filter((e) => Boolean(e.isFpPublished || e.fpReleased))
          .map((e) => getRedactedEnquiry(e));
    const allowedRefNos = new Set(sourceEnquiries.map((e) => e.refNo));
    const sourceAuditLogs = canSeeConfidential
      ? auditLogs
      : auditLogs.filter((l) => allowedRefNos.has(l.refNo));

    downloadMultiSheetSpreadsheet(
      sourceEnquiries,
      sourceAuditLogs,
      venues,
      `VenuQ_${activeUnitCode}_Master_Workbook_${new Date().toISOString().split('T')[0]}.xlsx`,
      canSeeConfidential,
      activeUnit.name
    );
  }, [enquiries, auditLogs, venues, activeUnitCode, activeUnit.name, currentUser, getRedactedEnquiry]);

  const importBackupJSON = useCallback(
    (jsonStr: string) => importUnitBackupJSON(jsonStr, activeUnitCode),
    [importUnitBackupJSON, activeUnitCode]
  );

  const updateStartupImage = useCallback(
    (url: string) => {
      if (!canEditMasters) return;
      setStartupImage(url);
      logAudit('STARTUP_IMAGE', 'IMAGE_URL_UPDATED', 'OLD_URL', url, 'UPDATE');
    },
    [canEditMasters, logAudit]
  );

  const updateQuotationSettings = useCallback(
    (updated: Partial<QuotationSettingsConfig>) => {
      if (!canEditMasters) return;
      setQuotationSettings((prev) => ({ ...prev, ...updated, sections: updated.sections || prev.sections }));
      logAudit('SETTINGS', 'QUOTATION_SETTINGS_UPDATED', 'OLD_SETTINGS', 'UPDATED_SECTIONS', 'UPDATE');
    },
    [canEditMasters, logAudit]
  );

  const recordQuotationSend = useCallback(
    (enquiryId: string, sendRecord: Omit<QuotationSendRecord, 'id' | 'timestamp' | 'sentBy'>): QuotationSendRecord => {
      const record: QuotationSendRecord = {
        ...sendRecord,
        id: 'send-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        sentBy: currentUser?.name || currentUser?.username || 'Staff',
      };

      const target = enquiries.find((e) => e.id === enquiryId);
      if (target) {
        const existing = target.quotationSendHistory || [];
        const willAdvance = target.status === 'Portfolio Created' || target.status === 'Portfolio Creation' || !target.status;
        const newStage: PipelineStage = willAdvance ? 'Quote Shared' : target.status;
        const now = new Date().toISOString();
        const updatedHistory = [record, ...existing];
        setEnquiries((prev) =>
          prev.map((enq) =>
            enq.id === enquiryId ? { ...enq, status: newStage, quotationSendHistory: updatedHistory, updatedAt: now } : enq
          )
        );
      }

      logAudit(enquiryId, 'QUOTATION_DISPATCH', 'NONE', `${record.channel} to ${record.recipient} (${record.status})`, 'UPDATE');
      return record;
    },
    [currentUser, enquiries, logAudit]
  );

  const recordBEOSend = useCallback(
    (enquiryId: string, sendRecord: Omit<BEOSendRecord, 'id' | 'timestamp' | 'sentBy'>): BEOSendRecord => {
      const record: BEOSendRecord = {
        ...sendRecord,
        id: 'beo-send-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        sentBy: currentUser?.name || currentUser?.username || 'Staff',
      };

      const target = enquiries.find((e) => e.id === enquiryId);
      if (target) {
        const updatedHistory = [record, ...(target.beoSendHistory || [])];
        const now = new Date().toISOString();
        setEnquiries((prev) =>
          prev.map((enq) => (enq.id === enquiryId ? { ...enq, beoSendHistory: updatedHistory, updatedAt: now } : enq))
        );
      }

      logAudit(enquiryId, 'BEO_DISPATCH', 'NONE', `${record.department} via ${record.channel} to ${record.recipient}`, 'UPDATE');
      return record;
    },
    [currentUser, enquiries, logAudit]
  );

  const recordFPSend = useCallback(
    (enquiryId: string, sendRecord: Omit<FPSendRecord, 'id' | 'timestamp' | 'sentBy'>): FPSendRecord => {
      const record: FPSendRecord = {
        ...sendRecord,
        id: 'fp-send-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        sentBy: currentUser?.name || currentUser?.username || 'Banquet Executive',
      };

      const target = enquiries.find((e) => e.id === enquiryId);
      if (target) {
        const updatedFp = [record, ...(target.fpSendHistory || [])];
        const updatedBeo = [record, ...(target.beoSendHistory || [])];
        const now = new Date().toISOString();
        setEnquiries((prev) =>
          prev.map((enq) =>
            enq.id === enquiryId ? { ...enq, fpSendHistory: updatedFp, beoSendHistory: updatedBeo, updatedAt: now } : enq
          )
        );
      }

      logAudit(enquiryId, 'FP_DISPATCH', 'NONE', `Function Prospectus sent to ${record.department} via ${record.channel}`, 'UPDATE');
      return record;
    },
    [currentUser, enquiries, logAudit]
  );

  const recordPaymentReceipt = useCallback(
    (
      receiptData: Omit<PaymentReceipt, 'id' | 'receiptNo' | 'timestamp' | 'receivedBy'>
    ): { success: boolean; receipt?: PaymentReceipt; error?: string } => {
      if (!canEditActiveUnit) {
        return { success: false, error: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const isSuperAdmin = isSuperAdminUser(currentUser);
      const isNativeReceiptActor = isTier3DailyOperator(currentUser) || isAccountsManager(currentUser);
      if (!isSuperAdmin && !isNativeReceiptActor) {
        return {
          success: false,
          error: 'Unauthorized: Posting advance receipts is restricted to Tier 3 Sales Manager or Banquet Manager.',
        };
      }
      const isSuperAdminOverride = isSuperAdmin && !isNativeReceiptActor;
      void validateFinancialMutationOnServer(currentUser, activeUnitCode, 'PAYMENT_RECEIPT');
      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date();
      const dateStr = receiptData.date || formatLocalDateStr(now);

      if (nightAuditRecords.some((r) => r.date === dateStr)) {
        return { success: false, error: `Date ${dateStr} is sealed by Night Audit and locked for all roles.` };
      }

      const target = enquiries.find((e) => e.id === receiptData.enquiryId);
      const isPostInvoice = hasFinalTaxInvoiceRaised(target, taxInvoices);
      const effectivePaymentType: PaymentReceipt['paymentType'] = isPostInvoice
        ? 'Final Settlement'
        : receiptData.paymentType;

      const receiptSeq = String(paymentReceipts.length + 1).padStart(4, '0');
      const receiptNo = `REC-${unitCode}-${now.getFullYear()}-${receiptSeq}`;
      const timestamp = now.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const receivedBy = currentUser?.name || currentUser?.username || 'Banquet Sales Desk';
      const isAdvancePayment =
        !isPostInvoice &&
        (effectivePaymentType === 'Advance' || effectivePaymentType === 'Part Payment');

      const newReceipt: PaymentReceipt = {
        ...receiptData,
        paymentType: effectivePaymentType,
        unitCode,
        date: dateStr,
        id: 'pay-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        receiptNo,
        timestamp,
        receivedBy,
        verificationStatus: isAdvancePayment ? 'Pending Accounts Verification' : 'Verified',
      };

      setPaymentReceipts((prev) => [newReceipt, ...prev]);

      if (isPostInvoice || effectivePaymentType === 'Final Settlement') {
        setTaxInvoices((prev) => {
          let settledOne = false;
          return prev.map((inv) => {
            if (
              !settledOne &&
              inv.invoiceType === 'Tax Invoice' &&
              (inv.enquiryId === receiptData.enquiryId ||
                (receiptData.enquiryRefNo && inv.enquiryRefNo === receiptData.enquiryRefNo))
            ) {
              settledOne = true;
              return applySettlementToTaxInvoice(inv, receiptData.amount);
            }
            return inv;
          });
        });
      }

      if (target) {
        const prevAdvancePaid = target.advancePaidAmount || target.advanceAmount || 0;
        const updatedAdvancePaid = prevAdvancePaid + receiptData.amount;
        const billValue = target.finalBillValue || 0;
        const updatedBalanceDue = Math.max(0, billValue - updatedAdvancePaid);
        const existingReceipts = target.paymentReceipts || [];
        let settledEnquiryInv = false;
        const updatedInvoices =
          isPostInvoice || effectivePaymentType === 'Final Settlement'
            ? (target.invoices || []).map((inv) => {
                if (!settledEnquiryInv && inv.invoiceType === 'Tax Invoice') {
                  settledEnquiryInv = true;
                  return applySettlementToTaxInvoice(inv, receiptData.amount);
                }
                return inv;
              })
            : target.invoices;

        // Two-Step Advance Verification: Posting an advance keeps booking Tentative until Accounts Manager verifies receipt
        const shouldSetPendingVerification =
          isAdvancePayment &&
          target.advanceVerificationStatus !== 'Verified' &&
          !target.isFpPublished &&
          !isPostInvoice;
        const updatedStatus =
          shouldSetPendingVerification &&
          (target.status === 'Portfolio Created' || target.status === 'Portfolio Creation')
            ? ('Quote Shared' as PipelineStage)
            : target.status;
        const updatedFinalStatus: FinalStatus = shouldSetPendingVerification
          ? 'Tentative'
          : target.finalStatus;
        const patch: Partial<Enquiry> = {
          advanceAmount: updatedAdvancePaid,
          advancePaidAmount: updatedAdvancePaid,
          balanceAmount: updatedBalanceDue,
          balanceDueAmount: updatedBalanceDue,
          paymentReceipts: [newReceipt, ...existingReceipts],
          invoices: updatedInvoices,
          status: updatedStatus,
          finalStatus: updatedFinalStatus,
          advanceVerificationStatus: shouldSetPendingVerification
            ? 'Pending Accounts Verification'
            : target.advanceVerificationStatus || 'Verified',
          updatedAt: now.toISOString(),
        };
        setEnquiries((prev) => prev.map((e) => (e.id === target.id ? { ...e, ...patch } : e)));
      }

      logAudit(
        receiptData.enquiryRefNo,
        isPostInvoice || effectivePaymentType === 'Final Settlement'
          ? 'FINAL_SETTLEMENT_RECORDED'
          : 'PAYMENT_RECORDED',
        'NONE',
        `Receipt #${receiptNo} (${effectivePaymentType}): ₹${receiptData.amount.toLocaleString('en-IN')} via ${receiptData.settlementMode}${receiptData.transactionRef ? ` [Ref: ${receiptData.transactionRef}]` : ''} (${isAdvancePayment ? 'Pending Accounts Verification' : 'Verified & Linked to Cashier Desk'})`,
        'CREATE'
      );
      return { success: true, receipt: newReceipt };
    },
    [canEditActiveUnit, activeUnitCode, nightAuditRecords, currentUser, paymentReceipts.length, enquiries, taxInvoices, logAudit]
  );

  const markProformaSent = useCallback(
    (
      enquiryId: string,
      options?: { revisionReason?: string; channel?: 'WhatsApp' | 'Email' | 'PDF' | 'Portal' }
    ): { success: boolean; message: string; updatedEnquiry?: Enquiry } => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const isSuperAdmin = isSuperAdminUser(currentUser);
      const isNativeT3 = isTier3DailyOperator(currentUser);
      if (!isSuperAdmin && !isNativeT3) {
        return {
          success: false,
          message: 'Unauthorized: Sending Proforma Invoices is restricted to Sales Manager or Banquet Manager. Please contact your Unit Admin.',
        };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };
      if (nightAuditRecords.some((r) => r.date === target.eventDate)) {
        return { success: false, message: `Date ${target.eventDate} is sealed by Night Audit and locked for all roles.` };
      }

      const now = new Date().toISOString();
      const actorName = currentUser?.name || currentUser?.username || 'Sales Manager';
      const revisionSnapshot = buildProformaRevisionSnapshot({
        enquiry: target,
        seriesPrefix: proformaSettings.seriesPrefix,
        issuedBy: actorName,
        revisionReason: options?.revisionReason,
        channel: options?.channel || 'Portal',
        inclusionsMaster,
      });

      const isRevision = revisionSnapshot.version > 1;
      const commEntry: CommunicationLogEntry = {
        id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: isRevision ? 'PROFORMA_REVISED' : 'PROFORMA_SENT',
        channel:
          options?.channel === 'WhatsApp'
            ? 'WhatsApp'
            : options?.channel === 'Email'
            ? 'Email'
            : 'PDF',
        title: isRevision
          ? `Revised Proforma Invoice v${revisionSnapshot.version} Sent (${revisionSnapshot.proformaNo})`
          : `Proforma Invoice v1 Sent (${revisionSnapshot.proformaNo})`,
        summary: isRevision
          ? `${options?.revisionReason?.trim() ? `${options.revisionReason.trim()} · ` : ''}Total updated to ₹${revisionSnapshot.finalBillValue.toLocaleString('en-IN')}${
              typeof revisionSnapshot.deltaFromPrevious === 'number'
                ? ` (${revisionSnapshot.deltaFromPrevious >= 0 ? '+' : ''}₹${revisionSnapshot.deltaFromPrevious.toLocaleString('en-IN')} vs v${revisionSnapshot.version - 1})`
                : ''
            }`
          : `Commercial quote issued for ₹${revisionSnapshot.finalBillValue.toLocaleString('en-IN')} (${revisionSnapshot.gPax} Pax · ${revisionSnapshot.hallName}).`,
        timestamp: now,
        actorName,
        proformaVersion: revisionSnapshot.version,
        deltaAmount: revisionSnapshot.deltaFromPrevious,
      };

      const existingRevisions = Array.isArray(target.proformaRevisions) ? target.proformaRevisions : [];
      const existingComms = Array.isArray(target.communicationsLog) ? target.communicationsLog : [];

      const updated: Enquiry = {
        ...target,
        proformaSentAt: now,
        proformaSentBy: actorName,
        proformaRevisions: [...existingRevisions, revisionSnapshot],
        communicationsLog: [commEntry, ...existingComms],
        status:
          isRevision
            ? target.status === 'Portfolio Created' || target.status === 'Quote Shared'
              ? 'Negotiation'
              : target.status
            : target.status === 'Portfolio Created' || target.status === 'Portfolio Creation'
            ? 'Quote Shared'
            : target.status,
        finalStatus: target.finalStatus || 'Tentative',
        finalBillValue: revisionSnapshot.finalBillValue,
        updatedAt: now,
        updatedBy: actorName,
      };

      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(
        target.refNo,
        isRevision ? 'PROFORMA_REVISED' : 'PROFORMA_SENT',
        target.status,
        `${commEntry.title} by ${actorName}${options?.revisionReason ? ` (${options.revisionReason})` : ''}`,
        'STATUS_CHANGE'
      );
      return {
        success: true,
        message: isRevision
          ? `Revised Proforma Invoice v${revisionSnapshot.version} issued for #${target.refNo}.`
          : `Proforma Invoice v1 marked sent for #${target.refNo}. Proceed to Collect Advance.`,
        updatedEnquiry: updated,
      };
    },
    [
      canEditActiveUnit,
      activeUnitCode,
      currentUser,
      enquiries,
      nightAuditRecords,
      proformaSettings.seriesPrefix,
      inclusionsMaster,
      logAudit,
    ]
  );

  const logShowcaseKitShare = useCallback(
    (
      enquiryId: string,
      payload: {
        channel: 'WhatsApp' | 'Email' | 'PDF';
        includeIndicativeBallpark: boolean;
        siteVisitScheduledAt?: string;
        siteVisitDate?: string;
        siteVisitTime?: string;
        siteVisitContact?: {
          userId?: string;
          name: string;
          designation?: string;
          phone?: string;
          email?: string;
        };
        images?: BrochureImageItem[];
        links?: BrochureLinkItem[];
        imagesShared?: BrochureImageItem[];
        linksShared?: BrochureLinkItem[];
      }
    ): { success: boolean; message: string; updatedEnquiry?: Enquiry } => {
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };

      const safeImages = Array.isArray(payload?.images)
        ? payload.images
        : Array.isArray(payload?.imagesShared)
        ? payload.imagesShared
        : [];
      const safeLinks = Array.isArray(payload?.links)
        ? payload.links
        : Array.isArray(payload?.linksShared)
        ? payload.linksShared
        : [];

      const now = new Date().toISOString();
      const actorName = currentUser?.name || currentUser?.username || 'Banquet Sales';
      const contactSummary = payload.siteVisitContact?.name
        ? ` · Host: ${payload.siteVisitContact.name}${
            payload.siteVisitContact.phone ? ` (${payload.siteVisitContact.phone})` : ''
          }`
        : '';
      const commEntry: CommunicationLogEntry = {
        id: `comm-kit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'SHOWCASE_SHARED',
        channel: payload.channel,
        title: `Venue Showcase Kit shared via ${payload.channel}`,
        summary: `Shared digital brochure for ${target.hallName}${
          safeImages.length > 0 ? ` (${safeImages.length} photo${safeImages.length > 1 ? 's' : ''})` : ''
        }${safeLinks.length > 0 ? ` · ${safeLinks.length} link${safeLinks.length > 1 ? 's' : ''}` : ''}${
          payload.includeIndicativeBallpark ? ' · Indicative ballpark included' : ' · Showcase only'
        }${payload.siteVisitScheduledAt ? ` · Site Visit: ${payload.siteVisitScheduledAt}` : ''}${contactSummary}.`,
        timestamp: now,
        actorName,
        mediaSnapshot: {
          images: safeImages,
          links: safeLinks,
        },
      };

      const existingComms = Array.isArray(target.communicationsLog) ? target.communicationsLog : [];
      const updated: Enquiry = {
        ...target,
        showcaseOptions: {
          ...target.showcaseOptions,
          includeIndicativeBallpark: payload.includeIndicativeBallpark,
          siteVisitScheduledAt:
            payload.siteVisitScheduledAt !== undefined
              ? payload.siteVisitScheduledAt
              : target.showcaseOptions?.siteVisitScheduledAt,
          siteVisitDate:
            payload.siteVisitDate !== undefined
              ? payload.siteVisitDate
              : target.showcaseOptions?.siteVisitDate,
          siteVisitTime:
            payload.siteVisitTime !== undefined
              ? payload.siteVisitTime
              : target.showcaseOptions?.siteVisitTime,
          siteVisitContact:
            payload.siteVisitContact !== undefined
              ? payload.siteVisitContact
              : target.showcaseOptions?.siteVisitContact,
          lastSharedAt: now,
          lastSharedChannel: payload.channel,
        },
        communicationsLog: [commEntry, ...existingComms],
        updatedAt: now,
        updatedBy: actorName,
      };

      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(
        target.refNo,
        'SHOWCASE_KIT_SHARED',
        target.status,
        `Venue Showcase Kit shared via ${payload.channel} by ${actorName}`,
        'UPDATE'
      );
      return {
        success: true,
        message: `Venue Showcase Kit logged (${payload.channel}) for #${target.refNo}.`,
        updatedEnquiry: updated,
      };
    },
    [enquiries, currentUser, logAudit]
  );

  const verifyAdvanceReceipt = useCallback(
    (
      enquiryId: string,
      notes?: string
    ): { success: boolean; message: string; updatedEnquiry?: Enquiry } => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const isSuperAdmin = isSuperAdminUser(currentUser);
      const isNativeAccounts = isAccountsManager(currentUser);
      if (!isSuperAdmin && !isNativeAccounts) {
        return {
          success: false,
          message: 'Unauthorized: Only the Accounts Manager may verify physical/bank receipt of advance payments. Please contact your Unit Admin.',
        };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };
      if (nightAuditRecords.some((r) => r.date === target.eventDate)) {
        return { success: false, message: `Date ${target.eventDate} is sealed by Night Audit and locked for all roles.` };
      }

      const now = new Date().toISOString();
      const verifierName = currentUser?.name || currentUser?.username || 'Accounts Manager';

      setPaymentReceipts((prev) =>
        prev.map((r) =>
          r.enquiryId === enquiryId
            ? {
                ...r,
                verificationStatus: 'Verified',
                verifiedAt: now,
                verifiedBy: verifierName,
              }
            : r
        )
      );

      const updatedReceipts = (target.paymentReceipts || []).map((r) => ({
        ...r,
        verificationStatus: 'Verified' as const,
        verifiedAt: now,
        verifiedBy: verifierName,
      }));

      const defaultVerifyNote = `Physical/bank advance funds verified by ${verifierName}`;

      const updated: Enquiry = {
        ...target,
        status: 'Confirmed',
        finalStatus: 'Confirmed',
        advanceVerificationStatus: 'Verified',
        advanceVerifiedAt: now,
        advanceVerifiedBy: verifierName,
        advanceVerificationNotes: notes?.trim() ? notes.trim() : defaultVerifyNote,
        paymentReceipts: updatedReceipts,
        updatedAt: now,
        updatedBy: verifierName,
      };

      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? updated : e)));
      logAudit(
        target.refNo,
        'ADVANCE_VERIFIED_BY_ACCOUNTS',
        'Pending Accounts Verification',
        `Verified by ${verifierName}. Booking transitioned from Tentative to Confirmed.${notes ? ` Notes: ${notes}` : ''}`,
        'STATUS_CHANGE'
      );

      return {
        success: true,
        message: `Advance receipt verified by ${verifierName}. Booking #${target.refNo} is now Confirmed.`,
        updatedEnquiry: updated,
      };
    },
    [canEditActiveUnit, activeUnitCode, currentUser, enquiries, nightAuditRecords, logAudit]
  );

  const generateFinalConsumptionInvoice = useCallback(
    (
      enquiryId: string,
      params: {
        actualPaxServed: number;
        extraPlatesServed: number;
        extraPlateRate: number;
        barConsumptionAmount: number;
        notes?: string;
        superAdminEarlyOverrideConfirmed?: boolean;
        superAdminOverrideReason?: string;
        settlementAmount?: number;
        settlementMode?: PaymentReceipt['settlementMode'];
        settlementTransactionRef?: string;
        settlementNotes?: string;
      }
    ): {
      success: boolean;
      invoice?: TaxInvoice;
      settlementReceipt?: PaymentReceipt;
      updatedEnquiry?: Enquiry;
      message: string;
    } => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      const isSuperAdmin = isSuperAdminUser(currentUser);
      const isNativeBanquetMgr = isTier3BanquetManager(currentUser);
      if (!isSuperAdmin && !isNativeBanquetMgr) {
        return {
          success: false,
          message: 'Unauthorized: Post-event Final GST Tax Invoice generation is restricted to the Tier 3 Banquet Manager.',
        };
      }
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };
      if (nightAuditRecords.some((r) => r.date === target.eventDate)) {
        return { success: false, message: `Date ${target.eventDate} is sealed by Night Audit and locked for all roles.` };
      }

      // Mandatory Final Invoice Gate: FP must be Published AND scheduled function start time must have arrived
      const invoiceEligibility = evaluateFinalInvoiceEligibility(target, currentUser);
      if (!invoiceEligibility.eligible) {
        return {
          success: false,
          message: invoiceEligibility.reason || 'Final Invoice can only be raised after the Function Prospectus is published and the function has started.',
        };
      }
      const isEarlyStartOverride = invoiceEligibility.requiresEarlyOverride;
      const trimmedOverrideReason = (params.superAdminOverrideReason || '').trim();
      if (isEarlyStartOverride) {
        if (!params.superAdminEarlyOverrideConfirmed || !trimmedOverrideReason) {
          return {
            success: false,
            message:
              'Tier 1 SuperAdmin early invoice override requires ticking confirmation and entering an explicit override reason before the scheduled function start time.',
          };
        }
      }
      const isSuperAdminOverride = isSuperAdmin && !isNativeBanquetMgr;

      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date();
      const nowIso = now.toISOString();
      const generatedBy = currentUser?.name || currentUser?.username || 'Banquet Manager';
      const seqNumber = String(taxInvoices.length + 1).padStart(4, '0');
      const invoiceNo = `INV-${unitCode}-${now.getFullYear()}-${seqNumber}`;

      if (isEarlyStartOverride) {
        logAudit(
          target.refNo,
          'FINAL_INVOICE_EARLY_START_OVERRIDE',
          `Scheduled Start: ${invoiceEligibility.scheduledStartLabel || `${target.eventDate} ${target.session}`}`,
          `[Unit Admin Early-Start Authorization] Actor: ${generatedBy} · Invoice #${invoiceNo} raised before event start at ${nowIso}. Reason: ${trimmedOverrideReason}`,
          'UPDATE'
        );
      }

      const baseRate = Number(target.quotedBaseRate || 0);
      const extraPlates = Math.max(0, Math.round(Number(params.extraPlatesServed || 0)));
      const extraPlateRate = Math.max(0, Math.round(Number(params.extraPlateRate || baseRate || 0)));
      const extraPlatesAmount = extraPlates * extraPlateRate;
      const barAmount = Math.max(0, Math.round(Number(params.barConsumptionAmount || 0)));

      const gstPercent = Number(target.taxRatePercent ?? 18);
      const groupedSummary = buildGroupedInvoiceLineItems(target, {
        defaultTaxRate: gstPercent,
        inclusionsMaster,
        hallSacCode: billingTariffRules.defaultHallSacCode || '997212',
        cateringSacCode: billingTariffRules.defaultCateringSacCode || '996331',
      });

      const lineItems: TaxInvoice['lineItems'] = [...groupedSummary.lineItems];
      if (extraPlatesAmount > 0) {
        lineItems.push({
          id: 'li-extra-plates',
          description: `Post-Event Extra Plates Served (${extraPlates} Pax above Guaranteed)`,
          sacCode: '996331',
          quantity: extraPlates,
          rate: extraPlateRate,
          amount: extraPlatesAmount,
        });
      }
      if (barAmount > 0) {
        lineItems.push({
          id: 'li-bar',
          description: 'Post-Event Bar & Beverage Consumption',
          sacCode: '996332',
          quantity: 1,
          rate: barAmount,
          amount: barAmount,
        });
      }

      const subtotal = groupedSummary.subtotal + extraPlatesAmount + barAmount;
      const halfRate = gstPercent / 2;
      const postEventExtrasGst = Math.round((extraPlatesAmount + barAmount) * (gstPercent / 100));
      const totalGst = groupedSummary.totalTaxAmount + postEventExtrasGst;
      const cgstAmount = Math.round(totalGst / 2);
      const sgstAmount = totalGst - cgstAmount;
      const totalAmount = subtotal + totalGst;
      const advancePaid = Math.round(target.advancePaidAmount || target.advanceAmount || 0);
      const localDateStr = formatLocalDateStr(now);
      const settlementAmt = Math.max(0, Math.round(Number(params.settlementAmount || 0)));
      const settlementMode = params.settlementMode;

      let settlementReceipt: PaymentReceipt | undefined;
      if (settlementAmt > 0 && settlementMode) {
        const receiptSeq = String(paymentReceipts.length + 1).padStart(4, '0');
        const receiptNo = `REC-${unitCode}-${now.getFullYear()}-${receiptSeq}`;
        const timestamp = now.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        settlementReceipt = {
          id: 'pay-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
          unitCode,
          receiptNo,
          enquiryId: target.id,
          enquiryRefNo: target.refNo,
          guestName: target.guestName,
          companyName: target.companyName,
          paymentType: 'Final Settlement',
          amount: settlementAmt,
          settlementMode,
          transactionRef: params.settlementTransactionRef?.trim() || undefined,
          date: localDateStr,
          timestamp,
          receivedBy: generatedBy,
          verificationStatus: 'Verified',
          notes:
            params.settlementNotes?.trim() ||
            params.notes?.trim() ||
            `Final Settlement against GST Tax Invoice #${invoiceNo}`,
        };
        setPaymentReceipts((prev) => [settlementReceipt!, ...prev]);
        logAudit(
          target.refNo,
          'FINAL_SETTLEMENT_RECORDED',
          'NONE',
          `Receipt #${receiptNo} (Final Settlement): ₹${settlementAmt.toLocaleString('en-IN')} via ${settlementMode}${settlementReceipt.transactionRef ? ` [Ref: ${settlementReceipt.transactionRef}]` : ''} against Invoice #${invoiceNo} (Linked to Cashier Desk)`,
          'CREATE'
        );
      }

      const totalPaidIncludingSettlement = advancePaid + (settlementReceipt?.amount || 0);
      const netPayable = Math.max(0, totalAmount - totalPaidIncludingSettlement);

      const newInvoice: TaxInvoice = {
        id: 'inv-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        unitCode,
        invoiceNo,
        invoiceType: 'Tax Invoice',
        enquiryId: target.id,
        enquiryRefNo: target.refNo,
        guestName: target.guestName,
        companyName: target.companyName,
        billingAddress: activeUnit.address || 'Chennai, Tamil Nadu',
        invoiceDate: localDateStr,
        dueDate: localDateStr,
        lineItems,
        subtotal,
        cgstRate: halfRate,
        cgstAmount,
        sgstRate: halfRate,
        sgstAmount,
        totalAmount,
        advanceAdjusted: totalPaidIncludingSettlement,
        netPayable,
        status: netPayable === 0 ? 'Settled' : 'Issued',
        generatedBy,
      };

      setTaxInvoices((prev) => [newInvoice, ...prev]);

      const updated: Enquiry = {
        ...target,
        status: 'Function Completed',
        finalStatus: 'Closed',
        finalInvoiceGeneratedAt: nowIso,
        finalInvoiceGeneratedBy: generatedBy,
        actualPaxServed: Math.max(0, Math.round(Number(params.actualPaxServed || target.gPax || 0))),
        extraPlatesServed: extraPlates,
        barConsumptionAmount: barAmount,
        turnaroundBlockActive: false,
        turnaroundBlockMinutes: 0,
        finalBillValue: totalAmount,
        advanceAmount: totalPaidIncludingSettlement,
        advancePaidAmount: totalPaidIncludingSettlement,
        balanceAmount: netPayable,
        balanceDueAmount: netPayable,
        paymentReceipts: settlementReceipt
          ? [settlementReceipt, ...(target.paymentReceipts || [])]
          : target.paymentReceipts,
        invoices: [newInvoice, ...(target.invoices || [])],
        updatedAt: nowIso,
        updatedBy: generatedBy,
      };

      setEnquiries((prev) => prev.map((e) => (e.id === target.id ? updated : e)));
      logAudit(
        target.refNo,
        'FINAL_GST_INVOICE_GENERATED',
        'Published',
        `Final GST Tax Invoice #${invoiceNo} generated by ${generatedBy} (Total: ₹${totalAmount.toLocaleString('en-IN')}${settlementReceipt ? ` · Settled ₹${settlementReceipt.amount.toLocaleString('en-IN')} via ${settlementReceipt.settlementMode}` : ''}). Event Closed.`,
        'STATUS_CHANGE'
      );

      return {
        success: true,
        invoice: newInvoice,
        settlementReceipt,
        updatedEnquiry: updated,
        message: settlementReceipt
          ? `Final GST Tax Invoice #${invoiceNo} generated & Final Settlement Receipt #${settlementReceipt.receiptNo} (${settlementReceipt.settlementMode}) logged to Cashier Desk.`
          : `Final GST Tax Invoice #${invoiceNo} generated. Booking #${target.refNo} is now Closed.`,
      };
    },
    [canEditActiveUnit, activeUnitCode, currentUser, enquiries, inclusionsMaster, nightAuditRecords, taxInvoices.length, paymentReceipts.length, activeUnit.address, logAudit]
  );

  const verifyAdminOverrideCredentials = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ success: boolean; actorName?: string; message: string }> => {
      const cleanUser = username.trim().toLowerCase();
      if (!cleanUser || !password) {
        return { success: false, message: 'Enter primary Admin username and password.' };
      }
      const matched = localUsersRef.current.find(
        (u) => u.username.trim().toLowerCase() === cleanUser
      );
      if (!matched || !matched.passwordHash || !isTier1OrTier2Governance(matched)) {
        return {
          success: false,
          message: 'Invalid Credentials',
        };
      }
      const valid = await verifyPassword(password, matched.passwordHash);
      if (!valid) {
        return { success: false, message: 'Invalid Credentials' };
      }
      logAudit(
        'ADMIN_OVERRIDE',
        'PUBLISHED_FP_UNLOCK',
        'LOCKED',
        `Emergency Published FP unlock authorized by ${matched.name} (${matched.role}) via primary credentials`,
        'UPDATE'
      );
      return {
        success: true,
        actorName: matched.name,
        message: `Override authorized by ${matched.name} (${matched.role}).`,
      };
    },
    [logAudit]
  );

  const generateTaxInvoice = useCallback(
    (
      invoiceData: Omit<TaxInvoice, 'id' | 'invoiceNo' | 'generatedBy'>,
      options?: {
        superAdminEarlyOverrideConfirmed?: boolean;
        superAdminOverrideReason?: string;
        initialSettlement?: {
          amount: number;
          settlementMode: PaymentReceipt['settlementMode'];
          transactionRef?: string;
          notes?: string;
        };
      }
    ): { success: boolean; invoice?: TaxInvoice; settlementReceipt?: PaymentReceipt; error?: string } => {
      if (!canEditActiveUnit) {
        return { success: false, error: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      if (!canManageBillingAndReceipts(currentUser, canEditActiveUnit)) {
        return {
          success: false,
          error: 'Unauthorized: Raising Tax Invoices requires Tier 1–3 or Accounts financial access.',
        };
      }
      const target = enquiries.find((e) => e.id === invoiceData.enquiryId);

      // Enforce Final Tax Invoice Start-Time Gate (Proforma remains unrestricted)
      let earlyOverrideAuditMeta: { scheduledStartLabel?: string; reason: string } | null = null;
      if (invoiceData.invoiceType === 'Tax Invoice' && target) {
        const eligibility = evaluateFinalInvoiceEligibility(target, currentUser);
        if (!eligibility.eligible) {
          return {
            success: false,
            error:
              eligibility.reason ||
              'Final Invoice can only be raised after the Function Prospectus is published and the function has started.',
          };
        }
        if (eligibility.requiresEarlyOverride) {
          const reason = (options?.superAdminOverrideReason || '').trim();
          if (!options?.superAdminEarlyOverrideConfirmed || !reason) {
            return {
              success: false,
              error:
                'Tier 1 SuperAdmin early invoice override requires explicit confirmation and a mandatory override reason before the event start time.',
            };
          }
          earlyOverrideAuditMeta = {
            scheduledStartLabel: eligibility.scheduledStartLabel || `${target.eventDate} ${target.session}`,
            reason,
          };
        }
      }

      void validateFinancialMutationOnServer(currentUser, activeUnitCode, 'TAX_INVOICE');
      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date();
      const nowIso = now.toISOString();
      const localDateStr = formatLocalDateStr(now);
      const prefix = invoiceData.invoiceType === 'Proforma' ? 'PRO' : 'INV';
      const seqNumber = String(taxInvoices.length + 1).padStart(4, '0');
      const invoiceNo = `${prefix}-${unitCode}-${now.getFullYear()}-${seqNumber}`;
      const generatedBy = currentUser?.name || currentUser?.username || 'Banquet Billing Officer';

      const initSettleAmt =
        invoiceData.invoiceType === 'Tax Invoice' && options?.initialSettlement?.amount
          ? Math.max(0, Math.round(Number(options.initialSettlement.amount)))
          : 0;
      let settlementReceipt: PaymentReceipt | undefined;
      if (initSettleAmt > 0 && options?.initialSettlement?.settlementMode) {
        const receiptSeq = String(paymentReceipts.length + 1).padStart(4, '0');
        const receiptNo = `REC-${unitCode}-${now.getFullYear()}-${receiptSeq}`;
        const timestamp = now.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        settlementReceipt = {
          id: 'pay-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
          unitCode,
          receiptNo,
          enquiryId: invoiceData.enquiryId,
          enquiryRefNo: invoiceData.enquiryRefNo,
          guestName: invoiceData.guestName,
          companyName: invoiceData.companyName,
          paymentType: 'Final Settlement',
          amount: initSettleAmt,
          settlementMode: options.initialSettlement.settlementMode,
          transactionRef: options.initialSettlement.transactionRef?.trim() || undefined,
          date: localDateStr,
          timestamp,
          receivedBy: generatedBy,
          verificationStatus: 'Verified',
          notes:
            options.initialSettlement.notes?.trim() ||
            `Final Settlement against GST Tax Invoice #${invoiceNo}`,
        };
        setPaymentReceipts((prev) => [settlementReceipt!, ...prev]);
        logAudit(
          invoiceData.enquiryRefNo,
          'FINAL_SETTLEMENT_RECORDED',
          'NONE',
          `Receipt #${receiptNo} (Final Settlement): ₹${initSettleAmt.toLocaleString('en-IN')} via ${options.initialSettlement.settlementMode}${settlementReceipt.transactionRef ? ` [Ref: ${settlementReceipt.transactionRef}]` : ''} against Invoice #${invoiceNo} (Linked to Cashier Desk)`,
          'CREATE'
        );
      }

      const finalAdvanceAdjusted =
        Math.round(invoiceData.advanceAdjusted || 0) + (settlementReceipt?.amount || 0);
      const finalNetPayable = Math.max(
        0,
        Math.round(invoiceData.totalAmount - finalAdvanceAdjusted)
      );

      const newInvoice: TaxInvoice = {
        ...invoiceData,
        invoiceDate: invoiceData.invoiceDate || localDateStr,
        dueDate: invoiceData.dueDate || localDateStr,
        advanceAdjusted: finalAdvanceAdjusted,
        netPayable: finalNetPayable,
        status: finalNetPayable <= 0 ? 'Settled' : 'Issued',
        unitCode,
        id: 'inv-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        invoiceNo,
        generatedBy,
      };

      setTaxInvoices((prev) => [newInvoice, ...prev]);

      if (target) {
        const isFinalTaxInvoice = invoiceData.invoiceType === 'Tax Invoice';
        const prevPaid = target.advancePaidAmount || target.advanceAmount || 0;
        const nextPaid = prevPaid + (settlementReceipt?.amount || 0);
        const patch: Partial<Enquiry> = {
          invoices: [newInvoice, ...(target.invoices || [])],
          finalBillValue: invoiceData.totalAmount,
          advanceAmount: nextPaid,
          advancePaidAmount: nextPaid,
          balanceAmount: finalNetPayable,
          balanceDueAmount: finalNetPayable,
          paymentReceipts: settlementReceipt
            ? [settlementReceipt, ...(target.paymentReceipts || [])]
            : target.paymentReceipts,
          ...(isFinalTaxInvoice
            ? {
                status: 'Function Completed' as PipelineStage,
                finalStatus: 'Closed' as FinalStatus,
                finalInvoiceGeneratedAt: nowIso,
                finalInvoiceGeneratedBy: generatedBy,
                turnaroundBlockActive: false,
                turnaroundBlockMinutes: 0,
              }
            : {}),
          updatedAt: nowIso,
          updatedBy: generatedBy,
        };
        setEnquiries((prev) => prev.map((e) => (e.id === target.id ? { ...e, ...patch } : e)));
      }

      if (earlyOverrideAuditMeta) {
        logAudit(
          invoiceData.enquiryRefNo,
          'FINAL_INVOICE_EARLY_START_OVERRIDE',
          `Scheduled Start: ${earlyOverrideAuditMeta.scheduledStartLabel}`,
          `[SuperAdmin Early-Start Override] Actor: ${generatedBy} (${currentUser?.username || 'superadmin'}) · Tax Invoice #${invoiceNo} issued before event start at ${nowIso}. Reason: ${earlyOverrideAuditMeta.reason}`,
          'UPDATE'
        );
      }

      logAudit(invoiceData.enquiryRefNo, 'INVOICE_GENERATED', 'NONE', `${invoiceData.invoiceType} #${invoiceNo}`, 'CREATE');
      return { success: true, invoice: newInvoice, settlementReceipt };
    },
    [canEditActiveUnit, activeUnitCode, currentUser, taxInvoices.length, paymentReceipts.length, enquiries, logAudit]
  );

  const authorizeBTCBooking = useCallback(
    (enquiryId: string, officerName: string, reason?: string): { success: boolean; error?: string } => {
      if (!canEditActiveUnit) {
        return { success: false, error: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      if (!canManageBillingAndReceipts(currentUser, canEditActiveUnit)) {
        return {
          success: false,
          error: 'Unauthorized: BTC credit authorization requires Tier 1–3 or Accounts financial access.',
        };
      }
      void validateFinancialMutationOnServer(currentUser, activeUnitCode, 'BTC_AUTHORIZE');
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, error: 'Enquiry not found' };

      const now = new Date().toISOString();
      const updatedStatus =
        target.status === 'Portfolio Created' || target.status === 'Quote Shared' || target.status === 'Negotiation'
          ? ('Confirmed' as PipelineStage)
          : target.status;
      const patch = {
        btcAuthorized: true,
        btcAuthorizedBy: officerName,
        btcAuthorizedAt: now,
        btcAuthorizationNotes: reason || 'Approved credit billing by Unit Manager / Accounts',
        status: updatedStatus,
        updatedAt: now,
      };
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? { ...e, ...patch } : e)));
      logAudit(target.refNo, 'BTC_AUTHORIZED', 'Pending Advance', `Authorized by ${officerName}`, 'UPDATE');
      return { success: true };
    },
    [canEditActiveUnit, currentUser, activeUnitCode, enquiries, logAudit]
  );

  const markFPReleased = useCallback(
    (enquiryId: string, releasedBy: string, departments?: string[]): { success: boolean; error?: string } => {
      if (!canEditActiveUnit) {
        return { success: false, error: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      if (!canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)) {
        return {
          success: false,
          error: 'Unauthorized: Releasing Function Prospectuses requires Unit Admin or Banquet Sales access.',
        };
      }
      void validatePipelineMutationOnServer(currentUser, activeUnitCode, 'PUBLISH_FP', enquiryId);
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, error: 'Enquiry not found' };

      const now = new Date().toISOString();
      const patch = { fpReleased: true, isFpPublished: true, fpReleasedAt: now, fpReleasedBy: releasedBy, updatedAt: now };
      setEnquiries((prev) => prev.map((e) => (e.id === enquiryId ? { ...e, ...patch } : e)));
      logAudit(target.refNo, 'FP_RELEASED', 'Draft FP', `Released to ${departments?.join(', ') || 'All Departments'}`, 'STATUS_CHANGE');
      return { success: true };
    },
    [canEditActiveUnit, currentUser, activeUnitCode, enquiries, logAudit]
  );

  const recordInvoicePrint = useCallback(
    (invoiceId: string, userId: string): { success: boolean; printCount: number; isOriginal: boolean } => {
      const now = new Date().toISOString();
      const inv = taxInvoices.find((i) => i.id === invoiceId);
      const currentCount = (inv?.printCount || 0) + 1;
      const isOriginal = currentCount === 1;

      if (inv) {
        const patch = {
          printCount: currentCount,
          firstPrintedAt: inv.firstPrintedAt || now,
          lastPrintedAt: now,
          lastPrintedBy: userId,
        };
        setTaxInvoices((prev) => prev.map((i) => (i.id === invoiceId ? { ...i, ...patch } : i)));
        logAudit(
          inv.enquiryRefNo,
          isOriginal ? 'INVOICE_PRINTED_ORIGINAL' : 'INVOICE_PRINTED_DUPLICATE',
          isOriginal ? 'Unprinted' : `Copy #${currentCount - 1}`,
          isOriginal ? `Original printed by ${userId}` : `Duplicate Copy #${currentCount} by ${userId}`,
          'UPDATE'
        );
      }

      return { success: true, printCount: currentCount, isOriginal };
    },
    [taxInvoices, logAudit]
  );

  const recordCashierTally = useCallback(
    (tallyData: Omit<CashierTallyEntry, 'id' | 'tallyNo' | 'timestamp' | 'cashierName'>): { success: boolean; tally?: CashierTallyEntry } => {
      if (!canManageBillingAndReceipts(currentUser, canEditActiveUnit)) {
        return { success: false };
      }
      void validateFinancialMutationOnServer(currentUser, activeUnitCode, 'CASHIER_TALLY');
      const unitCode = activeUnitCode.toUpperCase();
      const now = new Date();
      const tallyNo = `TLY-${unitCode}-${now.getFullYear()}-${String(cashierTallies.length + 1).padStart(4, '0')}`;
      const timestamp = now.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const cashierName = currentUser?.name || currentUser?.username || 'Cashier Desk';

      const newTally: CashierTallyEntry = {
        ...tallyData,
        unitCode,
        id: 'tly-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        tallyNo,
        cashierName,
        timestamp,
      };

      setCashierTallies((prev) => [newTally, ...prev]);
      logAudit('CASHIER_TALLY', 'SHIFT_HANDOVER_RECORDED', 'OPEN_DRAWER', `Tally #${tallyNo}`, 'CREATE');
      return { success: true, tally: newTally };
    },
    [canEditActiveUnit, activeUnitCode, currentUser, cashierTallies.length, logAudit]
  );

  const executeStageTransition = useCallback(
    (
      enquiryId: string,
      newStage: PipelineStage,
      transitionNotes?: string,
      advancePaymentData?: {
        amount: number;
        settlementMode: PaymentReceipt['settlementMode'];
        transactionRef?: string;
        notes?: string;
      }
    ): { success: boolean; message?: string } => {
      if (!canEditActiveUnit) {
        return { success: false, message: `View-Only Property Access: Edit permission is required for unit ${activeUnitCode}.` };
      }
      if (!canEditPipelineAndBookings(currentUser?.role, canEditActiveUnit)) {
        return {
          success: false,
          message: 'Unauthorized: Stage transitions require Unit Admin or Banquet Sales access. Please contact your Unit Admin.',
        };
      }
      void validatePipelineMutationOnServer(currentUser, activeUnitCode, 'STAGE_TRANSITION', enquiryId);
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) return { success: false, message: 'Enquiry not found.' };

      const unitCode = activeUnitCode.toUpperCase();
      const oldStage = target.status;

      // Enforce double-booking conflict check before confirming or reactivating
      if (!isBookingInactive(newStage, newStage === 'Cancelled' ? 'Cancelled' : newStage === 'Postponed' ? 'Postponed' : undefined)) {
        const conflictCheck = checkConflicts(
          target.hallId,
          target.eventDate,
          target.session,
          target.id,
          {
            hallBookings: target.hallBookings,
            secondaryHalls: target.secondaryHalls,
            additionalSessions: target.additionalSessions,
            status: newStage,
            finalStatus:
              newStage === 'Confirmed' || newStage === 'Advance Paid (EXCLUSIVE LOCK)'
                ? 'Exclusive Lock'
                : newStage === 'Balance Paid'
                ? 'Confirmed'
                : 'Tentative',
          }
        );
        if (conflictCheck.hasHardConflict) {
          return {
            success: false,
            message:
              conflictCheck.primaryErrorMessage ||
              `Cannot transition Ref #${target.refNo} to "${newStage}": overlapping booking or linked partition conflict detected.`,
          };
        }
      } else {
        void releaseServerSlotLock(unitCode, currentUser, target.id);
      }

      let recordedReceipt: PaymentReceipt | undefined;

      if (advancePaymentData && advancePaymentData.amount > 0) {
        const res = recordPaymentReceipt({
          enquiryId: target.id,
          enquiryRefNo: target.refNo,
          guestName: target.guestName,
          companyName: target.companyName,
          paymentType: 'Advance',
          amount: advancePaymentData.amount,
          settlementMode: advancePaymentData.settlementMode,
          transactionRef: advancePaymentData.transactionRef,
          notes: advancePaymentData.notes || `Advance recorded during transition to ${newStage}`,
        });
        if (res.success && res.receipt) recordedReceipt = res.receipt;
      }

      const now = new Date().toISOString();
      const updatedBy = currentUser?.name || currentUser?.username || 'Staff';
      let updatedList = [...enquiries];

      updatedList = updatedList.map((item) => {
        if (item.id === target.id) {
          const prevRemarks = item.remarks ? `${item.remarks}\n` : '';
          const stageNote = transitionNotes
            ? `[Stage Change: ${oldStage} -> ${newStage}]: ${transitionNotes}`
            : `[Stage Change: ${oldStage} -> ${newStage}]`;

          let finalStatus: FinalStatus = 'Tentative';
          if (newStage === 'Confirmed' || newStage === 'Advance Paid (EXCLUSIVE LOCK)') {
            finalStatus = 'Exclusive Lock';
          } else if (newStage === 'Balance Paid') {
            finalStatus = 'Confirmed';
          } else if (newStage === 'Cancelled' || newStage === 'Postponed') {
            finalStatus = newStage;
          }

          const prevAdvancePaid = item.advancePaidAmount || item.advanceAmount || 0;
          const nextAdvancePaid = recordedReceipt ? prevAdvancePaid + recordedReceipt.amount : prevAdvancePaid;
          const billValue = item.finalBillValue || 0;
          const nextBalanceDue = recordedReceipt ? Math.max(0, billValue - nextAdvancePaid) : item.balanceDueAmount;

          const updatedTarget: Enquiry = {
            ...item,
            unitCode,
            status: newStage,
            finalStatus,
            ...(recordedReceipt
              ? {
                  advanceAmount: nextAdvancePaid,
                  advancePaidAmount: nextAdvancePaid,
                  balanceAmount: nextBalanceDue,
                  balanceDueAmount: nextBalanceDue,
                  paymentReceipts: [recordedReceipt, ...(item.paymentReceipts || [])],
                }
              : {}),
            ...(newStage === 'Cancelled'
              ? {
                  cancellationReason: transitionNotes?.trim() || item.cancellationReason,
                  cancelledAt: now,
                  cancelledBy: updatedBy,
                }
              : {}),
            remarks: `${prevRemarks}${stageNote}`,
            updatedAt: now,
            updatedBy,
          };
          return updatedTarget;
        }
        return item;
      });

      setEnquiries(updatedList);
      logAudit(target.refNo, 'STAGE_TRANSITION_CEREMONY', oldStage, `${newStage}`, 'STATUS_CHANGE');

      return {
        success: true,
        message: `Successfully transitioned Ref #${target.refNo} to "${newStage}".${
          recordedReceipt ? ` Advance of ₹${recordedReceipt.amount.toLocaleString('en-IN')} recorded.` : ''
        }`,
      };
    },
    [canEditActiveUnit, enquiries, activeUnitCode, currentUser, recordPaymentReceipt, logAudit]
  );

  const addSettlementMode = useCallback(
    (modeData: Omit<SettlementModeMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newMode: SettlementModeMaster = { ...modeData, id: 'sm-' + Math.random().toString(36).substring(2, 9) };
      setSettlementModesMaster((prev) => {
        const next = [...prev, newMode];
        saveMasterItems('settlementModes', next);
        return next;
      });
      logAudit('SETTLEMENT_MODES', 'MODE_CREATED', 'NONE', `${newMode.name}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateSettlementMode = useCallback(
    (mode: SettlementModeMaster) => {
      if (!canEditMasters) return;
      setSettlementModesMaster((prev) => {
        const next = prev.map((m) => (m.id === mode.id ? mode : m));
        saveMasterItems('settlementModes', next);
        return next;
      });
      logAudit('SETTLEMENT_MODES', 'MODE_UPDATED', mode.id, `${mode.name}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteSettlementMode = useCallback(
    (id: string): { success: boolean; message: string } => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const target = settlementModesMaster.find((m) => m.id === id);
      if (!target) return { success: false, message: 'Settlement mode not found.' };
      setSettlementModesMaster((prev) => {
        const next = prev.filter((m) => m.id !== id);
        saveMasterItems('settlementModes', next);
        return next;
      });
      logAudit('SETTLEMENT_MODES', 'MODE_DELETED', target.name, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Settlement mode "${target.name}" removed.` };
    },
    [canEditMasters, settlementModesMaster, saveMasterItems, logAudit]
  );

  const addCashierInvoiceSeries = useCallback(
    (seriesData: Omit<CashierInvoiceSeriesMaster, 'id'>) => {
      if (!canEditMasters) return;
      const newSeries: CashierInvoiceSeriesMaster = { ...seriesData, id: 'inv-series-' + Math.random().toString(36).substring(2, 9) };
      setCashierInvoiceSeriesMaster((prev) => {
        const next = [...prev, newSeries];
        saveMasterItems('cashierInvoiceSeries', next);
        return next;
      });
      logAudit('INVOICE_SERIES', 'SERIES_CREATED', 'NONE', `${newSeries.seriesPrefix}`, 'CREATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const updateCashierInvoiceSeries = useCallback(
    (series: CashierInvoiceSeriesMaster) => {
      if (!canEditMasters) return;
      setCashierInvoiceSeriesMaster((prev) => {
        const next = prev.map((s) => (s.id === series.id ? series : s));
        saveMasterItems('cashierInvoiceSeries', next);
        return next;
      });
      logAudit('INVOICE_SERIES', 'SERIES_UPDATED', series.id, `${series.seriesPrefix}`, 'UPDATE');
    },
    [canEditMasters, saveMasterItems, logAudit]
  );

  const deleteCashierInvoiceSeries = useCallback(
    (id: string): { success: boolean; message: string } => {
      if (!canEditMasters) return { success: false, message: 'Unauthorized: Please contact your Unit Admin to modify Masters.' };
      const target = cashierInvoiceSeriesMaster.find((s) => s.id === id);
      if (!target) return { success: false, message: 'Series not found.' };
      setCashierInvoiceSeriesMaster((prev) => {
        const next = prev.filter((s) => s.id !== id);
        saveMasterItems('cashierInvoiceSeries', next);
        return next;
      });
      logAudit('INVOICE_SERIES', 'SERIES_DELETED', target.seriesPrefix, 'PERMANENTLY_REMOVED', 'DELETE');
      return { success: true, message: `Invoice Series "${target.seriesPrefix}" removed.` };
    },
    [canEditMasters, cashierInvoiceSeriesMaster, saveMasterItems, logAudit]
  );

  const updateProformaSettings = useCallback(
    (settings: ProformaInvoiceSettings) => {
      if (!canEditMasters) return;
      setProformaSettings(settings);
      logAudit('SYSTEM', 'Proforma Invoice Settings Master', 'Previous Settings', 'Updated', 'UPDATE');
    },
    [canEditMasters, logAudit]
  );

  const fetchUnitAuditSnapshot = useCallback(
    async (targetUnitCode: string) => {
      const unitCode = targetUnitCode.toUpperCase();
      const todayDateStr = formatLocalDateStr(new Date());
      if (unitCode === activeUnitCode.toUpperCase() && unitCode !== 'ALL') {
        return {
          receipts: paymentReceipts,
          enquiries,
          nightAuditRecords,
          taxInvoices,
          activeBusinessDate,
        };
      }
      const localSaved = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(unitCode));
      return {
        receipts: localSaved?.paymentReceipts || [],
        enquiries: localSaved?.enquiries || [],
        nightAuditRecords: localSaved?.nightAuditRecords || [],
        taxInvoices: localSaved?.taxInvoices || [],
        activeBusinessDate: localSaved?.activeBusinessDate || todayDateStr,
      };
    },
    [activeUnitCode, paymentReceipts, enquiries, nightAuditRecords, taxInvoices, activeBusinessDate]
  );

  // Autonomous Multi-Unit Midnight Night Audit & Business Date Rollover Sweep
  const activeUnitStateRef = useRef({
    activeUnitCode,
    hydratedUnitCode,
    activeBusinessDate,
    enquiries,
    paymentReceipts,
    taxInvoices,
    nightAuditRecords,
  });
  useEffect(() => {
    activeUnitStateRef.current = {
      activeUnitCode,
      hydratedUnitCode,
      activeBusinessDate,
      enquiries,
      paymentReceipts,
      taxInvoices,
      nightAuditRecords,
    };
  }, [
    activeUnitCode,
    hydratedUnitCode,
    activeBusinessDate,
    enquiries,
    paymentReceipts,
    taxInvoices,
    nightAuditRecords,
  ]);

  const runMidnightRolloverSweep = useCallback(
    (options?: { isCatchUp?: boolean; targetTodayStr?: string }) => {
      if (!currentUser) return;
      const todayDateStr = options?.targetTodayStr || formatLocalDateStr(new Date());
      const nowIso = new Date().toISOString();
      const liveState = activeUnitStateRef.current;
      const activeNorm = (liveState.activeUnitCode || '').toUpperCase();

      const allRegisteredUnits = unitsRef.current;
      const rolledUnits: string[] = [];
      const sealedDatesSet = new Set<string>();
      let totalPendingFlagged = 0;
      let detectedMode: 'AUTO_MIDNIGHT' | 'AUTO_CATCHUP' = options?.isCatchUp
        ? 'AUTO_CATCHUP'
        : 'AUTO_MIDNIGHT';

      const newRecordsByUnit = new Map<string, NightAuditRecord[]>();

      allRegisteredUnits.forEach((unit) => {
        // Skip deactivated archived properties so historical ledgers remain frozen
        if (isPropertyReadOnlyArchive(unit)) return;
        const uCode = unit.code.toUpperCase();
        const isLiveActiveUnit =
          uCode === activeNorm && activeNorm !== 'ALL' && liveState.hydratedUnitCode === uCode;

        const savedSnap = readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(uCode)) || {};
        const unitActiveDate = isLiveActiveUnit
          ? liveState.activeBusinessDate
          : savedSnap.activeBusinessDate;

        // If a unit has no stored activeBusinessDate yet, initialize it to today cleanly
        if (!unitActiveDate) {
          if (!isLiveActiveUnit) {
            writeLocalJson(getLocalUnitStorageKey(uCode), {
              ...savedSnap,
              activeBusinessDate: todayDateStr,
            } satisfies LocalUnitSnapshot);
          }
          return;
        }

        const evalResult = evaluateMidnightRollover({
          unitCode: uCode,
          activeBusinessDate: unitActiveDate,
          todayDateStr,
          existingRecords: isLiveActiveUnit
            ? liveState.nightAuditRecords
            : savedSnap.nightAuditRecords || [],
          receipts: isLiveActiveUnit
            ? liveState.paymentReceipts
            : savedSnap.paymentReceipts || [],
          enquiries: isLiveActiveUnit ? liveState.enquiries : savedSnap.enquiries || [],
          taxInvoices: isLiveActiveUnit ? liveState.taxInvoices : savedSnap.taxInvoices || [],
          nowIso,
          isCatchUp: options?.isCatchUp,
        });

        if (!evalResult.didRollover) return;

        rolledUnits.push(uCode);
        evalResult.sealedDates.forEach((d) => sealedDatesSet.add(d));
        totalPendingFlagged += evalResult.totalPendingInvoicesFlagged;
        if (evalResult.mode === 'AUTO_CATCHUP') {
          detectedMode = 'AUTO_CATCHUP';
        }
        newRecordsByUnit.set(uCode, evalResult.newRecords);

        const rolloverAuditEntries: AuditLogEntry[] = evalResult.newRecords.map((rec) => ({
          id: `audit-rollover-${uCode}-${rec.date}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          unitCode: uCode,
          systemTimestamp: nowIso,
          refNo: rec.date,
          userId: 'SYSTEM_MIDNIGHT_AUDIT',
          fieldModified:
            rec.executionMode === 'AUTO_CATCHUP'
              ? `Auto Night Audit Catch-Up (${uCode})`
              : `Auto Midnight Night Audit (${uCode})`,
          previousValue: `Business Date ${rec.date} Open`,
          newValue: `Sealed ₹${rec.totalCollections.toLocaleString('en-IN')} · ${rec.pendingInvoiceCount || 0} Pending GST Flagged · Opened ${rec.generatedNextBusinessDate || todayDateStr}`,
          actionType: 'UPDATE',
        }));

        if (isLiveActiveUnit) {
          setNightAuditRecords(evalResult.updatedRecords);
          setActiveBusinessDate(evalResult.nextBusinessDate);
          if (rolloverAuditEntries.length > 0) {
            setAuditLogs((prev) => [...rolloverAuditEntries, ...prev]);
          }
          // Persist immediately unless Google Sheet primary storage is bound
          if (!propertySheetConfigsRef.current[uCode]?.activeSpreadsheetId) {
            writeLocalJson(getLocalUnitStorageKey(uCode), {
              ...savedSnap,
              activeBusinessDate: evalResult.nextBusinessDate,
              nightAuditRecords: evalResult.updatedRecords,
              auditLogs: [...rolloverAuditEntries, ...(savedSnap.auditLogs || [])],
            } satisfies LocalUnitSnapshot);
          }
        } else {
          writeLocalJson(getLocalUnitStorageKey(uCode), {
            ...savedSnap,
            activeBusinessDate: evalResult.nextBusinessDate,
            nightAuditRecords: evalResult.updatedRecords,
            auditLogs: [...rolloverAuditEntries, ...(savedSnap.auditLogs || [])],
          } satisfies LocalUnitSnapshot);
        }
      });

      // Keep consolidated ALL portfolio view in sync if active
      if (activeNorm === 'ALL' && rolledUnits.length > 0) {
        const addedRecords: NightAuditRecord[] = [];
        newRecordsByUnit.forEach((recs, uCode) => {
          recs.forEach((r) => addedRecords.push({ ...r, unitCode: uCode }));
        });
        if (addedRecords.length > 0) {
          setNightAuditRecords((prev) =>
            [...addedRecords, ...prev].sort((a, b) => b.date.localeCompare(a.date))
          );
        }
        setActiveBusinessDate(todayDateStr);
      }

      if (rolledUnits.length > 0) {
        const sortedSealedDates = Array.from(sealedDatesSet).sort();
        setLastRolloverEvent({
          id: `rollover-${todayDateStr}-${Date.now()}`,
          sealedDates: sortedSealedDates,
          newBusinessDate: todayDateStr,
          unitsRolledCount: rolledUnits.length,
          totalPendingInvoicesFlagged: totalPendingFlagged,
          mode: detectedMode,
          occurredAt: nowIso,
        });
      }
    },
    [currentUser]
  );

  // Trigger overnight catch-up rollover sweep once unit hydration completes
  const catchUpHydratedRef = useRef<string>('');
  useEffect(() => {
    if (!currentUser || !hydratedUnitCode) return;
    const todayDateStr = formatLocalDateStr(new Date());
    const key = `${currentUser.id}::${hydratedUnitCode}::${todayDateStr}`;
    if (catchUpHydratedRef.current === key) return;
    catchUpHydratedRef.current = key;
    runMidnightRolloverSweep({ isCatchUp: true, targetTodayStr: todayDateStr });
  }, [currentUser, hydratedUnitCode, runMidnightRolloverSweep]);

  // Live Midnight (00:00) Watcher: 15-second calendar check + exact next-midnight boundary timer
  useEffect(() => {
    if (!currentUser || !hydratedUnitCode) return;

    const checkBoundary = () => {
      const nowDateStr = formatLocalDateStr(new Date());
      if (activeBusinessDateRef.current < nowDateStr) {
        runMidnightRolloverSweep({ isCatchUp: false, targetTodayStr: nowDateStr });
      }
    };

    const intervalId = window.setInterval(checkBoundary, 15000);

    // Schedule exact wakeup 1 second past next local Midnight
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
      0
    );
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const midnightTimeoutId = window.setTimeout(checkBoundary, msUntilMidnight);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(midnightTimeoutId);
    };
  }, [currentUser, hydratedUnitCode, activeBusinessDate, runMidnightRolloverSweep]);

  const executeNightAudit = useCallback(
    (
      date: string,
      notes?: string,
      targetUnitCode?: string
    ): { success: boolean; message: string; record?: NightAuditRecord } => {
      const isSuperAdmin = currentUser?.role === 'SuperAdmin';
      const hasOverrideRight = Boolean(currentUser?.rights?.canOverrideNightAudit);
      if (!currentUser || (!isSuperAdmin && currentUser.role !== 'Admin' && !hasOverrideRight)) {
        return { success: false, message: 'Unauthorized. Please contact your Unit Admin to execute Night Audit freeze.' };
      }
      const cleanDate = (date || '').trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { success: false, message: 'Select a valid audit date (YYYY-MM-DD) before executing Night Audit.' };
      }

      const unitCode = (targetUnitCode || activeUnitCode).toUpperCase();
      if (!unitCode || unitCode === 'ALL') {
        return {
          success: false,
          message: 'Select a specific hotel property unit to execute Night Audit.',
        };
      }

      if (!isSuperAdmin) {
        const hasEditForTarget = Array.isArray(currentUser.editableUnits)
          ? currentUser.editableUnits.map((c) => c.toUpperCase()).includes(unitCode)
          : (currentUser.assignedUnitCode || '').toUpperCase() === unitCode;
        if (!hasEditForTarget) {
          return {
            success: false,
            message: `View-Only Property Access: Edit permission is required for Night Audit in unit ${unitCode}.`,
          };
        }
      }

      const isActiveTarget = unitCode === activeUnitCode.toUpperCase();
      const targetSnapshot = !isActiveTarget
        ? readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(unitCode))
        : null;
      const sourceAuditRecords = isActiveTarget
        ? nightAuditRecords
        : targetSnapshot?.nightAuditRecords || [];
      const existing = sourceAuditRecords.find((r) => r.date === cleanDate);
      if (existing) {
        return {
          success: false,
          message: `Night audit already sealed for unit ${unitCode} on date ${cleanDate} at ${new Date(existing.auditedAt).toLocaleString()}`,
        };
      }

      const sourceReceipts = isActiveTarget ? paymentReceipts : targetSnapshot?.paymentReceipts || [];
      const sourceEnquiries = isActiveTarget ? enquiries : targetSnapshot?.enquiries || [];
      const sourceInvoices = isActiveTarget ? taxInvoices : targetSnapshot?.taxInvoices || [];
      const summary = computeNightAuditDaySummary(
        cleanDate,
        sourceReceipts,
        sourceEnquiries,
        sourceInvoices
      );

      const record = buildNightAuditRecord({
        unitCode,
        date: cleanDate,
        summary,
        executionMode: 'MANUAL',
        auditedBy: currentUser.username,
        auditedByName: currentUser.name,
        notes,
        generatedNextBusinessDate: addCalendarDays(cleanDate, 1),
      });

      if (isActiveTarget) {
        setNightAuditRecords((prev) => [record, ...prev]);
      } else {
        writeLocalJson(getLocalUnitStorageKey(unitCode), {
          ...(targetSnapshot || {}),
          nightAuditRecords: [record, ...sourceAuditRecords],
        } satisfies LocalUnitSnapshot);
      }

      logAudit(
        cleanDate,
        `Night Audit Seal (${unitCode})`,
        'Open',
        `Sealed - Total: ₹${summary.totalCollections.toLocaleString('en-IN')} · Pending GST: ${record.pendingInvoiceCount || 0}`,
        'UPDATE'
      );
      return {
        success: true,
        message: `Night audit completed and date ${cleanDate} permanently sealed for unit ${unitCode}.`,
        record,
      };
    },
    [currentUser, activeUnitCode, nightAuditRecords, paymentReceipts, enquiries, taxInvoices, logAudit]
  );

  const isDateFrozen = useCallback(
    (date: string): boolean => nightAuditRecords.some((r) => r.date === date),
    [nightAuditRecords]
  );

  const voidTaxInvoice = useCallback(
    (
      invoiceId: string,
      reason: string
    ): { success: boolean; invoice?: TaxInvoice; message: string } => {
      if (!canEditActiveUnit) {
        return {
          success: false,
          message: `View-Only mode on ${activeUnitCode}. Switch to an editable property unit to void invoices.`,
        };
      }

      const trimmedReason = (reason || '').trim();
      let targetInvoice = taxInvoices.find((inv) => inv.id === invoiceId);
      if (!targetInvoice) {
        for (const enq of enquiries) {
          const embedded = (enq.invoices || []).find((inv) => inv.id === invoiceId);
          if (embedded) {
            targetInvoice = embedded;
            break;
          }
        }
      }

      const lockedByAudit = targetInvoice ? isDateFrozen(targetInvoice.invoiceDate) : false;
      const eligibility = evaluateVoidTaxInvoiceEligibility(targetInvoice, currentUser, {
        isDateLockedByNightAudit: lockedByAudit,
        reason: trimmedReason,
      });

      if (!eligibility.allowed || !targetInvoice) {
        return {
          success: false,
          message: eligibility.reason || 'Unable to void Tax Invoice.',
        };
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.name || currentUser?.username || 'Authorized Manager';
      const voidedInvoice: TaxInvoice = {
        ...targetInvoice,
        status: 'Void',
        voidReason: trimmedReason,
        voidedBy: actorName,
        voidedAt: nowIso,
      };

      setTaxInvoices((prev) => {
        const exists = prev.some((inv) => inv.id === voidedInvoice.id);
        return exists
          ? prev.map((inv) => (inv.id === voidedInvoice.id ? voidedInvoice : inv))
          : [voidedInvoice, ...prev];
      });

      setEnquiries((prev) =>
        prev.map((e) => {
          const matches =
            e.id === targetInvoice!.enquiryId ||
            (e.refNo && e.refNo === targetInvoice!.enquiryRefNo);
          if (!matches) return e;

          const existingInvoices = e.invoices || [];
          const hasMatch = existingInvoices.some((inv) => inv.id === voidedInvoice.id);
          const nextInvoices = hasMatch
            ? existingInvoices.map((inv) => (inv.id === voidedInvoice.id ? voidedInvoice : inv))
            : [voidedInvoice, ...existingInvoices];

          const stillHasActiveFinal = nextInvoices.some(
            (inv) => inv.invoiceType === 'Tax Invoice' && inv.status !== 'Void'
          );
          const paidAmt = e.advancePaidAmount ?? e.advanceAmount ?? 0;
          const billedAmt = e.finalBillValue ?? 0;
          const nextBalance = Math.max(0, Math.round(billedAmt - paidAmt));

          return {
            ...e,
            invoices: nextInvoices,
            balanceAmount: nextBalance,
            balanceDueAmount: nextBalance,
            ...(stillHasActiveFinal
              ? {}
              : {
                  finalInvoiceGeneratedAt: undefined,
                  finalInvoiceGeneratedBy: undefined,
                  finalStatus: (e.isFpPublished || e.fpReleased ? 'Published' : 'Confirmed') as FinalStatus,
                  status: 'Confirmed' as PipelineStage,
                }),
            updatedAt: nowIso,
            updatedBy: actorName,
          };
        })
      );

      logAudit(
        targetInvoice.enquiryRefNo,
        'TAX_INVOICE_VOIDED',
        `Invoice #${targetInvoice.invoiceNo} (${targetInvoice.status})`,
        `VOIDED by ${actorName} (${currentUser?.role || 'Staff'}). Reason: ${trimmedReason}`,
        'UPDATE'
      );

      return {
        success: true,
        invoice: voidedInvoice,
        message: `Tax Invoice #${targetInvoice.invoiceNo} marked VOID. Booking #${targetInvoice.enquiryRefNo} unlocked for re-billing.`,
      };
    },
    [canEditActiveUnit, activeUnitCode, taxInvoices, enquiries, isDateFrozen, currentUser, logAudit]
  );

  const reinstateEnquiry = useCallback(
    (
      enquiryId: string,
      reason: string
    ): { success: boolean; enquiry?: Enquiry; message: string } => {
      if (!canEditActiveUnit) {
        return {
          success: false,
          message: `View-Only mode on ${activeUnitCode}. Switch to an editable property unit to reinstate bookings.`,
        };
      }

      const trimmedReason = (reason || '').trim();
      const target = enquiries.find((e) => e.id === enquiryId);
      if (!target) {
        return { success: false, message: 'Booking record not found.' };
      }

      const hasVerifiedAdvance = Boolean(
        target.advanceVerificationStatus === 'Verified' ||
          target.advanceVerifiedAt ||
          target.btcAuthorized ||
          (target.paymentReceipts || []).some((r) => r.verificationStatus === 'Verified')
      );

      // Run live hall/date/session/turnaround conflict evaluation BEFORE allowing reinstatement
      const conflictCheck = evaluateBookingConflicts(
        {
          id: target.id,
          hallId: target.hallId,
          eventDate: target.eventDate,
          session: target.session,
          hallBookings: target.hallBookings,
          secondaryHalls: target.secondaryHalls,
          additionalSessions: target.additionalSessions,
          status: hasVerifiedAdvance ? 'Confirmed' : 'Portfolio Created',
          finalStatus: hasVerifiedAdvance ? 'Confirmed' : 'Tentative',
          isFpPublished: false,
          fpReleased: false,
        },
        enquiries,
        venues
      );

      const eligibility = evaluateReinstateBookingEligibility(
        target,
        currentUser,
        conflictCheck,
        trimmedReason
      );

      if (!eligibility.allowed) {
        return {
          success: false,
          message: eligibility.reason || 'Unable to reinstate booking.',
        };
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.name || currentUser?.username || 'Authorized Manager';
      const restoredFinalStatus: FinalStatus =
        target.isFpPublished || target.fpReleased
          ? 'Published'
          : eligibility.targetStatus === 'Confirmed'
          ? 'Confirmed'
          : 'Tentative';
      const restoredPipelineStage: PipelineStage =
        restoredFinalStatus === 'Published' || restoredFinalStatus === 'Confirmed'
          ? 'Confirmed'
          : target.proformaSentAt
          ? 'Quote Shared'
          : 'Portfolio Created';

      const reinstatedRecord: Enquiry = {
        ...target,
        status: restoredPipelineStage,
        finalStatus: restoredFinalStatus,
        reinstatedAt: nowIso,
        reinstatedBy: actorName,
        reinstatedReason: trimmedReason,
        updatedAt: nowIso,
        updatedBy: actorName,
      };

      setEnquiries((prev) =>
        prev.map((e) => (e.id === target.id ? reinstatedRecord : e))
      );

      logAudit(
        target.refNo,
        'BOOKING_REINSTATED',
        `${target.status} / ${target.finalStatus}`,
        `Reinstated to ${restoredFinalStatus} by ${actorName} (${currentUser?.role || 'Staff'}). Reason: ${trimmedReason}`,
        'RESTORE'
      );

      return {
        success: true,
        enquiry: reinstatedRecord,
        message: `Booking #${target.refNo} reinstated to ${restoredFinalStatus}.`,
      };
    },
    [canEditActiveUnit, activeUnitCode, enquiries, venues, currentUser, logAudit]
  );

  // Midnight Auto-Audit automatically seals yesterday at 00:00 (and via boot catch-up),
  // eliminating legacy morning Operational Quarantine friction.
  const isYesterdayQuarantined = useCallback((): boolean => {
    const todayDateStr = formatLocalDateStr(new Date());
    return activeBusinessDate < todayDateStr;
  }, [activeBusinessDate]);

  const canSeeConfidential = useMemo(
    () => canViewConfidentialData(currentUser),
    [currentUser]
  );

  const visibleEnquiries = useMemo(() => {
    if (!currentUser) return enquiries;
    if (!canSeeConfidential) {
      // Restricted roles (Collaborators + non-financial Commenters) may ONLY view Published bookings, fully redacted
      return enquiries
        .filter((e) => Boolean(e.isFpPublished || e.fpReleased))
        .map((e) => getRedactedEnquiry(e));
    }
    return enquiries;
  }, [enquiries, currentUser, canSeeConfidential, getRedactedEnquiry]);

  const safePaymentReceipts = useMemo(
    () => (canSeeConfidential ? paymentReceipts : []),
    [canSeeConfidential, paymentReceipts]
  );

  const safeTaxInvoices = useMemo(
    () => (canSeeConfidential ? taxInvoices : []),
    [canSeeConfidential, taxInvoices]
  );

  const safeCashierTallies = useMemo(
    () => (canSeeConfidential ? cashierTallies : []),
    [canSeeConfidential, cashierTallies]
  );

  const safeAuditLogs = useMemo(() => {
    if (canSeeConfidential) return auditLogs;
    const sensitiveAuditPattern =
      /rate|bill|advance|balance|tax|gst|payment|invoice|receipt|discount|foc|mobile|phone|email|billing|quotation|tally|amount|price|revenue/i;
    const publishedRefs = new Set(visibleEnquiries.map((e) => e.refNo));
    return auditLogs
      .filter((log) => !log.refNo || publishedRefs.has(log.refNo) || !/^([A-Z]{2}\d{2}-|ENQ)/i.test(log.refNo))
      .map((log) => {
        const isSensitive =
          sensitiveAuditPattern.test(log.fieldChanged || '') ||
          sensitiveAuditPattern.test(log.previousValue || '') ||
          sensitiveAuditPattern.test(log.newValue || '') ||
          /₹|\bINR\b|@|\+91|\b\d{10}\b/i.test(`${log.previousValue || ''} ${log.newValue || ''}`);
        if (!isSensitive) return log;
        return {
          ...log,
          previousValue: REDACTED_TEXT,
          newValue: REDACTED_TEXT,
        };
      });
  }, [canSeeConfidential, auditLogs, visibleEnquiries]);

  // Live 30-second clock powering Automated SLA Countdown Timers & Escalations
  const [slaClockNow, setSlaClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setSlaClockNow(new Date()), 30000);
    return () => clearInterval(interval);
  }, []);

  const isCurrentUserManager = useMemo(() => isManagerLevelUser(currentUser), [currentUser]);

  // Keep server-side real-time reservation lock registry synchronized with active unit bookings & partition graph
  useEffect(() => {
    if (!currentUser || !activeUnitCode || activeUnitCode.toUpperCase() === 'ALL') return;
    void syncUnitReservationsToServer(activeUnitCode, currentUser, enquiries, venues);
  }, [activeUnitCode, currentUser, enquiries, venues]);

  // Manager-only automated SLA & Post-Publish Re-Acknowledgment Alert Feed
  const managerAlerts = useMemo(
    () => computeManagerAlertsForUnit(visibleEnquiries, currentUser, slaClockNow),
    [visibleEnquiries, currentUser, slaClockNow]
  );

  // Deduplicated automated SLA & T-24h Escalation broadcast emitter into Operations Chat (Manager-only)
  useEffect(() => {
    if (!currentUser || !activeUnitCode || activeUnitCode.toUpperCase() === 'ALL') return;
    if (enquiries.length === 0) return;

    const ledgerKey = `venuq_sla_broadcasts_v1_${activeUnitCode.toUpperCase()}`;
    const sentKeys = new Set<string>(readLocalJson<string[]>(ledgerKey) || []);
    const newlyTriggered: ChatMessage[] = [];
    const nowIso = slaClockNow.toISOString();

    enquiries.forEach((enq) => {
      const sla = evaluateBookingSLA(enq, slaClockNow);
      if (sla.isCancelled || sla.isCompleted) return;

      sla.activeTriggeredCheckpoints.forEach((cp) => {
        const dedupKey = `${enq.id}::${cp.id}::${enq.eventDate}`;
        if (sentKeys.has(dedupKey)) return;
        sentKeys.add(dedupKey);

        const isEscalation = cp.id === 'T_24H_ESCALATION';
        newlyTriggered.push({
          id: `sla-${cp.id}-${enq.id}-${Date.now()}`,
          unitCode: activeUnitCode.toUpperCase(),
          channel: '#all-banquet-ops',
          senderId: 'system-sla-engine',
          senderName: isEscalation
            ? 'SLA ESCALATION · T-24H UN-PUBLISHED'
            : `AUTOMATED SLA · ${cp.offsetLabel.toUpperCase()}`,
          senderRole: 'Admin',
          senderDept: cp.targetDepartments[0] || 'MANAGEMENT',
          text: isEscalation
            ? `T-24H ESCALATION (GM & SALES_MGR): Confirmed booking #${enq.refNo} — ${enq.guestName} (${enq.hallName}, ${enq.eventDate} ${enq.session}, ${sla.countdownLabel}) is still NOT Published. Publish the Function Prospectus immediately.`
            : `${cp.offsetLabel} SLA (${sla.countdownLabel}) — Ref #${enq.refNo} · ${enq.guestName} (${enq.hallName}, ${enq.eventDate} ${enq.session}): ${cp.description}`,
          timestamp: nowIso,
          managerOnly: true,
          alertCategory: isEscalation ? 'SLA_ESCALATION' : 'SLA_REMINDER',
          enquiryId: enq.id,
          enquiryRefNo: enq.refNo,
          targetDepartments: cp.targetDepartments,
        });
      });
    });

    if (newlyTriggered.length > 0) {
      writeLocalJson(ledgerKey, Array.from(sentKeys));
      setChatMessages((prev) => [...prev, ...newlyTriggered]);
      if (isCurrentUserManager) {
        setUnreadChatCount((prev) => prev + newlyTriggered.length);
      }
    }
  }, [enquiries, slaClockNow, activeUnitCode, currentUser, isCurrentUserManager]);

  // Scope Operations Chat messages so Manager-only SLA & FP Updated broadcasts appear exclusively to Manager-level IDs
  const visibleChatMessages = useMemo(() => {
    if (isCurrentUserManager) return chatMessages.filter(msg => msg.alertCategory !== "FP_REACK");
    return chatMessages.filter((msg) => !msg.managerOnly && msg.alertCategory !== "FP_REACK");
  }, [chatMessages, isCurrentUserManager]);

  const safeUnreadChatCount = useMemo(() => {
    if (isCurrentUserManager) return unreadChatCount;
    return Math.min(unreadChatCount, visibleChatMessages.length);
  }, [isCurrentUserManager, unreadChatCount, visibleChatMessages.length]);

  // ============================================================================
  // SILENT 10-SECOND BACKEND GOOGLE SHEETS ENGINE (TIER 1 SUPERADMIN ONLY)
  // Zero browser OAuth popups, zero direct browser calls to Google APIs,
  // strict in-flight mutex lock, dirty-tab writes, stale-snapshot guard, and
  // exponential backoff on transient Apps Script quota/busy responses.
  // ============================================================================
  const [bridgeStatus, setBridgeStatus] = useState<StorageBridgeStatus>({
    configured: false,
    source: 'unconfigured',
    syncIntervalMs: 10000,
    lastHealthCheckAt: null,
    lastHealthOk: false,
  });
  const [bridgeSyncHealth, setBridgeSyncHealth] = useState<'idle' | 'syncing' | 'backing_off' | 'error'>('idle');
  const [bridgeBackoffUntil, setBridgeBackoffUntil] = useState<number | null>(null);
  const [bridgeConsecutiveFailures, setBridgeConsecutiveFailures] = useState<number>(0);
  const [sheetSyncError, setSheetSyncError] = useState<string | null>(null);
  const [pendingDirtyTabs, setPendingDirtyTabs] = useState<SheetTabName[]>([]);

  const syncInFlightRef = useRef<boolean>(false);
  const backoffUntilRef = useRef<number>(0);
  const consecutiveFailuresRef = useRef<number>(0);
  const pendingDirtyTabsRef = useRef<SheetTabName[]>([]);
  useEffect(() => {
    pendingDirtyTabsRef.current = pendingDirtyTabs;
  }, [pendingDirtyTabs]);

  const activeUnitSheetConfig = useMemo(() => {
    const code = activeUnitCode.toUpperCase();
    if (!code || code === 'ALL') return undefined;
    return propertySheetConfigs[code];
  }, [propertySheetConfigs, activeUnitCode]);

  const clearSheetSyncError = useCallback(() => setSheetSyncError(null), []);

  const refreshBridgeStatus = useCallback(async (): Promise<StorageBridgeStatus> => {
    const status = await fetchStorageBridgeStatus(currentUser?.role);
    setBridgeStatus(status);
    return status;
  }, [currentUser?.role]);

  useEffect(() => {
    void refreshBridgeStatus();
  }, [refreshBridgeStatus]);

  // Build current UnitSheetPayload snapshot for the active unit (or specified unit)
  const buildCurrentUnitSheetPayload = useCallback(
    (unitCode: string, sheetConfigOverride?: PropertySheetConfig): UnitSheetPayload => {
      const normCode = unitCode.toUpperCase();
      const targetUnit =
        unitsRef.current.find((u) => u.code.toUpperCase() === normCode) || activeUnit;
      const todayIso = formatDateYYYYMMDD();
      const cfg =
        sheetConfigOverride ||
        propertySheetConfigsRef.current[normCode] || {
          unitCode: normCode,
          storageMode: 'GOOGLE_SHEET_TRIAL',
          trialStartDate: todayIso,
          sheetYearStartDate: todayIso,
          yearlySheetName: getYearlySheetTitle(targetUnit.name, todayIso),
          localRevision: 0,
          lastSyncedRevision: 0,
          activeYearMonth: getYearMonthString(),
          activeSpreadsheetId: '',
          activeSpreadsheetUrl: '',
          activeSpreadsheetTitle: getYearlySheetTitle(targetUnit.name, todayIso),
          autoRolloverOnFirst: false,
          assignedBy: currentUser?.username || 'system',
          assignedAt: new Date().toISOString(),
          monthlyArchive: [],
        };

      const isActive = normCode === activeUnitCode.toUpperCase();
      const fallbackSnap = !isActive
        ? readLocalJson<LocalUnitSnapshot>(getLocalUnitStorageKey(normCode))
        : null;
      const unitUsersList = localUsersRef.current.filter(
        (u) => u.role === 'SuperAdmin' || (u.assignedUnitCode || '').toUpperCase() === normCode
      );

      return {
        unit: targetUnit,
        sheetConfig: cfg,
        venues: isActive ? venues : fallbackSnap?.venues || [],
        enquiries: isActive ? enquiries : fallbackSnap?.enquiries || [],
        paymentReceipts: isActive ? paymentReceipts : fallbackSnap?.paymentReceipts || [],
        taxInvoices: isActive ? taxInvoices : fallbackSnap?.taxInvoices || [],
        cashierTallies: isActive ? cashierTallies : fallbackSnap?.cashierTallies || [],
        nightAuditRecords: isActive ? nightAuditRecords : fallbackSnap?.nightAuditRecords || [],
        auditLogs: isActive ? auditLogs : fallbackSnap?.auditLogs || [],
        chatMessages: isActive ? chatMessages : fallbackSnap?.chatMessages || [],
        menuPackages: isActive ? menuPackages : fallbackSnap?.menuPackages || INITIAL_MENU_PACKAGES,
        menuCoursesMaster: isActive ? menuCoursesMaster : fallbackSnap?.menuCoursesMaster || DEFAULT_MENU_COURSES_MASTER,
        inclusionsMaster: isActive ? inclusionsMaster : fallbackSnap?.inclusionsMaster || INITIAL_INCLUSIONS_MASTER,
        eventTypesMaster: isActive ? eventTypesMaster : fallbackSnap?.eventTypesMaster || INITIAL_EVENT_TYPES_MASTER,
        corporateClients: isActive ? corporateClients : fallbackSnap?.corporateClients || [],
        leadSourcesMaster: isActive ? leadSourcesMaster : fallbackSnap?.leadSourcesMaster || INITIAL_LEAD_SOURCES_MASTER,
        accountHandlers: isActive ? accountHandlers : fallbackSnap?.accountHandlers || [],
        settlementModesMaster: isActive ? settlementModesMaster : fallbackSnap?.settlementModesMaster || INITIAL_SETTLEMENT_MODES,
        cashierInvoiceSeriesMaster: isActive
          ? cashierInvoiceSeriesMaster
          : fallbackSnap?.cashierInvoiceSeriesMaster || INITIAL_CASHIER_INVOICE_SERIES,
        quotationSettings: isActive
          ? quotationSettings
          : fallbackSnap?.quotationSettings || getPersonalizedQuotationSettings(targetUnit),
        proformaSettings: isActive
          ? proformaSettings
          : fallbackSnap?.proformaSettings || getPersonalizedProformaSettings(targetUnit),
        startupImage: isActive ? startupImage : fallbackSnap?.startupImage || DEFAULT_STARTUP_IMAGE,
        sessionSlotsConfig: isActive ? sessionSlotsConfig : fallbackSnap?.sessionSlotsConfig || DEFAULT_SESSION_SLOTS_CONFIG,
        dropdownClassifications: isActive
          ? dropdownClassifications
          : fallbackSnap?.dropdownClassifications || DEFAULT_DROPDOWN_CLASSIFICATIONS,
        billingTariffRules: isActive ? billingTariffRules : fallbackSnap?.billingTariffRules || DEFAULT_BILLING_TARIFF_RULES,
        beoPresets: isActive ? beoPresets : fallbackSnap?.beoPresets || DEFAULT_BEO_PRESETS,
        muhurthamDates: isActive ? muhurthamDates : fallbackSnap?.muhurthamDates || getInitialMuhurthamDates(),
        erpMasters: isActive ? erpMasters : fallbackSnap?.erpMasters || DEFAULT_ERP_MASTERS,
        unitUsers: unitUsersList,
        roleTemplates,
      };
    },
    [
      activeUnit,
      activeUnitCode,
      currentUser?.username,
      venues,
      enquiries,
      paymentReceipts,
      taxInvoices,
      cashierTallies,
      nightAuditRecords,
      auditLogs,
      chatMessages,
      menuPackages,
      menuCoursesMaster,
      inclusionsMaster,
      eventTypesMaster,
      corporateClients,
      leadSourcesMaster,
      accountHandlers,
      settlementModesMaster,
      cashierInvoiceSeriesMaster,
      quotationSettings,
      proformaSettings,
      startupImage,
      sessionSlotsConfig,
      dropdownClassifications,
      billingTariffRules,
      beoPresets,
      muhurthamDates,
      erpMasters,
      roleTemplates,
    ]
  );

  // Per-tab lightweight change fingerprints for dirty-tab detection
  const syncedTabFingerprintsRef = useRef<Partial<Record<SheetTabName, string>>>({});
  const suppressDirtyTrackingRef = useRef<boolean>(false);

  const computeTabFingerprints = useCallback((): Record<SheetTabName, string> => {
    const code = activeUnitCode.toUpperCase();
    const unitUsersOnly = localUsers.filter(
      (u) => u.role === 'SuperAdmin' || (u.assignedUnitCode || '').toUpperCase() === code
    );
    return {
      MonthlyRegistry: JSON.stringify(propertySheetConfigs[code] || {}),
      Enquiries: JSON.stringify(enquiries),
      PaymentReceipts: JSON.stringify(paymentReceipts),
      TaxInvoices: JSON.stringify(taxInvoices),
      CashierTallies: JSON.stringify(cashierTallies),
      NightAudit: JSON.stringify(nightAuditRecords),
      AuditLogs: JSON.stringify(auditLogs),
      InternalChat: JSON.stringify(chatMessages),
      Venues: JSON.stringify(venues),
      MenuMasters: JSON.stringify({ menuPackages, menuCoursesMaster }),
      OperationalMasters: JSON.stringify({
        sessionSlotsConfig,
        inclusionsMaster,
        eventTypesMaster,
        dropdownClassifications,
        beoPresets,
        muhurthamDates,
        billingTariffRules,
        erpMasters,
        startupImage,
      }),
      CommercialMasters: JSON.stringify({
        corporateClients,
        leadSourcesMaster,
        accountHandlers,
        settlementModesMaster,
        cashierInvoiceSeriesMaster,
        quotationSettings,
        proformaSettings,
      }),
      UnitStaff: JSON.stringify({ unitUsersOnly, roleTemplates }),
    };
  }, [
    activeUnitCode,
    propertySheetConfigs,
    enquiries,
    paymentReceipts,
    taxInvoices,
    cashierTallies,
    nightAuditRecords,
    auditLogs,
    chatMessages,
    venues,
    menuPackages,
    menuCoursesMaster,
    sessionSlotsConfig,
    inclusionsMaster,
    eventTypesMaster,
    dropdownClassifications,
    beoPresets,
    muhurthamDates,
    billingTariffRules,
    erpMasters,
    startupImage,
    corporateClients,
    leadSourcesMaster,
    accountHandlers,
    settlementModesMaster,
    cashierInvoiceSeriesMaster,
    quotationSettings,
    proformaSettings,
    localUsers,
    roleTemplates,
  ]);

  // Track dirty tabs per property whenever local state changes
  const lastTrackedUnitRef = useRef<string>('');
  useEffect(() => {
    const code = activeUnitCode.toUpperCase();
    if (!code || code === 'ALL' || hydratedUnitCode !== code) return;
    const currentFp = computeTabFingerprints();
    if (lastTrackedUnitRef.current !== code || suppressDirtyTrackingRef.current) {
      syncedTabFingerprintsRef.current = currentFp;
      lastTrackedUnitRef.current = code;
      suppressDirtyTrackingRef.current = false;
      setPendingDirtyTabs([]);
      return;
    }

    const dirty: SheetTabName[] = [];
    (ALL_SHEET_TABS as SheetTabName[]).forEach((tab) => {
      if (tab === 'MonthlyRegistry') return;
      if (syncedTabFingerprintsRef.current[tab] !== currentFp[tab]) {
        dirty.push(tab);
      }
    });
    setPendingDirtyTabs(dirty);
  }, [activeUnitCode, hydratedUnitCode, computeTabFingerprints]);

  const recordSyncFailure = useCallback((err: unknown): string => {
    const msg = (err as Error)?.message || 'Silent Google Sheets sync cycle encountered a transient error.';
    const nextFailures = consecutiveFailuresRef.current + 1;
    consecutiveFailuresRef.current = nextFailures;
    setBridgeConsecutiveFailures(nextFailures);

    const delayMs = computeSyncBackoffDelayMs(nextFailures, 10000, 160000);
    const retryAt = Date.now() + delayMs;
    backoffUntilRef.current = retryAt;
    setBridgeBackoffUntil(retryAt);

    const isRetryable = err instanceof GoogleSheetsApiError ? Boolean(err.retryable) : true;
    setBridgeSyncHealth(isRetryable ? 'backing_off' : 'error');
    setSheetSyncError(msg);
    return msg;
  }, []);

  const clearSyncBackoff = useCallback(() => {
    consecutiveFailuresRef.current = 0;
    backoffUntilRef.current = 0;
    setBridgeConsecutiveFailures(0);
    setBridgeBackoffUntil(null);
    setSheetSyncError(null);
    setBridgeSyncHealth('idle');
  }, []);

  const applyHydratedUnitState = useCallback(
    (code: string, hydrated: Awaited<ReturnType<typeof bridgeReadUnitTabs>>) => {
      if (code !== activeUnitCode.toUpperCase()) return;
      suppressDirtyTrackingRef.current = true;
      if (hydrated.venues) setVenues(hydrated.venues);
      if (hydrated.enquiries) setEnquiries(hydrated.enquiries);
      if (hydrated.paymentReceipts) setPaymentReceipts(hydrated.paymentReceipts);
      if (hydrated.taxInvoices) setTaxInvoices(hydrated.taxInvoices);
      if (hydrated.cashierTallies) setCashierTallies(hydrated.cashierTallies);
      if (hydrated.nightAuditRecords) setNightAuditRecords(hydrated.nightAuditRecords);
      if (hydrated.auditLogs) setAuditLogs(hydrated.auditLogs);
      if (hydrated.chatMessages) setChatMessages(hydrated.chatMessages);
      if (hydrated.menuPackages) setMenuPackages(hydrated.menuPackages);
      if (hydrated.menuCoursesMaster) setMenuCoursesMaster(hydrated.menuCoursesMaster);
      if (hydrated.inclusionsMaster) setInclusionsMaster(hydrated.inclusionsMaster);
      if (hydrated.eventTypesMaster) setEventTypesMaster(hydrated.eventTypesMaster);
      if (hydrated.corporateClients) setCorporateClients(hydrated.corporateClients);
      if (hydrated.leadSourcesMaster) setLeadSourcesMaster(hydrated.leadSourcesMaster);
      if (hydrated.accountHandlers) setAccountHandlers(hydrated.accountHandlers);
      if (hydrated.settlementModesMaster) setSettlementModesMaster(hydrated.settlementModesMaster);
      if (hydrated.cashierInvoiceSeriesMaster) setCashierInvoiceSeriesMaster(hydrated.cashierInvoiceSeriesMaster);
      if (hydrated.quotationSettings) setQuotationSettings(hydrated.quotationSettings);
      if (hydrated.proformaSettings) setProformaSettings(hydrated.proformaSettings);
      if (hydrated.startupImage) setStartupImage(hydrated.startupImage);
      if (hydrated.sessionSlotsConfig) setSessionSlotsConfig(hydrated.sessionSlotsConfig);
      if (hydrated.dropdownClassifications) setDropdownClassifications(hydrated.dropdownClassifications);
      if (hydrated.billingTariffRules) setBillingTariffRules(hydrated.billingTariffRules);
      if (hydrated.beoPresets) setBeoPresets(hydrated.beoPresets);
      if (hydrated.muhurthamDates) setMuhurthamDates(hydrated.muhurthamDates);
      if (hydrated.erpMasters) setErpMasters(hydrated.erpMasters);
      if (hydrated.roleTemplates && hydrated.roleTemplates.length > 0) {
        setRoleTemplates(hydrated.roleTemplates);
      }
      if (hydrated.unitUsers && hydrated.unitUsers.length > 0) {
        setLocalUsers((prev) => {
          const byId = new Map<string, UserAccount>();
          prev.forEach((u) => byId.set(u.id, u));
          hydrated.unitUsers!.forEach((sheetUser) => {
            if (sheetUser.role !== 'SuperAdmin') {
              byId.set(sheetUser.id, ensureUserRights(sheetUser));
            }
          });
          return Array.from(byId.values());
        });
      }
    },
    [activeUnitCode]
  );

  // SuperAdmin-only: configure backend bridge URL & shared secret
  const configureStorageBridge = useCallback(
    async (bridgeUrl: string, bridgeSecret?: string): Promise<{ success: boolean; message: string }> => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      try {
        const res = await saveStorageBridgeConfig(bridgeUrl, bridgeSecret, currentUser.role);
        await refreshBridgeStatus();
        clearSyncBackoff();
        return {
          success: true,
          message: `Backend Google Sheets bridge verified & connected (${res.maskedUrl || 'Active'}). Silent 10-second sync is now running.`,
        };
      } catch (err) {
        const msg = (err as Error)?.message || 'Failed to verify Google Apps Script bridge.';
        setSheetSyncError(msg);
        return { success: false, message: msg };
      }
    },
    [currentUser?.role, refreshBridgeStatus, clearSyncBackoff]
  );

  const disconnectStorageBridge = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    if (currentUser?.role !== 'SuperAdmin') {
      return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
    }
    try {
      await disconnectStorageBridgeOnServer(currentUser.role);
      await refreshBridgeStatus();
      clearSyncBackoff();
      return { success: true, message: 'Disconnected runtime Google Sheets bridge.' };
    } catch (err) {
      return { success: false, message: (err as Error)?.message || 'Failed to disconnect bridge.' };
    }
  }, [currentUser?.role, refreshBridgeStatus, clearSyncBackoff]);

  // Provision (or ensure) a 1-year property Google Sheet named `<Property Name> DD.MM.YYYY`
  const provisionYearlySheetForUnit = useCallback(
    async (
      unitCode: string,
      options?: { silent?: boolean }
    ): Promise<{ success: boolean; message: string; config?: PropertySheetConfig }> => {
      const normCode = unitCode.trim().toUpperCase();
      if (!options?.silent && currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const targetUnit = unitsRef.current.find((u) => u.code.toUpperCase() === normCode);
      if (!targetUnit) {
        return { success: false, message: `Property unit ${normCode} not found.` };
      }

      const existingCfg = propertySheetConfigsRef.current[normCode];
      const todayIso = formatDateYYYYMMDD();
      const startIso = existingCfg?.sheetYearStartDate || existingCfg?.trialStartDate || todayIso;
      const expectedTitle = getYearlySheetTitle(targetUnit.name, startIso);

      try {
        const ensured = await bridgeEnsureYearlySheet(targetUnit.name, startIso, {
          existingSpreadsheetId: existingCfg?.activeSpreadsheetId || undefined,
          manualTrigger: !options?.silent,
          actorRole: currentUser?.role,
        });
        const nowIso = new Date().toISOString();
        const nextRev = (existingCfg?.localRevision || 0) + 1;
        const archiveEntry: MonthlySheetEntry = {
          yearMonth: startIso.slice(0, 7),
          spreadsheetId: ensured.spreadsheetId,
          spreadsheetUrl: ensured.spreadsheetUrl || buildSpreadsheetUrl(ensured.spreadsheetId),
          title: ensured.title || expectedTitle,
          createdAt: nowIso,
          createdBy: currentUser?.username || 'SuperAdmin',
          status: 'Active',
        };
        const nextConfig: PropertySheetConfig = {
          ...(existingCfg || {}),
          unitCode: normCode,
          storageMode: existingCfg?.storageMode || 'GOOGLE_SHEET_TRIAL',
          trialStartDate: existingCfg?.trialStartDate || startIso,
          sheetYearStartDate: startIso,
          yearlySheetName: ensured.title || expectedTitle,
          localRevision: nextRev,
          lastSyncedRevision: nextRev,
          lastModifiedAt: nowIso,
          activeYearMonth: getYearMonthString(),
          activeSpreadsheetId: ensured.spreadsheetId,
          activeSpreadsheetUrl: ensured.spreadsheetUrl || buildSpreadsheetUrl(ensured.spreadsheetId),
          activeSpreadsheetTitle: ensured.title || expectedTitle,
          autoRolloverOnFirst: false,
          assignedBy: currentUser?.username || 'SuperAdmin',
          assignedAt: existingCfg?.assignedAt || nowIso,
          lastSyncedAt: nowIso,
          lastPulledAt: nowIso,
          monthlyArchive: [
            ...(existingCfg?.monthlyArchive || []).filter((e) => e.spreadsheetId !== ensured.spreadsheetId),
            archiveEntry,
          ],
        };

        // Seed all 13 tabs into the newly created yearly sheet
        const payload = buildCurrentUnitSheetPayload(normCode, nextConfig);
        await bridgeWriteUnitTabs(ensured.spreadsheetId, ALL_SHEET_TABS, payload);

        setPropertySheetConfigs((prev) => ({
          ...prev,
          [normCode]: nextConfig,
        }));
        propertySheetConfigsRef.current = {
          ...propertySheetConfigsRef.current,
          [normCode]: nextConfig,
        };
        if (normCode === activeUnitCode.toUpperCase()) {
          syncedTabFingerprintsRef.current = computeTabFingerprints();
          setPendingDirtyTabs([]);
        }
        clearSyncBackoff();
        return {
          success: true,
          config: nextConfig,
          message: `Yearly Google Sheet "${nextConfig.yearlySheetName}" provisioned & synced across all 13 tabs.`,
        };
      } catch (err) {
        const msg = recordSyncFailure(err);
        return { success: false, message: msg };
      }
    },
    [
      currentUser?.role,
      currentUser?.username,
      buildCurrentUnitSheetPayload,
      activeUnitCode,
      computeTabFingerprints,
      clearSyncBackoff,
      recordSyncFailure,
    ]
  );

  // Core silent 10-second bidirectional sync step (with overlap lock, dirty-tab writes & stale-snapshot guard)
  const executeSilentBridgeSyncCycle = useCallback(
    async (unitCodeOverride?: string, forceAllTabs = false): Promise<{ success: boolean; message: string }> => {
      const code = (unitCodeOverride || activeUnitCode).toUpperCase();
      if (!code || code === 'ALL') {
        return { success: false, message: 'Select a specific property unit to sync.' };
      }
      if (!bridgeStatus.configured) {
        return { success: false, message: 'Backend Google Sheets bridge is not configured yet.' };
      }
      if (syncInFlightRef.current) {
        return { success: true, message: 'Sync already in progress (overlap prevented).' };
      }
      if (!forceAllTabs && backoffUntilRef.current > Date.now()) {
        return { success: false, message: 'Waiting for retry backoff window before next sync attempt.' };
      }

      syncInFlightRef.current = true;
      setBridgeSyncHealth('syncing');
      try {
        let cfg = propertySheetConfigsRef.current[code];

        // Auto-provision 1-year sheet `<Property Name> DD.MM.YYYY` on first sync
        if (!cfg?.activeSpreadsheetId) {
          const prov = await provisionYearlySheetForUnit(code, { silent: true });
          if (!prov.success || !prov.config) {
            return { success: false, message: prov.message };
          }
          cfg = prov.config;
          return { success: true, message: prov.message };
        }

        const dirtyTabs = code === activeUnitCode.toUpperCase() ? pendingDirtyTabsRef.current : [];
        const shouldWrite = forceAllTabs || dirtyTabs.length > 0;

        if (shouldWrite) {
          const tabsToWrite: SheetTabName[] = forceAllTabs
            ? ALL_SHEET_TABS
            : Array.from(new Set<SheetTabName>([...dirtyTabs, 'MonthlyRegistry']));
          const nowIso = new Date().toISOString();
          const nextRev = (cfg.localRevision || 0) + 1;
          const updatedCfg: PropertySheetConfig = {
            ...cfg,
            localRevision: nextRev,
            lastSyncedRevision: nextRev,
            lastModifiedAt: nowIso,
            lastSyncedAt: nowIso,
          };
          const payload = buildCurrentUnitSheetPayload(code, updatedCfg);
          const { writtenTabs, totalRowsWritten } = await bridgeWriteUnitTabs(
            cfg.activeSpreadsheetId,
            tabsToWrite,
            payload
          );

          setPropertySheetConfigs((prev) => ({ ...prev, [code]: updatedCfg }));
          propertySheetConfigsRef.current = { ...propertySheetConfigsRef.current, [code]: updatedCfg };

          if (code === activeUnitCode.toUpperCase()) {
            syncedTabFingerprintsRef.current = computeTabFingerprints();
            setPendingDirtyTabs([]);
          }
          clearSyncBackoff();
          return {
            success: true,
            message: `Synced ${writtenTabs.length} tab(s) (${totalRowsWritten} rows) to "${cfg.yearlySheetName || cfg.activeSpreadsheetTitle}".`,
          };
        }

        // Clean local state -> read remote and only hydrate if remote is strictly newer (no clobbering)
        const hydrated = await bridgeReadUnitTabs(cfg.activeSpreadsheetId, ALL_SHEET_TABS);
        const nowIso = new Date().toISOString();
        const remoteLastModified = hydrated.sheetConfig?.lastModifiedAt || hydrated.sheetConfig?.lastSyncedAt;
        const canApplyRemote = shouldApplyRemoteSnapshot(
          cfg.lastModifiedAt || cfg.lastSyncedAt,
          remoteLastModified,
          pendingDirtyTabsRef.current.length > 0
        );

        if (canApplyRemote) {
          applyHydratedUnitState(code, hydrated);
        }

        const refreshedCfg: PropertySheetConfig = {
          ...cfg,
          lastPulledAt: nowIso,
          ...(canApplyRemote && remoteLastModified ? { lastModifiedAt: remoteLastModified } : {}),
        };
        setPropertySheetConfigs((prev) => ({ ...prev, [code]: refreshedCfg }));
        propertySheetConfigsRef.current = { ...propertySheetConfigsRef.current, [code]: refreshedCfg };
        clearSyncBackoff();
        return {
          success: true,
          message: canApplyRemote
            ? `Pulled newer changes from "${cfg.yearlySheetName || cfg.activeSpreadsheetTitle}".`
            : `Checked "${cfg.yearlySheetName || cfg.activeSpreadsheetTitle}" — already up to date.`,
        };
      } catch (err) {
        const msg = recordSyncFailure(err);
        return { success: false, message: msg };
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [
      activeUnitCode,
      bridgeStatus.configured,
      provisionYearlySheetForUnit,
      buildCurrentUnitSheetPayload,
      computeTabFingerprints,
      clearSyncBackoff,
      applyHydratedUnitState,
      recordSyncFailure,
    ]
  );

  const syncUnitViaBridgeNow = useCallback(
    async (unitCodeOverride?: string): Promise<{ success: boolean; message: string }> => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      return executeSilentBridgeSyncCycle(unitCodeOverride, true);
    },
    [currentUser?.role, executeSilentBridgeSyncCycle]
  );

  // Silent 10-second background auto-sync loop (runs invisibly for all sessions once SuperAdmin connects bridge)
  const silentSyncCallbackRef = useRef(executeSilentBridgeSyncCycle);
  useEffect(() => {
    silentSyncCallbackRef.current = executeSilentBridgeSyncCycle;
  }, [executeSilentBridgeSyncCycle]);

  useEffect(() => {
    const code = activeUnitCode.toUpperCase();
    if (!bridgeStatus.configured || !currentUser || !code || code === 'ALL' || hydratedUnitCode !== code) {
      return;
    }
    const intervalMs = Math.max(10000, Number(bridgeStatus.syncIntervalMs || 10000));
    const timer = window.setInterval(() => {
      void silentSyncCallbackRef.current(code, false);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [bridgeStatus.configured, bridgeStatus.syncIntervalMs, currentUser, activeUnitCode, hydratedUnitCode]);

  const updatePropertyTrialStartDate = useCallback(
    (unitCode: string, trialStartDateIso: string): { success: boolean; message: string } => {
      if (currentUser?.role !== 'SuperAdmin') {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const targetUnit = unitsRef.current.find((u) => u.code.toUpperCase() === normCode);
      if (!targetUnit) return { success: false, message: `Property ${normCode} not found.` };
      const cleanDate = trialStartDateIso.trim().slice(0, 10);
      const existing = propertySheetConfigsRef.current[normCode];
      const nextTitle = getYearlySheetTitle(targetUnit.name, cleanDate);
      const nextCfg: PropertySheetConfig = {
        ...(existing || {
          unitCode: normCode,
          activeYearMonth: cleanDate.slice(0, 7),
          activeSpreadsheetId: '',
          activeSpreadsheetUrl: '',
          activeSpreadsheetTitle: nextTitle,
          autoRolloverOnFirst: false,
          assignedBy: currentUser.username,
          assignedAt: new Date().toISOString(),
          monthlyArchive: [],
        }),
        storageMode: existing?.storageMode || 'GOOGLE_SHEET_TRIAL',
        trialStartDate: cleanDate,
        sheetYearStartDate: existing?.sheetYearStartDate || cleanDate,
        yearlySheetName: existing?.activeSpreadsheetId ? existing.yearlySheetName || nextTitle : nextTitle,
        firebaseReminderDismissedAt: undefined,
      };
      setPropertySheetConfigs((prev) => ({ ...prev, [normCode]: nextCfg }));
      return { success: true, message: `Updated trial start date for ${targetUnit.name} to ${cleanDate}.` };
    },
    [currentUser]
  );

  const dismissFirebaseTrialReminder = useCallback(
    (unitCode: string) => {
      if (currentUser?.role !== 'SuperAdmin') return;
      const normCode = unitCode.trim().toUpperCase();
      const existing = propertySheetConfigsRef.current[normCode];
      const nowIso = new Date().toISOString();
      const targetUnit = unitsRef.current.find((u) => u.code.toUpperCase() === normCode);
      const todayIso = formatDateYYYYMMDD();
      setPropertySheetConfigs((prev) => ({
        ...prev,
        [normCode]: {
          ...(existing || {
            unitCode: normCode,
            storageMode: 'GOOGLE_SHEET_TRIAL',
            trialStartDate: todayIso,
            sheetYearStartDate: todayIso,
            yearlySheetName: getYearlySheetTitle(targetUnit?.name || normCode, todayIso),
            activeYearMonth: getYearMonthString(),
            activeSpreadsheetId: '',
            activeSpreadsheetUrl: '',
            activeSpreadsheetTitle: getYearlySheetTitle(targetUnit?.name || normCode, todayIso),
            autoRolloverOnFirst: false,
            assignedBy: currentUser.username,
            assignedAt: nowIso,
            monthlyArchive: [],
          }),
          firebaseReminderDismissedAt: nowIso,
        },
      }));
    },
    [currentUser]
  );

  // Role-sanitized subscriptions map: Property Admins see full invoices for their property; Internal Audits are strictly SuperAdmin-only
  const propertySubscriptions = useMemo(() => {
    const role = currentUser?.role;
    const result: Record<string, PropertySubscriptionRecord> = {};
    for (const unit of units) {
      const code = unit.code.trim().toUpperCase();
      const normalized = normalizePropertySubscription(code, rawPropertySubscriptions[code]);
      result[code] = getSanitizedSubscriptionForRole(normalized, role);
    }
    for (const [code, rec] of Object.entries(rawPropertySubscriptions)) {
      const norm = code.trim().toUpperCase();
      if (!result[norm]) {
        result[norm] = getSanitizedSubscriptionForRole(
          normalizePropertySubscription(norm, rec),
          role
        );
      }
    }
    return result;
  }, [units, rawPropertySubscriptions, currentUser?.role]);

  const activeUnitSubscription = useMemo(() => {
    const normCode = activeUnitCode.trim().toUpperCase();
    const record =
      propertySubscriptions[normCode] ||
      getSanitizedSubscriptionForRole(
        normalizePropertySubscription(normCode, rawPropertySubscriptions[normCode]),
        currentUser?.role
      );
    return record;
  }, [activeUnitCode, propertySubscriptions, rawPropertySubscriptions, currentUser?.role]);

  const activeUnitLicenseEval = useMemo(
    () => evaluatePropertyLicense(activeUnitSubscription, currentUser?.role, slaClockNow),
    [activeUnitSubscription, currentUser?.role, slaClockNow]
  );

  const updatePropertySubscriptionAccess = useCallback(
    (
      unitCode: string,
      patch: {
        expiresAt?: string;
        isPerpetual?: boolean;
        graceHours?: number;
        manualLock?: boolean;
        manualLockReason?: string;
      }
    ): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);

      const nextManualLock =
        typeof patch.manualLock === 'boolean' ? patch.manualLock : current.manualLock;
      const reopened =
        (current.manualLock && nextManualLock === false) ||
        (patch.expiresAt && Date.parse(patch.expiresAt) > Date.now());

      const updated: PropertySubscriptionRecord = {
        ...current,
        ...(typeof patch.expiresAt === 'string' ? { expiresAt: patch.expiresAt } : {}),
        ...(typeof patch.isPerpetual === 'boolean' ? { isPerpetual: patch.isPerpetual } : {}),
        ...(typeof patch.graceHours === 'number' && Number.isFinite(patch.graceHours)
          ? { graceHours: Math.max(0, Math.round(patch.graceHours)) }
          : {}),
        manualLock: nextManualLock,
        manualLockReason:
          nextManualLock
            ? patch.manualLockReason ?? current.manualLockReason ?? 'Locked by SuperAdmin'
            : undefined,
        ...(reopened
          ? {
              lastReopenedAt: nowIso,
              lastReopenedBy: currentUser?.name || currentUser?.username || 'SuperAdmin',
            }
          : {}),
        updatedAt: nowIso,
      };

      setRawPropertySubscriptions((prev) => ({ ...prev, [normCode]: updated }));
      return {
        success: true,
        message: nextManualLock
          ? `Access locked for property ${normCode}.`
          : `Updated subscription schedule for property ${normCode}.`,
      };
    },
    [currentUser]
  );

  const extendPropertyGracePeriod = useCallback(
    (unitCode: string, hoursToAdd: number, reason?: string): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const safeHours = Math.round(Number(hoursToAdd) || 0);
      if (safeHours <= 0) {
        return { success: false, message: 'Grace period extension must be at least 1 hour.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);
      const baseGrace =
        typeof current.graceHours === 'number' && Number.isFinite(current.graceHours)
          ? current.graceHours
          : DEFAULT_GRACE_HOURS;
      const nextGraceHours = baseGrace + safeHours;

      const updated: PropertySubscriptionRecord = {
        ...current,
        graceHours: nextGraceHours,
        manualLock: false,
        manualLockReason: undefined,
        graceExtensionHistory: [
          {
            id: `grace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            hoursAdded: safeHours,
            reason: (reason || '').trim() || `Extended by +${safeHours}h by SuperAdmin`,
            extendedBy: currentUser?.name || currentUser?.username || 'SuperAdmin',
            extendedAt: nowIso,
          },
          ...(current.graceExtensionHistory || []),
        ],
        lastReopenedAt: nowIso,
        lastReopenedBy: currentUser?.name || currentUser?.username || 'SuperAdmin',
        updatedAt: nowIso,
      };

      setRawPropertySubscriptions((prev) => ({ ...prev, [normCode]: updated }));
      return {
        success: true,
        message: `Extended grace period for ${normCode} by +${safeHours}h (total ${nextGraceHours}h).`,
      };
    },
    [currentUser]
  );

  const updateModuleUsageLicense = useCallback(
    (
      unitCode: string,
      moduleKey: LicensedWorkspaceModuleKey,
      patch: Partial<ModuleUsageLicense>
    ): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);
      const prevModule = current.modules[moduleKey];

      const nextModule: ModuleUsageLicense = {
        ...prevModule,
        ...patch,
      };
      if (nextModule.mode === 'custom' && !nextModule.expiresAt) {
        nextModule.expiresAt = current.expiresAt;
      }

      const updated: PropertySubscriptionRecord = {
        ...current,
        modules: {
          ...current.modules,
          [moduleKey]: nextModule,
        },
        updatedAt: nowIso,
      };

      setRawPropertySubscriptions((prev) => ({ ...prev, [normCode]: updated }));
      return {
        success: true,
        message: `Updated ${moduleKey.toUpperCase()} module access for ${normCode}.`,
      };
    },
    [currentUser]
  );

  const upsertPropertyBillingInvoice = useCallback(
    (
      unitCode: string,
      invoice: Omit<PropertyBillingInvoice, 'id' | 'createdBy' | 'updatedAt'> & { id?: string }
    ): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const cleanInvNo = (invoice.invoiceNo || '').trim();
      if (!cleanInvNo) {
        return { success: false, message: 'Invoice Number is required.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);

      const amountInvoiced = Math.max(0, Number(invoice.amountInvoiced) || 0);
      const amountPaid = Math.max(0, Number(invoice.amountPaid) || 0);
      const status =
        invoice.status ||
        deriveInvoiceStatus(amountInvoiced, amountPaid, invoice.dueDate, nowIso.split('T')[0]);

      const entry: PropertyBillingInvoice = {
        id: invoice.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        invoiceNo: cleanInvNo,
        billingPeriodLabel: (invoice.billingPeriodLabel || '').trim() || 'Subscription Cycle',
        modulesCovered: Array.isArray(invoice.modulesCovered) ? invoice.modulesCovered : [],
        invoiceDate: invoice.invoiceDate || nowIso.split('T')[0],
        dueDate: invoice.dueDate || undefined,
        amountInvoiced,
        amountPaid,
        paymentDate: invoice.paymentDate || undefined,
        paymentMode: invoice.paymentMode || undefined,
        transactionRef: (invoice.transactionRef || '').trim() || undefined,
        status,
        remarks: (invoice.remarks || '').trim() || undefined,
        createdBy: currentUser?.name || currentUser?.username || 'SuperAdmin',
        updatedAt: nowIso,
      };

      const existsIdx = current.invoices.findIndex((item) => item.id === entry.id);
      const nextInvoices =
        existsIdx >= 0
          ? current.invoices.map((item, idx) => (idx === existsIdx ? entry : item))
          : [entry, ...current.invoices];

      setRawPropertySubscriptions((prev) => ({
        ...prev,
        [normCode]: {
          ...current,
          invoices: nextInvoices,
          updatedAt: nowIso,
        },
      }));

      return {
        success: true,
        message:
          existsIdx >= 0
            ? `Updated invoice ${cleanInvNo} for ${normCode}.`
            : `Recorded invoice ${cleanInvNo} for ${normCode}.`,
      };
    },
    [currentUser]
  );

  const deletePropertyBillingInvoice = useCallback(
    (unitCode: string, invoiceId: string): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);
      const nextInvoices = current.invoices.filter((inv) => inv.id !== invoiceId);
      setRawPropertySubscriptions((prev) => ({
        ...prev,
        [normCode]: {
          ...current,
          invoices: nextInvoices,
          updatedAt: nowIso,
        },
      }));
      return { success: true, message: `Removed invoice entry from ${normCode} ledger.` };
    },
    [currentUser]
  );

  const upsertPropertyInternalAudit = useCallback(
    (
      unitCode: string,
      entry: { id?: string; auditDate: string; notes: string }
    ): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const cleanDate = (entry.auditDate || '').trim();
      const cleanNotes = (entry.notes || '').trim();
      if (!cleanDate) {
        return { success: false, message: 'Audit date is required.' };
      }
      if (!cleanNotes) {
        return { success: false, message: 'Please enter audit notes before saving.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);

      const existing = entry.id
        ? current.internalAudits.find((a) => a.id === entry.id)
        : undefined;

      const auditRecord = {
        id: entry.id || `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        auditDate: cleanDate,
        notes: cleanNotes,
        recordedBy: existing?.recordedBy || currentUser?.name || currentUser?.username || 'SuperAdmin',
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const nextAudits = existing
        ? current.internalAudits.map((a) => (a.id === auditRecord.id ? auditRecord : a))
        : [auditRecord, ...current.internalAudits];

      nextAudits.sort((a, b) => b.auditDate.localeCompare(a.auditDate));

      setRawPropertySubscriptions((prev) => ({
        ...prev,
        [normCode]: {
          ...current,
          internalAudits: nextAudits,
          updatedAt: nowIso,
        },
      }));

      return {
        success: true,
        message: existing
          ? `Updated internal audit note for ${normCode}.`
          : `Saved internal audit note for ${normCode} (${cleanDate}).`,
      };
    },
    [currentUser]
  );

  const deletePropertyInternalAudit = useCallback(
    (unitCode: string, auditId: string): { success: boolean; message: string } => {
      if (!canManagePropertyLicensing(currentUser?.role)) {
        return { success: false, message: 'Restricted exclusively to Tier 1 SuperAdmin.' };
      }
      const normCode = unitCode.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const current = normalizePropertySubscription(normCode, rawPropertySubscriptionsRef.current[normCode]);
      const nextAudits = current.internalAudits.filter((a) => a.id !== auditId);
      setRawPropertySubscriptions((prev) => ({
        ...prev,
        [normCode]: {
          ...current,
          internalAudits: nextAudits,
          updatedAt: nowIso,
        },
      }));
      return { success: true, message: `Deleted internal audit note for ${normCode}.` };
    },
    [currentUser]
  );

  const value = useMemo(
    () => ({
      authReady,
      showLoginScreen,
      openLoginScreen,
      closeLoginScreen,
      authError,
      loginWithUsernamePassword,
      currentUser,
      users,
      hasPermission,
      enquiries: visibleEnquiries,
      proformaSettings,
      updateProformaSettings,
      activeBusinessDate,
      lastRolloverEvent,
      dismissRolloverEvent,
      clearAllBookingData,
      verifySuperAdminPassword,
      clearBookingDataForUnits,
      nightAuditRecords,
      executeNightAudit,
      fetchUnitAuditSnapshot,
      isDateFrozen,
      isYesterdayQuarantined,
      venues,
      menuPackages,
      inclusionsMaster,
      eventTypesMaster,
      corporateClients,
      leadSourcesMaster,
      auditLogs: safeAuditLogs,
      startupImage,
      isInitialSetupCompleted: true,
      units,
      accessibleUnits,
      activeUnit,
      activeUnitCode,
      isActiveUnitArchived,
      activeUnitEnabledModules,
      canAccessModule,
      canEditActiveUnit,
      switchUnit,
      createUnit,
      updateUnit,
      toggleUnitStatus,
      resetSampleUnit,
      exportUnitBackupJSON,
      importUnitBackupJSON,
      quotationSettings,
      logout,
      addUser,
      updateUser,
      updateStaffRoleAndDept,
      updateUserCredentials,
      toggleUserActiveStatus,
      updateUserUnitAccess,
      removeUserInvite,
      updateUserProfile,
      roleTemplates,
      addRoleTemplate,
      updateRoleTemplate,
      deleteRoleTemplate,
      resetRoleTemplates,
      chatMessages: visibleChatMessages,
      sendChatMessage,
      unreadChatCount: safeUnreadChatCount,
      markChatRead,
      addEnquiry,
      updateEnquiry,
      deleteEnquiry,
      advanceEnquiryStage,
      updateQuotationSettings,
      recordQuotationSend,
      recordBEOSend,
      recordFPSend,
      paymentReceipts: safePaymentReceipts,
      taxInvoices: safeTaxInvoices,
      cashierTallies: safeCashierTallies,
      settlementModesMaster,
      cashierInvoiceSeriesMaster,
      recordPaymentReceipt,
      markProformaSent,
      verifyAdvanceReceipt,
      generateFinalConsumptionInvoice,
      verifyAdminOverrideCredentials,
      generateTaxInvoice,
      voidTaxInvoice,
      reinstateEnquiry,
      recordCashierTally,
      authorizeBTCBooking,
      markFPReleased,
      recordInvoicePrint,
      executeStageTransition,
      addSettlementMode,
      updateSettlementMode,
      deleteSettlementMode,
      addCashierInvoiceSeries,
      updateCashierInvoiceSeries,
      deleteCashierInvoiceSeries,
      addVenue,
      updateVenue,
      deleteVenue,
      addMenuPackage,
      updateMenuPackage,
      deleteMenuPackage,
      addInclusion,
      updateInclusion,
      deleteInclusion,
      addEventType,
      updateEventType,
      deleteEventType,
      addCorporateClient,
      updateCorporateClient,
      deleteCorporateClient,
      addLeadSource,
      updateLeadSource,
      deleteLeadSource,
      accountHandlers,
      addAccountHandler,
      updateAccountHandler,
      deleteAccountHandler,
      keyAccountManagers: accountHandlers,
      addKeyAccountManager: addAccountHandler,
      updateKeyAccountManager: updateAccountHandler,
      deleteKeyAccountManager: deleteAccountHandler,
      exportBackupJSON,
      exportEnquiriesCSV,
      downloadMultiSheetMaster,
      importBackupJSON,
      updateStartupImage,
      canEditMasters,
      sessionSlotsConfig,
      dropdownClassifications,
      billingTariffRules,
      beoPresets,
      muhurthamDates,
      erpMasters,
      menuCoursesMaster,
      mealSessionTemplates,
      venueBrochureMaster,
      updateSessionSlotsConfig,
      resetSessionSlotsConfig,
      updateDropdownClassifications,
      resetDropdownClassifications,
      updateBillingTariffRules,
      resetBillingTariffRules,
      updateBeoPresets,
      resetBeoPresets,
      addMuhurthamDate,
      updateMuhurthamDate,
      deleteMuhurthamDate,
      resetMuhurthamDates,
      updateErpMasters,
      resetErpMasters,
      updateMenuCoursesMaster,
      resetMenuCoursesMaster,
      updateMealSessionTemplates,
      resetMealSessionTemplates,
      updateVenueBrochureMaster,
      resetVenueBrochureMaster,
      logShowcaseKitShare,
      getRedactedEnquiry,
      checkConflicts,
      acquireBookingSlotLock,
      publishFP,
      submitChangeRequest,
      approveChangeRequest,
      rejectChangeRequest,
      managerAlerts,
      slaClockNow,
      addOperationalLogEntry,
      updateBookingExecutionStatus,
      propertySheetConfigs,
      activeUnitSheetConfig,
      bridgeStatus,
      bridgeSyncHealth,
      bridgeBackoffUntil,
      bridgeConsecutiveFailures,
      sheetSyncError,
      clearSheetSyncError,
      pendingDirtyTabs,
      refreshBridgeStatus,
      configureStorageBridge,
      disconnectStorageBridge,
      provisionYearlySheetForUnit,
      syncUnitViaBridgeNow,
      updatePropertyTrialStartDate,
      dismissFirebaseTrialReminder,
      propertySubscriptions,
      activeUnitSubscription,
      activeUnitLicenseEval,
      updatePropertySubscriptionAccess,
      extendPropertyGracePeriod,
      updateModuleUsageLicense,
      upsertPropertyBillingInvoice,
      deletePropertyBillingInvoice,
      upsertPropertyInternalAudit,
      deletePropertyInternalAudit,
    }),
    [
      authReady,
      showLoginScreen,
      openLoginScreen,
      closeLoginScreen,
      authError,
      loginWithUsernamePassword,
      currentUser,
      users,
      hasPermission,
      visibleEnquiries,
      proformaSettings,
      updateProformaSettings,
      activeBusinessDate,
      lastRolloverEvent,
      dismissRolloverEvent,
      clearAllBookingData,
      verifySuperAdminPassword,
      clearBookingDataForUnits,
      nightAuditRecords,
      executeNightAudit,
      fetchUnitAuditSnapshot,
      isDateFrozen,
      isYesterdayQuarantined,
      venues,
      menuPackages,
      inclusionsMaster,
      eventTypesMaster,
      corporateClients,
      leadSourcesMaster,
      safeAuditLogs,
      startupImage,
      units,
      accessibleUnits,
      activeUnit,
      activeUnitCode,
      isActiveUnitArchived,
      activeUnitEnabledModules,
      canAccessModule,
      canEditActiveUnit,
      switchUnit,
      createUnit,
      updateUnit,
      toggleUnitStatus,
      resetSampleUnit,
      exportUnitBackupJSON,
      importUnitBackupJSON,
      quotationSettings,
      logout,
      addUser,
      updateUser,
      updateStaffRoleAndDept,
      updateUserCredentials,
      toggleUserActiveStatus,
      updateUserUnitAccess,
      removeUserInvite,
      updateUserProfile,
      roleTemplates,
      addRoleTemplate,
      updateRoleTemplate,
      deleteRoleTemplate,
      resetRoleTemplates,
      visibleChatMessages,
      sendChatMessage,
      safeUnreadChatCount,
      markChatRead,
      addEnquiry,
      updateEnquiry,
      deleteEnquiry,
      advanceEnquiryStage,
      updateQuotationSettings,
      recordQuotationSend,
      recordBEOSend,
      recordFPSend,
      safePaymentReceipts,
      safeTaxInvoices,
      safeCashierTallies,
      settlementModesMaster,
      cashierInvoiceSeriesMaster,
      recordPaymentReceipt,
      markProformaSent,
      verifyAdvanceReceipt,
      generateFinalConsumptionInvoice,
      verifyAdminOverrideCredentials,
      generateTaxInvoice,
      voidTaxInvoice,
      reinstateEnquiry,
      recordCashierTally,
      authorizeBTCBooking,
      markFPReleased,
      recordInvoicePrint,
      executeStageTransition,
      addSettlementMode,
      updateSettlementMode,
      deleteSettlementMode,
      addCashierInvoiceSeries,
      updateCashierInvoiceSeries,
      deleteCashierInvoiceSeries,
      addVenue,
      updateVenue,
      deleteVenue,
      addMenuPackage,
      updateMenuPackage,
      deleteMenuPackage,
      addInclusion,
      updateInclusion,
      deleteInclusion,
      addEventType,
      updateEventType,
      deleteEventType,
      addCorporateClient,
      updateCorporateClient,
      deleteCorporateClient,
      addLeadSource,
      updateLeadSource,
      deleteLeadSource,
      accountHandlers,
      addAccountHandler,
      updateAccountHandler,
      deleteAccountHandler,
      exportBackupJSON,
      exportEnquiriesCSV,
      downloadMultiSheetMaster,
      importBackupJSON,
      updateStartupImage,
      canEditMasters,
      sessionSlotsConfig,
      dropdownClassifications,
      billingTariffRules,
      beoPresets,
      muhurthamDates,
      erpMasters,
      menuCoursesMaster,
      mealSessionTemplates,
      venueBrochureMaster,
      updateSessionSlotsConfig,
      resetSessionSlotsConfig,
      updateDropdownClassifications,
      resetDropdownClassifications,
      updateBillingTariffRules,
      resetBillingTariffRules,
      updateBeoPresets,
      resetBeoPresets,
      addMuhurthamDate,
      updateMuhurthamDate,
      deleteMuhurthamDate,
      resetMuhurthamDates,
      updateErpMasters,
      resetErpMasters,
      updateMenuCoursesMaster,
      resetMenuCoursesMaster,
      updateMealSessionTemplates,
      resetMealSessionTemplates,
      updateVenueBrochureMaster,
      resetVenueBrochureMaster,
      logShowcaseKitShare,
      getRedactedEnquiry,
      checkConflicts,
      acquireBookingSlotLock,
      publishFP,
      submitChangeRequest,
      approveChangeRequest,
      rejectChangeRequest,
      managerAlerts,
      slaClockNow,
      addOperationalLogEntry,
      updateBookingExecutionStatus,
      propertySheetConfigs,
      activeUnitSheetConfig,
      bridgeStatus,
      bridgeSyncHealth,
      bridgeBackoffUntil,
      bridgeConsecutiveFailures,
      sheetSyncError,
      clearSheetSyncError,
      pendingDirtyTabs,
      refreshBridgeStatus,
      configureStorageBridge,
      disconnectStorageBridge,
      provisionYearlySheetForUnit,
      syncUnitViaBridgeNow,
      updatePropertyTrialStartDate,
      dismissFirebaseTrialReminder,
      propertySubscriptions,
      activeUnitSubscription,
      activeUnitLicenseEval,
      updatePropertySubscriptionAccess,
      extendPropertyGracePeriod,
      updateModuleUsageLicense,
      upsertPropertyBillingInvoice,
      deletePropertyBillingInvoice,
      upsertPropertyInternalAudit,
      deletePropertyInternalAudit,
    ]
  );

  return <BEMSContext.Provider value={value}>{children}</BEMSContext.Provider>;
};

export const useBEMS = () => {
  const context = useContext(BEMSContext);
  if (!context) {
    throw new Error('useBEMS must be used within a BEMSProvider');
  }
  return context;
};