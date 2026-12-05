import {
  AuditLogEntry,
  BeoPresetsMasterConfig,
  BillingTariffRulesMasterConfig,
  CashierInvoiceSeriesMaster,
  CashierTallyEntry,
  ChatMessage,
  CorporateClientMaster,
  DropdownClassificationsMasterConfig,
  Enquiry,
  ErpMastersConfig,
  EventTypeMaster,
  HotelUnit,
  InclusionMaster,
  KeyAccountManagerMaster,
  LeadSourceMaster,
  MenuCourseCategoryMaster,
  MenuPackageMaster,
  MonthlyRolloverEvaluation,
  MonthlySheetEntry,
  MuhurthamMasterDay,
  NightAuditRecord,
  PaymentReceipt,
  ProformaInvoiceSettings,
  PropertySheetConfig,
  QuotationSettingsConfig,
  RolePresetTemplate,
  SessionSlotsMasterConfig,
  SettlementModeMaster,
  SheetTabName,
  StorageBridgeStatus,
  TaxInvoice,
  TrialStatusEvaluation,
  UserAccount,
  VenueHall,
} from '../types';

export const ALL_SHEET_TABS: SheetTabName[] = [
  'MonthlyRegistry',
  'Enquiries',
  'PaymentReceipts',
  'TaxInvoices',
  'CashierTallies',
  'NightAudit',
  'AuditLogs',
  'InternalChat',
  'Venues',
  'MenuMasters',
  'OperationalMasters',
  'CommercialMasters',
  'UnitStaff',
];

export const SHEET_TAB_LABELS: Record<SheetTabName, string> = {
  MonthlyRegistry: 'Monthly Registry & Rollover Index',
  Enquiries: 'Banquet Enquiries & Bookings',
  PaymentReceipts: 'Payment Receipts Ledger',
  TaxInvoices: 'GST Tax Invoices',
  CashierTallies: 'Shift Cashier Tallies',
  NightAudit: 'Night Audit Closeouts',
  AuditLogs: 'Immutable System Audit Logs',
  InternalChat: 'Operations Chat & Alerts',
  Venues: 'Venues, Halls & Partitions Master',
  MenuMasters: 'Menu Packages & Dish Library',
  OperationalMasters: 'Operational, Tariff, BEO & ERP Masters',
  CommercialMasters: 'Corporate, Sources, Proforma & Quotation Masters',
  UnitStaff: 'Property Staff Roster & Role Templates',
};

export interface UnitSheetPayload {
  unit: HotelUnit;
  sheetConfig: PropertySheetConfig;
  venues: VenueHall[];
  enquiries: Enquiry[];
  paymentReceipts: PaymentReceipt[];
  taxInvoices: TaxInvoice[];
  cashierTallies: CashierTallyEntry[];
  nightAuditRecords: NightAuditRecord[];
  auditLogs: AuditLogEntry[];
  chatMessages: ChatMessage[];
  menuPackages: MenuPackageMaster[];
  menuCoursesMaster: MenuCourseCategoryMaster[];
  inclusionsMaster: InclusionMaster[];
  eventTypesMaster: EventTypeMaster[];
  corporateClients: CorporateClientMaster[];
  leadSourcesMaster: LeadSourceMaster[];
  accountHandlers: KeyAccountManagerMaster[];
  settlementModesMaster: SettlementModeMaster[];
  cashierInvoiceSeriesMaster: CashierInvoiceSeriesMaster[];
  quotationSettings: QuotationSettingsConfig;
  proformaSettings: ProformaInvoiceSettings;
  startupImage: string;
  sessionSlotsConfig: SessionSlotsMasterConfig;
  dropdownClassifications: DropdownClassificationsMasterConfig;
  billingTariffRules: BillingTariffRulesMasterConfig;
  beoPresets: BeoPresetsMasterConfig;
  muhurthamDates: MuhurthamMasterDay[];
  erpMasters: ErpMastersConfig;
  unitUsers: UserAccount[];
  roleTemplates: RolePresetTemplate[];
}

export interface HydratedUnitFromSheet {
  unit?: Partial<HotelUnit>;
  sheetConfig?: Partial<PropertySheetConfig>;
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
  unitUsers?: UserAccount[];
  roleTemplates?: RolePresetTemplate[];
  discoveredTabs: string[];
  spreadsheetTitle: string;
}

export class GoogleSheetsApiError extends Error {
  status: number;
  code?: string;
  retryable?: boolean;
  constructor(message: string, status: number, code?: string, retryable = false) {
    super(message);
    this.name = 'GoogleSheetsApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

/**
 * Extracts a Google Spreadsheet ID from a full Google Sheets URL or a raw spreadsheet ID string.
 */
export const extractSpreadsheetId = (rawInput: string): string | null => {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  // Match full Google Sheets URL including multi-account /u/0/d/<ID>/...
  const urlMatch = trimmed.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]{15,})/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  // Match query parameter ?id=<ID>
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]{15,})/);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1];
  }

  // Raw ID validation (Google Spreadsheet IDs are alphanumeric + - and _, typically 20-60 chars)
  if (/^[a-zA-Z0-9-_]{15,100}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
};

export const buildSpreadsheetUrl = (spreadsheetId: string): string =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

/**
 * Formats a Date into YYYY-MM using local calendar time.
 */
export const getYearMonthString = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

/**
 * Computes the next calendar YYYY-MM string (handles Dec -> Jan year rollover).
 */
