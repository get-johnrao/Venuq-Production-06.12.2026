import type {
  BrochureImageItem,
  BrochureLinkItem,
  BrochureSection,
  Enquiry,
  HotelUnit,
  InclusionMaster,
  ProformaRevisionSnapshot,
  SiteVisitContactPerson,
  VenueBrochureMasterConfig,
} from '../types';
import { calculateBookingLedger } from './bookingMath';
import { normalizeRateBillingType } from './banquetMenuBuilder';

export type DynamicProformaActionState =
  | 'SEND_INITIAL'
  | 'REPRINT_CURRENT'
  | 'SEND_REVISED';

export interface ProformaActionResolution {
  state: DynamicProformaActionState;
  label: string;
  shortLabel: string;
  currentVersion: number;
  nextVersion: number;
  currentFingerprint: string;
  latestRevision?: ProformaRevisionSnapshot;
  currentFinalBillValue: number;
  deltaFromLatest: number;
  isDirtySinceLastProforma: boolean;
}

export interface EffectiveVenueBrochure {
  sections: BrochureSection[];
  allImages: BrochureImageItem[];
  allLinks: BrochureLinkItem[];
  mapsLink?: BrochureLinkItem;
  siteVisitInvite: string;
  defaultIncludeIndicativeBallpark: boolean;
  isHallSpecific: boolean;
}

/**
 * Computes a deterministic financial fingerprint for an enquiry quote.
 * Any change to hall, date, session, pax, rates, discounts, secondary halls,
 * additional meal sessions, chargeable/FOC inclusions, or GST changes the fingerprint.
 */
export function computeQuoteFingerprint(
  enquiry: Pick<
    Enquiry,
    | 'hallId'
    | 'hallName'
    | 'eventDate'
    | 'session'
    | 'gPax'
    | 'menu'
    | 'rateBillingType'
    | 'quotedBaseRate'
    | 'hallRent'
    | 'taxRatePercent'
    | 'secondaryHalls'
    | 'additionalSessions'
    | 'hallBookings'
    | 'detailedInclusions'
    | 'inclusions'
  >,
  inclusionsMaster: InclusionMaster[] = []
): { fingerprint: string; finalBillValue: number; ledger: ReturnType<typeof calculateBookingLedger> } {
  const isHallRental = normalizeRateBillingType(enquiry.rateBillingType) === 'Hall Rental';
  const netRate = isHallRental
    ? Number(enquiry.hallRent || enquiry.quotedBaseRate || 0)
    : Number(enquiry.quotedBaseRate || 0);
  const taxPct = Number(enquiry.taxRatePercent ?? 18);

  const ledger = calculateBookingLedger({
    guaranteedPax: Number(enquiry.gPax || 0),
    publishedTariff: netRate,
    negotiatedNetRate: netRate,
    isHallRentalBilling: isHallRental,
    taxRatePercent: taxPct,
    secondaryHalls: enquiry.secondaryHalls || [],
    additionalSessions: enquiry.additionalSessions || [],
    extraHallBookings: (enquiry.hallBookings || []).slice(1),
    defaultTaxRate: 18,
    detailedInclusions: enquiry.detailedInclusions,
    inclusions: enquiry.inclusions,
    inclusionsMaster,
  });

  const canonical = {
    hallId: enquiry.hallId || '',
    hallName: enquiry.hallName || '',
    eventDate: enquiry.eventDate || '',
    session: enquiry.session || '',
    gPax: Number(enquiry.gPax || 0),
    menu: enquiry.menu || '',
    billing: isHallRental ? 'Hall Rental' : 'F&B Fullstack',
    netRate: Math.round(netRate * 100) / 100,
    taxPct: Math.round(taxPct * 100) / 100,
    secondaryHalls: (enquiry.secondaryHalls || []).map((sh) => ({
      hallId: sh.hallId,
      session: sh.session || '',
      rate: Number(sh.rate || 0),
      billingType: sh.billingType || 'Per Plate',
      paxCount: Number(sh.paxCount || sh.allocatedPax || 0),
    })),
    additionalSessions: ledger.resolvedAdditionalSessions.map((ms) => ({
      id: ms.id,
      name: ms.sessionName,
      date: ms.eventDate,
      start: ms.startTime,
      end: ms.endTime,
      hallId: ms.hallId,
      pax: ms.paxCount,
      mode: ms.billingMode,
      rate: Math.round(ms.negotiatedRate * 100) / 100,
      disc: Math.round(ms.discountPercent * 100) / 100,
      tax: Math.round(ms.taxRatePercent * 100) / 100,
      net: ms.netSubtotal,
    })),
    extraHalls: (enquiry.hallBookings || []).slice(1).map((hb, idx) => ({
      id: hb.id,
      hallId: hb.hallId,
      date: hb.eventDate,
      session: hb.session,
      pax: Number(hb.gPax || 0),
      billing: hb.rateBillingType,
      menu: hb.menu,
      rate: Math.round(Number(hb.quotedBaseRate || 0) * 100) / 100,
      tax: Math.round(Number(hb.taxRatePercent || 0) * 100) / 100,
      subtotal: ledger.extraHallLedgers[idx]?.preTaxSubtotal ?? 0,
      totalGst: ledger.extraHallLedgers[idx]?.totalGst ?? 0,
    })),
    inclusions: ledger.resolvedInclusions.map((inc) => ({
      name: inc.name,
      chargeable: inc.isChargeable,
      foc: inc.isFOC,
      net: inc.netAmount,
      tax: inc.taxAmount,
    })),
    finalBillValue: ledger.computedFinalBillValue,
  };

  const serialized = JSON.stringify(canonical);
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const fingerprint = `QF-${(hash >>> 0).toString(16).padStart(8, '0')}-${ledger.computedFinalBillValue}`;

  return {
    fingerprint,
    finalBillValue: ledger.computedFinalBillValue,
    ledger,
  };
}

