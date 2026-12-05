import type { PropertySubscriptionRecord } from '../types';
import type {
  HotQubeEnquiry,
  HotQubeExistingSystem,
  HotQubeLeadSource,
  HotQubeLeadTemperature,
  HotQubeLifecycleStage,
  HotQubeQuotation,
} from '../types/hotqubeCrm';
import { ALL_HOTQUBE_STAGES } from './hotqubeCrmEngine';
import { evaluatePropertyLicense } from './propertyLicensing';

export const HOTQUBE_SHEET_TABS = {
  ENQUIRIES: 'Sales Enquiries',
  QUOTATIONS: 'Quotations',
  SUBSCRIPTIONS: 'Subscriptions',
} as const;

export const ENQUIRY_SHEET_HEADERS = [
  'ID',
  'Enquiry Ref',
  'Property Name',
  'Organisation',
  'Category',
  'Contact Person',
  'Designation',
  'Mobile',
  'Email',
  'City',
  'State',
  'Halls',
  'Departments',
  'Users',
  'Seating Capacity',
  'Est Monthly Events',
  'Existing System',
  'Lead Source',
  'Stage',
  'Temperature',
  'Est Monthly Value (INR)',
  'Next Follow-Up Date',
  'Next Follow-Up Time',
  'Next Follow-Up Action',
  'Demo Date',
  'Requirements',
  'Internal Notes',
  'Updated At',
] as const;

export const QUOTATION_SHEET_HEADERS = [
  'ID',
  'Quotation Ref',
  'Rev',
  'Status',
  'Enquiry Ref',
  'Customer / Property',
  'Organisation',
  'Contact Person',
  'Plan Tier',
  'Halls',
  'Departments',
  'Included Users',
  'Extra Users',
  'Period (Months)',
  'Effective Monthly (INR)',
  'Implementation (INR)',
  'GST (INR)',
  'Total Value (INR)',
  'Valid Until',
  'Updated At',
] as const;

export const SUBSCRIPTION_SHEET_HEADERS = [
  'Unit Code',
  'Property Name',
  'Plan / Tier',
  'License Status',
  'Expiry Date',
  'Grace Hours Remaining',
  'Enabled Modules',
  'Latest Invoice Due (INR)',
  'Latest Invoice Status',
] as const;

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function serializeEnquiryToSheetRow(e: HotQubeEnquiry): (string | number)[] {
  return [
    e.id,
    e.refNo,
    e.propertyName,
    e.organisationName || '',
    e.propertyCategory || '',
    e.contactPerson || '',
    e.contactDesignation || '',
    e.contactMobile || '',
    e.contactEmail || '',
    e.city || '',
    e.state || '',
    e.hallCount,
    e.departmentCount,
    e.userCount,
    e.seatingCapacity,
    e.estimatedMonthlyEvents,
    e.existingSystem,
    e.leadSource,
    e.stage,
    e.temperature,
    e.estimatedMonthlyValue,
    e.nextFollowUpDate || '',
    e.nextFollowUpTime || '',
    e.nextFollowUpAction || '',
    e.demoDate || '',
    e.requirementsSummary || '',
    e.internalNotes || '',
    e.updatedAt,
  ];
}

export function serializeQuotationToSheetRow(q: HotQubeQuotation): (string | number)[] {
  return [
    q.id,
    q.refNo,
    q.revision,
    q.status,
    q.enquiryRefNo || '',
    q.customerName,
    q.organisationName || '',
    q.contactPerson || '',
    q.tier,
    q.hallCount,
    q.departments,
    q.summary.includedUsernames,
    q.additionalUsernames,
    q.billingPeriodMonths,
    q.summary.effectiveMonthlySubscription,
    q.summary.implementationCharge,
    q.summary.gstAmount,
    q.totalQuotationValue,
    q.validUntil || '',
    q.updatedAt,
  ];
}

export function serializeSubscriptionToSheetRow(
  sub: PropertySubscriptionRecord,
  propertyName = sub.unitCode,
  nowMs = Date.now()
): (string | number)[] {
  const evalRes = evaluatePropertyLicense(sub, 'Admin', new Date(nowMs));
  const propEval = evalRes.property;
  const latestInv = (sub.invoices || [])[0];
  const enabledMods = Object.entries(sub.modules || {})
    .filter(([, m]) => m?.enabled)
    .map(([k]) => k);
  return [
    sub.unitCode,
    propertyName,
    sub.isPerpetual ? 'Perpetual' : 'Standard Subscription',
    propEval.status,
    sub.isPerpetual ? 'Perpetual' : (sub.expiresAt || '').slice(0, 10),
    propEval.graceRemainingMs
      ? Math.max(0, Math.round(propEval.graceRemainingMs / (1000 * 3600)))
      : 0,
    enabledMods.join(', '),
    latestInv ? Math.max(0, (latestInv.amountInvoiced || 0) - (latestInv.amountPaid || 0)) : 0,
    latestInv?.status ?? 'N/A',
  ];
}

