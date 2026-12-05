import type {
  AdditionalMealSession,
  BookedHallSpec,
  Enquiry,
  EnquiryInclusionItem,
  InclusionMaster,
  MenuCategory,
  RateBillingType,
  SeatingArrangement,
  SecondaryHallBooking,
  TaxInvoiceLineItem,
} from '../types';
import { isHallRentalBillingMode, normalizeRateBillingType } from './banquetMenuBuilder';

export interface ResolvedInclusionLineItem {
  id: string;
  name: string;
  isFOC: boolean;
  isChargeable: boolean;
  quantity: number;
  standardRate: number;
  grossAmount: number;
  discountPercent: number;
  discountAmount: number;
  netAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  totalWithTax: number;
  sacCode: string;
  notes?: string;
}

export interface InclusionBillingSummary {
  items: ResolvedInclusionLineItem[];
  chargeableItems: ResolvedInclusionLineItem[];
  complimentaryItems: ResolvedInclusionLineItem[];
  chargeableGrossTotal: number;
  inclusionsDiscountTotal: number;
  chargeableSubtotal: number;
  chargeableTaxTotal: number;
  focSavingsTotal: number;
}

export interface ResolvedAdditionalSessionLineItem {
  id: string;
  sessionName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  hallId: string;
  hallName: string;
  paxCount: number;
  menuCategory: string;
  billingMode: 'Per Plate' | 'Flat';
  publishedRate: number;
  negotiatedRate: number;
  discountPercent: number;
  grossAmount: number;
  discountAmount: number;
  netSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  totalWithTax: number;
}

export interface AdditionalSessionsBillingSummary {
  items: ResolvedAdditionalSessionLineItem[];
  grossTotal: number;
  discountTotal: number;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
}

export interface HallSpecLedgerComputation {
  hallSpecId: string;
  hallId: string;
  hallName: string;
  eventDate: string;
  session: string;
  gPax: number;
  isHallRentalBilling: boolean;
  taxRatePercent: number;
  baseRateNumeric: number;
  baseSubtotal: number;
  primaryTaxAmount: number;
  additionalHallsSubtotal: number;
  additionalHallsTax: number;
  additionalSessionsGrossTotal: number;
  additionalSessionsDiscountTotal: number;
  additionalSessionsSubtotal: number;
  additionalSessionsTax: number;
  resolvedAdditionalSessions: ResolvedAdditionalSessionLineItem[];
  inclusionsGrossTotal: number;
  inclusionsDiscountTotal: number;
  inclusionsSubtotal: number;
  inclusionsTax: number;
  inclusionsFocSavings: number;
  resolvedInclusions: ResolvedInclusionLineItem[];
  preTaxSubtotal: number;
  totalGst: number;
  grandTotal: number;
  discountAmount: number;
}

export interface BookingLedgerInput {
  guaranteedPax: number;
  publishedTariff: number;
  negotiatedNetRate: number;
  isHallRentalBilling: boolean;
  taxRatePercent: number;
  secondaryHalls: SecondaryHallBooking[];
  additionalSessions?: AdditionalMealSession[];
  extraHallBookings?: BookedHallSpec[];
  defaultTaxRate: number;
  detailedInclusions?: EnquiryInclusionItem[];
  inclusions?: string[];
  inclusionsMaster?: InclusionMaster[];
}

export interface BookingLedgerComputation {
  effectiveGPax: number;
  baseRateNumeric: number;
  baseSubtotal: number;
  additionalHallsSubtotal: number;
  additionalSessionsGrossTotal: number;
  additionalSessionsDiscountTotal: number;
  additionalSessionsSubtotal: number;
  additionalSessionsTax: number;
  resolvedAdditionalSessions: ResolvedAdditionalSessionLineItem[];
  inclusionsGrossTotal: number;
  inclusionsDiscountTotal: number;
  inclusionsSubtotal: number;
  inclusionsTax: number;
  inclusionsFocSavings: number;
  resolvedInclusions: ResolvedInclusionLineItem[];
  primaryTaxAmount: number;
  additionalHallsTax: number;
  extraHallsPreTaxSubtotal: number;
  extraHallsTax: number;
  extraHallsDiscountTotal: number;
  extraHallsFocSavings: number;
  extraHallLedgers: HallSpecLedgerComputation[];
  totalApplicableGst: number;
  computedFinalBillValue: number;
  discountAmount: number;
}

/**
 * Pure single-source-of-truth resolver for Package Inclusions & Privileges billing.
 * Supports:
 * - Master-defined Chargeable vs Complimentary defaults
 * - Per-booking override (Chargeable <-> FOC)
 * - Per-service discount (% or flat ₹ amount, bounded to gross amount)
 * - Per-service or booking-level GST calculation
 */