export const getNextYearMonth = (yearMonth: string): string => {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return getYearMonthString();
  }
  if (m === 12) {
    return `${y + 1}-01`;
  }
  return `${y}-${String(m + 1).padStart(2, '0')}`;
};

/**
 * Standardized monthly spreadsheet title per property (legacy compatibility).
 */
export const getMonthlySheetTitle = (
  unitCode: string,
  unitName: string,
  yearMonth: string
): string => {
  const cleanCode = unitCode.trim().toUpperCase();
  const cleanName = (unitName || cleanCode).trim().replace(/\s+/g, ' ');
  return `VenuQ - ${cleanCode} ${cleanName} - ${yearMonth}`;
};

/**
 * Formats a Date or YYYY-MM-DD ISO string into DD.MM.YYYY.
 */
export const formatDateDDMMYYYY = (dateOrIso: Date | string = new Date()): string => {
  if (typeof dateOrIso === 'string') {
    const trimmed = dateOrIso.trim();
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      return `${dd}.${mm}.${yyyy}`;
    }
  }
  const d = dateOrIso instanceof Date && !Number.isNaN(dateOrIso.getTime()) ? dateOrIso : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

/**
 * Formats a Date into YYYY-MM-DD using local calendar time.
 */
export const formatDateYYYYMMDD = (date: Date = new Date()): string => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * Builds the standardized 1-year property spreadsheet name:
 * `<Property Name> DD.MM.YYYY` (e.g., `VenuQ Corporate HQ 22.11.2026`).
 */
export const getYearlySheetTitle = (
  propertyName: string,
  startDate: Date | string = new Date()
): string => {
  const cleanName = (propertyName || 'VenuQ Property').trim().replace(/\s+/g, ' ');
  return `${cleanName} ${formatDateDDMMYYYY(startDate)}`;
};

/**
 * Evaluates a property's 30-day Google Sheets trial progress, 1-year sheet expiration,
 * and whether the SuperAdmin manual Firebase reminder should be displayed.
 */
export const evaluatePropertyTrialStatus = (
  propertyName: string,
  config: Partial<PropertySheetConfig> | undefined,
  now: Date = new Date()
): TrialStatusEvaluation => {
  const fallbackStart = config?.assignedAt
    ? config.assignedAt.slice(0, 10)
    : formatDateYYYYMMDD(now);
  const trialStartDate = (config?.trialStartDate || config?.sheetYearStartDate || fallbackStart).slice(0, 10);
  const sheetStartDate = (config?.sheetYearStartDate || trialStartDate).slice(0, 10);

  const parseLocalDay = (isoDay: string): Date => {
    const m = isoDay.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };

  const startDay = parseLocalDay(trialStartDate);
  const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 24 * 60 * 60 * 1000;
  const rawElapsed = Math.floor((todayDay.getTime() - startDay.getTime()) / msPerDay);
  const daysElapsed = Math.max(0, rawElapsed);
  const daysRemaining = Math.max(0, 30 - daysElapsed);
  const isTrialComplete = daysElapsed >= 30;
  const isMigrated = config?.storageMode === 'FIREBASE_PRIMARY';
  const firebaseReminderDue = isTrialComplete && !isMigrated;

  const sheetStartDay = parseLocalDay(sheetStartDate);
  const expiryDay = new Date(
    sheetStartDay.getFullYear() + 1,
    sheetStartDay.getMonth(),
    sheetStartDay.getDate()
  );
  const sheetExpiresOn = formatDateYYYYMMDD(expiryDay);
  const isYearExpired = todayDay.getTime() >= expiryDay.getTime();
  const yearlySheetName = config?.yearlySheetName || getYearlySheetTitle(propertyName, sheetStartDate);

  let message: string;
  if (isMigrated) {
    message = `Running on Firebase Primary with Google Sheet backup (${yearlySheetName}).`;
  } else if (firebaseReminderDue) {
    message = `1-Month Trial Reached (Day ${daysElapsed} of 30) — Reminder: Ready to link Firebase for ${propertyName}.`;
  } else {
    message = `Google Sheet Trial: Day ${daysElapsed} of 30 (${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining before Firebase reminder).`;
  }

  return {
    trialStartDate,
    daysElapsed,
    daysRemaining,
    isTrialComplete,
    firebaseReminderDue,
    yearlySheetName,
    sheetExpiresOn,
    isYearExpired,
    message,
  };
};

/**
 * Conflict guard for silent background 10-second polling:
 * Prevents stale remote snapshots from clobbering newer local edits or uncommitted dirty tabs.
 */
export const shouldApplyRemoteSnapshot = (
  localLastModifiedAt: string | undefined,
  remoteLastModifiedAt: string | undefined,
  hasPendingLocalDirtyTabs: boolean
): boolean => {
  if (hasPendingLocalDirtyTabs) return false;
  if (!remoteLastModifiedAt) return false;
  const remoteMs = Date.parse(remoteLastModifiedAt);
  if (Number.isNaN(remoteMs)) return false;
  if (!localLastModifiedAt) return true;
  const localMs = Date.parse(localLastModifiedAt);
  if (Number.isNaN(localMs)) return true;
  return remoteMs > localMs;
};

/**
 * Computes exponential backoff delay for transient Google Apps Script busy/quota errors:
 * 1st failure -> 10s, 2nd -> 20s, 3rd -> 40s, 4th -> 80s, 5th+ -> 160s cap.
 */
