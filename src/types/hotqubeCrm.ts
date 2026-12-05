export type HotQubeLifecycleStage =
  | 'Enquiry Received'
  | 'Lead Qualification'
  | 'Demonstration'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Commercial Agreement'
  | 'Property Onboarding'
  | 'Trial Active'
  | 'Converted'
  | 'Renewal'
  | 'On Hold'
  | 'Lost'
  | 'Not Interested'
  | 'Future Prospect';

export type HotQubeLeadTemperature = 'Hot' | 'Warm' | 'Cold';

export type HotQubeLeadSource =
  | 'Google Maps'
  | 'Google Search'
  | 'Website'
  | 'WhatsApp'
  | 'Phone'
  | 'Referral'
  | 'Direct Visit'
  | 'LinkedIn'
  | 'Exhibition'
  | 'Other';

export type HotQubeExistingSystem =
  | 'Manual Registers'
  | 'Excel / Spreadsheets'
  | 'Competing Software'
  | 'None / New Venue';

export type HotQubeActivityType =
  | 'ENQUIRY_CREATED'
  | 'CALL'
  | 'DEMO'
  | 'QUOTATION'
  | 'FOLLOW_UP'
  | 'STAGE_CHANGE'
  | 'NOTE';

export interface HotQubeActivityEntry {
  id: string;
  timestamp: string; // ISO
  type: HotQubeActivityType;
  title: string;
  notes?: string;
  actor: string;
}

export interface HotQubeAttachmentMeta {
  id: string;
  label: string;
  category: 'Visiting Card' | 'Requirement Doc' | 'Correspondence' | 'Other';
  urlOrNote: string;
  addedAt: string;
}

export interface HotQubeEnquiry {
  id: string;
  refNo: string; // e.g. VQ/ENQ/2026/00001
  // 1. Business details
  propertyName: string;
  organisationName: string;
  propertyCategory: string; // Convention Centre, Marriage Hall, Star Hotel, Resort, Banquet Hall
  // 2. Contact details
  contactPerson: string;
  contactDesignation: string;
  contactMobile: string;
  contactEmail: string;
  // 3. Location
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  // 4. Property profile
  propertyCount: number;
  hallCount: number;
  departmentCount: number;
  userCount: number;
  // 5. Business potential
  seatingCapacity: number;
  estimatedMonthlyEvents: number;
  // 6. Existing system
  existingSystem: HotQubeExistingSystem;
  existingSystemNotes?: string;
  // 7. Requirements
  requirementsSummary: string;
  operationalChallenges?: string;
  // 8. Lead source
  leadSource: HotQubeLeadSource;
  referredBy?: string;
  mapsUrl?: string;
  doNotContact?: boolean;
  // 9. Commercial details
  estimatedMonthlyValue: number;
  clientBudgetNotes?: string;
  // 10. Sales activity
  lastContactDate?: string; // YYYY-MM-DD
  nextFollowUpDate?: string; // YYYY-MM-DD
  nextFollowUpTime?: string; // HH:mm
  nextFollowUpAction?: string;
  demoDate?: string; // YYYY-MM-DD
  trialStartDate?: string; // YYYY-MM-DD
  trialEndDate?: string; // YYYY-MM-DD
  // 11. Classification & Lifecycle
  stage: HotQubeLifecycleStage;
  temperature: HotQubeLeadTemperature;
  lostOrHoldReason?: string;
  // 12. Attachments
  attachments: HotQubeAttachmentMeta[];
  // 13. Confidential internal notes
  internalNotes: string;
  // Relations & Chronological history
  activities: HotQubeActivityEntry[];
  quotationIds: string[];
  linkedUnitCode?: string;
  createdAt: string;
  updatedAt: string;
}

export type HotQubePlanTierKey = 'Starter' | 'Growth' | 'Enterprise';

export type HotQubePricingMode = 'flat_base' | 'per_hall';

export type HotQubeBillingPeriodMonths = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type HotQubeQuotationStatus =
  | 'Draft'
  | 'Sent'
  | 'Revised'
  | 'Accepted'
  | 'Expired';

export interface HotQubePlanTierConfig {
  tier: HotQubePlanTierKey;
  name: string;
  tagline: string;
  pricingMode: HotQubePricingMode;
  baseMonthlyRate: number; // Used for flat_base (e.g. Rs 999 up to maxBaseHalls)
  perHallMonthlyRate: number; // Used for per_hall or extra halls above maxBaseHalls
  maxBaseHalls: number; // e.g. 2 halls included in Starter flat base
  includedUsernames: number;
  additionalUserMonthlyRate: number;
  defaultImplementationFee: number;
  enabledModules: string[];
}

export interface HotQubeQuotationCalculationInput {
  tier: HotQubePlanTierKey;
  pricingMode: HotQubePricingMode;
  hallCount: number;
  maxBaseHalls: number;
  baseMonthlyRate: number;
  perHallMonthlyRate: number;
  departments: number;
  includedUsernames: number;
  additionalUsernames: number;
  additionalUserMonthlyRate: number;
  billingPeriodMonths: HotQubeBillingPeriodMonths;
  discountPercent: number;
  implementationCharge: number;
  includeGst: boolean;
  gstPercent: number;
  freeTrialDays: number;
}

export interface HotQubeQuotationSummary {
  propertyLicenceMonthly: number;
  includedUsernames: number;
  additionalUserFeesMonthly: number;
  grossMonthlyRecurring: number;
  monthlyRecurringDiscount: number;
  effectiveMonthlySubscription: number;
  periodSubscriptionSubtotal: number;
  implementationCharge: number;
  taxableAmount: number;
  gstAmount: number;
  totalQuotationValue: number;
  freeTrialDays: number;
}

export interface HotQubeQuotation {
  id: string;
  refNo: string; // e.g. VQ/QTN/2026/00001
  revision: number;
  status: HotQubeQuotationStatus;
  enquiryId?: string;
  enquiryRefNo?: string;
  customerName: string;
  organisationName: string;
  contactPerson: string;
  contactEmail?: string;
  contactPhone?: string;
  city?: string;
  propertyCount: number;
  tier: HotQubePlanTierKey;
  pricingMode: HotQubePricingMode;
  hallCount: number;
  maxBaseHalls: number;
  baseMonthlyRate: number;
  perHallMonthlyRate: number;
  departments: number;
  includedUsernames: number;
  additionalUsernames: number;
  additionalUserMonthlyRate: number;
  billingPeriodMonths: HotQubeBillingPeriodMonths;
  discountPercent: number;
  implementationCharge: number;
  includeGst: boolean;
  gstPercent: number;
  freeTrialDays: number;
  enabledModules: string[];
  validUntil: string; // YYYY-MM-DD
  commercialNotes: string;
  summary: HotQubeQuotationSummary;
  totalQuotationValue: number;
  createdAt: string;
  updatedAt: string;
}

export interface HotQubeWorkspaceConfig {
  id: string;
  companyName: string;
  companyTagline: string;
  productName: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  companyGstin: string;
  companyAddress: string;
  plans: Record<HotQubePlanTierKey, HotQubePlanTierConfig>;
  linkedSpreadsheetId?: string;
  linkedSpreadsheetTitle?: string;
  linkedSpreadsheetUrl?: string;
  lastSheetSyncAt?: string;
  updatedAt: string;
}