export function computeInclusionBillingSummary(
  detailedInclusions: EnquiryInclusionItem[] | undefined,
  legacyInclusionNames: string[] | undefined,
  inclusionsMaster: InclusionMaster[] | undefined,
  bookingTaxRatePercent: number
): InclusionBillingSummary {
  const masterList = inclusionsMaster || [];
  const defaultGst = Math.max(0, Number(bookingTaxRatePercent) || 0);

  // Merge detailedInclusions with any legacy string-only inclusion names
  const rawItems: EnquiryInclusionItem[] = [];
  const seenNames = new Set<string>();

  for (const item of detailedInclusions || []) {
    if (!item || !item.name) continue;
    seenNames.add(item.name);
    rawItems.push(item);
  }

  for (const name of legacyInclusionNames || []) {
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);
    const master = masterList.find((m) => m.name === name);
    rawItems.push({
      id: master?.id || name,
      name,
      standardRate: master?.defaultRate || 0,
      isFOC: master ? master.pricingType === 'Complimentary' : true,
      pricingType: master?.pricingType || 'Complimentary',
      quantity: 1,
      discountPercent: 0,
      discountAmount: 0,
      taxRatePercent: master?.taxRatePercent,
      sacCode: master?.sacCode,
      allowDiscount: master?.allowDiscount,
      maxDiscountPercent: master?.maxDiscountPercent,
    });
  }

  const items: ResolvedInclusionLineItem[] = rawItems.map((item) => {
    const master = masterList.find((m) => m.id === item.id || m.name === item.name);
    const quantity = Math.max(1, Math.round(Number(item.quantity ?? 1) || 1));
    const standardRate = Math.max(
      0,
      Number(item.standardRate !== undefined ? item.standardRate : master?.defaultRate ?? 0) || 0
    );
    const isFOC = Boolean(item.isFOC);
    const isChargeable = !isFOC && standardRate > 0;
    const grossAmount = Math.round(standardRate * quantity);

    let discountAmount = 0;
    let discountPercent = 0;

    if (isChargeable && grossAmount > 0) {
      const maxPct =
        item.maxDiscountPercent !== undefined
          ? Math.max(0, Math.min(100, Number(item.maxDiscountPercent)))
          : master?.maxDiscountPercent !== undefined
          ? Math.max(0, Math.min(100, Number(master.maxDiscountPercent)))
          : 100;
      const allowDisc =
        item.allowDiscount !== undefined
          ? item.allowDiscount
          : master?.allowDiscount !== undefined
          ? master.allowDiscount
          : true;

      if (allowDisc && maxPct > 0) {
        if (item.discountPercent !== undefined && Number(item.discountPercent) > 0) {
          discountPercent = Math.max(0, Math.min(maxPct, Number(item.discountPercent) || 0));
          discountAmount = Math.min(grossAmount, Math.round(grossAmount * (discountPercent / 100)));
        } else if (item.discountAmount !== undefined && Number(item.discountAmount) > 0) {
          const maxDiscAmt = Math.round(grossAmount * (maxPct / 100));
          discountAmount = Math.max(0, Math.min(maxDiscAmt, Math.round(Number(item.discountAmount) || 0)));
          discountPercent = grossAmount > 0 ? Number(((discountAmount / grossAmount) * 100).toFixed(2)) : 0;
        }
      }
    }

    const netAmount = isChargeable ? Math.max(0, grossAmount - discountAmount) : 0;
    const itemTaxRate =
      item.taxRatePercent !== undefined
        ? Math.max(0, Number(item.taxRatePercent) || 0)
        : master?.taxRatePercent !== undefined
        ? Math.max(0, Number(master.taxRatePercent) || 0)
        : defaultGst;
    const taxAmount = isChargeable ? Math.round(netAmount * (itemTaxRate / 100)) : 0;
    const totalWithTax = netAmount + taxAmount;

    return {
      id: item.id || master?.id || item.name,
      name: item.name,
      isFOC: !isChargeable,
      isChargeable,
      quantity,
      standardRate,
      grossAmount,
      discountPercent,
      discountAmount,
      netAmount,
      taxRatePercent: itemTaxRate,
      taxAmount,
      totalWithTax,
      sacCode: item.sacCode || master?.sacCode || '998596',
      notes: item.notes,
    };
  });

  const chargeableItems = items.filter((i) => i.isChargeable);
  const complimentaryItems = items.filter((i) => !i.isChargeable);

  const chargeableGrossTotal = chargeableItems.reduce((sum, i) => sum + i.grossAmount, 0);
  const inclusionsDiscountTotal = chargeableItems.reduce((sum, i) => sum + i.discountAmount, 0);
  const chargeableSubtotal = chargeableItems.reduce((sum, i) => sum + i.netAmount, 0);
  const chargeableTaxTotal = chargeableItems.reduce((sum, i) => sum + i.taxAmount, 0);
  const focSavingsTotal = complimentaryItems.reduce(
    (sum, i) => sum + (i.grossAmount > 0 ? i.grossAmount : 0),
    0
  );

  return {
    items,
    chargeableItems,
    complimentaryItems,
    chargeableGrossTotal,
    inclusionsDiscountTotal,
    chargeableSubtotal,
    chargeableTaxTotal,
    focSavingsTotal,
  };
}