export const computeSyncBackoffDelayMs = (
  consecutiveFailures: number,
  baseMs = 10000,
  maxMs = 160000
): number => {
  if (consecutiveFailures <= 0) return 0;
  const exponent = Math.min(10, Math.max(0, consecutiveFailures - 1));
  return Math.min(maxMs, baseMs * Math.pow(2, exponent));
};

/**
 * Evaluates whether a property needs a new monthly Google Sheet generated & installed
 * (on/after the 1st of the new month, or optionally prepared during the final 3 days of the current month).
 */
export const evaluateMonthlyRolloverNeed = (
  config: PropertySheetConfig | undefined,
  now: Date = new Date()
): MonthlyRolloverEvaluation => {
  const currentYearMonth = getYearMonthString(now);
  const year = now.getFullYear();
  const monthIndex = now.getMonth(); // 0-indexed
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const daysUntilFirst = Math.max(0, daysInMonth - dayOfMonth + 1);

  if (!config || !config.activeSpreadsheetId) {
    return {
      status: 'NOT_ASSIGNED',
      currentYearMonth,
      targetYearMonth: currentYearMonth,
      daysUntilFirst,
      message: 'No Google Sheet is currently assigned to this property.',
    };
  }

  const activeYm = config.activeYearMonth || currentYearMonth;
  if (activeYm < currentYearMonth) {
    return {
      status: 'ROLLOVER_DUE',
      currentYearMonth,
      activeYearMonth: activeYm,
      targetYearMonth: currentYearMonth,
      daysUntilFirst: 0,
      message: `New month (${currentYearMonth}) has started. Generate & install the ${currentYearMonth} sheet to replace ${activeYm}.`,
    };
  }

  const nextYm = getNextYearMonth(currentYearMonth);
  const alreadyHasNextMonth = (config.monthlyArchive || []).some(
    (entry) => entry.yearMonth === nextYm
  );
  if (activeYm === currentYearMonth && daysUntilFirst <= 3 && !alreadyHasNextMonth) {
    return {
      status: 'PRE_ROLLOVER_WINDOW',
      currentYearMonth,
      activeYearMonth: activeYm,
      targetYearMonth: nextYm,
      daysUntilFirst,
      message: `${nextYm} begins in ${daysUntilFirst} day${daysUntilFirst === 1 ? '' : 's'}. You can pre-generate & install the ${nextYm} sheet now.`,
    };
  }

  return {
    status: 'CURRENT',
    currentYearMonth,
    activeYearMonth: activeYm,
    targetYearMonth: nextYm,
    daysUntilFirst,
    message: `Active monthly sheet (${activeYm}) is up to date. Next scheduled rollover: ${nextYm}-01.`,
  };
};

const CLOSED_EVENT_STATUSES = new Set([
  'Completed',
  'Cancelled',
  'Function Completed',
  'Function Completed and Gift Sent',
]);

/**
 * Determines which operational records carry forward into the newly generated monthly sheet:
 * - 100% of Property Masters, Venues, Staff Roster, and Role Templates
 * - All Enquiries with eventDate >= `${targetYearMonth}-01`, OR still open/active, OR with unpaid balance > 0
 * - PaymentReceipts and TaxInvoices linked to those carried-forward Enquiries
 * - Latest 50 InternalChat messages for operational continuity
 * - Fresh CashierTallies, NightAudit, and a genesis AuditLog entry for the new month
 */
export const buildMonthlyRolloverCarryForward = (
  payload: UnitSheetPayload,
  targetYearMonth: string,
  actorName: string
): {
  nextPayload: UnitSheetPayload;
  carriedEnquiriesCount: number;
  archivedEnquiriesCount: number;
} => {
  const monthStartIso = `${targetYearMonth}-01`;

  const carriedEnquiries = payload.enquiries.filter((enq) => {
    const isFutureOrCurrentMonth = (enq.eventDate || '') >= monthStartIso;
    const isOpenStage = !CLOSED_EVENT_STATUSES.has(enq.status);
    const hasOpenBalance = Number(enq.balanceAmount || 0) > 0 && enq.status !== 'Cancelled';
    return isFutureOrCurrentMonth || isOpenStage || hasOpenBalance;
  });

  const carriedIds = new Set(carriedEnquiries.map((e) => e.id));
  const carriedReceipts = payload.paymentReceipts.filter((r) => carriedIds.has(r.enquiryId));
  const carriedInvoices = payload.taxInvoices.filter((inv) => carriedIds.has(inv.enquiryId));
  const carriedChat = payload.chatMessages.slice(-50);

  const rolloverAuditEntry: AuditLogEntry = {
    id: `audit-rollover-${targetYearMonth}-${Date.now()}`,
    unitCode: payload.unit.code,
    refNo: `ROLLOVER-${targetYearMonth}`,
    userId: actorName,
    fieldModified: 'Monthly Google Sheet Rollover',
    previousValue: payload.sheetConfig.activeYearMonth,
    newValue: `${targetYearMonth} (Carried ${carriedEnquiries.length} open/upcoming bookings + all 16 Masters)`,
    actionType: 'UPDATE',
    systemTimestamp: new Date().toISOString(),
  };

  return {
    nextPayload: {
      ...payload,
      enquiries: carriedEnquiries,
      paymentReceipts: carriedReceipts,
      taxInvoices: carriedInvoices,
      cashierTallies: [],
      nightAuditRecords: [],
      auditLogs: [rolloverAuditEntry],
      chatMessages: carriedChat,
    },
    carriedEnquiriesCount: carriedEnquiries.length,
    archivedEnquiriesCount: Math.max(0, payload.enquiries.length - carriedEnquiries.length),
  };
};

