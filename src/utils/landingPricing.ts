export type BillingCycleId = 'monthly' | 'quarterly' | 'halfYearly' | 'yearly';

export interface BillingCycleConfig {
  id: BillingCycleId;
  label: string;
  shortLabel: string;
  months: number;
  extraDiscountPct: number;
  badgeText: string;
}

export const BILLING_CYCLES: readonly BillingCycleConfig[] = [
  {
    id: 'monthly',
    label: 'Monthly',
    shortLabel: 'Monthly',
    months: 1,
    extraDiscountPct: 0,
    badgeText: '50% Launch Offer',
  },
  {
    id: 'quarterly',
    label: 'Quarterly',
    shortLabel: 'Quarterly',
    months: 3,
    extraDiscountPct: 10,
    badgeText: 'Extra 10% Off',
  },
  {
    id: 'halfYearly',
    label: 'Half-Yearly',
    shortLabel: 'Half-Yearly',
    months: 6,
    extraDiscountPct: 15,
    badgeText: 'Extra 15% Off',
  },
  {
    id: 'yearly',
    label: 'Yearly',
    shortLabel: 'Yearly',
    months: 12,
    extraDiscountPct: 25,
    badgeText: 'Extra 25% Off',
  },
] as const;

export interface PricingTierSpec {
  id: 'smaller' | 'larger';
  name: string;
  unitScope: string;
  hallRange: string;
  regularMonthlyInr: number;
  launchMonthlyInr: number;
  launchDiscountPct: number;
  recommended?: boolean;
  description: string;
  highlights: string[];
}

export const PRICING_TIERS: readonly PricingTierSpec[] = [
  {
    id: 'smaller',
    name: 'Starter Pack — Smaller Units',
    unitScope: 'Up to 3 Halls',
    hallRange: '1–3 Banquet / Mandapam Halls',
    regularMonthlyInr: 1999,
    launchMonthlyInr: 999,
    launchDiscountPct: 50,
    description:
      'Built for standalone marriage halls, boutique venues, and single-property banquet spaces needing zero-overlap bookings and leakproof advance control.',
    highlights: [
      'Up to 3 halls with 24-hour slot grid & Muhurtham calendar',
      '3-step enquiry desk, Proforma Invoices (18% GST) & receipt audit',
      'Hard-locked Function Prospectus (FP) & Final GST Tax Invoice',
      'All 18 operational & ERP masters included per property',
      'Private cloud deployment belonging directly to the Business Owner',
    ],
  },
  {
    id: 'larger',
    name: 'Starter Pack — Larger Units',
    unitScope: '4 Halls and Above',
    hallRange: '4+ Banquet Halls, Convention Wings & Hotels',
    regularMonthlyInr: 3499,
    launchMonthlyInr: 1749,
    launchDiscountPct: 50,
    recommended: true,
    description:
      'Engineered for multi-hall hotels, resorts, and high-volume convention centres managing linked hall partitions, parallel sessions, and multi-shift cashiers.',
    highlights: [
      '4 halls and above with linked partition & auxiliary suite blocking',
      'Multi-hall stacked enquiry builder with selective tariff cloning',
      'Role-based 5-tier access (GM, Sales, Cashier, Kitchen, Engineering)',
      'Cash vs. UPI/Card shift audits, Night Audit & BI workbook exports',
      'Private cloud deployment belonging directly to the Business Owner',
    ],
  },
] as const;

export interface ComputedTierPricing {
  tierId: 'smaller' | 'larger';
  cycleId: BillingCycleId;
  months: number;
  regularMonthlyInr: number;
  launchMonthlyInr: number;
  extraDiscountPct: number;
  effectiveMonthlyInr: number;
  cycleTotalInr: number;
  regularCycleTotalInr: number;
  totalSavingsInr: number;
  combinedSavingsPct: number;
}

export function calculateTierPricing(
  tier: Pick<PricingTierSpec, 'id' | 'regularMonthlyInr' | 'launchMonthlyInr'>,
  cycleId: BillingCycleId
): ComputedTierPricing {
  const cycle = BILLING_CYCLES.find((c) => c.id === cycleId) || BILLING_CYCLES[0];
  const discountMultiplier = (100 - cycle.extraDiscountPct) / 100;
  const effectiveMonthlyInr = Math.round(tier.launchMonthlyInr * discountMultiplier);
  const cycleTotalInr = effectiveMonthlyInr * cycle.months;
  const regularCycleTotalInr = tier.regularMonthlyInr * cycle.months;
  const totalSavingsInr = Math.max(0, regularCycleTotalInr - cycleTotalInr);
  const combinedSavingsPct = Math.round((totalSavingsInr / regularCycleTotalInr) * 100);

  return {
    tierId: tier.id,
    cycleId: cycle.id,
    months: cycle.months,
    regularMonthlyInr: tier.regularMonthlyInr,
    launchMonthlyInr: tier.launchMonthlyInr,
    extraDiscountPct: cycle.extraDiscountPct,
    effectiveMonthlyInr,
    cycleTotalInr,
    regularCycleTotalInr,
    totalSavingsInr,
    combinedSavingsPct,
  };
}

export function formatInrAmount(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export interface DemoLeadFormData {
  fullName: string;
  role: string;
  mobile: string;
  venueName: string;
  cityLocality: string;
  propertyType: string;
  challenges: string[];
  callbackSlot: string;
}

export interface DemoLeadValidationResult {
  valid: boolean;
  errors: Partial<Record<'fullName' | 'role' | 'mobile' | 'venueName' | 'cityLocality', string>>;
  normalizedDigits: string;
}

export function validateDemoLeadForm(form: DemoLeadFormData): DemoLeadValidationResult {
  const errors: DemoLeadValidationResult['errors'] = {};

  if (!form.fullName.trim() || form.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name.';
  }
  if (!form.role.trim()) {
    errors.role = 'Please select your role or designation.';
  }

  const rawDigits = form.mobile.replace(/[^\d]/g, '');
  const localDigits = rawDigits.startsWith('91') && rawDigits.length === 12 ? rawDigits.slice(2) : rawDigits;
  if (localDigits.length !== 10 || !/^[6-9]\d{9}$/.test(localDigits)) {
    errors.mobile = 'Please enter a valid 10-digit Indian mobile / WhatsApp number.';
  }

  if (!form.venueName.trim() || form.venueName.trim().length < 2) {
    errors.venueName = 'Please enter your venue or property name.';
  }
  if (!form.cityLocality.trim() || form.cityLocality.trim().length < 2) {
    errors.cityLocality = 'Please enter your city and locality.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedDigits: localDigits.length === 10 ? `+91 ${localDigits.slice(0, 5)} ${localDigits.slice(5)}` : form.mobile,
  };
}

export function buildDemoWhatsAppUrl(form: DemoLeadFormData): string {
  const lines = [
    'Hello VenuQ / HotQube Team, I would like to schedule a 15-Minute Live Demo:',
    `Name: ${form.fullName.trim()}`,
    `Role: ${form.role}`,
    `Mobile: ${form.mobile.trim()}`,
    `Property: ${form.venueName.trim()}`,
    `Location: ${form.cityLocality.trim()}`,
  ];
  if (form.propertyType) {
    lines.push(`Property Scale: ${form.propertyType}`);
  }
  if (form.challenges.length > 0) {
    lines.push(`Key Priorities: ${form.challenges.join(', ')}`);
  }
  if (form.callbackSlot) {
    lines.push(`Preferred Callback Window: ${form.callbackSlot}`);
  }
  return `https://wa.me/918249770898?text=${encodeURIComponent(lines.join('\n'))}`;
}