/**
 * Pure single-source resolver for Additional Meal Sessions billing.
 * Each session calculates independently (Per Plate or Flat), supports its own
 * published rate, concession/discount %, negotiated net rate, and GST %,
 * and is added strictly once into the consolidated booking ledger (zero duplication).
 */
export function computeAdditionalSessionsSummary(
  additionalSessions: AdditionalMealSession[] | undefined,
  fallbackPax: number,
  defaultTaxRate: number
): AdditionalSessionsBillingSummary {
  const safeDefaultTax = Math.max(0, Number(defaultTaxRate) || 0);
  const safeFallbackPax = Math.max(0, Math.round(Number(fallbackPax) || 0));

  const items: ResolvedAdditionalSessionLineItem[] = (additionalSessions || []).map((s, idx) => {
    const billingMode: 'Per Plate' | 'Flat' = s.billingMode === 'Flat' ? 'Flat' : 'Per Plate';
    const paxCount = Math.max(
      0,
      Math.round(Number(s.paxCount !== undefined ? s.paxCount : safeFallbackPax) || 0)
    );
    const publishedRate = Math.max(0, Number(s.publishedRate) || 0);
    const taxRatePercent =
      s.taxRatePercent !== undefined ? Math.max(0, Number(s.taxRatePercent) || 0) : safeDefaultTax;

    // Resolve negotiated pre-tax rate
    let negotiatedRate = Math.max(0, Number(s.negotiatedRate) || 0);
    if (s.negotiatedRate === undefined && publishedRate > 0) {
      const pct = Math.max(0, Math.min(100, Number(s.discountPercent) || 0));
      negotiatedRate = Math.round(publishedRate * (1 - pct / 100));
    }

    const grossAmount =
      billingMode === 'Flat'
        ? Math.round(publishedRate > 0 ? publishedRate : negotiatedRate)
        : Math.round((publishedRate > 0 ? publishedRate : negotiatedRate) * paxCount);

    const netSubtotal =
      billingMode === 'Flat' ? Math.round(negotiatedRate) : Math.round(negotiatedRate * paxCount);

    const discountAmount = Math.max(0, grossAmount - netSubtotal);
    const discountPercent =
      publishedRate > 0
        ? Math.max(0, Number((((publishedRate - negotiatedRate) / publishedRate) * 100).toFixed(2)))
        : Math.max(0, Math.min(100, Number(s.discountPercent) || 0));

    const taxAmount = Math.round(netSubtotal * (taxRatePercent / 100));
    const totalWithTax = netSubtotal + taxAmount;

    return {
      id: s.id || `session-${idx + 1}`,
      sessionName: s.sessionName || `Additional Session ${idx + 1}`,
      eventDate: s.eventDate || '',
      startTime: s.startTime || '10:30',
      endTime: s.endTime || '11:30',
      hallId: s.hallId || '',
      hallName: s.hallName || '',
      paxCount,
      menuCategory: s.menuCategory || 'Veg',
      billingMode,
      publishedRate,
      negotiatedRate,
      discountPercent,
      grossAmount,
      discountAmount,
      netSubtotal,
      taxRatePercent,
      taxAmount,
      totalWithTax,
    };
  });

  const grossTotal = items.reduce((sum, i) => sum + i.grossAmount, 0);
  const discountTotal = items.reduce((sum, i) => sum + i.discountAmount, 0);
  const subtotal = items.reduce((sum, i) => sum + i.netSubtotal, 0);
  const taxTotal = items.reduce((sum, i) => sum + i.taxAmount, 0);
  const grandTotal = subtotal + taxTotal;

  return {
    items,
    grossTotal,
    discountTotal,
    subtotal,
    taxTotal,
    grandTotal,
  };
}

/**
 * Pure single-source-of-truth financial ledger calculation for VenuQ bookings.
 * - F&B Fullstack: Base Subtotal = Guaranteed Pax * Negotiated Net Rate
 * - Hall Rental:   Base Subtotal = Negotiated Hall Tariff
 * - Additional Halls: Pre-tax subtotal; its GST is rolled into Applicable GST.
 * - Additional Meal Sessions: Independent multi-day/multi-menu meal sessions (with own discount & GST), added cleanly once.
 * - Package Inclusions & Privileges: Chargeable services (after per-service discount) + their GST rolled into Applicable GST.
 */