// Sanitize user records so plaintext passwords are NEVER written to Google Sheets
const sanitizeUserForSheet = (u: UserAccount): UserAccount => {
  const { password: _discarded, pin: _discardedPin, ...safe } = u;
  return safe;
};

const safeJsonParse = <T,>(raw: string | undefined): T | null => {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/**
 * Serializes any of the 13 VenuQ tabs into a clean 2D row array with human-readable columns
 * plus a final `_PayloadJSON` column for 100% lossless round-trip hydration.
 */
export const serializeUnitTabValues = (
  tab: SheetTabName,
  payload: UnitSheetPayload
): string[][] => {
  const nowIso = new Date().toISOString();

  switch (tab) {
    case 'MonthlyRegistry': {
      const header = [
        'UnitCode',
        'YearMonth',
        'Status',
        'SpreadsheetTitle',
        'SpreadsheetId',
        'SpreadsheetUrl',
        'CreatedAt',
        'CreatedBy',
        'CarriedEnquiries',
        '_PayloadJSON',
      ];
      const metaRow = [
        payload.unit.code,
        payload.sheetConfig.activeYearMonth,
        'META_CONFIG',
        payload.sheetConfig.activeSpreadsheetTitle,
        payload.sheetConfig.activeSpreadsheetId,
        payload.sheetConfig.activeSpreadsheetUrl,
        payload.sheetConfig.assignedAt,
        payload.sheetConfig.assignedBy,
        String(payload.enquiries.length),
        JSON.stringify({
          type: 'PROPERTY_SHEET_CONFIG',
          unit: payload.unit,
          sheetConfig: payload.sheetConfig,
        }),
      ];
      const archiveRows = (payload.sheetConfig.monthlyArchive || []).map((entry) => [
        payload.unit.code,
        entry.yearMonth,
        entry.status,
        entry.title,
        entry.spreadsheetId,
        entry.spreadsheetUrl,
        entry.createdAt,
        entry.createdBy,
        String(entry.carriedForwardEnquiries ?? ''),
        JSON.stringify({ type: 'MONTHLY_ARCHIVE_ENTRY', entry }),
      ]);
      return [header, metaRow, ...archiveRows];
    }

    case 'Enquiries': {
      const header = [
        'RefNo',
        'EventDate',
        'Session',
        'HallName',
        'GuestName',
        'CompanyName',
        'Phone',
        'EventType',
        'GPax',
        'PipelineStatus',
        'FinalStatus',
        'FinalBillValue',
        'AdvancePaid',
        'BalanceAmount',
        'UpdatedAt',
        '_PayloadJSON',
      ];
      const rows = payload.enquiries.map((e) => [
        e.refNo || '',
        e.eventDate || '',
        e.session || '',
        e.hallName || '',
        e.guestName || '',
        e.companyName || '',
        e.guestMobileMain || '',
        e.eventType || '',
        String(e.gPax ?? 0),
        e.status || '',
        e.finalStatus || '',
        String(e.finalBillValue ?? 0),
        String(e.advancePaidAmount ?? e.advanceAmount ?? 0),
        String(e.balanceDueAmount ?? e.balanceAmount ?? 0),
        e.updatedAt || nowIso,
        JSON.stringify(e),
      ]);
      return [header, ...rows];
    }

    case 'PaymentReceipts': {
      const header = [
        'ReceiptNo',
        'EnquiryRef',
        'GuestName',
        'Amount',
        'SettlementMode',
        'TransactionRef',
        'ReceivedBy',
        'Timestamp',
        '_PayloadJSON',
      ];
      const rows = payload.paymentReceipts.map((r) => [
        r.receiptNo || '',
        r.enquiryRefNo || '',
        r.guestName || '',
        String(r.amount ?? 0),
        r.settlementMode || '',
        r.transactionRef || '',
        r.receivedBy || '',
        r.timestamp || nowIso,
        JSON.stringify(r),
      ]);
      return [header, ...rows];
    }

    case 'TaxInvoices': {
      const header = [
        'InvoiceNo',
        'EnquiryRef',
        'GuestName',
        'InvoiceDate',
        'Subtotal',
        'TaxAmount',
        'TotalAmount',
        'GeneratedBy',
        '_PayloadJSON',
      ];
      const rows = payload.taxInvoices.map((inv) => [
        inv.invoiceNo || '',
        inv.enquiryRefNo || '',
        inv.guestName || '',
        inv.invoiceDate || '',
        String(inv.subtotal ?? 0),
        String((inv.cgstAmount ?? 0) + (inv.sgstAmount ?? 0)),
        String(inv.totalAmount ?? 0),
        inv.generatedBy || '',
        JSON.stringify(inv),
      ]);
      return [header, ...rows];
    }

    case 'CashierTallies': {
      const header = [
        'TallyNo',
        'Date',
        'Shift',
        'CashierName',
        'TotalCollection',
        'Timestamp',
        '_PayloadJSON',
      ];
      const rows = payload.cashierTallies.map((t) => [
        t.tallyNo || '',
        t.date || '',
        t.shift || '',
        t.cashierName || '',
        String(t.totalCollection ?? 0),
        t.timestamp || nowIso,
        JSON.stringify(t),
      ]);
      return [header, ...rows];
    }

    case 'NightAudit': {
      const header = [
        'Id',
        'Date',
        'AuditedBy',
        'AuditedAt',
        'TotalCollections',
        'ReceiptsCount',
        '_PayloadJSON',
      ];
      const rows = payload.nightAuditRecords.map((na) => [
        na.id || '',
        na.date || '',
        na.auditedByName || na.auditedBy || '',
        na.auditedAt || '',
        String(na.totalCollections ?? 0),
        String(na.receiptsCount ?? 0),
        JSON.stringify(na),
      ]);
      return [header, ...rows];
    }

    case 'AuditLogs': {
      const header = [
        'Timestamp',
        'RefNo',
        'UserId',
        'ActionType',
        'FieldModified',
        'PreviousValue',
        'NewValue',
        '_PayloadJSON',
      ];
      const rows = payload.auditLogs.map((al) => [
        al.systemTimestamp || nowIso,
        al.refNo || '',
        al.userId || '',
        al.actionType || '',
        al.fieldModified || '',
        al.previousValue || '',
        al.newValue || '',
        JSON.stringify(al),
      ]);
      return [header, ...rows];
    }

    case 'InternalChat': {
      const header = [
        'Timestamp',
        'Channel',
        'SenderName',
        'SenderRole',
        'ManagerOnly',
        'Text',
        '_PayloadJSON',
      ];
      const rows = payload.chatMessages.map((msg) => [
        msg.timestamp || nowIso,
        msg.channel || '',
        msg.senderName || '',
        msg.senderRole || '',
        msg.managerOnly ? 'YES' : 'NO',
        msg.text || '',
        JSON.stringify(msg),
      ]);
      return [header, ...rows];
    }

    case 'Venues': {
      const header = [
        'Id',
        'Name',
        'AreaSqFt',
        'DefaultMG',
        'MaxCapacity',
        'BaseRental',
        'ParentHallId',
        '_PayloadJSON',
      ];
      const rows = payload.venues.map((v) => [
        v.id || '',
        v.name || '',
        String(v.areaSqFt ?? ''),
        String(v.defaultMg ?? 0),
        String(v.maxCapacity ?? 0),
        String(v.baseRental ?? 0),
        v.parentHallId || '',
        JSON.stringify(v),
      ]);
      return [header, ...rows];
    }

    case 'MenuMasters': {
      const header = ['RecordType', 'Id', 'Name', 'Summary', '_PayloadJSON'];
      const pkgRows = payload.menuPackages.map((p) => [
        'MENU_PACKAGE',
        p.id,
        p.name,
        `${p.category || ''} • Rs.${p.baseRatePerPax ?? 0}/pax`,
        JSON.stringify(p),
      ]);
      const courseRows = payload.menuCoursesMaster.map((c) => [
        'MENU_COURSE',
        c.id,
        c.name,
        `${c.dishes?.length || 0} dishes`,
        JSON.stringify(c),
      ]);
      return [header, ...pkgRows, ...courseRows];
    }

    case 'OperationalMasters': {
      const header = ['MasterKey', 'Label', 'ItemCount', 'UpdatedAt', '_PayloadJSON'];
      const entries: Array<[string, string, number, unknown]> = [
        ['sessionSlotsConfig', 'Session Slots & Timings', payload.sessionSlotsConfig?.slots?.length || 0, payload.sessionSlotsConfig],
        ['inclusionsMaster', 'Amenities & Inclusions', payload.inclusionsMaster.length, payload.inclusionsMaster],
        ['eventTypesMaster', 'Event Types Master', payload.eventTypesMaster.length, payload.eventTypesMaster],
        ['dropdownClassifications', 'Dropdowns & Classifications', 1, payload.dropdownClassifications],
        ['beoPresets', 'BEO & FP Presets', 1, payload.beoPresets],
        ['muhurthamDates', 'Muhurtham Calendar Dates', payload.muhurthamDates.length, payload.muhurthamDates],
        ['billingTariffRules', 'Rate, GST & Tariff Rules', 1, payload.billingTariffRules],
        ['erpMasters', 'ERP Foundation Masters', 1, payload.erpMasters],
        ['startupImage', 'Property Branding Startup Image', payload.startupImage ? 1 : 0, payload.startupImage],
      ];
      const rows = entries.map(([key, label, count, data]) => [
        key,
        label,
        String(count),
        nowIso,
        JSON.stringify(data),
      ]);
      return [header, ...rows];
    }

    case 'CommercialMasters': {
      const header = ['MasterKey', 'Label', 'ItemCount', 'UpdatedAt', '_PayloadJSON'];
      const entries: Array<[string, string, number, unknown]> = [
        ['corporateClients', 'Corporate Clients & Agencies', payload.corporateClients.length, payload.corporateClients],
        ['leadSourcesMaster', 'Lead Sources & Channels', payload.leadSourcesMaster.length, payload.leadSourcesMaster],
        ['accountHandlers', 'Key Account Managers', payload.accountHandlers.length, payload.accountHandlers],
        ['settlementModesMaster', 'Settlement Modes & GL', payload.settlementModesMaster.length, payload.settlementModesMaster],
        ['cashierInvoiceSeriesMaster', 'Cashier Invoice Series', payload.cashierInvoiceSeriesMaster.length, payload.cashierInvoiceSeriesMaster],
        ['quotationSettings', 'Quotation Settings & Terms', 1, payload.quotationSettings],
        ['proformaSettings', 'Proforma & Bank Remittance', 1, payload.proformaSettings],
      ];
      const rows = entries.map(([key, label, count, data]) => [
        key,
        label,
        String(count),
        nowIso,
        JSON.stringify(data),
      ]);
      return [header, ...rows];
    }

    case 'UnitStaff': {
      const header = [
        'RecordType',
        'Id',
        'UsernameOrCode',
        'Name',
        'Role',
        'Department',
        'UnitCode',
        '_PayloadJSON',
      ];
      const userRows = payload.unitUsers.map((u) => {
        const safe = sanitizeUserForSheet(u);
        return [
          'USER_ACCOUNT',
          safe.id,
          safe.username,
          safe.name,
          safe.role,
          safe.department || '',
          safe.assignedUnitCode || payload.unit.code,
          JSON.stringify(safe),
        ];
      });
      const tplRows = payload.roleTemplates.map((t) => [
        'ROLE_TEMPLATE',
        t.id,
        t.code,
        t.name,
        t.baseRole,
        t.department,
        payload.unit.code,
        JSON.stringify(t),
      ]);
      return [header, ...userRows, ...tplRows];
    }
  }
};

/**
 * Parses a batchGet response map (`tabName -> rows[][]`) back into a strongly typed HydratedUnitFromSheet object.
 */
export const deserializeUnitFromSheetRows = (
  rowsByTab: Partial<Record<SheetTabName, string[][]>>,
  spreadsheetTitle: string,
  discoveredTabs: string[]
): HydratedUnitFromSheet => {
  const result: HydratedUnitFromSheet = {
    discoveredTabs,
    spreadsheetTitle,
  };

  const extractLastColPayloads = <T,>(rows: string[][] | undefined): T[] => {
    if (!Array.isArray(rows) || rows.length <= 1) return [];
    const header = rows[0] || [];
    const payloadColIdx = header.indexOf('_PayloadJSON');
    const out: T[] = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;
      const raw = payloadColIdx >= 0 ? row[payloadColIdx] : row[row.length - 1];
      const parsed = safeJsonParse<T>(raw);
      if (parsed !== null) {
        out.push(parsed);
      }
    }
    return out;
  };

  // MonthlyRegistry
  if (rowsByTab.MonthlyRegistry && rowsByTab.MonthlyRegistry.length > 1) {
    const entries = extractLastColPayloads<{
      type?: string;
      unit?: HotelUnit;
      sheetConfig?: PropertySheetConfig;
      entry?: MonthlySheetEntry;
    }>(rowsByTab.MonthlyRegistry);
    const archiveEntries: MonthlySheetEntry[] = [];
    for (const item of entries) {
      if (item.type === 'PROPERTY_SHEET_CONFIG') {
        if (item.unit) result.unit = item.unit;
        if (item.sheetConfig) result.sheetConfig = item.sheetConfig;
      } else if (item.type === 'MONTHLY_ARCHIVE_ENTRY' && item.entry) {
        archiveEntries.push(item.entry);
      }
    }
    if (archiveEntries.length > 0) {
      result.sheetConfig = {
        ...(result.sheetConfig || {}),
        monthlyArchive: archiveEntries,
      };
    }
  }

  if (rowsByTab.Enquiries) {
    result.enquiries = extractLastColPayloads<Enquiry>(rowsByTab.Enquiries);
  }
  if (rowsByTab.PaymentReceipts) {
    result.paymentReceipts = extractLastColPayloads<PaymentReceipt>(rowsByTab.PaymentReceipts);
  }
  if (rowsByTab.TaxInvoices) {
    result.taxInvoices = extractLastColPayloads<TaxInvoice>(rowsByTab.TaxInvoices);
  }
  if (rowsByTab.CashierTallies) {
    result.cashierTallies = extractLastColPayloads<CashierTallyEntry>(rowsByTab.CashierTallies);
  }
  if (rowsByTab.NightAudit) {
    result.nightAuditRecords = extractLastColPayloads<NightAuditRecord>(rowsByTab.NightAudit);
  }
  if (rowsByTab.AuditLogs) {
    result.auditLogs = extractLastColPayloads<AuditLogEntry>(rowsByTab.AuditLogs);
  }
  if (rowsByTab.InternalChat) {
    result.chatMessages = extractLastColPayloads<ChatMessage>(rowsByTab.InternalChat);
  }
  if (rowsByTab.Venues) {
    const parsedVenues = extractLastColPayloads<VenueHall>(rowsByTab.Venues);
    if (parsedVenues.length > 0) {
      result.venues = parsedVenues;
    }
  }

  // MenuMasters
  if (rowsByTab.MenuMasters && rowsByTab.MenuMasters.length > 1) {
    const header = rowsByTab.MenuMasters[0] || [];
    const payloadIdx = header.indexOf('_PayloadJSON');
    const pkgs: MenuPackageMaster[] = [];
    const courses: MenuCourseCategoryMaster[] = [];
    for (let i = 1; i < rowsByTab.MenuMasters.length; i++) {
      const row = rowsByTab.MenuMasters[i];
      if (!row || row.length === 0) continue;
      const recordType = row[0];
      const raw = payloadIdx >= 0 ? row[payloadIdx] : row[row.length - 1];
      if (recordType === 'MENU_PACKAGE') {
        const parsed = safeJsonParse<MenuPackageMaster>(raw);
        if (parsed) pkgs.push(parsed);
      } else if (recordType === 'MENU_COURSE') {
        const parsed = safeJsonParse<MenuCourseCategoryMaster>(raw);
        if (parsed) courses.push(parsed);
      }
    }
    if (pkgs.length > 0) result.menuPackages = pkgs;
    if (courses.length > 0) result.menuCoursesMaster = courses;
  }

  // Key-value master tabs
  const parseMasterKvTab = (rows: string[][] | undefined): Record<string, unknown> => {
    const map: Record<string, unknown> = {};
    if (!Array.isArray(rows) || rows.length <= 1) return map;
    const header = rows[0] || [];
    const payloadIdx = header.indexOf('_PayloadJSON');
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[0]) continue;
      const raw = payloadIdx >= 0 ? row[payloadIdx] : row[row.length - 1];
      const parsed = safeJsonParse<unknown>(raw);
      if (parsed !== null) {
        map[row[0]] = parsed;
      }
    }
    return map;
  };

  const opMap = parseMasterKvTab(rowsByTab.OperationalMasters);
  if (opMap.sessionSlotsConfig) result.sessionSlotsConfig = opMap.sessionSlotsConfig as SessionSlotsMasterConfig;
  if (Array.isArray(opMap.inclusionsMaster)) result.inclusionsMaster = opMap.inclusionsMaster as InclusionMaster[];
  if (Array.isArray(opMap.eventTypesMaster)) result.eventTypesMaster = opMap.eventTypesMaster as EventTypeMaster[];
  if (opMap.dropdownClassifications)
    result.dropdownClassifications = opMap.dropdownClassifications as DropdownClassificationsMasterConfig;
  if (opMap.beoPresets) result.beoPresets = opMap.beoPresets as BeoPresetsMasterConfig;
  if (Array.isArray(opMap.muhurthamDates)) result.muhurthamDates = opMap.muhurthamDates as MuhurthamMasterDay[];
  if (opMap.billingTariffRules) result.billingTariffRules = opMap.billingTariffRules as BillingTariffRulesMasterConfig;
  if (opMap.erpMasters) result.erpMasters = opMap.erpMasters as ErpMastersConfig;
  if (typeof opMap.startupImage === 'string') result.startupImage = opMap.startupImage;

  const commMap = parseMasterKvTab(rowsByTab.CommercialMasters);
  if (Array.isArray(commMap.corporateClients)) result.corporateClients = commMap.corporateClients as CorporateClientMaster[];
  if (Array.isArray(commMap.leadSourcesMaster)) result.leadSourcesMaster = commMap.leadSourcesMaster as LeadSourceMaster[];
  if (Array.isArray(commMap.accountHandlers)) result.accountHandlers = commMap.accountHandlers as KeyAccountManagerMaster[];
  if (Array.isArray(commMap.settlementModesMaster))
    result.settlementModesMaster = commMap.settlementModesMaster as SettlementModeMaster[];
  if (Array.isArray(commMap.cashierInvoiceSeriesMaster))
    result.cashierInvoiceSeriesMaster = commMap.cashierInvoiceSeriesMaster as CashierInvoiceSeriesMaster[];
  if (commMap.quotationSettings) result.quotationSettings = commMap.quotationSettings as QuotationSettingsConfig;
  if (commMap.proformaSettings) result.proformaSettings = commMap.proformaSettings as ProformaInvoiceSettings;

  // UnitStaff
  if (rowsByTab.UnitStaff && rowsByTab.UnitStaff.length > 1) {
    const header = rowsByTab.UnitStaff[0] || [];
    const payloadIdx = header.indexOf('_PayloadJSON');
    const parsedUsers: UserAccount[] = [];
    const parsedTemplates: RolePresetTemplate[] = [];
    for (let i = 1; i < rowsByTab.UnitStaff.length; i++) {
      const row = rowsByTab.UnitStaff[i];
      if (!row || row.length === 0) continue;
      const recordType = row[0];
      const raw = payloadIdx >= 0 ? row[payloadIdx] : row[row.length - 1];
      if (recordType === 'USER_ACCOUNT') {
        const u = safeJsonParse<UserAccount>(raw);
        if (u && u.username) parsedUsers.push(u);
      } else if (recordType === 'ROLE_TEMPLATE') {
        const tpl = safeJsonParse<RolePresetTemplate>(raw);
        if (tpl && tpl.id) parsedTemplates.push(tpl);
      }
    }
    if (parsedUsers.length > 0) result.unitUsers = parsedUsers;
    if (parsedTemplates.length > 0) result.roleTemplates = parsedTemplates;
  }

  return result;
};

