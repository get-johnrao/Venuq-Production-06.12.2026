import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  setDoc,
  deleteDoc,
  getDocFromServer,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  HotQubeEnquiry,
  HotQubeQuotation,
  HotQubeWorkspaceConfig,
} from '../types/hotqubeCrm';

export const HOTQUBE_SUPERADMIN_EMAIL = 'get.johnrao@gmail.com';
export const GOOGLE_SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const configuredDbId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

export const hotqubeDb = configuredDbId ? getFirestore(app, configuredDbId) : getFirestore(app);
export const hotqubeAuth = getAuth(app);

// Strictly in-memory OAuth access token cache — NEVER written to localStorage/sessionStorage.
let inMemorySheetsAccessToken: string | null = null;
let inMemorySheetsTokenExpiresAt = 0;

export function getInMemorySheetsToken(): string | null {
  if (!inMemorySheetsAccessToken) return null;
  if (inMemorySheetsTokenExpiresAt > 0 && Date.now() >= inMemorySheetsTokenExpiresAt) {
    inMemorySheetsAccessToken = null;
    inMemorySheetsTokenExpiresAt = 0;
    return null;
  }
  return inMemorySheetsAccessToken;
}

export function clearInMemorySheetsToken(): void {
  inMemorySheetsAccessToken = null;
  inMemorySheetsTokenExpiresAt = 0;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: hotqubeAuth.currentUser?.uid,
      email: hotqubeAuth.currentUser?.email,
      emailVerified: hotqubeAuth.currentUser?.emailVerified,
      isAnonymous: hotqubeAuth.currentUser?.isAnonymous,
      tenantId: hotqubeAuth.currentUser?.tenantId,
      providerInfo:
        hotqubeAuth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('HotQube Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testHotQubeFirestoreConnection(): Promise<{
  reachable: boolean;
  message?: string;
}> {
  try {
    await getDocFromServer(doc(hotqubeDb, 'test', 'connection'));
    return { reachable: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      return {
        reachable: false,
        message: 'Cloud Firestore is offline or unreachable. Changes remain safely stored locally.',
      };
    }
    return { reachable: true };
  }
}

export function isAuthorizedHotQubeGoogleUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.toLowerCase() === HOTQUBE_SUPERADMIN_EMAIL;
}