export function calculateBookingLedger(input: BookingLedgerInput): BookingLedgerComputation {
  const effectiveGPax = Math.max(0, Number(input.guaranteedPax) || 0);
  const baseRateNumeric = Math.max(0, Number(input.negotiatedNetRate) || 0);
  const published = Math.max(0, Number(input.publishedTariff) || 0);
  const taxRate = Math.max(0, Number(input.taxRatePercent) || 0);
  const fallbackTaxRate = Math.max(0, Number(input.defaultTaxRate) || 0);

  const baseSubtotal = input.isHallRentalBilling
    ? Math.round(baseRateNumeric)
    : Math.round(baseRateNumeric * effectiveGPax);

  let additionalHallsSubtotal = 0;
  let additionalHallsTax = 0;

  for (const sh of input.secondaryHalls || []) {
    const rate = Math.max(0, Number(sh.rate) || 0);
    const pax = sh.paxCount || sh.allocatedPax || effectiveGPax;
    const sub = sh.billingType === 'Hall Rent Only' ? Math.round(rate) : Math.round(pax * rate);
    const shTaxRate = sh.taxRatePercent !== undefined ? Math.max(0, Number(sh.taxRatePercent) || 0) : fallbackTaxRate;
    additionalHallsSubtotal += sub;
    additionalHallsTax += Math.round(sub * (shTaxRate / 100));
  }

  const sessionsSummary = computeAdditionalSessionsSummary(
    input.additionalSessions,
    effectiveGPax,
    taxRate || fallbackTaxRate
  );

  const inclusionSummary = computeInclusionBillingSummary(
    input.detailedInclusions,
    input.inclusions,
    input.inclusionsMaster,
    taxRate
  );

  // Compute any additional self-contained stacked halls (Hall #2+) in complete isolation
  const extraHallLedgers: HallSpecLedgerComputation[] = (input.extraHallBookings || []).map((hall) =>
    computeHallSpecLedger(hall, fallbackTaxRate, input.inclusionsMaster)
  );
  const extraHallsPreTaxSubtotal = extraHallLedgers.reduce((sum, h) => sum + h.preTaxSubtotal, 0);
  const extraHallsTax = extraHallLedgers.reduce((sum, h) => sum + h.totalGst, 0);
  const extraHallsDiscountTotal = extraHallLedgers.reduce((sum, h) => sum + h.discountAmount, 0);
  const extraHallsFocSavings = extraHallLedgers.reduce((sum, h) => sum + h.inclusionsFocSavings, 0);

  const primaryTaxAmount = Math.round(baseSubtotal * (taxRate / 100));
  const totalApplicableGst =
    primaryTaxAmount +
    additionalHallsTax +
    sessionsSummary.taxTotal +
    inclusionSummary.chargeableTaxTotal +
    extraHallsTax;
  const computedFinalBillValue =
    baseSubtotal +
    additionalHallsSubtotal +
    sessionsSummary.subtotal +
    inclusionSummary.chargeableSubtotal +
    extraHallsPreTaxSubtotal +
    totalApplicableGst;

  const baseDiscountAmount = input.isHallRentalBilling
    ? Math.max(0, Math.round(published - baseRateNumeric))
    : Math.max(0, Math.round((published - baseRateNumeric) * effectiveGPax));
  const discountAmount =
    baseDiscountAmount +
    sessionsSummary.discountTotal +
    inclusionSummary.inclusionsDiscountTotal +
    extraHallsDiscountTotal;

  return {
    effectiveGPax,
    baseRateNumeric,
    baseSubtotal,
    additionalHallsSubtotal,
    additionalSessionsGrossTotal: sessionsSummary.grossTotal,
    additionalSessionsDiscountTotal: sessionsSummary.discountTotal,
    additionalSessionsSubtotal: sessionsSummary.subtotal,
    additionalSessionsTax: sessionsSummary.taxTotal,
    resolvedAdditionalSessions: sessionsSummary.items,
    inclusionsGrossTotal: inclusionSummary.chargeableGrossTotal,
    inclusionsDiscountTotal: inclusionSummary.inclusionsDiscountTotal,
    inclusionsSubtotal: inclusionSummary.chargeableSubtotal,
    inclusionsTax: inclusionSummary.chargeableTaxTotal,
    inclusionsFocSavings: inclusionSummary.focSavingsTotal,
    resolvedInclusions: inclusionSummary.items,
    primaryTaxAmount,
    additionalHallsTax,
    extraHallsPreTaxSubtotal,
    extraHallsTax,
    extraHallsDiscountTotal,
    extraHallsFocSavings,
    extraHallLedgers,
    totalApplicableGst,
    computedFinalBillValue,
    discountAmount,
  };
}

/**
 * Pure per-hall financial ledger computation for any self-contained BookedHallSpec.
 * Strictly isolated — mutating inputs of one hall never affects another.
 */