// ---------------- Backend Express Proxy Client (/api/storage/*) ----------------
// Zero direct browser calls to script.google.com or sheets.googleapis.com.
// The shared APPS_SCRIPT_BRIDGE_SECRET is injected strictly server-side by server.ts.

export interface SpreadsheetMetadataInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitles: string[];
  sheetIdByTitle: Record<string, number>;
}

const storageProxyFetch = async <T,>(
  endpoint: string,
  init: RequestInit = {},
  actorRole?: string
): Promise<T> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (actorRole) {
    headers['x-venuq-actor-role'] = actorRole;
  }

  let res: Response;
  try {
    res = await fetch(endpoint, { ...init, headers });
  } catch {
    throw new GoogleSheetsApiError(
      'Unable to reach VenuQ backend storage service.',
      503,
      'NETWORK_ERROR',
      true
    );
  }

  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    // non-json error response
  }

  if (!res.ok || json.ok === false) {
    const errMsg = String(json.error || res.statusText || 'Backend storage bridge request failed.');
    const retryable = Boolean(json.retryable) || res.status === 429 || res.status === 503;
    throw new GoogleSheetsApiError(
      errMsg,
      res.status,
      typeof json.code === 'string' ? json.code : undefined,
      retryable
    );
  }

  return json as T;
};