const VALID_STAGES = new Set<string>(ALL_HOTQUBE_STAGES);
const VALID_TEMPS = new Set<string>(['Hot', 'Warm', 'Cold']);
const VALID_SOURCES = new Set<string>([
  'Website',
  'WhatsApp',
  'Phone',
  'Referral',
  'Direct Visit',
  'LinkedIn',
  'Exhibition',
  'Other',
]);
const VALID_SYSTEMS = new Set<string>([
  'Manual Registers',
  'Excel / Spreadsheets',
  'Competing Software',
  'None / New Venue',
]);

export function parseSheetRowToEnquiry(
  row: unknown[],
  fallbackIndex: number,
  nowIso = new Date().toISOString()
): HotQubeEnquiry | null {
  const cell = (idx: number) => String(row[idx] ?? '').trim();
  const propertyName = cell(2);
  if (!propertyName) return null;

  const rawStage = cell(18);
  const stage: HotQubeLifecycleStage = VALID_STAGES.has(rawStage)
    ? (rawStage as HotQubeLifecycleStage)
    : 'Enquiry Received';

  const rawTemp = cell(19);
  const temperature: HotQubeLeadTemperature = VALID_TEMPS.has(rawTemp)
    ? (rawTemp as HotQubeLeadTemperature)
    : 'Warm';

  const rawSource = cell(17);
  const leadSource: HotQubeLeadSource = VALID_SOURCES.has(rawSource)
    ? (rawSource as HotQubeLeadSource)
    : 'Other';

  const rawSystem = cell(16);
  const existingSystem: HotQubeExistingSystem = VALID_SYSTEMS.has(rawSystem)
    ? (rawSystem as HotQubeExistingSystem)
    : 'Manual Registers';

  const id = cell(0) || `hq-enq-sheet-${Date.now()}-${fallbackIndex}`;
  const refNo = cell(1) || `VQ/ENQ/${new Date().getFullYear()}/${String(fallbackIndex + 1).padStart(5, '0')}`;
  const updatedAt = cell(27) || nowIso;

  return {
    id,
    refNo,
    propertyName,
    organisationName: cell(3),
    propertyCategory: cell(4) || 'Convention Centre',
    contactPerson: cell(5),
    contactDesignation: cell(6),
    contactMobile: cell(7),
    contactEmail: cell(8),
    address: '',
    city: cell(9),
    district: '',
    state: cell(10),
    pinCode: '',
    propertyCount: 1,
    hallCount: Math.max(1, Math.round(Number(cell(11)) || 1)),
    departmentCount: Math.max(0, Math.round(Number(cell(12)) || 4)),
    userCount: Math.max(0, Math.round(Number(cell(13)) || 6)),
    seatingCapacity: Math.max(0, Math.round(Number(cell(14)) || 0)),
    estimatedMonthlyEvents: Math.max(0, Math.round(Number(cell(15)) || 0)),
    existingSystem,
    requirementsSummary: cell(25),
    leadSource,
    estimatedMonthlyValue: Math.max(0, Number(cell(20)) || 0),
    nextFollowUpDate: cell(21) || undefined,
    nextFollowUpTime: cell(22) || undefined,
    nextFollowUpAction: cell(23) || undefined,
    demoDate: cell(24) || undefined,
    stage,
    temperature,
    attachments: [],
    internalNotes: cell(26),
    activities: [
      {
        id: `act-import-${fallbackIndex}`,
        timestamp: nowIso,
        type: 'NOTE',
        title: 'Synced from Google Sheets',
        actor: 'HotQube Proprietor',
      },
    ],
    quotationIds: [],
    createdAt: updatedAt,
    updatedAt,
  };
}

export function extractSpreadsheetIdFromInput(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  return trimmed;
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    let errDetail = response.statusText;
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json?.error?.message) errDetail = json.error.message;
    } catch {
      // ignore non-JSON body
    }
    throw new SheetsApiError(`Google Sheets API (${response.status}): ${errDetail}`, response.status);
  }

  return (await response.json()) as T;
}