export function computeHallSpecLedger(
  hall: BookedHallSpec,
  defaultTaxRate: number,
  inclusionsMaster?: InclusionMaster[]
): HallSpecLedgerComputation {
  const isHallRental = isHallRentalBillingMode(hall.rateBillingType);
  const gPax = Math.max(0, Number(hall.gPax) || 0);
  const baseRateNumeric = Math.max(0, Number(hall.quotedBaseRate) || 0);
  const published = Math.max(0, Number(hall.publishedRate) || 0);
  const taxRatePercent =
    hall.taxRatePercent !== undefined ? Math.max(0, Number(hall.taxRatePercent) || 0) : Math.max(0, Number(defaultTaxRate) || 0);

  const baseSubtotal = isHallRental ? Math.round(baseRateNumeric) : Math.round(baseRateNumeric * gPax);
  const primaryTaxAmount = Math.round(baseSubtotal * (taxRatePercent / 100));

  let additionalHallsSubtotal = 0;
  let additionalHallsTax = 0;
  for (const sh of hall.secondaryHalls || []) {
    const rate = Math.max(0, Number(sh.rate) || 0);
    const pax = sh.paxCount || sh.allocatedPax || gPax;
    const sub = sh.billingType === 'Hall Rent Only' ? Math.round(rate) : Math.round(pax * rate);
    const shTaxRate =
      sh.taxRatePercent !== undefined ? Math.max(0, Number(sh.taxRatePercent) || 0) : taxRatePercent;
    additionalHallsSubtotal += sub;
    additionalHallsTax += Math.round(sub * (shTaxRate / 100));
  }

  const sessionsSummary = computeAdditionalSessionsSummary(
    hall.additionalSessions,
    gPax,
    taxRatePercent
  );

  const inclusionSummary = computeInclusionBillingSummary(
    hall.detailedInclusions,
    hall.inclusions,
    inclusionsMaster,
    taxRatePercent
  );

  const preTaxSubtotal =
    baseSubtotal +
    additionalHallsSubtotal +
    sessionsSummary.subtotal +
    inclusionSummary.chargeableSubtotal;
  const totalGst =
    primaryTaxAmount +
    additionalHallsTax +
    sessionsSummary.taxTotal +
    inclusionSummary.chargeableTaxTotal;
  const grandTotal = preTaxSubtotal + totalGst;

  const baseDiscountAmount = isHallRental
    ? Math.max(0, Math.round(published - baseRateNumeric))
    : Math.max(0, Math.round((published - baseRateNumeric) * gPax));
  const discountAmount =
    baseDiscountAmount + sessionsSummary.discountTotal + inclusionSummary.inclusionsDiscountTotal;

  return {
    hallSpecId: hall.id,
    hallId: hall.hallId,
    hallName: hall.hallName,
    eventDate: hall.eventDate,
    session: hall.session,
    gPax,
    isHallRentalBilling: isHallRental,
    taxRatePercent,
    baseRateNumeric,
    baseSubtotal,
    primaryTaxAmount,
    additionalHallsSubtotal,
    additionalHallsTax,
    additionalSessionsGrossTotal: sessionsSummary.grossTotal,
    additionalSessionsDiscountTotal: sessionsSummary.discountTotal,
    additionalSessionsSubtotal: sessionsSummary.subtotal,
    additionalSessionsTax: sessionsSummary.taxTotal,
    resolvedAdditionalSessions: sessionsSummary.items,
    inclusionsGrossTotal: inclusionSummary.chargeableGrossTotal,
    inclusionsDiscountTotal: inclusionSummary.inclusionsDiscountTotal,
    inclusionsSubtotal: inclusionSummary.chargeableSubtotal,
    inclusionsTax: inclusionSummary.chargeableTaxTotal,
    inclusionsFocSavings: inclusionSummary.focSavingsTotal,
    resolvedInclusions: inclusionSummary.items,
    preTaxSubtotal,
    totalGst,
    grandTotal,
    discountAmount,
  };
}

export interface HallPricingCopyPayload {
  rateBillingType: RateBillingType;
  menu: MenuCategory;
  taxRatePercent: number;
  publishedRate: number;
  discountPercent: number;
  quotedBaseRate: number;
  isAllInclusiveRate: boolean;
  allInclusiveRate?: number;
}

/**
 * Pure selective copy extractor: clones ONLY Billing Type, Menu Category, GST %,
 * Published Tariff, and Concession % (plus derived Net / Tax-Inclusive tariff).
 * Never copies Meal Sessions, Menu Dishes, Auxiliary Spaces, or AV/Inclusions.
 */
export function extractHallPricingCopy(source: BookedHallSpec): HallPricingCopyPayload {
  const normalizedBilling = normalizeRateBillingType(source.rateBillingType);
  const isHallRental = isHallRentalBillingMode(normalizedBilling);
  const published = Math.max(0, Number(source.publishedRate) || 0);
  const discountPct = Math.max(0, Math.min(100, Number(source.discountPercent) || 0));
  const netRate =
    published > 0
      ? calculateNegotiatedRateFromConcession(published, discountPct)
      : Math.max(0, Number(source.quotedBaseRate) || 0);
  const taxPct = Math.max(0, Number(source.taxRatePercent) || 0);
  const isAllInc = !isHallRental && Boolean(source.isAllInclusiveRate);

  return {
    rateBillingType: normalizedBilling,
    menu: isHallRental ? 'Veg' : source.menu || 'Veg',
    taxRatePercent: taxPct,
    publishedRate: published,
    discountPercent: discountPct,
    quotedBaseRate: netRate,
    isAllInclusiveRate: isAllInc,
    allInclusiveRate:
      isAllInc && netRate > 0 ? Math.round(netRate * (1 + taxPct / 100)) : undefined,
  };
}