export const fetchStorageBridgeStatus = async (actorRole?: string): Promise<StorageBridgeStatus> => {
  try {
    return await storageProxyFetch<StorageBridgeStatus>('/api/storage/status', { method: 'GET' }, actorRole);
  } catch {
    return {
      configured: false,
      source: 'unconfigured',
      syncIntervalMs: 10000,
      lastHealthCheckAt: null,
      lastHealthOk: false,
    };
  }
};

export const generateBridgeSecretOnServer = async (
  actorRole: string
): Promise<{ ok: boolean; secret?: string; secretManagedByEnv?: boolean; message?: string }> => {
  return storageProxyFetch('/api/storage/generate-secret', { method: 'POST' }, actorRole);
};

export const saveStorageBridgeConfig = async (
  bridgeUrl: string,
  bridgeSecret: string | undefined,
  actorRole: string
): Promise<{ ok: boolean; configured: boolean; maskedUrl?: string; lastHealthCheckAt?: string }> => {
  return storageProxyFetch(
    '/api/storage/config',
    {
      method: 'POST',
      body: JSON.stringify({ bridgeUrl, bridgeSecret }),
    },
    actorRole
  );
};

export const disconnectStorageBridgeOnServer = async (
  actorRole: string
): Promise<{ ok: boolean; configured: boolean }> => {
  return storageProxyFetch(
    '/api/storage/config',
    {
      method: 'POST',
      body: JSON.stringify({ disconnect: true }),
    },
    actorRole
  );
};