/**
 * Resolves the exact 3-state dynamic Proforma button label and revision metadata:
 * 1. Never sent yet           -> "Send Proforma Invoice"  (issues v1)
 * 2. Sent, unchanged quote    -> "Reprint Proforma Invoice" (reprints current vN)
 * 3. Sent, financials edited  -> "Send Revised Proforma"  (issues vN+1 with delta)
 */
export function resolveProformaActionState(
  enquiry: Enquiry | null | undefined,
  inclusionsMaster: InclusionMaster[] = []
): ProformaActionResolution {
  if (!enquiry) {
    return {
      state: 'SEND_INITIAL',
      label: 'Send Proforma Invoice',
      shortLabel: 'Send Proforma',
      currentVersion: 0,
      nextVersion: 1,
      currentFingerprint: '',
      currentFinalBillValue: 0,
      deltaFromLatest: 0,
      isDirtySinceLastProforma: false,
    };
  }

  const { fingerprint, finalBillValue } = computeQuoteFingerprint(enquiry, inclusionsMaster);
  const revisions = Array.isArray(enquiry.proformaRevisions) ? enquiry.proformaRevisions : [];
  const latestRevision =
    revisions.length > 0
      ? [...revisions].sort((a, b) => b.version - a.version)[0]
      : undefined;

  const hasLegacyProforma = Boolean(
    enquiry.proformaSentAt ||
      enquiry.status === 'Quote Shared' ||
      enquiry.status === 'Negotiation' ||
      (enquiry.quotationSendHistory && enquiry.quotationSendHistory.length > 0) ||
      (enquiry.invoices || []).some((inv) => inv.invoiceType === 'Proforma')
  );

  if (!latestRevision && !hasLegacyProforma) {
    return {
      state: 'SEND_INITIAL',
      label: 'Send Proforma Invoice',
      shortLabel: 'Send Proforma',
      currentVersion: 0,
      nextVersion: 1,
      currentFingerprint: fingerprint,
      currentFinalBillValue: finalBillValue,
      deltaFromLatest: 0,
      isDirtySinceLastProforma: false,
    };
  }

  // Legacy booking that already had a Proforma sent before version snapshots existed
  if (!latestRevision && hasLegacyProforma) {
    const legacyTotal = Number(enquiry.finalBillValue || finalBillValue);
    const changed = Math.abs(finalBillValue - legacyTotal) >= 1;
    if (changed) {
      return {
        state: 'SEND_REVISED',
        label: 'Send Revised Proforma',
        shortLabel: 'Send Revised Proforma',
        currentVersion: 1,
        nextVersion: 2,
        currentFingerprint: fingerprint,
        currentFinalBillValue: finalBillValue,
        deltaFromLatest: finalBillValue - legacyTotal,
        isDirtySinceLastProforma: true,
      };
    }
    return {
      state: 'REPRINT_CURRENT',
      label: 'Reprint Proforma Invoice',
      shortLabel: 'Reprint Proforma',
      currentVersion: 1,
      nextVersion: 1,
      currentFingerprint: fingerprint,
      currentFinalBillValue: finalBillValue,
      deltaFromLatest: 0,
      isDirtySinceLastProforma: false,
    };
  }

  const isDirty = latestRevision!.fingerprint !== fingerprint;
  const delta = finalBillValue - latestRevision!.finalBillValue;

  if (isDirty) {
    return {
      state: 'SEND_REVISED',
      label: 'Send Revised Proforma',
      shortLabel: 'Send Revised Proforma',
      currentVersion: latestRevision!.version,
      nextVersion: latestRevision!.version + 1,
      currentFingerprint: fingerprint,
      latestRevision,
      currentFinalBillValue: finalBillValue,
      deltaFromLatest: delta,
      isDirtySinceLastProforma: true,
    };
  }

  return {
    state: 'REPRINT_CURRENT',
    label: 'Reprint Proforma Invoice',
    shortLabel: 'Reprint Proforma',
    currentVersion: latestRevision!.version,
    nextVersion: latestRevision!.version,
    currentFingerprint: fingerprint,
    latestRevision,
    currentFinalBillValue: finalBillValue,
    deltaFromLatest: 0,
    isDirtySinceLastProforma: false,
  };
}

