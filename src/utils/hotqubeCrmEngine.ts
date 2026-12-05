import type { PropertySubscriptionRecord } from '../types';
import type {
  HotQubeBillingPeriodMonths,
  HotQubeEnquiry,
  HotQubeLifecycleStage,
  HotQubePlanTierConfig,
  HotQubePlanTierKey,
  HotQubeQuotation,
  HotQubeQuotationCalculationInput,
  HotQubeQuotationSummary,
  HotQubeWorkspaceConfig,
} from '../types/hotqubeCrm';
import { evaluatePropertyLicense } from './propertyLicensing';
import { formatINR } from './formatters';

export const HOTQUBE_PRIMARY_LIFECYCLE_STAGES: HotQubeLifecycleStage[] = [
  'Enquiry Received',
  'Lead Qualification',
  'Demonstration',
  'Quotation Sent',
  'Negotiation',
  'Commercial Agreement',
  'Property Onboarding',
  'Trial Active',
  'Converted',
  'Renewal',
];

export const HOTQUBE_HOLD_AND_ARCHIVE_STAGES: HotQubeLifecycleStage[] = [
  'On Hold',
  'Lost',
  'Not Interested',
  'Future Prospect',
];

export const ALL_HOTQUBE_STAGES: HotQubeLifecycleStage[] = [
  ...HOTQUBE_PRIMARY_LIFECYCLE_STAGES,
  ...HOTQUBE_HOLD_AND_ARCHIVE_STAGES,
];

export const KANBAN_VISIBLE_STAGES: HotQubeLifecycleStage[] = [
  'Enquiry Received',
  'Lead Qualification',
  'Demonstration',
  'Quotation Sent',
  'Negotiation',
  'Commercial Agreement',
  'Property Onboarding',
  'Trial Active',
  'Converted',
  'Renewal',
];

export const DEFAULT_HOTQUBE_PLANS: Record<HotQubePlanTierKey, HotQubePlanTierConfig> = {
  Starter: {
    tier: 'Starter',
    name: 'Starter',
    tagline: 'Single & small venues (up to 2 halls)',
    pricingMode: 'flat_base',
    baseMonthlyRate: 999,
    perHallMonthlyRate: 500,
    maxBaseHalls: 2,
    includedUsernames: 6,
    additionalUserMonthlyRate: 100,
    defaultImplementationFee: 0,
    enabledModules: [
      'Enquiry & Pipeline CRM',
      'Hall Availability & Conflict Guard',
      'Proforma & Quotations',
      'Advance & Payment Receipts',
      'Function Prospectus (BEO)',
    ],
  },
  Growth: {
    tier: 'Growth',
    name: 'Growth',
    tagline: 'Multi-hall convention centres & hotels (3–6 halls)',
    pricingMode: 'per_hall',
    baseMonthlyRate: 1500,
    perHallMonthlyRate: 500,
    maxBaseHalls: 2,
    includedUsernames: 16,
    additionalUserMonthlyRate: 100,
    defaultImplementationFee: 0,
    enabledModules: [
      'Enquiry & Pipeline CRM',
      'Hall Availability & Conflict Guard',
      'Proforma & Quotations',
      'Advance & Payment Receipts',
      'Function Prospectus (BEO) & Kitchen Sheets',
      'GST Tax Invoicing & Cashier Tally',
      'Analytics & Executive Reports',
    ],
  },
  Enterprise: {
    tier: 'Enterprise',
    name: 'Enterprise',
    tagline: 'Large hotels, resorts & multi-property groups (7+ halls)',
    pricingMode: 'per_hall',
    baseMonthlyRate: 3500,
    perHallMonthlyRate: 500,
    maxBaseHalls: 2,
    includedUsernames: 30,
    additionalUserMonthlyRate: 100,
    defaultImplementationFee: 0,
    enabledModules: [
      'All Growth Modules Included',
      'Multi-Property Consolidated Analytics',
      'Night Audit & Financial Period Lock',
      'Custom Role Preset Templates & RBAC',
      'Dedicated Priority Onboarding & Training',
      'Google Sheets & Cloud Backup Sync',
    ],
  },
};