/**
 * Creates a brand-new completely isolated BookedHallSpec with empty meals, menu, auxiliary spaces, and AV/inclusions.
 */
export function createFreshHallSpec(params: {
  id?: string;
  hallId: string;
  hallName: string;
  eventDate: string;
  session: string;
  seatingArrangement: SeatingArrangement;
  gPax: number;
  rateBillingType?: RateBillingType;
  menu?: MenuCategory;
  taxRatePercent: number;
  publishedRate: number;
}): BookedHallSpec {
  const billingType = normalizeRateBillingType(params.rateBillingType || 'F&B Fullstack');
  return {
    id: params.id || `hall-spec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    hallId: params.hallId,
    hallName: params.hallName,
    eventDate: params.eventDate,
    session: params.session,
    seatingArrangement: params.seatingArrangement,
    gPax: Math.max(1, Number(params.gPax) || 50),
    rateBillingType: billingType,
    menu: params.menu || 'Veg',
    taxRatePercent: params.taxRatePercent,
    publishedRate: Math.max(0, Number(params.publishedRate) || 0),
    discountPercent: 0,
    quotedBaseRate: Math.max(0, Number(params.publishedRate) || 0),
    isAllInclusiveRate: false,
    allInclusiveRate: undefined,
    banquetMenuSpec: { categories: [] },
    additionalSessions: [],
    secondaryHalls: [],
    inclusions: [],
    detailedInclusions: [],
    totalFocSavings: 0,
  };
}

/**
 * Creates a new isolated BookedHallSpec pre-seeded strictly with source's Pricing & Tariff fields.
 * Meal Sessions, Menu Courses, Auxiliary Rooms, and AV/Inclusions remain blank & independent.
 */
export function createHallSpecWithCopiedPricing(
  source: BookedHallSpec,
  targetOverrides: {
    id?: string;
    hallId: string;
    hallName: string;
    eventDate: string;
    session: string;
    seatingArrangement: SeatingArrangement;
    gPax: number;
  }
): BookedHallSpec {
  const pricing = extractHallPricingCopy(source);
  return {
    id: targetOverrides.id || `hall-spec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    hallId: targetOverrides.hallId,
    hallName: targetOverrides.hallName,
    eventDate: targetOverrides.eventDate,
    session: targetOverrides.session,
    seatingArrangement: targetOverrides.seatingArrangement,
    gPax: Math.max(1, Number(targetOverrides.gPax) || 50),
    ...pricing,
    banquetMenuSpec: { categories: [] },
    additionalSessions: [],
    secondaryHalls: [],
    inclusions: [],
    detailedInclusions: [],
    totalFocSavings: 0,
  };
}

/**
 * Applies ONLY Pricing & Tariff fields from source onto an existing target hall card,
 * preserving target's Hall, Date/Timing, Pax, Meal Sessions, Menu, Auxiliary Spaces, and AV/Inclusions.
 */
export function applyCopiedPricingToHallSpec(
  target: BookedHallSpec,
  source: BookedHallSpec
): BookedHallSpec {
  const pricing = extractHallPricingCopy(source);
  return {
    ...target,
    ...pricing,
  };
}

/**
 * Hydrates a normalized list of BookedHallSpec from any Enquiry (modern multi-hall or legacy single-hall).
 * Index 0 is always Hall #1 (mirrored to top-level Enquiry fields for backward compatibility).
 */