/**
 * Builds an immutable ProformaRevisionSnapshot from the current enquiry state.
 */
export function buildProformaRevisionSnapshot(params: {
  enquiry: Enquiry;
  seriesPrefix: string;
  issuedBy: string;
  revisionReason?: string;
  channel?: 'WhatsApp' | 'Email' | 'PDF' | 'Portal';
  inclusionsMaster?: InclusionMaster[];
}): ProformaRevisionSnapshot {
  const { enquiry, seriesPrefix, issuedBy, revisionReason, channel, inclusionsMaster = [] } = params;
  const { fingerprint, finalBillValue, ledger } = computeQuoteFingerprint(enquiry, inclusionsMaster);
  const existing = Array.isArray(enquiry.proformaRevisions) ? enquiry.proformaRevisions : [];
  const latest =
    existing.length > 0 ? [...existing].sort((a, b) => b.version - a.version)[0] : undefined;
  const nextVersion = latest ? latest.version + 1 : 1;
  const isHallRental = normalizeRateBillingType(enquiry.rateBillingType) === 'Hall Rental';
  const netRate = isHallRental
    ? Number(enquiry.hallRent || enquiry.quotedBaseRate || 0)
    : Number(enquiry.quotedBaseRate || 0);

  return {
    version: nextVersion,
    proformaNo: `${seriesPrefix}${enquiry.refNo}${nextVersion > 1 ? `-R${nextVersion}` : ''}`,
    issuedAt: new Date().toISOString(),
    issuedBy,
    channel: channel || 'Portal',
    revisionReason: revisionReason?.trim() || undefined,
    fingerprint,
    deltaFromPrevious: latest ? finalBillValue - latest.finalBillValue : undefined,
    gPax: Number(enquiry.gPax || 0),
    hallName: enquiry.hallName,
    eventDate: enquiry.eventDate,
    session: enquiry.session,
    rateBillingType: enquiry.rateBillingType,
    menuLabel: enquiry.menu || 'Standard Banquet Menu',
    netRate,
    baseSubtotal: ledger.baseSubtotal,
    additionalHallsSubtotal: ledger.additionalHallsSubtotal,
    additionalSessionsSubtotal: ledger.additionalSessionsSubtotal,
    inclusionsSubtotal: ledger.inclusionsSubtotal,
    taxRatePercent: Number(enquiry.taxRatePercent ?? 18),
    taxAmount: ledger.totalApplicableGst,
    finalBillValue,
    additionalSessionsSummary: ledger.resolvedAdditionalSessions.map((ms) => ({
      id: ms.id,
      sessionName: ms.sessionName,
      eventDate: ms.eventDate,
      startTime: ms.startTime,
      endTime: ms.endTime,
      hallName: ms.hallName || enquiry.hallName,
      menuCategory: ms.menuCategory,
      billingMode: ms.billingMode,
      paxCount: ms.paxCount,
      publishedRate: ms.publishedRate,
      discountPercent: ms.discountPercent,
      discountAmount: ms.discountAmount,
      negotiatedRate: ms.negotiatedRate,
      netSubtotal: ms.netSubtotal,
      taxRatePercent: ms.taxRatePercent,
      taxAmount: ms.taxAmount,
    })),
  };
}