export const bridgePing = async (
  actorRole?: string
): Promise<{ ok: boolean; version?: string; timestamp?: string }> => {
  return storageProxyFetch(
    '/api/storage/bridge',
    {
      method: 'POST',
      body: JSON.stringify({ action: 'ping', manualTrigger: Boolean(actorRole) }),
    },
    actorRole
  );
};

export const bridgeEnsureYearlySheet = async (
  propertyName: string,
  startDate: Date | string,
  options?: { existingSpreadsheetId?: string; manualTrigger?: boolean; actorRole?: string }
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  created: boolean;
}> => {
  const sheetTitle = getYearlySheetTitle(propertyName, startDate);
  const res = await storageProxyFetch<{
    ok: boolean;
    spreadsheetId: string;
    spreadsheetUrl?: string;
    title?: string;
    created?: boolean;
  }>(
    '/api/storage/bridge',
    {
      method: 'POST',
      body: JSON.stringify({
        action: 'ensureYearlySheet',
        sheetTitle,
        spreadsheetId: options?.existingSpreadsheetId || undefined,
        manualTrigger: Boolean(options?.manualTrigger),
      }),
    },
    options?.actorRole
  );

  return {
    spreadsheetId: res.spreadsheetId,
    spreadsheetUrl: res.spreadsheetUrl || buildSpreadsheetUrl(res.spreadsheetId),
    title: res.title || sheetTitle,
    created: Boolean(res.created),
  };
};