export function hydrateEnquiryHallBookings(
  enquiry: Enquiry,
  defaultTaxRate: number = 18
): BookedHallSpec[] {
  if (enquiry.hallBookings && enquiry.hallBookings.length > 0) {
    return enquiry.hallBookings.map((hb, idx) => ({
      ...hb,
      id: hb.id || (idx === 0 ? 'hall-spec-primary' : `hall-spec-${idx + 1}`),
      eventDate: hb.eventDate || enquiry.eventDate,
      session: hb.session || enquiry.session,
      seatingArrangement: hb.seatingArrangement || enquiry.seatingArrangement || 'Theatre',
      rateBillingType: normalizeRateBillingType(hb.rateBillingType || 'F&B Fullstack'),
      taxRatePercent: hb.taxRatePercent ?? enquiry.taxRatePercent ?? defaultTaxRate,
      banquetMenuSpec: hb.banquetMenuSpec || { categories: [] },
      additionalSessions: hb.additionalSessions || [],
      secondaryHalls: hb.secondaryHalls || [],
      inclusions: hb.inclusions || [],
      detailedInclusions: hb.detailedInclusions || [],
    }));
  }

  const isHallOnly = isHallRentalBillingMode(enquiry.rateBillingType);
  const netRate = isHallOnly
    ? Number(enquiry.hallRent ?? enquiry.quotedBaseRate ?? 0)
    : Number(enquiry.quotedBaseRate ?? 0);

  return [
    {
      id: 'hall-spec-primary',
      hallId: enquiry.hallId,
      hallName: enquiry.hallName,
      eventDate: enquiry.eventDate,
      session: enquiry.session,
      seatingArrangement: enquiry.seatingArrangement || 'Theatre',
      gPax: enquiry.gPax || 0,
      expPax: enquiry.expPax,
      rateBillingType: normalizeRateBillingType(enquiry.rateBillingType || 'F&B Fullstack'),
      menu: enquiry.menu || 'Veg',
      taxRatePercent: enquiry.taxRatePercent ?? defaultTaxRate,
      publishedRate: netRate,
      discountPercent: 0,
      quotedBaseRate: netRate,
      isAllInclusiveRate: enquiry.isAllInclusiveRate,
      allInclusiveRate: enquiry.allInclusiveRate,
      banquetMenuSpec:
        enquiry.banquetMenuSpec ||
        enquiry.fpDetails?.banquetMenuSpec ||
        enquiry.beoDetails?.banquetMenuSpec || { categories: [] },
      additionalSessions: enquiry.additionalSessions || [],
      secondaryHalls: enquiry.secondaryHalls || [],
      inclusions: enquiry.inclusions || [],
      detailedInclusions: enquiry.detailedInclusions || [],
      totalFocSavings: enquiry.totalFocSavings || 0,
    },
  ];
}

export interface GroupedInvoiceSummary {
  lineItems: TaxInvoiceLineItem[];
  hallLedgers: HallSpecLedgerComputation[];
  subtotal: number;
  totalTaxAmount: number;
  grandTotal: number;
  totalDiscount: number;
  totalFocSavings: number;
}

/**
 * Single-source-of-truth builder for Proforma and Final GST Tax Invoice line items,
 * cleanly grouped by Hall Card (Hall #1, Hall #2, ...) with exact per-hall GST roll-up.
 */