/**
 * Resolves the effective active brochure sections for a selected hall.
 * Uses hall-specific active sections if configured, combined with property-level
 * Location / Culinary sections if not duplicated, or falls back to property defaults.
 */
export function resolveEffectiveBrochureSections(
  config: VenueBrochureMasterConfig | undefined,
  hallId?: string
): EffectiveVenueBrochure {
  const defaultSections = (config?.propertyDefaultSections || [])
    .filter((s) => s.isActive)
    .sort((a, b) => a.order - b.order);

  const hallSpecificRaw =
    hallId && config?.hallSections && Array.isArray(config.hallSections[hallId])
      ? config.hallSections[hallId].filter((s) => s.isActive).sort((a, b) => a.order - b.order)
      : [];

  const sections = hallSpecificRaw.length > 0 ? hallSpecificRaw : defaultSections;
  const allImages: BrochureImageItem[] = [];
  const allLinks: BrochureLinkItem[] = [];

  for (const sec of sections) {
    for (const img of sec.images || []) {
      if (img.url?.trim()) allImages.push(img);
    }
    for (const link of sec.links || []) {
      if (link.url?.trim()) allLinks.push(link);
    }
  }

  const mapsLink = allLinks.find((l) => l.kind === 'maps');

  return {
    sections,
    allImages,
    allLinks,
    mapsLink,
    siteVisitInvite:
      config?.defaultSiteVisitInvite ||
      'We warmly invite you for a personalized walkthrough of the venue with our Banquet Sales team.',
    defaultIncludeIndicativeBallpark: Boolean(config?.defaultIncludeIndicativeBallpark),
    isHallSpecific: hallSpecificRaw.length > 0,
  };
}

/**
 * Validates whether a booking below the selected Venue's Minimum Guarantee (MG)
 * can proceed: override is permitted ONLY when an appropriate written reason is provided.
 */
export function validateVenueMgOverride(
  guaranteedPax: number,
  hallMg: number,
  overrideReason?: string
): { isBelowMg: boolean; isValid: boolean; message?: string } {
  const pax = Math.max(0, Number(guaranteedPax) || 0);
  const mg = Math.max(0, Number(hallMg) || 0);
  if (mg <= 0 || pax === 0 || pax >= mg) {
    return { isBelowMg: false, isValid: true };
  }
  const cleanReason = (overrideReason || '').trim();
  if (cleanReason.length < 5) {
    return {
      isBelowMg: true,
      isValid: false,
      message: `Guaranteed Pax (${pax}) is below ${mg} Pax hall Minimum Guarantee. Provide an appropriate override reason to proceed.`,
    };
  }
  return {
    isBelowMg: true,
    isValid: true,
    message: `MG Override approved with reason: ${cleanReason}`,
  };
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Formats a YYYY-MM-DD date and HH:mm (24h) time into a clean hospitality walkthrough label
 * (e.g., "02 Dec 2026 at 4:00 PM"). Falls back cleanly to a legacy free-text value if provided.
 */
export function formatSiteVisitScheduleLabel(
  siteVisitDate?: string,
  siteVisitTime?: string,
  fallbackLegacy?: string
): string {
  const cleanDate = (siteVisitDate || '').trim();
  const cleanTime = (siteVisitTime || '').trim();

  let dateLabel = '';
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDate);
  if (dateMatch) {
    const [, year, monthStr, day] = dateMatch;
    const monthIdx = Number(monthStr) - 1;
    const monthName = SHORT_MONTHS[monthIdx] || monthStr;
    dateLabel = `${day} ${monthName} ${year}`;
  } else if (cleanDate) {
    dateLabel = cleanDate;
  }

  let timeLabel = '';
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(cleanTime);
  if (timeMatch) {
    const rawHour = Number(timeMatch[1]);
    const mins = timeMatch[2];
    if (!Number.isNaN(rawHour) && rawHour >= 0 && rawHour <= 23) {
      const meridiem = rawHour >= 12 ? 'PM' : 'AM';
      const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
      timeLabel = `${hour12}:${mins} ${meridiem}`;
    }
  } else if (cleanTime) {
    timeLabel = cleanTime;
  }

  if (dateLabel && timeLabel) return `${dateLabel} at ${timeLabel}`;
  if (dateLabel) return dateLabel;
  if (timeLabel) return timeLabel;
  return (fallbackLegacy || '').trim();
}