export const bridgeReadUnitTabs = async (
  spreadsheetId: string,
  tabs: SheetTabName[] = ALL_SHEET_TABS
): Promise<HydratedUnitFromSheet> => {
  const res = await storageProxyFetch<{
    ok: boolean;
    spreadsheetId: string;
    title?: string;
    discoveredTabs?: string[];
    rowsByTab?: Partial<Record<SheetTabName, string[][]>>;
  }>('/api/storage/bridge', {
    method: 'POST',
    body: JSON.stringify({
      action: 'readTabs',
      spreadsheetId,
      tabs,
    }),
  });

  return deserializeUnitFromSheetRows(
    res.rowsByTab || {},
    res.title || spreadsheetId,
    res.discoveredTabs || []
  );
};

export const bridgeWriteUnitTabs = async (
  spreadsheetId: string,
  tabsToWrite: SheetTabName[],
  payload: UnitSheetPayload
): Promise<{ writtenTabs: SheetTabName[]; totalRowsWritten: number; updatedAt?: string }> => {
  const uniqueTabs = Array.from(new Set(tabsToWrite));
  if (uniqueTabs.length === 0) {
    return { writtenTabs: [], totalRowsWritten: 0 };
  }

  let totalRowsWritten = 0;
  const tabData: Partial<Record<SheetTabName, string[][]>> = {};
  uniqueTabs.forEach((tab) => {
    const values = serializeUnitTabValues(tab, payload);
    totalRowsWritten += Math.max(0, values.length - 1);
    tabData[tab] = values;
  });

  const res = await storageProxyFetch<{
    ok: boolean;
    writtenTabs?: SheetTabName[];
    updatedAt?: string;
  }>('/api/storage/bridge', {
    method: 'POST',
    body: JSON.stringify({
      action: 'writeTabs',
      spreadsheetId,
      tabData,
    }),
  });

  return {
    writtenTabs: res.writtenTabs || uniqueTabs,
    totalRowsWritten,
    updatedAt: res.updatedAt,
  };
};