export function buildGroupedInvoiceLineItems(
  enquiry: Enquiry,
  options: {
    defaultTaxRate?: number;
    inclusionsMaster?: InclusionMaster[];
    hallSacCode?: string;
    cateringSacCode?: string;
    splitPrimaryHallAndCatering?: boolean;
    hallSplitRatio?: number;
    cateringSplitRatio?: number;
  } = {}
): GroupedInvoiceSummary {
  const defaultTax = options.defaultTaxRate ?? enquiry.taxRatePercent ?? 18;
  const hallSac = options.hallSacCode || '997212';
  const cateringSac = options.cateringSacCode || '996331';
  const halls = hydrateEnquiryHallBookings(enquiry, defaultTax);
  const isMultiHall = halls.length > 1;

  const lineItems: TaxInvoiceLineItem[] = [];
  const hallLedgers: HallSpecLedgerComputation[] = [];

  halls.forEach((hall, hIdx) => {
    const ledger = computeHallSpecLedger(hall, defaultTax, options.inclusionsMaster);
    hallLedgers.push(ledger);
    const hallPrefix = isMultiHall ? `[Hall #${hIdx + 1}: ${hall.hallName}] ` : '';
    const dateTimeLabel = `${hall.eventDate} · ${hall.session}`;

    // 1. Hall Base Rental / F&B Package
    if (ledger.isHallRentalBilling) {
      lineItems.push({
        id: `hall-${hIdx}-base`,
        description: `${hallPrefix}Hall Rental — ${hall.hallName} (${dateTimeLabel})`,
        sacCode: hallSac,
        quantity: 1,
        rate: ledger.baseSubtotal,
        amount: ledger.baseSubtotal,
      });
    } else if (options.splitPrimaryHallAndCatering && hIdx === 0 && !isMultiHall) {
      const hallRatio = options.hallSplitRatio ?? 0.4;
      const cateringRatio = options.cateringSplitRatio ?? 0.6;
      const pax = Math.max(1, ledger.gPax);
      const hallPortion = enquiry.hallRent || Math.round(ledger.baseRateNumeric * hallRatio * pax);
      const cateringRate = Math.round(ledger.baseRateNumeric * cateringRatio);
      lineItems.push({
        id: `hall-${hIdx}-rental`,
        description: `Banquet Hall Rental — ${hall.hallName} (${hall.session})`,
        sacCode: hallSac,
        quantity: 1,
        rate: hallPortion,
        amount: hallPortion,
      });
      lineItems.push({
        id: `hall-${hIdx}-catering`,
        description: `Banquet F&B Catering (${hall.menu || 'Banquet Buffet'})`,
        sacCode: cateringSac,
        quantity: pax,
        rate: cateringRate,
        amount: pax * cateringRate,
      });
    } else {
      const pax = Math.max(1, ledger.gPax);
      lineItems.push({
        id: `hall-${hIdx}-base`,
        description: `${hallPrefix}Banquet F&B & Venue Package — ${hall.menu || 'Veg'} (${dateTimeLabel})`,
        sacCode: cateringSac,
        quantity: pax,
        rate: ledger.baseRateNumeric,
        amount: ledger.baseSubtotal,
      });
    }

    // 2. Hall's Extra Meal Sessions
    ledger.resolvedAdditionalSessions.forEach((ms, sIdx) => {
      const discNote =
        ms.discountAmount > 0
          ? ` [Gross ₹${ms.grossAmount.toLocaleString('en-IN')} · Disc ${ms.discountPercent}% (-₹${ms.discountAmount.toLocaleString('en-IN')})]`
          : '';
      lineItems.push({
        id: `hall-${hIdx}-meal-${sIdx}-${ms.id}`,
        description: `${hallPrefix}Meal Session: ${ms.sessionName} (${ms.eventDate || hall.eventDate} · ${ms.startTime}–${ms.endTime} · ${ms.hallName || hall.hallName})${discNote}`,
        sacCode: cateringSac,
        quantity: ms.billingMode === 'Flat' ? 1 : ms.paxCount,
        rate: ms.negotiatedRate,
        amount: ms.netSubtotal,
      });
    });

    // 3. Hall's Auxiliary / Breakout Spaces
    (hall.secondaryHalls || []).forEach((sh, aIdx) => {
      const pCount = sh.paxCount || sh.allocatedPax || ledger.gPax || 50;
      const isRent = sh.billingType === 'Hall Rent Only';
      const rate = Number(sh.rate || 0);
      const amount = isRent ? Math.round(rate) : Math.round(pCount * rate);
      const timeStr =
        sh.timingType === 'custom'
          ? sh.customTiming || `${sh.startTime || '12:00'} - ${sh.endTime || '15:00'}`
          : sh.session || hall.session;
      lineItems.push({
        id: `hall-${hIdx}-aux-${aIdx}-${sh.hallId}`,
        description: `${hallPrefix}Auxiliary Space: ${sh.hallName} (${sh.purpose || 'Breakout'}) [${timeStr}]${amount === 0 ? ' — FOC' : ''}`,
        sacCode: isRent ? hallSac : cateringSac,
        quantity: isRent ? 1 : pCount,
        rate,
        amount,
      });
    });

    // 4. Hall's Package Inclusions & AV Equipment
    ledger.resolvedInclusions.forEach((inc, iIdx) => {
      if (inc.isChargeable) {
        const discText =
          inc.discountAmount > 0
            ? ` [Std ₹${inc.grossAmount.toLocaleString('en-IN')} · Disc ${inc.discountPercent}% (-₹${inc.discountAmount.toLocaleString('en-IN')})]`
            : '';
        lineItems.push({
          id: `hall-${hIdx}-inc-${iIdx}-${inc.id}`,
          description: `${hallPrefix}AV / Inclusion: ${inc.name}${discText}`,
          sacCode: inc.sacCode || '998596',
          quantity: inc.quantity,
          rate: inc.quantity > 0 ? Math.round(inc.netAmount / inc.quantity) : inc.netAmount,
          amount: inc.netAmount,
        });
      } else {
        lineItems.push({
          id: `hall-${hIdx}-foc-${iIdx}-${inc.id}`,
          description: `${hallPrefix}AV / Privilege (Complimentary / FOC): ${inc.name}`,
          sacCode: inc.sacCode || '998596',
          quantity: inc.quantity,
          rate: 0,
          amount: 0,
        });
      }
    });
  });

  const subtotal = hallLedgers.reduce((sum, l) => sum + l.preTaxSubtotal, 0);
  const totalTaxAmount = hallLedgers.reduce((sum, l) => sum + l.totalGst, 0);
  const grandTotal = subtotal + totalTaxAmount;
  const totalDiscount = hallLedgers.reduce((sum, l) => sum + l.discountAmount, 0);
  const totalFocSavings = hallLedgers.reduce((sum, l) => sum + l.inclusionsFocSavings, 0);

  return {
    lineItems,
    hallLedgers,
    subtotal,
    totalTaxAmount,
    grandTotal,
    totalDiscount,
    totalFocSavings,
  };
}

export function calculateConcessionPercent(publishedTariff: number, negotiatedNetRate: number): number {
  if (publishedTariff <= 0) return 0;
  const pct = ((publishedTariff - negotiatedNetRate) / publishedTariff) * 100;
  return Math.max(0, Number(pct.toFixed(2)));
}

export function calculateNegotiatedRateFromConcession(publishedTariff: number, concessionPercent: number): number {
  const cleanPct = Math.max(0, Math.min(100, concessionPercent));
  return Math.round(Math.max(0, publishedTariff) * (1 - cleanPct / 100));
}