/**
 * Formats a site visit contact person into a concise, single-line summary
 * (e.g., "Priya Nair (Sales Manager) · +91 98401 23456 · priya@hotel.com").
 */
export function formatSiteVisitContactLine(contact?: SiteVisitContactPerson | null): string {
  if (!contact) return '';
  const name = (contact.name || '').trim();
  const designation = (contact.designation || '').trim();
  const phone = (contact.phone || '').trim();
  const email = (contact.email || '').trim();

  const identity = name
    ? designation
      ? `${name} (${designation})`
      : name
    : designation;

  return [identity, phone, email].filter(Boolean).join(' · ');
}

/**
 * Builds a clean hospitality WhatsApp / Email share payload for the Stage 1 Venue Showcase Kit.
 */
export function buildVenueShowcaseShareText(params: {
  enquiry: Enquiry;
  activeUnit: HotelUnit;
  brochure: EffectiveVenueBrochure;
  includeBallpark: boolean;
  estimatedTotal?: number;
  siteVisitScheduledAt?: string;
  siteVisitDate?: string;
  siteVisitTime?: string;
  siteVisitContact?: SiteVisitContactPerson;
}): { subject: string; body: string } {
  const {
    enquiry,
    activeUnit,
    brochure,
    includeBallpark,
    estimatedTotal,
    siteVisitScheduledAt,
    siteVisitDate,
    siteVisitTime,
    siteVisitContact,
  } = params;
  const subject = `${activeUnit.name} — Venue Showcase Kit for ${enquiry.guestName} (${enquiry.hallName}, ${enquiry.eventDate})`;

  const lines: string[] = [
    `Dear ${enquiry.guestName},`,
    '',
    `Thank you for your enquiry with ${activeUnit.name}. Here is your personalized Venue Showcase Kit for ${enquiry.hallName} on ${enquiry.eventDate} (${enquiry.session}).`,
    '',
    `Event Snapshot:`,
    `• Venue: ${enquiry.hallName} (${enquiry.seatingArrangement})`,
    `• Guests: ${enquiry.gPax} Pax`,
    `• Occasion: ${enquiry.eventType}`,
  ];

  if (includeBallpark && estimatedTotal && estimatedTotal > 0) {
    const low = Math.round((estimatedTotal * 0.95) / 1000) * 1000;
    const high = Math.round((estimatedTotal * 1.05) / 1000) * 1000;
    lines.push(
      `• Indicative Ballpark Estimate: ₹${low.toLocaleString('en-IN')} – ₹${high.toLocaleString('en-IN')} (formal itemized Proforma Invoice will follow your venue walkthrough)`
    );
  }

  if (brochure.sections.length > 0) {
    lines.push('');
    for (const sec of brochure.sections) {
      lines.push(`${sec.heading}`);
      if (sec.bodyText.trim()) lines.push(sec.bodyText.trim());
      if (sec.links.length > 0) {
        for (const link of sec.links) {
          lines.push(`→ ${link.label}: ${link.url}`);
        }
      }
      lines.push('');
    }
  }

  const formattedSchedule = formatSiteVisitScheduleLabel(
    siteVisitDate,
    siteVisitTime,
    siteVisitScheduledAt
  );
  const contactLine = formatSiteVisitContactLine(siteVisitContact);

  if (formattedSchedule) {
    lines.push(`Scheduled Venue Walkthrough: ${formattedSchedule}`);
  } else {
    lines.push(brochure.siteVisitInvite);
  }
  if (contactLine) {
    lines.push(`Walkthrough Contact Person: ${contactLine}`);
  }

  const signOffName =
    siteVisitContact?.name?.trim() || enquiry.accountHandler || 'Banquet Sales Team';
  const signOffPhone = siteVisitContact?.phone?.trim() || activeUnit.phone;

  lines.push(
    '',
    `Warm regards,`,
    `${signOffName}`,
    `${activeUnit.name}${signOffPhone ? ` · ${signOffPhone}` : ''}`
  );

  return {
    subject,
    body: lines.join('\n'),
  };
}