export interface SpreadsheetMetadataResult {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

export async function createHotQubeSpreadsheet(
  accessToken: string,
  title = 'HotQube VenuQ Business Console ERP'
): Promise<SpreadsheetMetadataResult> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: { properties: { title: string } }[];
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: HOTQUBE_SHEET_TABS.ENQUIRIES } },
        { properties: { title: HOTQUBE_SHEET_TABS.QUOTATIONS } },
        { properties: { title: HOTQUBE_SHEET_TABS.SUBSCRIPTIONS } },
      ],
    }),
  });

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    spreadsheetUrl: created.spreadsheetUrl,
    sheetTitles: created.sheets.map((s) => s.properties.title),
  };
}

export async function inspectAndEnsureHotQubeTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadataResult> {
  const meta = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: { properties: { title: string } }[];
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  const existingTitles = new Set((meta.sheets || []).map((s) => s.properties.title));
  const requiredTabs = [
    HOTQUBE_SHEET_TABS.ENQUIRIES,
    HOTQUBE_SHEET_TABS.QUOTATIONS,
    HOTQUBE_SHEET_TABS.SUBSCRIPTIONS,
  ];
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
  }

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    sheetTitles: Array.from(new Set([...existingTitles, ...missingTabs])),
  };
}

export async function pushHotQubeDataToSheet(
  accessToken: string,
  spreadsheetId: string,
  payload: {
    enquiries: HotQubeEnquiry[];
    quotations: HotQubeQuotation[];
    subscriptions: PropertySubscriptionRecord[];
    propertyNamesByUnitCode?: Record<string, string>;
  }
): Promise<{
  metadata: SpreadsheetMetadataResult;
  syncedCounts: { enquiries: number; quotations: number; subscriptions: number };
}> {
  const metadata = await inspectAndEnsureHotQubeTabs(accessToken, spreadsheetId);

  const enquiryValues = [
    [...ENQUIRY_SHEET_HEADERS],
    ...payload.enquiries.map((e) => serializeEnquiryToSheetRow(e)),
  ];
  const quotationValues = [
    [...QUOTATION_SHEET_HEADERS],
    ...payload.quotations.map((q) => serializeQuotationToSheetRow(q)),
  ];
  const subscriptionValues = [
    [...SUBSCRIPTION_SHEET_HEADERS],
    ...payload.subscriptions
      .filter((s) => s.unitCode !== 'IN00')
      .map((s) =>
        serializeSubscriptionToSheetRow(
          s,
          payload.propertyNamesByUnitCode?.[s.unitCode] || s.unitCode
        )
      ),
  ];

  // Clear existing ranges first so removed quotation rows do not leave stale trailing lines
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [
          `'${HOTQUBE_SHEET_TABS.ENQUIRIES}'!A:AB`,
          `'${HOTQUBE_SHEET_TABS.QUOTATIONS}'!A:T`,
          `'${HOTQUBE_SHEET_TABS.SUBSCRIPTIONS}'!A:I`,
        ],
      }),
    }
  );

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${HOTQUBE_SHEET_TABS.ENQUIRIES}'!A1`,
            majorDimension: 'ROWS',
            values: enquiryValues,
          },
          {
            range: `'${HOTQUBE_SHEET_TABS.QUOTATIONS}'!A1`,
            majorDimension: 'ROWS',
            values: quotationValues,
          },
          {
            range: `'${HOTQUBE_SHEET_TABS.SUBSCRIPTIONS}'!A1`,
            majorDimension: 'ROWS',
            values: subscriptionValues,
          },
        ],
      }),
    }
  );

  return {
    metadata,
    syncedCounts: {
      enquiries: payload.enquiries.length,
      quotations: payload.quotations.length,
      subscriptions: subscriptionValues.length - 1,
    },
  };
}

export async function fetchEnquiriesFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{ metadata: SpreadsheetMetadataResult; enquiries: HotQubeEnquiry[] }> {
  const metadata = await inspectAndEnsureHotQubeTabs(accessToken, spreadsheetId);
  const range = encodeURIComponent(`'${HOTQUBE_SHEET_TABS.ENQUIRIES}'!A1:AB1000`);
  const res = await sheetsFetch<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}`,
    accessToken
  );

  const rows = res.values || [];
  if (rows.length <= 1) {
    return { metadata, enquiries: [] };
  }

  const enquiries: HotQubeEnquiry[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const parsed = parseSheetRowToEnquiry(rows[i], i - 1);
    if (parsed) enquiries.push(parsed);
  }

  return { metadata, enquiries };
}