export async function signInHotQubeWithGoogle(requestSheetsScope = true): Promise<{
  user: User;
  sheetsAccessToken: string | null;
  isAuthorizedSuperAdmin: boolean;
}> {
  const provider = new GoogleAuthProvider();
  if (requestSheetsScope) {
    provider.addScope(GOOGLE_SHEETS_SCOPE);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(hotqubeAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken ?? null;

  if (token) {
    inMemorySheetsAccessToken = token;
    // Standard Google OAuth access tokens are valid for ~60 min; refresh proactively after 50 min.
    inMemorySheetsTokenExpiresAt = Date.now() + 50 * 60 * 1000;
  }

  return {
    user: result.user,
    sheetsAccessToken: token,
    isAuthorizedSuperAdmin: isAuthorizedHotQubeGoogleUser(result.user),
  };
}

export async function signOutHotQubeGoogle(): Promise<void> {
  clearInMemorySheetsToken();
  await signOut(hotqubeAuth);
}

export function subscribeHotQubeAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(hotqubeAuth, (user) => {
    if (!user) {
      clearInMemorySheetsToken();
    }
    callback(user);
  });
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

function clampStr(val: string | undefined, maxLen: number): string {
  return (val || '').slice(0, maxLen);
}

export function sanitizeEnquiryForFirestore(enq: HotQubeEnquiry): Record<string, unknown> {
  return stripUndefined({
    id: enq.id.slice(0, 128),
    refNo: clampStr(enq.refNo, 64),
    propertyName: clampStr(enq.propertyName, 180) || 'Unnamed Property',
    organisationName: clampStr(enq.organisationName, 180),
    propertyCategory: clampStr(enq.propertyCategory, 100),
    contactPerson: clampStr(enq.contactPerson, 120),
    contactDesignation: clampStr(enq.contactDesignation, 100),
    contactMobile: clampStr(enq.contactMobile, 40),
    contactEmail: clampStr(enq.contactEmail, 140),
    address: clampStr(enq.address, 400),
    city: clampStr(enq.city, 100),
    district: clampStr(enq.district, 100),
    state: clampStr(enq.state, 100),
    pinCode: clampStr(enq.pinCode, 20),
    propertyCount: Math.max(1, Math.min(500, Math.round(Number(enq.propertyCount) || 1))),
    hallCount: Math.max(1, Math.min(500, Math.round(Number(enq.hallCount) || 1))),
    departmentCount: Math.max(0, Math.min(200, Math.round(Number(enq.departmentCount) || 0))),
    userCount: Math.max(0, Math.min(2000, Math.round(Number(enq.userCount) || 0))),
    seatingCapacity: Math.max(0, Math.min(100000, Math.round(Number(enq.seatingCapacity) || 0))),
    estimatedMonthlyEvents: Math.max(0, Math.min(5000, Math.round(Number(enq.estimatedMonthlyEvents) || 0))),
    existingSystem: clampStr(enq.existingSystem, 80),
    existingSystemNotes: enq.existingSystemNotes ? clampStr(enq.existingSystemNotes, 500) : '',
    requirementsSummary: clampStr(enq.requirementsSummary, 2000),
    operationalChallenges: enq.operationalChallenges ? clampStr(enq.operationalChallenges, 2000) : '',
    leadSource: clampStr(enq.leadSource, 64),
    referredBy: enq.referredBy ? clampStr(enq.referredBy, 140) : '',
    estimatedMonthlyValue: Math.max(0, Math.min(10000000, Number(enq.estimatedMonthlyValue) || 0)),
    clientBudgetNotes: enq.clientBudgetNotes ? clampStr(enq.clientBudgetNotes, 1000) : '',
    lastContactDate: clampStr(enq.lastContactDate, 32),
    nextFollowUpDate: clampStr(enq.nextFollowUpDate, 32),
    nextFollowUpTime: clampStr(enq.nextFollowUpTime, 16),
    nextFollowUpAction: clampStr(enq.nextFollowUpAction, 300),
    demoDate: clampStr(enq.demoDate, 32),
    trialStartDate: clampStr(enq.trialStartDate, 32),
    trialEndDate: clampStr(enq.trialEndDate, 32),
    stage: enq.stage,
    temperature: enq.temperature,
    lostOrHoldReason: enq.lostOrHoldReason ? clampStr(enq.lostOrHoldReason, 500) : '',
    attachments: (enq.attachments || []).slice(0, 50),
    internalNotes: clampStr(enq.internalNotes, 4000),
    activities: (enq.activities || []).slice(0, 500),
    quotationIds: (enq.quotationIds || []).slice(0, 100),
    linkedUnitCode: enq.linkedUnitCode ? clampStr(enq.linkedUnitCode, 24) : '',
    createdAt: enq.createdAt,
    updatedAt: enq.updatedAt,
  });
}

export function sanitizeQuotationForFirestore(q: HotQubeQuotation): Record<string, unknown> {
  return stripUndefined({
    id: q.id.slice(0, 128),
    refNo: clampStr(q.refNo, 64),
    revision: Math.max(1, Math.min(100, Math.round(Number(q.revision) || 1))),
    status: q.status,
    enquiryId: clampStr(q.enquiryId, 128),
    enquiryRefNo: clampStr(q.enquiryRefNo, 64),
    customerName: clampStr(q.customerName, 180) || 'Customer',
    organisationName: clampStr(q.organisationName, 180),
    contactPerson: clampStr(q.contactPerson, 120),
    contactEmail: clampStr(q.contactEmail, 140),
    contactPhone: clampStr(q.contactPhone, 40),
    city: clampStr(q.city, 100),
    propertyCount: Math.max(1, Math.min(500, Math.round(Number(q.propertyCount) || 1))),
    tier: q.tier,
    pricingMode: q.pricingMode,
    hallCount: Math.max(1, Math.min(500, Math.round(Number(q.hallCount) || 1))),
    maxBaseHalls: Math.max(1, Math.min(100, Math.round(Number(q.maxBaseHalls) || 2))),
    baseMonthlyRate: Math.max(0, Number(q.baseMonthlyRate) || 0),
    perHallMonthlyRate: Math.max(0, Number(q.perHallMonthlyRate) || 0),
    departments: Math.max(0, Math.min(200, Math.round(Number(q.departments) || 0))),
    includedUsernames: Math.max(1, Math.min(2000, Math.round(Number(q.includedUsernames) || 1))),
    additionalUsernames: Math.max(0, Math.min(2000, Math.round(Number(q.additionalUsernames) || 0))),
    additionalUserMonthlyRate: Math.max(0, Number(q.additionalUserMonthlyRate) || 0),
    billingPeriodMonths: q.billingPeriodMonths,
    discountPercent: Math.max(0, Math.min(100, Number(q.discountPercent) || 0)),
    implementationCharge: Math.max(0, Number(q.implementationCharge) || 0),
    includeGst: Boolean(q.includeGst),
    gstPercent: Math.max(0, Math.min(50, Number(q.gstPercent) || 0)),
    freeTrialDays: Math.max(0, Math.min(365, Math.round(Number(q.freeTrialDays) || 0))),
    enabledModules: (q.enabledModules || []).slice(0, 40),
    validUntil: clampStr(q.validUntil, 32),
    commercialNotes: clampStr(q.commercialNotes, 3000),
    summary: q.summary,
    totalQuotationValue: Math.max(0, Number(q.totalQuotationValue) || 0),
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
  });
}

export function sanitizeWorkspaceConfigForFirestore(
  cfg: HotQubeWorkspaceConfig
): Record<string, unknown> {
  return stripUndefined({
    id: cfg.id.slice(0, 128),
    companyName: clampStr(cfg.companyName, 140) || 'HotQube Hospitality',
    companyTagline: clampStr(cfg.companyTagline, 200),
    productName: clampStr(cfg.productName, 140) || 'VenuQ Smart Venue Management',
    companyPhone: clampStr(cfg.companyPhone, 40),
    companyEmail: clampStr(cfg.companyEmail, 140),
    companyWebsite: clampStr(cfg.companyWebsite, 200),
    companyGstin: clampStr(cfg.companyGstin, 32),
    companyAddress: clampStr(cfg.companyAddress, 400),
    plans: cfg.plans,
    linkedSpreadsheetId: clampStr(cfg.linkedSpreadsheetId, 160),
    linkedSpreadsheetTitle: clampStr(cfg.linkedSpreadsheetTitle, 200),
    linkedSpreadsheetUrl: clampStr(cfg.linkedSpreadsheetUrl, 400),
    lastSheetSyncAt: clampStr(cfg.lastSheetSyncAt, 64),
    updatedAt: cfg.updatedAt,
  });
}

export async function saveHotQubeEnquiryToFirestore(enquiry: HotQubeEnquiry): Promise<void> {
  const path = `hotqube_enquiries/${enquiry.id}`;
  try {
    await setDoc(doc(hotqubeDb, 'hotqube_enquiries', enquiry.id), sanitizeEnquiryForFirestore(enquiry));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function saveHotQubeQuotationToFirestore(quotation: HotQubeQuotation): Promise<void> {
  const path = `hotqube_quotations/${quotation.id}`;
  try {
    await setDoc(
      doc(hotqubeDb, 'hotqube_quotations', quotation.id),
      sanitizeQuotationForFirestore(quotation)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function deleteHotQubeQuotationFromFirestore(quotationId: string): Promise<void> {
  const path = `hotqube_quotations/${quotationId}`;
  try {
    await deleteDoc(doc(hotqubeDb, 'hotqube_quotations', quotationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function saveHotQubeConfigToFirestore(config: HotQubeWorkspaceConfig): Promise<void> {
  const path = `hotqube_plan_settings/${config.id}`;
  try {
    await setDoc(
      doc(hotqubeDb, 'hotqube_plan_settings', config.id),
      sanitizeWorkspaceConfigForFirestore(config)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export function subscribeHotQubeCollections(handlers: {
  onEnquiries: (enquiries: HotQubeEnquiry[]) => void;
  onQuotations: (quotations: HotQubeQuotation[]) => void;
  onConfig: (config: HotQubeWorkspaceConfig | null) => void;
  onError: (info: FirestoreErrorInfo) => void;
}): Unsubscribe {
  const unsubEnq = onSnapshot(
    collection(hotqubeDb, 'hotqube_enquiries'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as HotQubeEnquiry);
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      handlers.onEnquiries(items);
    },
    (err) => handlers.onError(handleFirestoreError(err, OperationType.LIST, 'hotqube_enquiries'))
  );

  const unsubQtn = onSnapshot(
    collection(hotqubeDb, 'hotqube_quotations'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as HotQubeQuotation);
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      handlers.onQuotations(items);
    },
    (err) => handlers.onError(handleFirestoreError(err, OperationType.LIST, 'hotqube_quotations'))
  );

  const unsubCfg = onSnapshot(
    doc(hotqubeDb, 'hotqube_plan_settings', 'default'),
    (snap) => {
      handlers.onConfig(snap.exists() ? (snap.data() as HotQubeWorkspaceConfig) : null);
    },
    (err) =>
      handlers.onError(handleFirestoreError(err, OperationType.GET, 'hotqube_plan_settings/default'))
  );

  return () => {
    unsubEnq();
    unsubQtn();
    unsubCfg();
  };
}