export const DEFAULT_HOTQUBE_WORKSPACE_CONFIG: HotQubeWorkspaceConfig = {
  id: 'default',
  companyName: 'HotQube Hospitality',
  companyTagline: 'Smart Venue Management SaaS Operations',
  productName: 'VenuQ Smart Venue Management',
  companyPhone: '+91 82497 70898',
  companyEmail: 'hello@hotqube.in',
  companyWebsite: 'https://venuq.hotqube.in',
  companyGstin: '',
  companyAddress: 'HotQube Hospitality Systems, India',
  plans: DEFAULT_HOTQUBE_PLANS,
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export function recommendTierForHallCount(hallCount: number): HotQubePlanTierKey {
  if (hallCount <= 2) return 'Starter';
  if (hallCount <= 6) return 'Growth';
  return 'Enterprise';
}

/**
 * Pure, deterministic commercial calculator for HotQube SaaS quotations.
 */
export function calculateQuotationCommercials(
  input: HotQubeQuotationCalculationInput
): HotQubeQuotationSummary {
  const halls = Math.max(1, Math.round(Number(input.hallCount) || 1));
  const maxBaseHalls = Math.max(1, Math.round(Number(input.maxBaseHalls) || 2));
  const baseRate = Math.max(0, Number(input.baseMonthlyRate) || 0);
  const perHallRate = Math.max(0, Number(input.perHallMonthlyRate) || 0);
  const includedUsers = Math.max(1, Math.round(Number(input.includedUsernames) || 1));
  const extraUsers = Math.max(0, Math.round(Number(input.additionalUsernames) || 0));
  const extraUserRate = Math.max(0, Number(input.additionalUserMonthlyRate) || 0);
  const months: HotQubeBillingPeriodMonths = Number.isInteger(input.billingPeriodMonths) && input.billingPeriodMonths >= 1 && input.billingPeriodMonths <= 12
    ? input.billingPeriodMonths
    : 3;
  const discountPct = Math.min(100, Math.max(0, Number(input.discountPercent) || 0));
  const implFee = Math.max(0, Number(input.implementationCharge) || 0);
  const gstPct = input.includeGst ? Math.max(0, Number(input.gstPercent) || 18) : 0;
  const freeTrialDays = Math.max(0, Math.round(Number(input.freeTrialDays) || 0));

  let propertyLicenceMonthly: number;
  if (input.pricingMode === 'flat_base') {
    const extraHalls = Math.max(0, halls - maxBaseHalls);
    propertyLicenceMonthly = Math.round(baseRate + extraHalls * perHallRate);
  } else {
    propertyLicenceMonthly = Math.round(halls * perHallRate);
  }

  const additionalUserFeesMonthly = Math.round(extraUsers * extraUserRate);
  const monthlyRecurringDiscount = Math.round((propertyLicenceMonthly * discountPct) / 100);
  const grossMonthlyRecurring = propertyLicenceMonthly + additionalUserFeesMonthly;
  const effectiveMonthlySubscription = Math.max(
    0,
    grossMonthlyRecurring - monthlyRecurringDiscount
  );
  const periodSubscriptionSubtotal = Math.round(effectiveMonthlySubscription * months);
  const taxableAmount = Math.round(periodSubscriptionSubtotal + implFee);
  const gstAmount = input.includeGst ? Math.round((taxableAmount * gstPct) / 100) : 0;
  const totalQuotationValue = taxableAmount + gstAmount;

  return {
    propertyLicenceMonthly,
    includedUsernames: includedUsers,
    additionalUserFeesMonthly,
    grossMonthlyRecurring,
    monthlyRecurringDiscount,
    effectiveMonthlySubscription,
    periodSubscriptionSubtotal,
    implementationCharge: implFee,
    taxableAmount,
    gstAmount,
    totalQuotationValue,
    freeTrialDays,
  };
}

export function generateNextEnquiryRef(
  enquiries: Pick<HotQubeEnquiry, 'refNo'>[],
  year = new Date().getFullYear()
): string {
  const prefix = `VQ/ENQ/${year}/`;
  let maxSeq = 0;
  for (const enq of enquiries) {
    if (enq.refNo && enq.refNo.startsWith(prefix)) {
      const seq = Number(enq.refNo.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

export function generateNextQuotationRef(
  quotations: Pick<HotQubeQuotation, 'refNo'>[],
  year = new Date().getFullYear()
): string {
  const prefix = `VQ/QTN/${year}/`;
  let maxSeq = 0;
  for (const q of quotations) {
    if (q.refNo && q.refNo.startsWith(prefix)) {
      const seq = Number(q.refNo.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

export function buildQuotationSummaryText(
  q: HotQubeQuotation,
  config: HotQubeWorkspaceConfig = DEFAULT_HOTQUBE_WORKSPACE_CONFIG
): string {
  const s = q.summary;
  const lines = [
    `*${config.productName} — Commercial Quotation*`,
    `Ref: ${q.refNo} (Rev ${q.revision}) · Valid Until: ${q.validUntil}`,
    `Customer: ${q.customerName}${q.organisationName ? ` (${q.organisationName})` : ''}`,
    `Contact: ${q.contactPerson}${q.contactPhone ? ` · ${q.contactPhone}` : ''}`,
    ``,
    `*Licence Entitlements (${q.tier} Plan)*`,
    `• Properties: ${q.propertyCount} · Bookable Halls: ${q.hallCount} · Departments: ${q.departments}`,
    `• Usernames: ${s.includedUsernames} included${q.additionalUsernames > 0 ? ` + ${q.additionalUsernames} additional` : ''}`,
    `• Free Trial: ${s.freeTrialDays > 0 ? `${s.freeTrialDays} days complimentary` : 'Standard activation'}`,
    ``,
    `*Commercial Summary*`,
    `• Property Licence / Month: ${formatINR(s.propertyLicenceMonthly)}`,
    ...(s.additionalUserFeesMonthly > 0
      ? [`• Additional User Fees / Month: ${formatINR(s.additionalUserFeesMonthly)}`]
      : []),
    ...(s.monthlyRecurringDiscount > 0
      ? [`• Monthly Recurring Discount (${q.discountPercent}%): -${formatINR(s.monthlyRecurringDiscount)}`]
      : []),
    `• Effective Monthly Subscription: ${formatINR(s.effectiveMonthlySubscription)}`,
    `• Subscription Period: ${q.billingPeriodMonths} month(s) (${formatINR(s.periodSubscriptionSubtotal)})`,
    ...(s.implementationCharge > 0
      ? [`• One-Time Implementation Charge: ${formatINR(s.implementationCharge)}`]
      : []),
    ...(q.includeGst
      ? [`• GST (${q.gstPercent}%): ${formatINR(s.gstAmount)}`]
      : [`• GST: ₹0 (Not applicable / excluded)`]),
    `*Total Quotation Value: ${formatINR(s.totalQuotationValue)}*`,
    ``,
    `Warm regards,`,
    `${config.companyName}${config.companyPhone ? ` · ${config.companyPhone}` : ''}`,
  ];
  return lines.join('\n');
}

export interface HotQubeDashboardMetrics {
  activePipelineCount: number;
  activePipelineMrr: number;
  convertedCount: number;
  liveSubscriptionsMrr: number;
  overdueFollowUps: HotQubeEnquiry[];
  todayFollowUps: HotQubeEnquiry[];
  upcomingWeekFollowUps: HotQubeEnquiry[];
  hotLeadsAwaitingQuote: HotQubeEnquiry[];
  expiringOrLockedSubscriptions: {
    subscription: PropertySubscriptionRecord;
    status: string;
    remainingLabel: string;
  }[];
  stageFunnel: {
    stage: HotQubeLifecycleStage;
    count: number;
    monthlyValue: number;
  }[];
  openQuotationsCount: number;
  openQuotationsValue: number;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function computeExecutiveDashboardMetrics(params: {
  enquiries: HotQubeEnquiry[];
  quotations: HotQubeQuotation[];
  subscriptions: PropertySubscriptionRecord[];
  todayIso: string; // YYYY-MM-DD
  nowMs?: number;
}): HotQubeDashboardMetrics {
  const { enquiries, quotations, subscriptions, todayIso, nowMs = Date.now() } = params;
  const archiveSet = new Set<HotQubeLifecycleStage>(HOTQUBE_HOLD_AND_ARCHIVE_STAGES);

  const activeEnquiries = enquiries.filter(
    (e) => !archiveSet.has(e.stage) && e.stage !== 'Converted' && e.stage !== 'Renewal'
  );
  const convertedEnquiries = enquiries.filter(
    (e) => e.stage === 'Converted' || e.stage === 'Renewal'
  );

  const activePipelineMrr = activeEnquiries.reduce(
    (sum, e) => sum + Math.max(0, Number(e.estimatedMonthlyValue) || 0),
    0
  );

  const nextWeekIso = addDaysToIsoDate(todayIso, 7);
  const followUpCandidates = enquiries.filter(
    (e) => !archiveSet.has(e.stage) && Boolean(e.nextFollowUpDate)
  );

  const overdueFollowUps = followUpCandidates
    .filter((e) => (e.nextFollowUpDate || '') < todayIso)
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  const todayFollowUps = followUpCandidates
    .filter((e) => e.nextFollowUpDate === todayIso)
    .sort((a, b) => (a.nextFollowUpTime || '').localeCompare(b.nextFollowUpTime || ''));

  const upcomingWeekFollowUps = followUpCandidates
    .filter((e) => (e.nextFollowUpDate || '') > todayIso && (e.nextFollowUpDate || '') <= nextWeekIso)
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  const hotLeadsAwaitingQuote = activeEnquiries.filter(
    (e) =>
      e.temperature === 'Hot' &&
      (e.quotationIds?.length || 0) === 0 &&
      ['Enquiry Received', 'Lead Qualification', 'Demonstration'].includes(e.stage)
  );

  const stageFunnel = HOTQUBE_PRIMARY_LIFECYCLE_STAGES.map((stage) => {
    const matched = enquiries.filter((e) => e.stage === stage);
    return {
      stage,
      count: matched.length,
      monthlyValue: matched.reduce((sum, e) => sum + (Number(e.estimatedMonthlyValue) || 0), 0),
    };
  });

  const openQuotations = quotations.filter((q) => q.status === 'Draft' || q.status === 'Sent' || q.status === 'Revised');
  const openQuotationsValue = openQuotations.reduce(
    (sum, q) => sum + (Number(q.totalQuotationValue) || 0),
    0
  );

  const expiringOrLockedSubscriptions: HotQubeDashboardMetrics['expiringOrLockedSubscriptions'] = [];
  let liveSubscriptionsMrr = 0;

  for (const sub of subscriptions) {
    if (sub.unitCode === 'IN00') continue;
    const evalRes = evaluatePropertyLicense(sub, 'Admin', new Date(nowMs));
    const propEval = evalRes.property;
    if (!propEval.isBlocked) {
      const linked = enquiries.filter(e => e.linkedUnitCode?.toUpperCase() === sub.unitCode.toUpperCase());
      const accepted = quotations.filter(q => q.status === 'Accepted' && linked.some(e=>e.id===q.enquiryId)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
      if (accepted && sub.invoices.some(i=>i.status==='Paid' && i.amountPaid>0)) liveSubscriptionsMrr += accepted.summary.effectiveMonthlySubscription;
    }
    if (propEval.isWarning72h || propEval.isGracePeriod || propEval.isBlocked) {
      expiringOrLockedSubscriptions.push({
        subscription: sub,
        status: propEval.status,
        remainingLabel: propEval.isBlocked
          ? 'Locked'
          : propEval.isGracePeriod
          ? `Grace · ${propEval.countdownText}`
          : `Expiring · ${propEval.countdownText}`,
      });
    }
  }

  return {
    activePipelineCount: activeEnquiries.length,
    activePipelineMrr,
    convertedCount: convertedEnquiries.length,
    liveSubscriptionsMrr,
    overdueFollowUps,
    todayFollowUps,
    upcomingWeekFollowUps,
    hotLeadsAwaitingQuote,
    expiringOrLockedSubscriptions,
    stageFunnel,
    openQuotationsCount: openQuotations.length,
    openQuotationsValue,
  };
}

export function createSeedHotQubeEnquiries(todayIso = '2026-12-01'): HotQubeEnquiry[] {
  const yesterdayIso = addDaysToIsoDate(todayIso, -1);
  const in2DaysIso = addDaysToIsoDate(todayIso, 2);
  const in4DaysIso = addDaysToIsoDate(todayIso, 4);

  return [
    {
      id: 'hq-enq-1',
      refNo: 'VQ/ENQ/2026/00001',
      propertyName: 'Sri Lakshmi Convention Centre',
      organisationName: 'Lakshmi Venues Pvt Ltd',
      propertyCategory: 'Convention Centre',
      contactPerson: 'Suresh Subramanian',
      contactDesignation: 'Managing Partner',
      contactMobile: '+91 98401 44510',
      contactEmail: 'suresh@srilakshmiconvention.in',
      address: '45 Mount Poonamallee Road, Porur',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pinCode: '600116',
      propertyCount: 1,
      hallCount: 4,
      departmentCount: 6,
      userCount: 12,
      seatingCapacity: 1200,
      estimatedMonthlyEvents: 22,
      existingSystem: 'Manual Registers',
      requirementsSummary: 'Hall conflict guard, Function Prospectus (BEO) sheets, GST invoicing & advance receipts',
      operationalChallenges: 'Frequent double-booking enquiries during Muhurtham dates and manual BEO WhatsApp errors.',
      leadSource: 'Direct Visit',
      estimatedMonthlyValue: 2000,
      clientBudgetNotes: 'Comfortable with annual billing if 30-day free trial is included.',
      lastContactDate: todayIso,
      nextFollowUpDate: in4DaysIso,
      nextFollowUpTime: '10:00',
      nextFollowUpAction: 'Review annual quotation & confirm trial onboarding date',
      demoDate: todayIso,
      stage: 'Quotation Sent',
      temperature: 'Hot',
      attachments: [
        {
          id: 'att-1',
          label: 'Visiting Card — Suresh Subramanian',
          category: 'Visiting Card',
          urlOrNote: 'Collected during site visit at Porur',
          addedAt: `${todayIso}T05:00:00.000Z`,
        },
      ],
      internalNotes: 'Decision maker is directly involved. Very impressed by Muhurtham calendar and Kitchen ID view.',
      activities: [
        {
          id: 'act-101',
          timestamp: `${todayIso}T05:00:00.000Z`,
          type: 'ENQUIRY_CREATED',
          title: 'Enquiry registered',
          notes: 'Direct visit walk-in at Porur convention centre.',
          actor: 'HotQube Proprietor',
        },
        {
          id: 'act-102',
          timestamp: `${todayIso}T06:15:00.000Z`,
          type: 'CALL',
          title: 'Spoke with property owner',
          notes: 'Confirmed 4 bookable halls and 6 departments.',
          actor: 'HotQube Proprietor',
        },
        {
          id: 'act-103',
          timestamp: `${todayIso}T08:30:00.000Z`,
          type: 'DEMO',
          title: 'Live demonstration completed',
          notes: 'Walked through Hall Matrix, Proforma revisions & BEO dispatch.',
          actor: 'HotQube Proprietor',
        },
        {
          id: 'act-104',
          timestamp: `${todayIso}T09:30:00.000Z`,
          type: 'QUOTATION',
          title: 'Annual subscription quotation sent',
          notes: 'Sent VQ/QTN/2026/00001 (Growth Plan · 4 halls · 12M).',
          actor: 'HotQube Proprietor',
        },
      ],
      quotationIds: ['hq-qtn-1'],
      createdAt: `${todayIso}T05:00:00.000Z`,
      updatedAt: `${todayIso}T09:30:00.000Z`,
    },
    {
      id: 'hq-enq-2',
      refNo: 'VQ/ENQ/2026/00002',
      propertyName: 'Sri Balaji Mahal',
      organisationName: 'Balaji Hospitality',
      propertyCategory: 'Marriage Hall',
      contactPerson: 'Ramesh Babu',
      contactDesignation: 'Proprietor',
      contactMobile: '+91 98410 22319',
      contactEmail: 'balajimahal.chennai@gmail.com',
      address: '12 Velachery Main Road',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pinCode: '600042',
      propertyCount: 1,
      hallCount: 2,
      departmentCount: 4,
      userCount: 5,
      seatingCapacity: 600,
      estimatedMonthlyEvents: 14,
      existingSystem: 'Manual Registers',
      requirementsSummary: 'Booking register, advance receipt printouts, WhatsApp showcase sharing',
      leadSource: 'WhatsApp',
      estimatedMonthlyValue: 999,
      lastContactDate: yesterdayIso,
      nextFollowUpDate: todayIso,
      nextFollowUpTime: '15:00',
      nextFollowUpAction: 'Qualify hall sizes and schedule 20-min Zoom demo',
      stage: 'Enquiry Received',
      temperature: 'Hot',
      attachments: [],
      internalNotes: 'Reached out via WhatsApp after seeing VenuQ brochure.',
      activities: [
        {
          id: 'act-201',
          timestamp: `${yesterdayIso}T10:00:00.000Z`,
          type: 'ENQUIRY_CREATED',
          title: 'WhatsApp enquiry received',
          notes: 'Requested pricing for 2 marriage halls.',
          actor: 'HotQube Proprietor',
        },
      ],
      quotationIds: [],
      createdAt: `${yesterdayIso}T10:00:00.000Z`,
      updatedAt: `${yesterdayIso}T10:00:00.000Z`,
    },
    {
      id: 'hq-enq-3',
      refNo: 'VQ/ENQ/2026/00003',
      propertyName: 'Southern Grand Hotel',
      organisationName: 'Southern Hospitality Group',
      propertyCategory: 'Star Hotel',
      contactPerson: 'Anitha Rajendran',
      contactDesignation: 'Director of Banquets',
      contactMobile: '+91 98842 99104',
      contactEmail: 'banquets@southerngrand.in',
      address: '88 OMR IT Expressway',
      city: 'Chennai',
      district: 'Chengalpattu',
      state: 'Tamil Nadu',
      pinCode: '600119',
      propertyCount: 2,
      hallCount: 8,
      departmentCount: 9,
      userCount: 24,
      seatingCapacity: 1800,
      estimatedMonthlyEvents: 40,
      existingSystem: 'Excel / Spreadsheets',
      requirementsSummary: 'Multi-hall BEO circulation, Kitchen & Engineering views, Night Audit locks, GST Tax Invoicing',
      leadSource: 'LinkedIn',
      estimatedMonthlyValue: 3600,
      lastContactDate: yesterdayIso,
      nextFollowUpDate: yesterdayIso,
      nextFollowUpTime: '11:30',
      nextFollowUpAction: 'Conduct GM & Chef live walkthrough demo',
      demoDate: todayIso,
      stage: 'Demonstration',
      temperature: 'Hot',
      attachments: [],
      internalNotes: 'High-value Enterprise prospect with 2 properties. Follow up immediately after demo.',
      activities: [
        {
          id: 'act-301',
          timestamp: `${yesterdayIso}T06:00:00.000Z`,
          type: 'CALL',
          title: 'Discovery call completed with Director of Banquets',
          notes: 'Confirmed 8 halls across 2 units; demo scheduled.',
          actor: 'HotQube Proprietor',
        },
      ],
      quotationIds: [],
      createdAt: `${yesterdayIso}T06:00:00.000Z`,
      updatedAt: `${yesterdayIso}T06:00:00.000Z`,
    },
    {
      id: 'hq-enq-4',
      refNo: 'VQ/ENQ/2026/00004',
      propertyName: 'Pearl Residency & Banquets',
      organisationName: 'Pearl Hotels',
      propertyCategory: 'Hotel & Banquets',
      contactPerson: 'Karthik Narayanan',
      contactDesignation: 'General Manager',
      contactMobile: '+91 94440 77812',
      contactEmail: 'gm@pearlresidency.com',
      address: '19 Avinashi Road',
      city: 'Coimbatore',
      district: 'Coimbatore',
      state: 'Tamil Nadu',
      pinCode: '641018',
      propertyCount: 1,
      hallCount: 3,
      departmentCount: 5,
      userCount: 10,
      seatingCapacity: 750,
      estimatedMonthlyEvents: 18,
      existingSystem: 'Competing Software',
      requirementsSummary: 'Fast mobile-friendly availability grid and simple BEO printing',
      leadSource: 'Referral',
      referredBy: 'Lotus Marriage Hall',
      estimatedMonthlyValue: 1500,
      lastContactDate: todayIso,
      nextFollowUpDate: in2DaysIso,
      nextFollowUpTime: '16:00',
      nextFollowUpAction: 'Day-14 trial check-in & conversion quote discussion',
      trialStartDate: addDaysToIsoDate(todayIso, -12),
      trialEndDate: addDaysToIsoDate(todayIso, 18),
      stage: 'Trial Active',
      temperature: 'Warm',
      attachments: [],
      internalNotes: 'Skipped formal quotation and started 30-day free trial directly. Team actively entering bookings.',
      activities: [
        {
          id: 'act-401',
          timestamp: `${addDaysToIsoDate(todayIso, -12)}T09:00:00.000Z`,
          type: 'STAGE_CHANGE',
          title: '30-Day Free Trial activated (skipped formal quote)',
          notes: 'Unit provisioned and banquet team onboarded.',
          actor: 'HotQube Proprietor',
        },
      ],
      quotationIds: [],
      createdAt: `${addDaysToIsoDate(todayIso, -15)}T08:00:00.000Z`,
      updatedAt: `${todayIso}T08:00:00.000Z`,
    },
    {
      id: 'hq-enq-5',
      refNo: 'VQ/ENQ/2026/00005',
      propertyName: 'Lotus Marriage Hall',
      organisationName: 'Lotus Mandapam Trust',
      propertyCategory: 'Marriage Hall',
      contactPerson: 'Senthil Kumar',
      contactDesignation: 'Manager',
      contactMobile: '+91 98422 61090',
      contactEmail: 'lotusmandapam@gmail.com',
      address: 'Bypass Road',
      city: 'Madurai',
      district: 'Madurai',
      state: 'Tamil Nadu',
      pinCode: '625016',
      propertyCount: 1,
      hallCount: 2,
      departmentCount: 4,
      userCount: 6,
      seatingCapacity: 500,
      estimatedMonthlyEvents: 12,
      existingSystem: 'Manual Registers',
      requirementsSummary: 'Full Starter suite for wedding bookings and receipts',
      leadSource: 'Direct Visit',
      estimatedMonthlyValue: 999,
      lastContactDate: addDaysToIsoDate(todayIso, -5),
      nextFollowUpDate: addDaysToIsoDate(todayIso, 25),
      nextFollowUpAction: 'Quarterly customer satisfaction check-in',
      stage: 'Converted',
      temperature: 'Warm',
      attachments: [],
      internalNotes: 'Happy reference customer — already referred Pearl Residency.',
      activities: [
        {
          id: 'act-501',
          timestamp: `${addDaysToIsoDate(todayIso, -20)}T10:00:00.000Z`,
          type: 'STAGE_CHANGE',
          title: 'Converted to Annual Starter Subscription',
          notes: 'Paid ₹11,988 via UPI.',
          actor: 'HotQube Proprietor',
        },
      ],
      quotationIds: [],
      createdAt: `${addDaysToIsoDate(todayIso, -45)}T10:00:00.000Z`,
      updatedAt: `${addDaysToIsoDate(todayIso, -20)}T10:00:00.000Z`,
    },
  ];
}

export function createSeedHotQubeQuotations(todayIso = '2026-12-01'): HotQubeQuotation[] {
  const input: HotQubeQuotationCalculationInput = {
    tier: 'Growth',
    pricingMode: 'per_hall',
    hallCount: 4,
    maxBaseHalls: 2,
    baseMonthlyRate: 1500,
    perHallMonthlyRate: 500,
    departments: 6,
    includedUsernames: 16,
    additionalUsernames: 0,
    additionalUserMonthlyRate: 100,
    billingPeriodMonths: 12,
    discountPercent: 0,
    implementationCharge: 0,
    includeGst: false,
    gstPercent: 18,
    freeTrialDays: 30,
  };
  const summary = calculateQuotationCommercials(input);

  return [
    {
      id: 'hq-qtn-1',
      refNo: 'VQ/QTN/2026/00001',
      revision: 1,
      status: 'Sent',
      enquiryId: 'hq-enq-1',
      enquiryRefNo: 'VQ/ENQ/2026/00001',
      customerName: 'Sri Lakshmi Convention Centre',
      organisationName: 'Lakshmi Venues Pvt Ltd',
      contactPerson: 'Suresh Subramanian',
      contactEmail: 'suresh@srilakshmiconvention.in',
      contactPhone: '+91 98401 44510',
      city: 'Chennai',
      propertyCount: 1,
      ...input,
      enabledModules: DEFAULT_HOTQUBE_PLANS.Growth.enabledModules,
      validUntil: addDaysToIsoDate(todayIso, 15),
      commercialNotes:
        'Includes 30-day complimentary onboarding trial, hall master setup, and staff walkthrough session.',
      summary,
      totalQuotationValue: summary.totalQuotationValue,
      createdAt: `${todayIso}T09:30:00.000Z`,
      updatedAt: `${todayIso}T09:30:00.000Z`,
    },
  ];
}
